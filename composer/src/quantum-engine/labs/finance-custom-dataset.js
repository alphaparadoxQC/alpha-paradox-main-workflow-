/**
 * Strict Single-Source-of-Truth Custom Portfolio Dataset Ingestion.
 * Supports CSV, TSV, and JSON price matrices with missing-value handling (ffill / drop),
 * full schema diagnostics, deterministic FNV-1a hashing, asset-class inference,
 * and automatic K-asset pre-filtering when N exceeds browser QAOA qubit budgets.
 */

const TRADING_DAYS = 252;

export function fnvHash8(text) {
  const s = typeof text === 'string' ? text : JSON.stringify(text ?? '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function inferAssetClass(tickerOrName, explicitClass = '') {
  if (explicitClass && explicitClass !== 'Custom Data') return explicitClass;
  const s = String(tickerOrName || '').toUpperCase();
  if (/GSEC|TLT|BOND|DEBT|TREAS|GILTS|AGG|BND|SOV|TBOND|FIXED/.test(s)) return 'Fixed Income';
  if (/GOLD|GOLDBEES|GLD|SILVER|SLV|OIL|WTI|BRENT|COMM|CRUDE/.test(s)) return 'Commodity';
  if (/USDINR|EURUSD|GBPUSD|USDJPY|FOREX|FX|CURR|DXY/.test(s)) return 'FX';
  if (/LIQUID|LIQUIDBEES|TBILL|CASH|MMF|MONEY|SHV|BIL/.test(s)) return 'Cash';
  if (/SP500|SPY|QQQ|IVV|VOO|INTL|EM_EQ|GLOBAL|STOXX|MSCI/.test(s)) return 'Global Equity';
  if (/BTC|ETH|SOL|CRYPTO|DEFI|AVAX|LINK/.test(s)) return 'Digital Asset';
  if (/REIT|REAL/.test(s)) return 'Real Estate';
  return 'Equity';
}

function splitRow(line, delim) {
  if (delim === '\t') return line.split('\t').map((c) => c.trim().replace(/^["']|["']$/g, ''));
  // Simple RFC4180-safe split for comma/semicolon
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === delim && !inQ) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseJsonTable(rawText) {
  const parsed = JSON.parse(rawText);
  if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object' && parsed[0] !== null) {
    const cols = Object.keys(parsed[0]);
    const rows = parsed.map((obj) => cols.map((c) => (obj[c] === undefined || obj[c] === null ? '' : String(obj[c]))));
    return { headers: cols, rawRows: rows };
  }
  if (parsed && Array.isArray(parsed.rows) && Array.isArray(parsed.tickers || parsed.assets || parsed.columns)) {
    const tickers = (parsed.tickers || parsed.assets || parsed.columns).map(String);
    const hasDates = Array.isArray(parsed.dates) && parsed.dates.length === parsed.rows.length;
    const headers = hasDates ? ['Date', ...tickers] : tickers;
    const rows = parsed.rows.map((r, i) => (hasDates ? [String(parsed.dates[i]), ...r.map(String)] : r.map(String)));
    return { headers, rawRows: rows };
  }
  throw new Error('JSON must be an array of row objects or { dates, tickers/assets, rows }.');
}

function parseTextTable(rawText, fileName = 'upload.csv') {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) throw new Error('Uploaded file is empty.');
  const ext = String(fileName || '').toLowerCase();
  if (ext.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return parseJsonTable(trimmed);
  }
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 5) {
    throw new Error('Dataset must contain a header row plus at least 4 observation rows.');
  }
  const first = lines[0];
  const delim = first.includes('\t') ? '\t' : (first.includes(';') && !first.includes(',') ? ';' : ',');
  const headers = splitRow(first, delim);
  const rawRows = lines.slice(1).map((line) => splitRow(line, delim));
  return { headers, rawRows };
}

/**
 * Parse a CSV/TSV/JSON historical price file into a complete `activeDatasetSource` object.
 */
export function parseCustomPortfolioFile(rawText, fileName = 'custom_portfolio.csv', options = {}) {
  const missingStrategy = options.missingStrategy === 'drop' ? 'drop' : 'ffill';
  const maxQubitDefault = Math.max(2, Math.min(8, Number(options.maxQubits ?? 6)));

  const { headers, rawRows } = parseTextTable(rawText, fileName);
  if (headers.length < 2) throw new Error('File needs at least 2 asset price columns.');

  // Detect optional Date / Index column
  const dateColIdx = headers.findIndex((h) => /^(date|timestamp|time|day|period|index)$/i.test(String(h).trim()));
  const assetCols = headers
    .map((h, idx) => ({ name: String(h || `ASSET_${idx}`).trim(), idx }))
    .filter(({ idx }) => idx !== dateColIdx);

  // Filter columns that have at least some valid positive numeric entries
  const validCols = assetCols.filter(({ idx }) => {
    let okCount = 0;
    for (const row of rawRows) {
      const val = Number(row[idx]);
      if (Number.isFinite(val) && val > 0) okCount++;
    }
    return okCount >= 4;
  });

  if (validCols.length < 2) {
    throw new Error('Could not find at least 2 numeric positive price columns with ≥4 rows.');
  }

  // Build raw matrix + missing-value handling ('ffill' or 'drop')
  const rawDates = rawRows.map((r) => (dateColIdx >= 0 ? String(r[dateColIdx] || '').trim() : ''));
  let filledCells = 0;
  let droppedRows = 0;
  const lastSeen = new Array(validCols.length).fill(null);
  const cleanPrices = [];
  const cleanDates = [];
  const colMissingCounts = new Array(validCols.length).fill(0);

  for (let r = 0; r < rawRows.length; r++) {
    const rawVals = validCols.map(({ idx }) => {
      const s = rawRows[r][idx];
      if (s === '' || s === null || s === undefined || /^(na|nan|null|-)$/i.test(String(s).trim())) return NaN;
      const n = Number(s);
      return Number.isFinite(n) && n > 0 ? n : NaN;
    });

    rawVals.forEach((v, c) => { if (!Number.isFinite(v)) colMissingCounts[c]++; });

    if (missingStrategy === 'ffill') {
      const filledRow = rawVals.map((v, c) => {
        if (Number.isFinite(v)) {
          lastSeen[c] = v;
          return v;
        }
        if (lastSeen[c] !== null) {
          filledCells++;
          return lastSeen[c];
        }
        return NaN;
      });
      if (filledRow.every((v) => Number.isFinite(v))) {
        cleanPrices.push(filledRow);
        cleanDates.push(rawDates[r] || `Row ${r + 1}`);
      } else {
        droppedRows++;
      }
    } else if (rawVals.every((v) => Number.isFinite(v))) {
      cleanPrices.push(rawVals);
      cleanDates.push(rawDates[r] || `Row ${r + 1}`);
    } else {
      droppedRows++;
    }
  }

  const T = cleanPrices.length;
  const N = validCols.length;
  if (T < 4) {
    throw new Error(`Only ${T} valid rows remained after missing-value handling (${missingStrategy}). Need at least 4 rows.`);
  }

  // Detect frequency loosely (monthly vs daily) for accurate annualization
  let annFactor = TRADING_DAYS;
  if (dateColIdx >= 0 && cleanDates.length >= 3) {
    const t0 = Date.parse(cleanDates[0]);
    const t1 = Date.parse(cleanDates[1]);
    if (Number.isFinite(t0) && Number.isFinite(t1)) {
      const gapDays = Math.abs(t1 - t0) / 86400000;
      if (gapDays >= 20 && gapDays <= 45) annFactor = 12;
      else if (gapDays >= 5 && gapDays <= 10) annFactor = 52;
    }
  }

  // Compute simple returns matrix r_{t,i} = (P_{t,i} - P_{t-1,i}) / P_{t-1,i}
  const nRet = T - 1;
  const rets = Array.from({ length: N }, () => new Float64Array(nRet));
  for (let t = 1; t < T; t++) {
    for (let i = 0; i < N; i++) {
      rets[i][t - 1] = (cleanPrices[t][i] - cleanPrices[t - 1][i]) / cleanPrices[t - 1][i];
    }
  }

  const mu = new Array(N).fill(0);
  const sigma = new Array(N).fill(0);
  const dailyMu = new Array(N).fill(0);
  for (let i = 0; i < N; i++) {
    let s = 0;
    for (let t = 0; t < nRet; t++) s += rets[i][t];
    dailyMu[i] = s / nRet;
    mu[i] = Number((dailyMu[i] * annFactor).toFixed(5));
    let vSum = 0;
    for (let t = 0; t < nRet; t++) vSum += (rets[i][t] - dailyMu[i]) ** 2;
    const varDaily = vSum / Math.max(1, nRet - 1);
    sigma[i] = Number(Math.sqrt(Math.max(varDaily * annFactor, 1e-6)).toFixed(5));
  }

  const covMatrix = Array.from({ length: N }, () => new Array(N).fill(0));
  const corrMatrix = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let i = 0; i < N; i++) {
    for (let j = i; j < N; j++) {
      let c = 0;
      for (let t = 0; t < nRet; t++) c += (rets[i][t] - dailyMu[i]) * (rets[j][t] - dailyMu[j]);
      const covIJ = (c / Math.max(1, nRet - 1)) * annFactor;
      const clampedCov = i === j ? Math.max(covIJ, 1e-6) : covIJ;
      covMatrix[i][j] = Number(clampedCov.toFixed(6));
      covMatrix[j][i] = Number(clampedCov.toFixed(6));
      const rho = i === j ? 1.0 : Math.max(-0.99, Math.min(0.99, clampedCov / Math.max(sigma[i] * sigma[j], 1e-6)));
      corrMatrix[i][j] = Number(rho.toFixed(4));
      corrMatrix[j][i] = Number(rho.toFixed(4));
    }
  }

  const assetIds = validCols.map((c) => c.name);
  const assets = assetIds.map((id, i) => ({
    id,
    name: id,
    mu: mu[i],
    vol: sigma[i],
    expectedReturn: mu[i],
    volatility: sigma[i],
    sector: inferAssetClass(id),
    assetClass: inferAssetClass(id),
    asset_class: inferAssetClass(id),
    esg: 70,
    lot: 1,
    missingCount: colMissingCounts[i],
  }));

  // Normalize to clean CSV string so FastAPI backend / JSON exports stay consistent
  const normalizedCsvLines = [
    [dateColIdx >= 0 ? 'Date' : null, ...assetIds].filter(Boolean).join(','),
    ...cleanPrices.map((row, t) => [dateColIdx >= 0 ? cleanDates[t] : null, ...row.map((v) => v.toFixed(6))].filter((x) => x !== null).join(',')),
  ];
  const rawCsv = normalizedCsvLines.join('\n');
  const dateRange = dateColIdx >= 0 ? `${cleanDates[0]} → ${cleanDates[cleanDates.length - 1]}` : `${T} observations (no date col)`;

  // Rank assets by individual Sharpe to suggest top-K when N > qubit limit
  const suggestedIndices = assets
    .map((a, idx) => ({ idx, score: (a.mu - 0.04) / Math.max(a.vol, 1e-4) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(maxQubitDefault, N))
    .map((x) => x.idx)
    .sort((a, b) => a - b);

  const hash = fnvHash8(`${fileName}|${missingStrategy}|${rawCsv}`);
  const displayName = fileName.replace(/\.(csv|tsv|json|txt)$/i, '');

  return {
    type: 'custom',
    id: `custom_${hash}`,
    name: displayName,
    fileName,
    hash,
    rowCount: T,
    rawRowCount: rawRows.length,
    droppedRows,
    filledCells,
    missingStrategy,
    annFactor,
    dateRange,
    columns: validCols.map((c, i) => ({ name: c.name, assetClass: assets[i].assetClass, missing: colMissingCounts[i] })),
    assets,
    mu,
    sigma,
    corrMatrix,
    covMatrix,
    rawCsv,
    suggestedIndices,
    exceedsQubitLimit: N > 6,
    previewRows: cleanPrices.slice(0, 5).map((r, t) => ({ date: cleanDates[t], values: r.map((v) => Number(v.toFixed(2))) })),
  };
}

/**
 * Subset a normalized CSV to selected asset column names (used for K-asset QAOA pre-filtering).
 */
export function sliceCustomCsvColumns(datasetSource, selectedIds) {
  if (!datasetSource?.rawCsv || !selectedIds?.length) return datasetSource?.rawCsv || '';
  const lines = datasetSource.rawCsv.trim().split(/\r?\n/);
  if (lines.length < 2) return datasetSource.rawCsv;
  const headers = lines[0].split(',').map((h) => h.trim());
  const dateIdx = headers.findIndex((h) => /^(date|timestamp|time|day|period|index)$/i.test(h));
  const keepSet = new Set(selectedIds);
  const keepCols = headers
    .map((h, i) => ({ h, i }))
    .filter(({ h, i }) => i === dateIdx || keepSet.has(h))
    .map(({ i }) => i);
  return lines.map((line) => {
    const parts = line.split(',');
    return keepCols.map((i) => parts[i] ?? '').join(',');
  }).join('\n');
}
