import { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '../supabaseClient';
import { getAllCountries, getStatesOfCountry } from '../data/countryStateData';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/shared/Navbar';
import '../App.css';

export default function AuthPage({ session }) {
  const navigate = useNavigate();
  const [isLogin, setIsLogin] = useState(true);
  const [animate, setAnimate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const bgVideoRef = useRef(null);
  const blurCanvasRef = useRef(null);

  useEffect(() => {
    const video = bgVideoRef.current;
    const canvas = blurCanvasRef.current;
    if (!video || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastDraw = 0;

    const drawBlurFrame = () => {
      if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const targetW = Math.max(64, Math.round(rect.width * 0.25));
      const targetH = Math.max(64, Math.round(rect.height * 0.25));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const winW = window.innerWidth;
      const winH = window.innerHeight;
      const coverScale = Math.max(winW / vw, winH / vh);
      const offsetX = (winW - vw * coverScale) / 2;
      const offsetY = (winH - vh * coverScale) / 2;

      const sx = (rect.left - offsetX) / coverScale;
      const sy = (rect.top - offsetY) / coverScale;
      const sw = rect.width / coverScale;
      const sh = rect.height / coverScale;

      const csx = Math.max(0, sx);
      const csy = Math.max(0, sy);
      const cex = Math.min(vw, sx + sw);
      const cey = Math.min(vh, sy + sh);
      const csw = Math.max(0, cex - csx);
      const csh = Math.max(0, cey - csy);

      ctx.fillStyle = '#0a0e17';
      ctx.fillRect(0, 0, targetW, targetH);

      if (csw > 0 && csh > 0) {
        const dx = ((csx - sx) / sw) * targetW;
        const dy = ((csy - sy) / sh) * targetH;
        const dw = (csw / sw) * targetW;
        const dh = (csh / sh) * targetH;
        ctx.drawImage(video, csx, csy, csw, csh, dx, dy, dw, dh);
      }
    };

    const tick = (now) => {
      if (now - lastDraw >= 33) {
        lastDraw = now;
        drawBlurFrame();
      }
      if (!video.paused && !video.ended) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      drawBlurFrame();
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(tick);
    };

    video.addEventListener('loadeddata', drawBlurFrame);
    video.addEventListener('canplay', startLoop);
    video.addEventListener('play', startLoop);
    window.addEventListener('resize', drawBlurFrame);
    startLoop();

    return () => {
      cancelAnimationFrame(rafId);
      video.removeEventListener('loadeddata', drawBlurFrame);
      video.removeEventListener('canplay', startLoop);
      video.removeEventListener('play', startLoop);
      window.removeEventListener('resize', drawBlurFrame);
    };
  }, [isLogin]);

  const redirectTarget = new URLSearchParams(window.location.search).get('redirect');
  const targetLabel = {
    '/lab': 'Quantum Notebook',
    '/composer': 'Quantum Circuit Composer',
    '/eda': 'Silicon EDA Engine',
    '/vqpu': 'Analog TCAD Engine'
  }[redirectTarget];

  // Form State
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    fullName: '',
    username: '',
    phoneCode: '',
    phone: '',
    country: '',
    state: ''
  });

  // Redirect if already logged in
  useEffect(() => {
    if (session) {
      const redirectUrl = new URLSearchParams(window.location.search).get('redirect') || '/home';
      if (redirectUrl && redirectUrl !== '/') {
        navigate(redirectUrl);
      } else {
        navigate('/home');
      }
    }
  }, [session, navigate]);

  // Trigger animation on toggle
  useEffect(() => {
    setAnimate(true);
    const timer = setTimeout(() => setAnimate(false), 400);
    setMessage({ type: '', text: '' });
    return () => clearTimeout(timer);
  }, [isLogin]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (name === 'country') {
      setFormData(prev => ({ ...prev, [name]: value, state: '' }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const countries = useMemo(() => getAllCountries(), []);
  const availableStates = useMemo(() => {
    return formData.country ? getStatesOfCountry(formData.country) : [];
  }, [formData.country]);

  const handleAuth = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email: formData.email,
          password: formData.password,
        });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: formData.email,
          password: formData.password,
        });
        if (error) throw error;

        if (data?.user) {
          const { error: profileError } = await supabase
            .from('profiles')
            .insert([
              {
                id: data.user.id,
                full_name: formData.fullName,
                username: formData.username,
                phone_number: `${formData.phoneCode} ${formData.phone}`.trim(),
                country: formData.country,
                state: formData.state
              }
            ]);
          if (profileError) throw profileError;
        }
        setMessage({ type: 'success', text: 'Registration successful! Check your email to confirm.' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-container">
      {/* Background Video */}
      <video
        ref={bgVideoRef}
        autoPlay
        loop
        muted
        playsInline
        className="auth-bg-video"
      >
        <source src="/background.mp4" type="video/mp4" />
      </video>

      {/* Top Navigation Bar */}
      <Navbar session={session} />

      <div className="main-content">
        <div className="split-left">
          <div className="logo-container">
            <img src="/logo-main.jpg" alt="Alpha Paradox QC" className="logo-image" />
          </div>
        </div>

        <div className="split-right">
          <div className="auth-card">
            <canvas ref={blurCanvasRef} className="auth-card-blur-canvas" aria-hidden="true" />
            <div className="auth-card-scrim" aria-hidden="true" />
            <div className="auth-header">
              <h2>{isLogin ? 'Witness this new computing era at the Alpha stage' : 'Create Account'}</h2>
              <p>
                {targetLabel
                  ? `Sign in to access ${targetLabel}`
                  : (isLogin ? 'Sign in to your quantum workload manager' : 'Join Alpha Paradox QC today')}
              </p>
            </div>

            {message.text && (
              <div style={{
                padding: '0.9rem 1rem', marginBottom: '1.5rem', borderRadius: '10px',
                backgroundColor: message.type === 'error' ? 'rgba(127, 29, 29, 0.55)' : 'rgba(20, 83, 45, 0.55)',
                color: message.type === 'error' ? '#fecaca' : '#bbf7d0',
                border: `1px solid ${message.type === 'error' ? 'rgba(248, 113, 113, 0.5)' : 'rgba(74, 222, 128, 0.5)'}`,
                fontSize: '0.92rem',
                fontWeight: 500
              }}>
                {message.text}
              </div>
            )}

            <div className={`form-container ${animate ? 'fade-enter-active' : ''} ${!animate ? 'fade-enter' : ''}`} style={{ opacity: animate ? 0.8 : 1, transform: animate ? 'translateY(5px)' : 'translateY(0)' }}>
              <form onSubmit={handleAuth}>
                {!isLogin && (
                  <>
                    <div className="form-group">
                      <label className="form-label">Full Name</label>
                      <input type="text" name="fullName" value={formData.fullName} onChange={handleInputChange} className="form-input" placeholder="Enter your full name" required />
                    </div>
                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">Username</label>
                        <input type="text" name="username" value={formData.username} onChange={handleInputChange} className="form-input" placeholder="Choose a username" required />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Phone Number</label>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <select name="phoneCode" value={formData.phoneCode} onChange={handleInputChange} className="form-input" style={{ width: '35%', padding: '1rem 0.5rem' }} required>
                            <option value="" disabled>Code</option>
                            {countries.map((country) => (
                              <option key={`phone-${country.isoCode}`} value={`+${country.phonecode}`}>
                                +{country.phonecode} ({country.isoCode})
                              </option>
                            ))}
                          </select>
                          <input type="tel" name="phone" value={formData.phone} onChange={handleInputChange} className="form-input" style={{ width: '65%' }} placeholder="000-0000" required />
                        </div>
                      </div>
                    </div>
                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">Country</label>
                        <select name="country" value={formData.country} onChange={handleInputChange} className="form-input" required>
                          <option value="" disabled>Select Country</option>
                          {countries.map((country) => (
                            <option key={country.isoCode} value={country.isoCode}>
                              {country.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-group">
                        <label className="form-label">State / Region</label>
                        {availableStates.length > 0 || !formData.country ? (
                          <select name="state" value={formData.state} onChange={handleInputChange} className="form-input" required disabled={!formData.country}>
                            <option value="" disabled>Select State</option>
                            {availableStates.map((state) => (
                              <option key={state.isoCode} value={state.isoCode}>
                                {state.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            name="state"
                            value={formData.state}
                            onChange={handleInputChange}
                            className="form-input"
                            placeholder="Enter state or region"
                            required
                          />
                        )}
                      </div>
                    </div>
                  </>
                )}
                <div className="form-group">
                  <label className="form-label">Email ID</label>
                  <input type="email" name="email" value={formData.email} onChange={handleInputChange} className="form-input" placeholder="name@company.com" required />
                </div>
                <div className="form-group">
                  <label className="form-label">Password</label>
                  <input type="password" name="password" value={formData.password} onChange={handleInputChange} className="form-input" placeholder="••••••••" required />
                </div>
                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? 'Processing...' : (isLogin ? 'Sign In' : 'Create Account')}
                </button>
              </form>
            </div>
            <div className="auth-toggle">
              {isLogin ? "Don't have an account?" : "Already have an account?"}
              <span onClick={() => setIsLogin(!isLogin)}>
                {isLogin ? 'Sign Up' : 'Sign In'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
