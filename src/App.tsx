import { useEffect, useState, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link, useNavigate } from 'react-router-dom';
import { auth, db } from './firebase';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, onSnapshot, collection, query, where } from 'firebase/firestore';
import {
  LayoutDashboard, Package, ShoppingCart, Bell, LogOut,
  ShieldCheck, Menu, X, User, Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { logger } from './lib/logger';
import { cn } from './lib/utils';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import ThemeToggle from './components/ThemeToggle';
import NotificationCenter from './components/NotificationCenter';
import Logo from './components/Logo';
import PermissionModal from './components/PermissionModal';
import ErrorBoundary from './components/ErrorBoundary';
import { handleFirestoreError, OperationType } from './lib/firestoreErrorHandler';

// ✅ Lazy load all pages — each becomes its own chunk
const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const CustomerDashboard = lazy(() => import('./pages/CustomerDashboard'));
const TraderDashboard = lazy(() => import('./pages/TraderDashboard'));
const TeamMemberDashboard = lazy(() => import('./pages/TeamMemberDashboard'));
const ManagerDashboard = lazy(() => import('./pages/ManagerDashboard'));
const AdminPortal = lazy(() => import('./pages/AdminPortal'));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'));
const FeatureStore = lazy(() => import('./pages/FeatureStore'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));

// Loading spinner shown while lazy pages load
function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-screen bg-neutral-50">
      <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-orange-600"></div>
    </div>
  );
}

function Logout() {
  const navigate = useNavigate();
  useEffect(() => {
    signOut(auth).then(() => { window.location.href = '/'; });
  }, [navigate]);
  return <PageLoader />;
}

function AppContent() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userData, setUserData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [systemConfig, setSystemConfig] = useState<any>(null);
  const { language, setLanguage, t } = useLanguage();
  const navigate = useNavigate();

  if (error) throw error;

  useEffect(() => {
    const unsubConfig = onSnapshot(doc(db, 'system_config', 'global'), (snap) => {
      if (snap.exists()) setSystemConfig(snap.data());
    }, (err) => { console.error("System config listener error:", err); });
    return () => unsubConfig();
  }, []);

  useEffect(() => {
    let unsubNotifications: (() => void) | null = null;
    let unsubUser: (() => void) | null = null;

    logger.info("AppContent: Initializing auth listener...");
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      logger.info("AppContent: Auth state changed:", firebaseUser ? `User ${firebaseUser.uid}` : "No user");

      if (unsubUser) unsubUser();
      if (unsubNotifications) unsubNotifications();
      setUser(firebaseUser);

      if (firebaseUser) {
        const userDocRef = doc(db, 'users', firebaseUser.uid);
        unsubUser = onSnapshot(userDocRef, (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            logger.info("AppContent: User data updated:", data.role, "Onboarding:", data.onboardingComplete);
            setUserData(data);
          } else {
            console.warn("AppContent: User document does not exist.");
            setUserData({ role: 'unregistered' });
          }
          setLoading(false);
        }, (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
          } catch (e) { setError(e as Error); }
          setLoading(false);
        });

        const q = query(
          collection(db, 'notifications'),
          where('userId', '==', firebaseUser.uid),
          where('read', '==', false)
        );
        unsubNotifications = onSnapshot(q, (snapshot) => {
          setNotifications(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        }, (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'notifications');
          } catch (e) { setError(e as Error); }
        });
      } else {
        setUserData(null);
        setLoading(false);
      }
    });

    const timeout = setTimeout(() => setLoading(false), 5000);
    return () => {
      unsubscribe();
      if (unsubNotifications) unsubNotifications();
      if (unsubUser) unsubUser();
      clearTimeout(timeout);
    };
  }, []);

  const handleLogout = async () => {
    await signOut(auth);
    window.location.href = '/';
  };

  if (loading) return <PageLoader />;

  if (systemConfig?.maintenanceMode && userData?.role !== 'admin') {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full text-center space-y-8">
          <div className="w-24 h-24 bg-orange-500/10 text-orange-500 rounded-[2.5rem] flex items-center justify-center mx-auto border border-orange-500/20">
            <ShieldCheck size={48} />
          </div>
          <div className="space-y-4">
            <h1 className="text-4xl font-black text-white tracking-tight">System Maintenance</h1>
            <p className="text-slate-400 font-medium">We're currently performing scheduled maintenance. We'll be back online shortly.</p>
          </div>
          <div className="pt-8 border-t border-slate-800">
            <p className="text-[10px] font-black text-slate-600 uppercase tracking-widest">© 2026 ESOKO Support Team</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 text-slate-900 font-sans selection:bg-orange-100 selection:text-orange-900">
      <PermissionModal />
      {user && userData && userData.role !== 'trader' && (
        <nav className="bg-white/80 backdrop-blur-xl border-b border-neutral-100 sticky top-0 z-50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between h-16">
              <div className="flex items-center gap-6">
                <Link to="/" className="hover:opacity-80 transition-opacity">
                  <Logo className="scale-90 origin-left" />
                </Link>
                <div className="hidden md:flex items-center gap-2">
                  {userData.role === 'customer' && (
                    <>
                      <NavLink to="/customer" icon={<LayoutDashboard size={18} />} label={t.common.dashboard} />
                      <NavLink to="/customer/purchases" icon={<ShoppingCart size={18} />} label={t.common.purchases} />
                      <NavLink to="/profile" icon={<User size={18} />} label="Profile" />
                      <NavLink to="/settings" icon={<ShieldCheck size={18} />} label={t.common.settings} />
                    </>
                  )}
                  {userData.role === 'manager' && (
                    <NavLink to="/manager" icon={<ShieldCheck size={18} />} label="Manager Panel" />
                  )}
                </div>
              </div>

              <div className="hidden md:flex items-center gap-3">
                <ThemeToggle />
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as any)}
                  className="text-[10px] font-black uppercase tracking-widest border-none rounded-lg px-2 py-1.5 bg-neutral-100 hover:bg-neutral-200 transition-colors focus:outline-none cursor-pointer"
                >
                  <option value="en">EN</option>
                  <option value="rw">KN</option>
                  <option value="fr">FR</option>
                </select>

                <div className="relative">
                  <button
                    onClick={() => setShowNotifications(!showNotifications)}
                    className="p-2.5 text-neutral-500 hover:bg-neutral-100 rounded-xl relative transition-all"
                  >
                    <Bell size={20} />
                    {notifications.length > 0 && (
                      <span className="absolute top-2 right-2 w-2 h-2 bg-orange-600 rounded-full border-2 border-white"></span>
                    )}
                  </button>
                  <AnimatePresence>
                    {showNotifications && (
                      <NotificationCenter notifications={notifications} onClose={() => setShowNotifications(false)} />
                    )}
                  </AnimatePresence>
                </div>

                <div className="flex items-center gap-3 pl-3 border-l border-neutral-100">
                  <div className="text-right hidden sm:block">
                    <p className="text-xs font-bold text-slate-900 leading-none mb-1">{userData.name || userData.phone}</p>
                    <p className="text-[9px] font-black text-orange-600 uppercase tracking-[0.15em] leading-none">ID: {userData.appNumber || 'N/A'}</p>
                  </div>
                  <div
                    className="w-9 h-9 bg-neutral-100 rounded-xl overflow-hidden border border-neutral-200 flex items-center justify-center cursor-pointer hover:border-orange-500 transition-all"
                    onClick={() => navigate('/profile')}
                  >
                    {userData.photoURL
                      ? <img src={userData.photoURL} alt="avatar" className="w-full h-full object-cover" />
                      : <User size={18} className="text-neutral-400" />
                    }
                  </div>
                  <button onClick={handleLogout} className="p-2.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all">
                    <LogOut size={18} />
                  </button>
                </div>
              </div>

              <div className="flex md:hidden items-center gap-2">
                <button onClick={() => setShowNotifications(!showNotifications)} className="p-2 text-neutral-600 relative">
                  <Bell size={20} />
                  {notifications.length > 0 && (
                    <span className="absolute top-1 right-1 bg-orange-600 text-white text-[9px] font-bold px-1 rounded-full">
                      {notifications.length}
                    </span>
                  )}
                </button>
                <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="p-2 text-neutral-600">
                  {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
                </button>
              </div>
            </div>
          </div>

          <AnimatePresence>
            {isMenuOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="md:hidden bg-white border-t border-neutral-100 overflow-hidden"
              >
                <div className="px-4 pt-2 pb-6 space-y-1">
                  {userData.role === 'customer' && (
                    <>
                      <Link to="/customer" onClick={() => setIsMenuOpen(false)} className="block px-3 py-2 rounded-md text-base font-medium text-neutral-700 hover:bg-neutral-50">Dashboard</Link>
                      <Link to="/customer/purchases" onClick={() => setIsMenuOpen(false)} className="block px-3 py-2 rounded-md text-base font-medium text-neutral-700 hover:bg-neutral-50">My Purchases</Link>
                      <Link to="/profile" onClick={() => setIsMenuOpen(false)} className="block px-3 py-2 rounded-md text-base font-medium text-neutral-700 hover:bg-neutral-50">Profile</Link>
                      <Link to="/settings" onClick={() => setIsMenuOpen(false)} className="block px-3 py-2 rounded-md text-base font-medium text-neutral-700 hover:bg-neutral-50">{t.common.settings}</Link>
                    </>
                  )}
                  <button onClick={handleLogout} className="w-full text-left block px-3 py-2 rounded-md text-base font-medium text-red-600 hover:bg-red-50">Logout</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </nav>
      )}

      {/* ✅ Suspense wraps all routes — shows spinner while lazy page loads */}
      <main className={cn(user && userData?.role !== 'trader' ? "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8" : "min-h-screen")}>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={!user ? <LandingPage /> : (userData ? (userData.role === 'unregistered' ? <Navigate to="/register" /> : (userData.onboardingComplete === false ? <Navigate to="/onboarding" /> : <Navigate to={`/${userData.role}`} />)) : <div className="flex items-center justify-center min-h-screen"><Loader2 className="animate-spin text-orange-600" /></div>)} />
            <Route path="/login" element={!user ? <LoginPage /> : (userData ? (userData.role === 'unregistered' ? <Navigate to="/register" /> : (userData.onboardingComplete === false ? <Navigate to="/onboarding" /> : <Navigate to={`/${userData.role}`} />)) : <Navigate to="/" />)} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/register" element={!user ? <RegisterPage /> : (userData ? (userData.role === 'unregistered' ? <RegisterPage /> : (userData.onboardingComplete === false ? <Navigate to="/onboarding" /> : <Navigate to={`/${userData.role}`} />)) : <Navigate to="/" />)} />
            <Route path="/onboarding" element={user ? <OnboardingPage /> : <Navigate to="/login" />} />
            <Route path="/features" element={user ? <FeatureStore /> : <Navigate to="/login" />} />
            <Route path="/customer/*" element={user && (userData?.role === 'customer' || userData?.role === 'trader') ? (userData?.onboardingComplete === false ? <Navigate to="/onboarding" /> : <CustomerDashboard />) : (userData?.role === 'unregistered' ? <Navigate to="/register" /> : <Navigate to="/login" />)} />
            <Route path="/trader/*" element={user && userData?.role === 'trader' ? (userData?.onboardingComplete === false ? <Navigate to="/onboarding" /> : <TraderDashboard />) : (userData?.role === 'unregistered' ? <Navigate to="/register" /> : <Navigate to="/login" />)} />
            <Route path="/admin-portal" element={<AdminPortal />} />
            <Route path="/team-member/:memberId" element={<TeamMemberDashboard />} />
            <Route path="/manager/*" element={user && userData?.role === 'manager' ? <ManagerDashboard /> : (userData?.role === 'unregistered' ? <Navigate to="/register" /> : <Navigate to="/login" />)} />
            <Route path="/settings" element={user ? <SettingsPage /> : <Navigate to="/login" />} />
            <Route path="/notifications" element={user ? <NotificationsPage /> : <Navigate to="/login" />} />
            <Route path="/profile" element={user ? <ProfilePage /> : <Navigate to="/login" />} />
            <Route path="/logout" element={<Logout />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}

function NavLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link to={to} className="flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold transition-all text-sm text-neutral-500 hover:text-orange-600 hover:bg-white hover:shadow-sm">
      {icon} {label}
    </Link>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <ThemeProvider>
          <Router>
            <AppContent />
          </Router>
        </ThemeProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}