import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { auth, db, serverTimestamp, googleProvider } from '../firebase';
import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
import { doc, setDoc, getDoc, onSnapshot } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrorHandler';
import { UserPlus, ArrowRight, Loader2, ShieldCheck, Store, ShoppingBag, Mail, Lock, Globe, Truck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { Language } from '../lib/i18n';
import Logo from '../components/Logo';

export default function RegisterPage() {
  const { t, language: currentLang, setLanguage } = useLanguage();
  const [role, setRole] = useState<'trader' | 'customer' | 'admin'>('customer');
  const [category, setCategory] = useState<'individual' | 'organization' | 'business'>('individual');
  const [tin, setTin] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [user, setUser] = useState<any>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [systemConfig, setSystemConfig] = useState<any>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const unsubConfig = onSnapshot(doc(db, 'system_config', 'global'), (snap) => {
      if (snap.exists()) setSystemConfig(snap.data());
    }, (err) => {
      console.error("Register system config error:", err);
    });
    return () => unsubConfig();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setAuthChecking(false);
      if (firebaseUser) {
        setUser(firebaseUser);
        // Check if already registered
        getDoc(doc(db, 'users', firebaseUser.uid)).then(docSnap => {
          if (docSnap.exists()) {
            navigate(`/${docSnap.data().role}`);
          }
        });
      }
    });
    return () => unsubscribe();
  }, [navigate]);

  /* retry helper for auth calls */
  const withRetry = async (fn: () => Promise<any>, maxRetries = 2) => {
    let lastErr: any;
    for (let i = 0; i <= maxRetries; i++) {
      try {
        return await fn();
      } catch (err: any) {
        lastErr = err;
        if (err.code !== 'auth/network-request-failed' || i === maxRetries) throw err;
        await new Promise(r => setTimeout(r, 1000 * (i + 1)));
      }
    }
    throw lastErr;
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      const result = await withRetry(() => signInWithPopup(auth, googleProvider));
      const userSnap = await getDoc(doc(db, 'users', result.user.uid));
      if (userSnap.exists()) {
        navigate(`/${userSnap.data().role}`);
      } else {
        // Stay on register page but now 'user' is set, so they can complete profile
        setUser(result.user);
        setName(result.user.displayName || '');
        setEmail(result.user.email || '');
      }
    } catch (err: any) {
      if (err.code === 'auth/network-request-failed') {
        setError("Network error: The auth popup was blocked or failed to reach Google. Please disable ad-blockers and try again.");
      } else {
        setError(err.message || 'Google sign-in failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      let currentUser = user;

      // If not authenticated, create account with email/password first
      if (!currentUser) {
        if (!email || !password) throw new Error('Email and password are required');
        const result = await withRetry(() => createUserWithEmailAndPassword(auth, email, password));
        currentUser = result.user;
      }

      // Generate unique 8-digit number
      const appNumber = Math.floor(10000000 + Math.random() * 90000000).toString();

      const userData = {
        uid: currentUser.uid,
        phone: phone || currentUser.phoneNumber || '',
        email: currentUser.email || email,
        role,
        name,
        walletBalance: 0,
        points: 0,
        tier: 'free',
        status: 'active',
        language: currentLang,
        appNumber,
        onboardingComplete: false,
        features: [], // User-selected features
        createdAt: serverTimestamp(),
      };

      if (role === 'trader') {
        if (!tin) throw new Error('TIN is required');
        (userData as any).tin = tin.toUpperCase().trim();
      } else if (role === 'customer') {
        (userData as any).category = category;
      }

      const userRef = doc(db, 'users', currentUser.uid);
      try {
        await setDoc(userRef, userData);
        
        // Send welcome email via server
        try {
          await fetch('/api/welcome-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: userData.email, name: userData.name }),
          });
        } catch (emailErr) {
          console.error("Failed to trigger welcome email:", emailErr);
          // Don't block registration if email fails
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${currentUser.uid}`);
      }
      
      // Always go to onboarding first for new registrations
      navigate('/onboarding');
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/network-request-failed') {
        setError("Network error: Please check your connection and ensure your browser isn't blocking Firebase (disable ad-blockers/tracking protection).");
      } else if (err.code === 'auth/invalid-credential') {
        setError('The provided credentials are invalid. If you are trying to create an account, please ensure your email is correct.');
      } else {
        setError(err.message || 'Failed to complete registration.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <Loader2 className="animate-spin text-orange-600" size={48} />
      </div>
    );
  }

  if (systemConfig && systemConfig.registrationOpen === false) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-neutral-50">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="w-20 h-20 bg-orange-500/10 text-orange-500 rounded-3xl flex items-center justify-center mx-auto border border-orange-500/20">
            <UserPlus size={40} />
          </div>
          <h2 className="text-3xl font-bold text-neutral-900">Registrations Closed</h2>
          <p className="text-neutral-500">New account registrations are currently disabled by the administrator. Please try again later or contact support.</p>
          <Link to="/login" className="inline-block text-orange-600 font-bold hover:underline">Back to Login</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-neutral-50 py-12">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-2xl w-full bg-white p-8 rounded-3xl shadow-xl shadow-neutral-200 border border-neutral-100"
      >
        <div className="text-center mb-8">
          <Logo className="justify-center mb-6" />
          <h2 className="text-3xl font-bold text-neutral-900">{t.common.signup}</h2>
          <p className="text-neutral-500 mt-2">Join the ESOKO ecosystem today</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 text-red-600 rounded-xl text-sm font-medium border border-red-100">
            {error}
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-6">
          <div className="flex items-center justify-center gap-4 mb-6">
            <div className="flex items-center gap-2">
              <Globe size={18} className="text-neutral-400" />
              <select 
                value={currentLang}
                onChange={(e) => setLanguage(e.target.value as Language)}
                className="text-sm border border-neutral-200 rounded-lg px-3 py-2 bg-neutral-50 focus:ring-2 focus:ring-orange-500 outline-none"
              >
                <option value="en">English</option>
                <option value="rw">Kinyarwanda</option>
                <option value="fr">Français</option>
              </select>
            </div>
          </div>

          {!user && (
            <>
              <button type="button" onClick={handleGoogle} disabled={loading}
                className="w-full h-12 rounded-xl border-2 border-neutral-100 bg-white flex items-center justify-center gap-3 text-sm font-bold text-neutral-700 hover:bg-neutral-50 transition-all active:scale-[0.98] mb-6"
              >
                <svg width="18" height="18" viewBox="0 0 48 48">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.35-8.16 2.35-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                </svg>
                {t.common.signup} with Google
              </button>

              <div className="flex items-center gap-4 mb-6">
                <div className="flex-1 h-px bg-neutral-100" />
                <span className="text-[10px] text-neutral-300 font-black uppercase tracking-widest whitespace-nowrap">or use email</span>
                <div className="flex-1 h-px bg-neutral-100" />
              </div>

              <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-2">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={20} />
                  <input 
                    type="email" 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-12 pr-4 py-4 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-2">Password</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={20} />
                  <input 
                    type="password" 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-12 pr-4 py-4 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium"
                    required
                  />
                </div>
              </div>
            </div>
          </>
        )}

          {/* Role Selection */}
          <div className="grid grid-cols-2 gap-3">
            <button 
              type="button"
              onClick={() => setRole('customer')}
              className={`p-3 rounded-2xl border-2 transition-all flex flex-col items-center gap-1 ${role === 'customer' ? 'border-orange-600 bg-orange-50 text-orange-600' : 'border-neutral-100 bg-neutral-50 text-neutral-400'}`}
            >
              <ShoppingBag size={20} />
              <span className="font-bold text-xs">{t.common.customer}</span>
            </button>
            <button 
              type="button"
              onClick={() => setRole('trader')}
              className={`p-3 rounded-2xl border-2 transition-all flex flex-col items-center gap-1 ${role === 'trader' ? 'border-orange-600 bg-orange-50 text-orange-600' : 'border-neutral-100 bg-neutral-50 text-neutral-400'}`}
            >
              <Store size={20} />
              <span className="font-bold text-xs">{t.common.trader}</span>
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-2">{t.common.name}</label>
              <input 
                type="text" 
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                className="w-full px-4 py-4 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-2">Phone Number (MoMo/AirtelMoney)</label>
              <input 
                type="tel" 
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="078XXXXXXX"
                className="w-full px-4 py-4 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium"
                required
              />
            </div>

            {role === 'customer' && (
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-2">{t.common.category}</label>
                <select 
                  value={category}
                  onChange={(e: any) => setCategory(e.target.value)}
                  className="w-full px-4 py-4 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium"
                >
                  <option value="individual">{t.common.individual}</option>
                  <option value="organization">{t.common.organization}</option>
                  <option value="business">{t.common.business}</option>
                </select>
              </div>
            )}

            {role === 'trader' && (
              <div>
                <label className="block text-sm font-semibold text-neutral-700 mb-2">{t.common.tin}</label>
                <input 
                  type="text" 
                  value={tin}
                  onChange={(e) => setTin(e.target.value)}
                  placeholder="Enter your TIN"
                  className="w-full px-4 py-4 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium"
                  required
                />
              </div>
            )}
          </div>

          <button 
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-orange-600 text-white rounded-xl font-bold text-lg hover:bg-orange-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="animate-spin" /> : <>{user ? 'Complete Registration' : t.common.signup} <ShieldCheck size={20} /></>}
          </button>

          <div className="text-center">
            <p className="text-neutral-500">
              Already have an account?{' '}
              <Link to="/login" className="text-orange-600 font-bold hover:underline">
                {t.common.login}
              </Link>
            </p>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
