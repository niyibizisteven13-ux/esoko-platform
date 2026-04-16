import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { auth, db, googleProvider } from '../firebase';
import {
  signInWithPhoneNumber,
  RecaptchaVerifier,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import {
  Phone, Mail, Lock, Eye, EyeOff, ArrowRight,
  ShieldCheck, Loader2, ChevronLeft, Globe,
  TrendingUp, Package, Store, Truck, Zap
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Language } from '../lib/i18n';
import Logo from '../components/Logo';
import { cn } from '../lib/utils';

/* ─── types ─────────────────────────────────────────── */
type Method = 'phone' | 'email';
type PhoneStep = 'input' | 'otp';

/* ─── country dial codes ─────────────────────────────── */
const COUNTRIES = [
  { code: 'RW', dial: '+250', flag: '🇷🇼', name: 'Rwanda' },
  { code: 'KE', dial: '+254', flag: '🇰🇪', name: 'Kenya' },
  { code: 'UG', dial: '+256', flag: '🇺🇬', name: 'Uganda' },
  { code: 'TZ', dial: '+255', flag: '🇹🇿', name: 'Tanzania' },
  { code: 'NG', dial: '+234', flag: '🇳🇬', name: 'Nigeria' },
  { code: 'ZA', dial: '+27',  flag: '🇿🇦', name: 'South Africa' },
  { code: 'US', dial: '+1',   flag: '🇺🇸', name: 'United States' },
  { code: 'GB', dial: '+44',  flag: '🇬🇧', name: 'United Kingdom' },
];

const LANGS: { code: Language; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'fr', label: 'FR' },
  { code: 'rw', label: 'RW' },
];

/* ─── OTP digit input ────────────────────────────────── */
function OtpInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const refs = Array.from({ length: 6 }, () => useRef<HTMLInputElement>(null));

  const handleKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !refs[i].current?.value && i > 0) {
      refs[i - 1].current?.focus();
    }
  };

  const handleChange = (i: number, v: string) => {
    const digit = v.replace(/\D/g, '').slice(-1);
    const arr = value.split('');
    arr[i] = digit;
    const next = arr.join('').padEnd(6, ' ').slice(0, 6);
    onChange(next.trimEnd());
    if (digit && i < 5) refs[i + 1].current?.focus();
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    onChange(pasted);
    if (pasted.length > 0) {
      refs[Math.min(pasted.length, 5)].current?.focus();
    }
    e.preventDefault();
  };

  return (
    <div className="flex gap-2.5 justify-center">
      {Array.from({ length: 6 }).map((_, i) => (
        <input
          key={i}
          ref={refs[i]}
          type="text"
          inputMode="numeric"
          maxLength={1}
          value={value[i] || ''}
          onChange={e => handleChange(i, e.target.value)}
          onKeyDown={e => handleKey(i, e)}
          onPaste={handlePaste}
          className={cn(
            "w-12 h-14 text-center text-2xl font-bold rounded-xl border-2 outline-none transition-all caret-orange-600",
            value[i] 
              ? "border-orange-600 bg-orange-50 text-neutral-900" 
              : "border-neutral-200 bg-neutral-50 text-neutral-900 focus:border-orange-600"
          )}
        />
      ))}
    </div>
  );
}

/* ─── main component ─────────────────────────────────── */
export default function LoginPage() {
  const { t, language: currentLang, setLanguage } = useLanguage();
  const navigate = useNavigate();

  const [method, setMethod]                 = useState<Method>('email');
  const [phoneStep, setPhoneStep]           = useState<PhoneStep>('input');
  const [phone, setPhone]                   = useState('');
  const [country, setCountry]               = useState(COUNTRIES[0]);
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [email, setEmail]                   = useState('');
  const [password, setPassword]             = useState('');
  const [showPassword, setShowPassword]     = useState(false);
  const [otp, setOtp]                       = useState('');
  const [loading, setLoading]               = useState(false);
  const [error, setError]                   = useState('');
  const [resendTimer, setResendTimer]       = useState(0);
  const [confirmationResult, setConfirmationResult] = useState<any>(null);
  const [langOpen, setLangOpen]             = useState(false);

  /* countdown timer for OTP resend */
  useEffect(() => {
    if (resendTimer <= 0) return;
    const timer = setTimeout(() => setResendTimer(r => r - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendTimer]);

  /* recaptcha */
  const setupRecaptcha = () => {
    try {
      if (!(window as any).recaptchaVerifier) {
        (window as any).recaptchaVerifier = new RecaptchaVerifier(
          auth, 'recaptcha-container', { 
            size: 'invisible', 
            callback: () => {
              console.log("reCAPTCHA verified");
            },
            'expired-callback': () => {
              setError("reCAPTCHA expired. Please try again.");
            }
          }
        );
      }
    } catch (err) {
      console.error("reCAPTCHA setup failed:", err);
      setError("Failed to initialize security check. Please refresh the page.");
    }
  };

  /* navigate by role */
  const routeByRole = async (uid: string) => {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const data = snap.data();
      if (data.onboardingComplete === false) {
        navigate('/onboarding');
      } else {
        navigate(`/${data.role}`);
      }
    } else {
      navigate('/onboarding');
    }
  };

  /* retry helper for auth calls */
  const withRetry = async (fn: () => Promise<any>, maxRetries = 2) => {
    let lastErr: any;
    for (let i = 0; i <= maxRetries; i++) {
      try {
        return await fn();
      } catch (err: any) {
        lastErr = err;
        if (err.code !== 'auth/network-request-failed' || i === maxRetries) throw err;
        // Wait before retry
        await new Promise(r => setTimeout(r, 1000 * (i + 1)));
      }
    }
    throw lastErr;
  };

  /* email login */
  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const r = await withRetry(() => signInWithEmailAndPassword(auth, email, password));
      await routeByRole(r.user.uid);
    } catch (err: any) {
      if (err.code === 'auth/network-request-failed') {
        setError("Network error: Please check your internet connection and ensure your browser isn't blocking Firebase (disable ad-blockers/tracking protection).");
      } else {
        setError(
          err.code === 'auth/invalid-credential'
            ? 'Invalid email or password. Please try again.'
            : err.message || 'Sign in failed.'
        );
      }
    } finally { setLoading(false); }
  };

  /* Google SSO */
  const handleGoogle = async () => {
    setError(''); setLoading(true);
    try {
      const r = await withRetry(() => signInWithPopup(auth, googleProvider));
      await routeByRole(r.user.uid);
    } catch (err: any) {
      if (err.code === 'auth/network-request-failed') {
        setError("Network error: The auth popup was blocked or failed to reach Google. Please disable ad-blockers and try again.");
      } else {
        setError(err.message || 'Google sign-in failed.');
      }
    } finally { setLoading(false); }
  };

  /* send OTP */
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      setupRecaptcha();
      const formatted = `${country.dial}${phone.replace(/^0/, '')}`;
      const result = await withRetry(() => signInWithPhoneNumber(auth, formatted, (window as any).recaptchaVerifier));
      setConfirmationResult(result);
      setPhoneStep('otp');
      setResendTimer(60);
    } catch (err: any) {
      if (err.code === 'auth/network-request-failed') {
        setError("Network error: Failed to reach the security service. Please check your connection.");
      } else {
        setError(err.message || 'Failed to send OTP.');
      }
    } finally { setLoading(false); }
  };

  /* verify OTP */
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length < 6) return;
    setError(''); setLoading(true);
    try {
      const r = await confirmationResult.confirm(otp);
      await routeByRole(r.user.uid);
    } catch (err: any) {
      if (err.code === 'auth/network-request-failed') {
        setError(t.common.networkError);
      } else {
        setError(t.common.invalidOtp);
      }
    } finally { setLoading(false); }
  };

  /* resend OTP */
  const handleResend = async () => {
    if (resendTimer > 0) return;
    setOtp(''); setError('');
    await handleSendOtp({ preventDefault: () => {} } as any);
  };

  return (
    <div className="min-h-screen flex bg-stone-50 font-sans selection:bg-orange-100 selection:text-orange-900">
      
      {/* ── left panel (decorative) ── */}
      <div className="hidden md:flex flex-col justify-between w-[46%] bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 p-12 relative overflow-hidden">
        {/* decorative rings */}
        {[340, 520, 700].map((s, i) => (
          <div key={i} 
            className="absolute rounded-full border border-orange-600/10 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{ width: s, height: s, opacity: 0.12 - i * 0.03 }}
          />
        ))}
        {/* glow */}
        <div className="absolute w-80 h-80 rounded-full bg-radial-gradient from-orange-600/20 to-transparent top-[40%] left-[40%] -translate-x-1/2 -translate-y-1/2 pointer-events-none blur-3xl" />

        {/* logo */}
        <div className="relative z-10">
          <Logo className="text-white" />
        </div>

        {/* center content */}
        <div className="relative z-10">
          <p className="text-stone-400 text-[11px] font-black uppercase tracking-[0.15em] mb-4">
            Rwanda's Unified Digital Wallet
          </p>
          <h1 className="text-white text-4xl lg:text-5xl font-black leading-[1.15] tracking-tight mb-8">
            Trade smarter.<br />
            <span className="text-orange-600">Pay faster.</span><br />
            Grow together.
          </h1>
          <div className="flex flex-col gap-4">
            {[
              { icon: <Zap size={16} />, text: 'Instant QR & USSD payments' },
              { icon: <Package size={16} />, text: 'Inventory & sales management' },
              { icon: <Globe size={16} />, text: 'Works on any phone, anywhere' },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-orange-600/15 flex items-center justify-center text-orange-600">
                  {item.icon}
                </div>
                <span className="text-stone-300 text-sm font-medium">{item.text}</span>
              </div>
            ))}
          </div>
        </div>

        {/* trust badges */}
        <div className="flex gap-4 flex-wrap relative z-10">
          {['Bank-grade Security', 'RIB Regulated', 'ISO 27001'].map(b => (
            <div key={b} className="px-3 py-1.5 rounded-full border border-white/10 text-stone-400 text-[10px] font-bold uppercase tracking-wider">
              {b}
            </div>
          ))}
        </div>
      </div>

      {/* ── right panel (form) ── */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 md:p-12 relative">
        
        {/* top-right controls */}
        <div className="absolute top-6 right-6 flex items-center gap-3">
          {/* language picker */}
          <div className="relative">
            <button
              onClick={() => setLangOpen(!langOpen)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-neutral-200 bg-white text-xs font-bold text-neutral-500 hover:border-orange-200 transition-colors"
            >
              <Globe size={14} /> {currentLang.toUpperCase()}
            </button>
            <AnimatePresence>
              {langOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                  className="absolute top-10 right-0 bg-white border border-neutral-200 rounded-xl overflow-hidden z-50 min-w-[100px] shadow-xl shadow-neutral-200/50"
                >
                  {LANGS.map(l => (
                    <button key={l.code} 
                      onClick={() => { setLanguage(l.code); setLangOpen(false); }}
                      className={cn(
                        "block w-full px-4 py-2.5 text-xs font-bold text-left transition-colors",
                        currentLang === l.code ? "bg-orange-50 text-orange-600" : "text-neutral-600 hover:bg-neutral-50"
                      )}
                    >
                      {l.label}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <Link to="/register" className="px-4 py-2 rounded-full bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 transition-colors shadow-lg shadow-orange-600/20">
            {t.common.createAccount}
          </Link>
        </div>

        {/* form card */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-[480px]"
        >
          <div className="mb-8">
            <h2 className="text-3xl font-black text-neutral-900 tracking-tight mb-1">
              {t.common.welcomeBackUser}
            </h2>
            <p className="text-sm text-neutral-400 font-medium">
              {t.common.signInToAccount}
            </p>
          </div>

          {/* method toggle */}
          <div className="flex bg-neutral-100 rounded-xl p-1 mb-8">
            {(['email', 'phone'] as Method[]).map(m => (
              <button key={m}
                onClick={() => { setMethod(m); setError(''); setPhoneStep('input'); }}
                className={cn(
                  "flex-1 py-2.5 rounded-lg text-xs font-bold transition-all",
                  method === m 
                    ? "bg-white text-orange-600 shadow-sm" 
                    : "text-neutral-400 hover:text-neutral-600"
                )}
              >
                {m === 'email' ? t.common.emailAddress : t.common.phoneNumber}
              </button>
            ))}
          </div>

          {/* error */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                className="px-4 py-3 rounded-xl bg-red-50 border border-red-100 text-red-600 text-xs font-bold mb-6 overflow-hidden"
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── email form ── */}
          <AnimatePresence mode="wait">
            {method === 'email' && (
              <motion.form key="email" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }}
                onSubmit={handleEmailLogin} className="space-y-5"
              >
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">{t.common.emailAddress}</label>
                  <div className="relative group">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-orange-600 transition-colors" size={18} />
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                      placeholder="you@example.com" required autoComplete="email"
                      className="w-full h-12 pl-11 pr-4 rounded-xl border-2 border-neutral-100 bg-neutral-50 text-sm font-bold text-neutral-900 outline-none focus:border-orange-600 focus:bg-white transition-all" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">{t.common.password}</label>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 group-focus-within:text-orange-600 transition-colors" size={18} />
                    <input type={showPassword ? 'text' : 'password'} value={password}
                      onChange={e => setPassword(e.target.value)} placeholder="••••••••" required autoComplete="current-password"
                      className="w-full h-12 pl-11 pr-12 rounded-xl border-2 border-neutral-100 bg-neutral-50 text-sm font-bold text-neutral-900 outline-none focus:border-orange-600 focus:bg-white transition-all" />
                    <button type="button" onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-900 transition-colors">
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="text-right">
                  <Link to="/forgot-password" title="Forgot Password" className="text-[10px] font-black text-neutral-400 uppercase tracking-widest hover:text-orange-600 transition-colors">
                    {t.common.forgotPassword}
                  </Link>
                </div>

                <button type="submit" disabled={loading}
                  className="w-full h-12 rounded-xl bg-orange-600 text-white text-sm font-black flex items-center justify-center gap-2 hover:bg-orange-700 transition-all disabled:opacity-50 shadow-lg shadow-orange-600/20 active:scale-[0.98]"
                >
                  {loading ? <Loader2 size={20} className="animate-spin" /> : <>{t.common.login} <ArrowRight size={18} /></>}
                </button>

                <div className="flex items-center gap-4 py-2">
                  <div className="flex-1 h-px bg-neutral-100" />
                  <span className="text-[10px] text-neutral-300 font-black uppercase tracking-widest whitespace-nowrap">{t.common.orContinueWith}</span>
                  <div className="flex-1 h-px bg-neutral-100" />
                </div>

                <button type="button" onClick={handleGoogle} disabled={loading}
                  className="w-full h-12 rounded-xl border-2 border-neutral-100 bg-white flex items-center justify-center gap-3 text-sm font-bold text-neutral-700 hover:bg-neutral-50 transition-all active:scale-[0.98]"
                >
                  <svg width="18" height="18" viewBox="0 0 48 48">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.35-8.16 2.35-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                  </svg>
                  {t.common.orContinueWith} Google
                </button>
              </motion.form>
            )}

            {/* ── phone form ── */}
            {method === 'phone' && phoneStep === 'input' && (
              <motion.form key="phone-input" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }}
                onSubmit={handleSendOtp} className="space-y-6"
              >
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">{t.common.phoneNumber}</label>
                  <div className="flex gap-2">
                    {/* country selector */}
                    <div className="relative">
                      <button type="button" onClick={() => setShowCountryPicker(!showCountryPicker)}
                        className="h-12 px-3 rounded-xl border-2 border-neutral-100 bg-neutral-50 flex items-center gap-2 text-sm font-bold text-neutral-900 hover:border-orange-200 transition-all"
                      >
                        <span className="text-lg">{country.flag}</span>
                        <span>{country.dial}</span>
                        <ChevronLeft size={12} className={cn("text-neutral-400 transition-transform", showCountryPicker ? "rotate-90" : "-rotate-90")} />
                      </button>
                      <AnimatePresence>
                        {showCountryPicker && (
                          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                            className="absolute top-14 left-0 z-[60] bg-white border border-neutral-200 rounded-xl shadow-2xl shadow-neutral-200/50 overflow-auto max-h-[280px] min-w-[220px]"
                          >
                            {COUNTRIES.map(c => (
                              <button key={c.code} type="button"
                                onClick={() => { setCountry(c); setShowCountryPicker(false); }}
                                className={cn(
                                  "flex items-center gap-3 w-full px-4 py-3 text-left transition-colors",
                                  country.code === c.code ? "bg-orange-50 text-orange-600" : "text-neutral-700 hover:bg-neutral-50"
                                )}
                              >
                                <span className="text-lg">{c.flag}</span>
                                <span className="text-xs font-bold">{c.name}</span>
                                <span className="ml-auto text-[10px] text-neutral-400">{c.dial}</span>
                              </button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                    <input type="tel" value={phone} onChange={e => setPhone(e.target.value)}
                      placeholder="780 000 000" required autoComplete="tel"
                      className="flex-1 h-12 px-4 rounded-xl border-2 border-neutral-100 bg-neutral-50 text-sm font-bold text-neutral-900 outline-none focus:border-orange-600 focus:bg-white transition-all" />
                  </div>
                </div>
                <button type="submit" disabled={loading}
                  className="w-full h-12 rounded-xl bg-orange-600 text-white text-sm font-black flex items-center justify-center gap-2 hover:bg-orange-700 transition-all disabled:opacity-50 shadow-lg shadow-orange-600/20 active:scale-[0.98]"
                >
                  {loading ? <Loader2 size={20} className="animate-spin" /> : <>{t.common.sendCode} <ArrowRight size={18} /></>}
                </button>
              </motion.form>
            )}

            {method === 'phone' && phoneStep === 'otp' && (
              <motion.form key="phone-otp" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }}
                onSubmit={handleVerifyOtp} className="space-y-8"
              >
                <button type="button" onClick={() => { setPhoneStep('input'); setOtp(''); setError(''); }}
                  className="flex items-center gap-2 text-xs font-bold text-neutral-400 hover:text-neutral-600 transition-colors">
                  <ChevronLeft size={16} /> {t.common.back}
                </button>

                <div className="text-center space-y-2">
                  <div className="w-16 h-16 bg-orange-50 text-orange-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <ShieldCheck size={32} />
                  </div>
                  <h3 className="text-xl font-black text-neutral-900">{t.common.verifyAndSignIn}</h3>
                  <p className="text-sm text-neutral-400 font-medium">
                    Enter the 6-digit code sent to <br />
                    <span className="text-neutral-900 font-bold">{country.dial} {phone}</span>
                  </p>
                </div>

                <OtpInput value={otp} onChange={setOtp} />

                <button type="submit" disabled={loading || otp.length < 6}
                  className="w-full h-12 rounded-xl bg-orange-600 text-white text-sm font-black flex items-center justify-center gap-2 hover:bg-orange-700 transition-all disabled:opacity-50 shadow-lg shadow-orange-600/20 active:scale-[0.98]"
                >
                  {loading ? <Loader2 size={20} className="animate-spin" /> : <>{t.common.verifyAndSignIn} <ShieldCheck size={18} /></>}
                </button>

                <p className="text-center text-xs font-bold text-neutral-400">
                  {resendTimer > 0
                    ? `Resend code in ${resendTimer}s`
                    : <button type="button" onClick={handleResend} className="text-orange-600 hover:underline">{t.common.resendOtp}</button>
                  }
                </p>
              </motion.form>
            )}
          </AnimatePresence>
        </motion.div>

        {/* bottom footer */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-6">
          <p className="text-[10px] text-neutral-300 font-black uppercase tracking-[0.2em]">
            © 2026 ESOKO · Secure Digital Trade
          </p>
        </div>
      </div>

      <div id="recaptcha-container" />
    </div>
  );
}
