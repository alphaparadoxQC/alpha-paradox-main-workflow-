import tls from 'node:tls';
import dns from 'node:dns/promises';

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ detail: 'Method not allowed' }) };
  }

  let body = {};
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, body: JSON.stringify({ detail: 'Invalid JSON body' }) };
  }

  const raw = String(body.endpoint || '').trim().replace(/^https?:\/\//, '').split('/')[0];
  if (!raw) {
    return { statusCode: 400, body: JSON.stringify({ detail: 'Endpoint host is required' }) };
  }

  let host = raw;
  let port = 443;
  if (raw.includes(':')) {
    const idx = raw.lastIndexOf(':');
    host = raw.slice(0, idx);
    const parsedPort = Number(raw.slice(idx + 1));
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      return { statusCode: 400, body: JSON.stringify({ detail: `Invalid port in endpoint: ${raw}` }) };
    }
    port = parsedPort;
  }

  try {
    const resolved = await dns.lookup(host);
    const ipAddress = resolved?.address || 'unknown';

    const result = await new Promise((resolve, reject) => {
      const socket = tls.connect(
        {
          host,
          port,
          servername: host,
          timeout: 6000
        },
        () => {
          try {
            const tlsVersion = socket.getProtocol() || 'Unknown TLS';
            const cipher = socket.getCipher() || {};
            const cipherSuite = cipher.standardName || cipher.name || 'Unknown';
            const eph = typeof socket.getEphemeralKeyInfo === 'function' ? socket.getEphemeralKeyInfo() : null;
            const cert = socket.getPeerCertificate(false) || {};

            let certAlgo = 'Asymmetric Public Key';
            if (cert.modulus) certAlgo = `RSA-${cert.bits || 2048}`;
            else if (cert.asn1Curve) certAlgo = `ECDSA (${cert.asn1Curve})`;
            else if (cert.bits) certAlgo = `PublicKey-${cert.bits}`;

            const kexHint = eph?.type
              ? `${eph.type}${eph.name ? ` (${eph.name})` : ''} + ${certAlgo}`
              : certAlgo;

            const isPqc = /MLKEM|KYBER|MLDSA/i.test(cipherSuite) || /MLKEM|KYBER/i.test(kexHint);
            const subj = cert.subject ? Object.entries(cert.subject).map(([k, v]) => `${k}=${v}`).join(',') : `CN=${host}`;
            const iss = cert.issuer ? Object.entries(cert.issuer).map(([k, v]) => `${k}=${v}`).join(',') : 'Unknown Issuer';

            const observedConfig = [
              `# Live TLS Handshake Telemetry for ${host}:${port} (${ipAddress})`,
              `ssl_protocols ${tlsVersion};`,
              `ssl_ciphers '${cipherSuite}';`,
              `ssl_certificate CN=${host}; # Leaf Key: ${certAlgo}`,
              `ssl_key_exchange '${kexHint}';`
            ].join('\n');

            socket.end();
            resolve({
              live: true,
              endpoint: `${host}:${port}`,
              ipAddress,
              tlsVersion,
              cipherSuite,
              keyBits: cipher.bits || 0,
              keyExchange: kexHint,
              certificateChain: {
                subject: subj,
                issuer: iss,
                algorithm: certAlgo,
                signatureAlgorithm: certAlgo,
                validUntil: cert.valid_to || 'Unknown',
                pqcStatus: isPqc ? 'Hybrid/PQC Negotiated' : 'Vulnerable to Shor (0-bit PQ leaf key)'
              },
              hndlExposure: isPqc
                ? 'LOW (PQC KEM)'
                : 'HIGH / CRITICAL (Classical asymmetric leaf/KEX exposed to HNDL)',
              observedConfig
            });
          } catch (err) {
            socket.destroy();
            reject(err);
          }
        }
      );

      socket.on('timeout', () => {
        socket.destroy();
        reject(new Error('TLS connection timed out'));
      });
      socket.on('error', (err) => {
        reject(err);
      });
    });

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result)
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ detail: `Live TLS handshake failed for ${host}:${port}: ${err.message}` })
    };
  }
}

