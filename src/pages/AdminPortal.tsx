import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Lock, 
  ArrowRight, 
  Users, 
  Store, 
  Activity, 
  Settings, 
  Database, 
  AlertTriangle,
  ChevronRight,
  Search,
  Filter,
  MoreVertical,
  CheckCircle2,
  XCircle,
  BarChart3,
  Globe,
  Zap,
  Layers,
  LifeBuoy,
  Send,
  Trash2,
  Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db, auth } from '../firebase';
import { collection, query, getDocs, where, limit, orderBy, onSnapshot, doc, updateDoc, getDoc } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrorHandler';
import { cn, formatCurrency } from '../lib/utils';
import Logo from '../components/Logo';

export default function AdminPortal() {
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authStep, setAuthStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'traders' | 'payments' | 'system' | 'subscriptions' | 'support'>('overview');

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (user) {
        try {
          let foundAdmin = false;

          const adminDocRef = doc(db, 'admin_users', user.uid);
          const adminDocSnapshot = await getDoc(adminDocRef);

          if (adminDocSnapshot.exists()) {
            foundAdmin = true;
          } else {
            // Fallback to users collection if admin role is stored there
            const userDocRef = doc(db, 'users', user.uid);
            const userDocSnapshot = await getDoc(userDocRef);
            const userData = userDocSnapshot.data();
            if (userData?.role === 'admin' || userData?.admin === true) {
              foundAdmin = true;
            }
          }

          if (foundAdmin) {
            setIsAdmin(true);
            const session = localStorage.getItem('admin_session');
            if (session === 'active') {
              setIsAuthorized(true);
            }
          }
        } catch (error) {
          console.error('Error checking admin status:', error);
        }
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const getAuthHeaders = async () => {
    const token = await auth.currentUser?.getIdToken();
    return {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSendingOtp(true);
    setError('');
    try {
      const res = await fetch('/api/admin/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      let data;
      if (!res.ok) {
        throw new Error(`Server error: ${res.status} ${res.statusText}`);
      }
      try {
        data = await res.json();
      } catch (e) {
        throw new Error('Server returned an invalid response. Please check if the backend is running.');
      }

      if (data.success) {
        setAuthStep('otp');
      } else {
        setError(data.error || 'Failed to send OTP');
      }
    } catch (err: any) {
      setError(err.message || 'Connection error');
      console.error("OTP request error:", err);
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSendingOtp(true);
    setError('');
    try {
      const res = await fetch('/api/admin/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp })
      });
      
      let data;
      try {
        data = await res.json();
      } catch (e) {
        throw new Error('Invalid server response during verification.');
      }

      if (data.success) {
        setIsAuthorized(true);
        localStorage.setItem('admin_session', 'active');
        console.log('Admin OTP verified successfully');
      } else {
        setError(data.error || 'Invalid OTP');
      }
    } catch (err: any) {
      setError(err.message || 'Verification failed');
    } finally {
      setIsSendingOtp(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Loader2 className="text-orange-500 animate-spin" size={40} />
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 selection:bg-orange-500/30">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full bg-slate-900 p-10 rounded-[3rem] border border-slate-800 shadow-2xl"
        >
          <div className="text-center mb-10">
            <div className="w-20 h-20 bg-orange-500/10 text-orange-500 rounded-3xl flex items-center justify-center mx-auto mb-8 border border-orange-500/20">
              <ShieldCheck size={40} />
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight mb-2">Admin Portal</h1>
            <p className="text-slate-400 font-medium">Restricted System Access</p>
          </div>

          <form onSubmit={authStep === 'email' ? handleRequestOtp : handleVerifyOtp} className="space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">
                {authStep === 'email' ? 'Admin Email' : 'One-Time Password'}
              </label>
              <div className="relative">
                {authStep === 'email' ? (
                  <Globe className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-600" size={20} />
                ) : (
                  <Lock className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-600" size={20} />
                )}
                <input 
                  type={authStep === 'email' ? 'email' : 'text'}
                  value={authStep === 'email' ? email : otp}
                  onChange={(e) => authStep === 'email' ? setEmail(e.target.value) : setOtp(e.target.value)}
                  placeholder={authStep === 'email' ? "admin@esoko.com" : "000000"}
                  maxLength={authStep === 'otp' ? 6 : undefined}
                  className="w-full pl-14 pr-5 py-5 bg-slate-800 border border-slate-700 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-white placeholder:text-slate-700"
                  required
                />
              </div>
            </div>

            {error && (
              <p className="text-red-400 text-xs font-bold text-center animate-pulse">{error}</p>
            )}

            <button 
              type="submit"
              disabled={isSendingOtp}
              className="w-full py-5 bg-orange-600 text-white rounded-2xl font-black text-lg hover:bg-orange-700 transition-all shadow-lg shadow-orange-900/20 flex items-center justify-center gap-2 group disabled:opacity-50"
            >
              {isSendingOtp ? (
                <Loader2 className="animate-spin" size={20} />
              ) : (
                <>
                  {authStep === 'email' ? 'Request Access Code' : 'Verify & Access'} 
                  <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>

            {authStep === 'otp' && (
              <button 
                type="button"
                onClick={() => setAuthStep('email')}
                className="w-full text-center text-xs font-bold text-slate-500 hover:text-slate-300 transition-colors"
              >
                Change Email
              </button>
            )}
          </form>

          <p className="mt-10 text-center text-slate-600 text-[10px] font-black uppercase tracking-widest">
            Authorized Personnel Only
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex flex-col md:flex-row font-sans">
      {/* Sidebar */}
      <aside className="w-full md:w-72 bg-slate-900 border-r border-slate-800 p-8 flex flex-col">
        <div className="flex items-center gap-3 mb-12">
          <div className="w-10 h-10 bg-orange-600 rounded-xl flex items-center justify-center text-white font-black text-xl">E</div>
          <div>
            <h2 className="text-xl font-black text-white leading-none">ESOKO</h2>
            <p className="text-[9px] font-black text-orange-500 uppercase tracking-widest mt-1">Control Panel</p>
          </div>
        </div>

        <nav className="flex-1 space-y-2">
          <AdminNavItem active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} icon={<Activity size={20} />} label="Overview" />
          <AdminNavItem active={activeTab === 'users'} onClick={() => setActiveTab('users')} icon={<Users size={20} />} label="User Management" />
          <AdminNavItem active={activeTab === 'traders'} onClick={() => setActiveTab('traders')} icon={<Store size={20} />} label="Trader Oversight" />
          <AdminNavItem active={activeTab === 'subscriptions'} onClick={() => setActiveTab('subscriptions')} icon={<Zap size={20} />} label="Subscriptions" />
          <AdminNavItem active={activeTab === 'support'} onClick={() => setActiveTab('support')} icon={<LifeBuoy size={20} />} label="Support Center" />
          <AdminNavItem active={activeTab === 'payments'} onClick={() => setActiveTab('payments')} icon={<BarChart3 size={20} />} label="Payment Logs" />
          <AdminNavItem active={activeTab === 'system'} onClick={() => setActiveTab('system')} icon={<Database size={20} />} label="System Logs" />
        </nav>

        <div className="mt-auto pt-8 border-t border-slate-800">
          <button 
            onClick={() => {
              localStorage.removeItem('admin_session');
              setIsAuthorized(false);
            }}
            className="w-full flex items-center gap-3 p-4 text-slate-500 hover:text-white hover:bg-slate-800 rounded-2xl transition-all font-bold text-sm"
          >
            <Zap size={20} /> Terminate Session
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-8 md:p-12 overflow-y-auto">
        <div className="max-w-7xl mx-auto space-y-10">
          <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div>
              <h1 className="text-4xl font-black text-white tracking-tight mb-2">
                {activeTab === 'overview' && "System Overview"}
                {activeTab === 'users' && "User Management"}
                {activeTab === 'traders' && "Trader Oversight"}
                {activeTab === 'support' && "Support Center"}
                {activeTab === 'payments' && "Payment Logs"}
                {activeTab === 'system' && "System Health"}
              </h1>
              <p className="text-slate-500 font-medium">Real-time administrative control & monitoring</p>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="bg-slate-900 px-6 py-3 rounded-2xl border border-slate-800 flex items-center gap-3">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Network Secure</span>
              </div>
              <button className="p-3 bg-slate-900 text-slate-400 hover:text-white rounded-xl border border-slate-800 transition-all">
                <Settings size={20} />
              </button>
            </div>
          </header>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {activeTab === 'overview' && <AdminOverview />}
              {activeTab === 'users' && <AdminUsers getAuthHeaders={getAuthHeaders} />}
              {activeTab === 'traders' && <AdminTraders getAuthHeaders={getAuthHeaders} />}
              {activeTab === 'support' && <AdminSupport getAuthHeaders={getAuthHeaders} />}
              {activeTab === 'subscriptions' && <AdminSubscriptions getAuthHeaders={getAuthHeaders} />}
              {activeTab === 'payments' && <AdminPayments getAuthHeaders={getAuthHeaders} />}
              {activeTab === 'system' && <AdminSystem />}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

function AdminNavItem({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-4 p-4 rounded-2xl font-bold text-sm transition-all",
        active 
          ? "bg-orange-600 text-white shadow-lg shadow-orange-900/20" 
          : "text-slate-500 hover:text-slate-200 hover:bg-slate-800"
      )}
    >
      {icon} {label}
    </button>
  );
}

function AdminOverview() {
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalTraders: 0,
    totalVolume: 0,
    pendingVerifications: 0,
    totalProducts: 0,
    totalTransactions: 0,
    premiumUsers: 0
  });
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [regions, setRegions] = useState<any[]>([]);

  useEffect(() => {
    const fetchStats = async () => {
      const usersSnap = await getDocs(collection(db, 'users'));
      const tradersSnap = await getDocs(query(collection(db, 'users'), where('role', '==', 'trader')));
      const pendingSnap = await getDocs(query(collection(db, 'users'), where('status', '==', 'pending')));
      const productsSnap = await getDocs(collection(db, 'products'));
      const transactionsSnap = await getDocs(collection(db, 'transactions'));
      const premiumSnap = await getDocs(query(collection(db, 'users'), where('tier', '==', 'premium')));
      
      // Calculate total volume from transactions
      let volume = 0;
      const activities: any[] = [];
      
      transactionsSnap.forEach(doc => {
        const data = doc.data();
        volume += data.amount || 0;
        activities.push({
          id: doc.id,
          type: 'Transaction',
          title: `Transaction of RWF ${formatCurrency(data.amount || 0)}`,
          time: data.timestamp?.toDate() || new Date(),
          icon: <Zap size={18} />
        });
      });

      const regionCounts: Record<string, number> = {
        'Kigali City': 0,
        'Northern Province': 0,
        'Southern Province': 0,
        'Eastern Province': 0,
        'Western Province': 0
      };

      usersSnap.forEach(doc => {
        const data = doc.data();
        if (data.createdAt) {
          activities.push({
            id: doc.id,
            type: 'User',
            title: `New ${data.role || 'user'} registered: ${data.name || 'Anonymous'}`,
            time: data.createdAt && typeof data.createdAt.toDate === 'function' ? data.createdAt.toDate() : data.createdAt instanceof Date ? data.createdAt : new Date(),
            icon: <Users size={18} />
          });
        }

        // Guess region from address
        const addr = (data.businessAddress || data.location || '').toLowerCase();
        if (addr.includes('kigali')) regionCounts['Kigali City']++;
        else if (addr.includes('musanze') || addr.includes('north')) regionCounts['Northern Province']++;
        else if (addr.includes('huye') || addr.includes('south')) regionCounts['Southern Province']++;
        else if (addr.includes('kayonza') || addr.includes('east')) regionCounts['Eastern Province']++;
        else if (addr.includes('rubavu') || addr.includes('west')) regionCounts['Western Province']++;
        else regionCounts['Kigali City']++; // Default
      });

      // Sort activities by time
      activities.sort((a, b) => b.time.getTime() - a.time.getTime());

      const totalUsers = usersSnap.size || 1;
      const regionStats = Object.entries(regionCounts).map(([label, count]) => ({
        label,
        percentage: Math.round((count / totalUsers) * 100),
        color: label === 'Kigali City' ? 'bg-orange-500' : 
               label === 'Northern Province' ? 'bg-blue-500' :
               label === 'Southern Province' ? 'bg-green-500' :
               label === 'Eastern Province' ? 'bg-purple-500' : 'bg-yellow-500'
      }));

      setStats({
        totalUsers: usersSnap.size,
        totalTraders: tradersSnap.size,
        totalVolume: volume,
        pendingVerifications: pendingSnap.size,
        totalProducts: productsSnap.size,
        totalTransactions: transactionsSnap.size,
        premiumUsers: premiumSnap.size
      });
      setRecentActivity(activities.slice(0, 5));
      setRegions(regionStats);
    };
    fetchStats();
  }, []);

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <OverviewCard label="Total Users" value={stats.totalUsers.toString()} icon={Users} color="text-blue-500 bg-blue-500/10" />
        <OverviewCard label="Active Traders" value={stats.totalTraders.toString()} icon={Store} color="text-orange-500 bg-orange-500/10" />
        <OverviewCard label="Premium Users" value={stats.premiumUsers.toString()} icon={Zap} color="text-yellow-500 bg-yellow-500/10" />
        <OverviewCard label="Total Volume" value={`RWF ${formatCurrency(stats.totalVolume)}`} icon={BarChart3} color="text-green-500 bg-green-500/10" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-slate-900 p-8 rounded-[2.5rem] border border-slate-800">
          <h3 className="text-xl font-black text-white mb-6 flex items-center gap-3">
            <Activity size={24} className="text-orange-500" /> System Activity
          </h3>
          <div className="space-y-6">
            {recentActivity.map((activity) => (
              <div key={activity.id} className="flex items-center justify-between p-4 bg-slate-950 rounded-2xl border border-slate-800/50">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-slate-800 rounded-xl flex items-center justify-center text-slate-400">
                    {activity.icon}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">{activity.title}</p>
                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                      {activity.time.toLocaleString()}
                    </p>
                  </div>
                </div>
                <ChevronRight size={16} className="text-slate-700" />
              </div>
            ))}
            {recentActivity.length === 0 && (
              <p className="text-center text-slate-500 py-10 font-bold">No recent activity detected.</p>
            )}
          </div>
        </div>

        <div className="bg-slate-900 p-8 rounded-[2.5rem] border border-slate-800">
          <h3 className="text-xl font-black text-white mb-6 flex items-center gap-3">
            <Globe size={24} className="text-blue-500" /> Regional Distribution
          </h3>
          <div className="space-y-6">
            {regions.map((region) => (
              <RegionBar key={region.label} label={region.label} percentage={region.percentage} color={region.color} />
            ))}
            {regions.length === 0 && (
              <p className="text-center text-slate-500 py-10 font-bold">Calculating distribution...</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function OverviewCard({ label, value, icon: Icon, color }: any) {
  return (
    <div className="bg-slate-900 p-8 rounded-[2.5rem] border border-slate-800 shadow-xl shadow-black/20">
      <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center mb-6", color)}>
        <Icon size={24} />
      </div>
      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">{label}</p>
      <p className="text-3xl font-black text-white tracking-tight">{value}</p>
    </div>
  );
}

function RegionBar({ label, percentage, color }: any) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between text-xs font-bold">
        <span className="text-slate-400">{label}</span>
        <span className="text-white">{percentage}%</span>
      </div>
      <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
        <motion.div 
          initial={{ width: 0 }}
          animate={{ width: `${percentage}%` }}
          className={cn("h-full", color)}
        />
      </div>
    </div>
  );
}

function AdminUsers({ getAuthHeaders }: { getAuthHeaders: () => Promise<any> }) {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [processing, setProcessing] = useState<string | null>(null);
  const [notifyUser, setNotifyUser] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  if (error) throw error;

  useEffect(() => {
    setLoading(true);
    try {
      const q = query(collection(db, 'users'), limit(50));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        try {
          const usersList = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
              id: doc.id,
              name: data?.name || 'Unknown',
              email: data?.email || 'N/A',
              phone: data?.phone || 'N/A',
              role: data?.role || 'customer',
              status: data?.status || 'active',
              tier: data?.tier || 'free',
              createdAt: data?.createdAt || null,
              ...data
            };
          });
          setUsers(usersList);
          setLoading(false);
        } catch (err) {
          console.error('Error processing user data:', err);
          setLoading(false);
        }
      }, (err) => {
        console.error('Firestore error in AdminUsers:', err);
        try {
          handleFirestoreError(err, OperationType.LIST, 'users');
        } catch (e) {
          setError(e as Error);
        }
        setLoading(false);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error('Error setting up AdminUsers listener:', err);
      setError(err as Error);
      setLoading(false);
    }
  }, []);

  const handleUpdateUser = async (userId: string, updates: any, subject?: string, body?: string) => {
    setProcessing(userId);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/update-user', {
        method: 'POST',
        headers,
        body: JSON.stringify({ 
          userId, 
          updates, 
          notify: notifyUser,
          emailSubject: subject,
          emailBody: body
        })
      });
      const data = await res.json();
      if (data.success) {
        // Success
      } else throw new Error(data.error);
    } catch (err: any) {
      alert("Action failed: " + err.message);
    } finally {
      setProcessing(null);
    }
  };

  const handleSetAdmin = async (userId: string) => {
    setProcessing(userId);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/set-admin', {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId })
      });
      const data = await res.json();
      if (data.success) alert("User promoted to Admin successfully!");
      else throw new Error(data.error);
    } catch (err: any) {
      alert("Failed to set admin: " + err.message);
    } finally {
      setProcessing(null);
    }
  };

  const filteredUsers = (Array.isArray(users) ? users : []).filter(u => {
    if (!u) return false;
    try {
      const term = (searchTerm ?? '').toLowerCase();
      return (
        (u.name ?? '').toLowerCase().includes(term) || 
        (u.phone ?? '').includes(term) ||
        (u.email ?? '').toLowerCase().includes(term)
      );
    } catch (err) {
      console.warn('Filter error for user:', u, err);
      return false;
    }
  });

  return (
    <div className="space-y-8">
      {loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="animate-spin text-orange-500 mr-3" size={24} />
          <span className="text-slate-400 font-bold">Loading users...</span>
        </div>
      )}
      
      {!loading && filteredUsers.length === 0 && (
        <div className="bg-slate-900 p-12 rounded-[2.5rem] border border-slate-800 text-center">
          <p className="text-slate-400 font-bold">No users found</p>
        </div>
      )}

      {!loading && filteredUsers.length > 0 && (
        <>
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-600" size={20} />
              <input 
                type="text" 
                placeholder="Search users by name, phone, or email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-14 pr-5 py-4 bg-slate-900 border border-slate-800 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-white"
              />
            </div>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer group">
                <input 
                  type="checkbox" 
                  checked={notifyUser}
                  onChange={(e) => setNotifyUser(e.target.checked)}
                  className="w-5 h-5 rounded-lg bg-slate-900 border-slate-800 text-orange-600 focus:ring-orange-500 transition-all"
                />
                <span className="text-xs font-black text-slate-500 uppercase tracking-widest group-hover:text-slate-300 transition-colors">Notify Users via Email</span>
              </label>
              <button className="flex items-center gap-2 px-6 py-4 bg-slate-900 text-slate-400 hover:text-white rounded-2xl border border-slate-800 transition-all font-bold text-sm">
            <Filter size={18} /> Filter
          </button>
        </div>
      </div>

      <div className="bg-slate-900 rounded-[2.5rem] border border-slate-800 overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest">User</th>
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest">Role</th>
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest">Status</th>
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest">Joined</th>
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {filteredUsers.map((user) => (
                <tr key={user.id} className="hover:bg-slate-800/30 transition-colors group">
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-slate-800 rounded-xl flex items-center justify-center text-slate-500 font-black">
                        {user.name?.[0] || 'U'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-white">{user.name || 'Anonymous'}</p>
                          {user.tier === 'premium' && (
                            <span className="px-1.5 py-0.5 bg-orange-500/10 text-orange-500 rounded text-[8px] font-black uppercase tracking-widest border border-orange-500/20">PRO</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">{user.phone || user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <span className={cn(
                      "px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest",
                      user.role === 'trader' ? 'text-orange-500 bg-orange-500/10' :
                      user.role === 'manager' ? 'text-purple-500 bg-purple-500/10' : 
                      user.role === 'admin' ? 'text-red-500 bg-red-500/10' : 'text-blue-500 bg-blue-500/10'
                    )}>
                      {user.role}
                    </span>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full", (user.status === 'active' || !user.status) ? 'bg-green-500' : 'bg-red-500')} />
                      <span className="text-xs font-bold text-slate-300 capitalize">{user.status || 'Active'}</span>
                    </div>
                  </td>
                  <td className="px-8 py-6 text-xs font-bold text-slate-500">
                    {user.createdAt && typeof user.createdAt.toDate === 'function' ? user.createdAt.toDate().toLocaleDateString() : user.createdAt instanceof Date ? user.createdAt.toLocaleDateString() : typeof user.createdAt === 'string' ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}
                  </td>
                  <td className="px-8 py-6 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {user.role !== 'admin' && (
                        <button 
                          onClick={() => handleSetAdmin(user.id)}
                          disabled={processing === user.id}
                          className="px-3 py-1.5 bg-slate-800 text-slate-400 hover:text-white rounded-lg text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50"
                        >
                          Make Admin
                        </button>
                      )}
                      
                      {user.status === 'suspended' || user.status === 'blocked' ? (
                        <button 
                          onClick={() => handleUpdateUser(user.id, { status: 'active' }, 'Account Reactivated', 'Your ESOKO account has been reactivated by an administrator.')}
                          disabled={processing === user.id}
                          className="px-3 py-1.5 bg-green-600/10 text-green-500 hover:bg-green-600 hover:text-white rounded-lg text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50"
                        >
                          Activate
                        </button>
                      ) : (
                        <button 
                          onClick={() => handleUpdateUser(user.id, { status: 'suspended' }, 'Account Suspended', 'Your ESOKO account has been suspended by an administrator. Please contact support for more information.')}
                          disabled={processing === user.id}
                          className="px-3 py-1.5 bg-red-600/10 text-red-500 hover:bg-red-600 hover:text-white rounded-lg text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50"
                        >
                          Suspend
                        </button>
                      )}

                      <button 
                        onClick={async () => {
                          if (window.confirm(`Are you sure you want to BLOCK ${user.name}? This will prevent them from logging in.`)) {
                            setProcessing(user.id);
                            try {
                              const headers = await getAuthHeaders();
                              const res = await fetch('/api/admin/block-user', {
                                method: 'POST',
                                headers,
                                body: JSON.stringify({ userId: user.id, disabled: true })
                              });
                              if ((await res.json()).success) alert("User blocked successfully");
                            } catch (err: any) {
                              alert("Failed to block user: " + err.message);
                            } finally {
                              setProcessing(null);
                            }
                          }
                        }}
                        disabled={processing === user.id}
                        className="px-3 py-1.5 bg-slate-800 text-slate-400 hover:text-red-500 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50"
                      >
                        Block
                      </button>

                      <button 
                        onClick={async () => {
                          if (window.confirm(`CRITICAL: Are you sure you want to DELETE ${user.name}? This action is irreversible and will delete their Auth account and data.`)) {
                            setProcessing(user.id);
                            try {
                              const headers = await getAuthHeaders();
                              const res = await fetch('/api/admin/delete-user', {
                                method: 'POST',
                                headers,
                                body: JSON.stringify({ userId: user.id })
                              });
                              if ((await res.json()).success) alert("User deleted permanently");
                            } catch (err: any) {
                              alert("Failed to delete user: " + err.message);
                            } finally {
                              setProcessing(null);
                            }
                          }
                        }}
                        disabled={processing === user.id}
                        className="p-1.5 bg-red-600/10 text-red-500 hover:bg-red-600 hover:text-white rounded-lg transition-all disabled:opacity-50"
                        title="Delete User Permanently"
                      >
                        <Trash2 size={14} />
                      </button>

                      {user.tier !== 'premium' ? (
                        <button 
                          onClick={() => handleUpdateUser(user.id, { tier: 'premium' }, 'Account Upgraded to PRO', 'Congratulations! Your account has been upgraded to the PRO version. You now have access to all premium features.')}
                          disabled={processing === user.id}
                          className="px-3 py-1.5 bg-orange-600/10 text-orange-500 hover:bg-orange-600 hover:text-white rounded-lg text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50"
                        >
                          Upgrade
                        </button>
                      ) : (
                        <button 
                          onClick={() => handleUpdateUser(user.id, { tier: 'free' }, 'Subscription Changed', 'Your account subscription has been changed to the Free tier.')}
                          disabled={processing === user.id}
                          className="px-3 py-1.5 bg-slate-800 text-slate-400 hover:text-white rounded-lg text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50"
                        >
                          Downgrade
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
}

function AdminTraders({ getAuthHeaders }: { getAuthHeaders: () => Promise<any> }) {
  const [traders, setTraders] = useState<any[]>([]);
  const [error, setError] = useState<Error | null>(null);

  if (error) throw error;

  useEffect(() => {
    const q = query(collection(db, 'users'), where('role', '==', 'trader'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setTraders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'users (traders)');
      } catch (e) {
        setError(e as Error);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleApprove = async (id: string) => {
    try {
      await updateDoc(doc(db, 'users', id), { status: 'active' });
      alert("Trader approved successfully!");
    } catch (err: any) {
      alert("Failed to approve trader: " + err.message);
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-6">
        {traders.map((trader) => (
          <div key={trader.id} className="bg-slate-900 p-8 rounded-[2.5rem] border border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-8">
            <div className="flex items-center gap-6">
              <div className="w-16 h-16 bg-orange-500/10 text-orange-500 rounded-2xl flex items-center justify-center border border-orange-500/20">
                <Store size={32} />
              </div>
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <h4 className="text-xl font-black text-white">{trader.name}</h4>
                  {trader.status === 'active' && <CheckCircle2 size={18} className="text-green-500" />}
                </div>
                <div className="flex flex-wrap gap-4 text-xs font-bold text-slate-500">
                  <span className="flex items-center gap-1"><Globe size={14} /> {trader.location || 'Kigali'}</span>
                  <span className="flex items-center gap-1"><Zap size={14} /> TIN: {trader.tin || 'N/A'}</span>
                  <span className="flex items-center gap-1"><Users size={14} /> {trader.appNumber || 'N/A'}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 w-full md:w-auto">
              {trader.status === 'pending' ? (
                <>
                  <button 
                    onClick={() => handleApprove(trader.id)}
                    className="flex-1 md:flex-none px-8 py-4 bg-green-600 text-white rounded-2xl font-black text-sm hover:bg-green-700 transition-all shadow-lg shadow-green-900/20"
                  >
                    Approve Application
                  </button>
                  <button className="flex-1 md:flex-none px-8 py-4 bg-slate-800 text-slate-400 rounded-2xl font-black text-sm hover:bg-red-600 hover:text-white transition-all">
                    Reject
                  </button>
                </>
              ) : (
                <button className="w-full md:w-auto px-8 py-4 bg-slate-800 text-slate-400 rounded-2xl font-black text-sm hover:text-white transition-all">
                  View Performance
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AdminPayments({ getAuthHeaders }: { getAuthHeaders: () => Promise<any> }) {
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPayments = async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/admin/payments', { headers });
        const data = await res.json();
        if (data.success) setPayments(data.sessions);
      } catch (err) {
        console.error("Failed to fetch payments:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchPayments();
  }, []);

  return (
    <div className="space-y-8">
      <div className="bg-slate-900 rounded-[2.5rem] border border-slate-800 overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest">Customer</th>
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest">Amount</th>
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest">Status</th>
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-8 py-12 text-center text-slate-500 font-bold">Loading payment logs...</td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-8 py-12 text-center text-slate-500 font-bold">No payment records found.</td>
                </tr>
              ) : payments.map((session) => (
                <tr key={session.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="px-8 py-6">
                    <p className="font-bold text-white">{session.customer_details?.email || 'Anonymous'}</p>
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest">ID: {session.id?.slice(-8) || 'N/A'}</p>
                  </td>
                  <td className="px-8 py-6">
                    <p className="font-black text-white">{(session.amount_total / 100).toFixed(2)} {session.currency.toUpperCase()}</p>
                  </td>
                  <td className="px-8 py-6">
                    <span className={cn(
                      "px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest",
                      session.payment_status === 'paid' ? 'text-green-500 bg-green-500/10' : 'text-orange-500 bg-orange-500/10'
                    )}>
                      {session.payment_status}
                    </span>
                  </td>
                  <td className="px-8 py-6 text-xs font-bold text-slate-500">
                    {new Date(session.created * 1000).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AdminSystem() {
  const [logs, setLogs] = useState<any[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLogs = async () => {
      try {
        const q = query(collection(db, 'system_logs'), orderBy('timestamp', 'desc'), limit(50));
        const unsubscribe = onSnapshot(q, (snapshot) => {
          setLogs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
          setLoading(false);
        }, (err) => {
          console.warn('Could not load system logs (this is normal if you are not an admin):', err.message);
          setLogs([]);
          setLoading(false);
        });
        return () => unsubscribe();
      } catch (err) {
        console.warn('System logs access failed:', err);
        setLogs([]);
        setLoading(false);
      }
    };

    fetchLogs();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="text-orange-500 animate-spin" size={24} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-slate-900 p-8 rounded-[2.5rem] border border-slate-800">
          <h3 className="text-xl font-black text-white mb-4">Distribution</h3>
          <p className="text-slate-400 text-sm mb-6">Download the latest version of the ESOKO Browser Extension for distribution.</p>
          <a 
            href="/download/extension.zip" 
            download
            className="inline-flex items-center gap-2 px-8 py-4 bg-orange-600 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-orange-700 transition-all shadow-lg shadow-orange-900/20"
          >
            <Zap size={18} /> Download Extension.zip
          </a>
        </div>
        
        <div className="bg-slate-900 p-8 rounded-[2.5rem] border border-slate-800">
          <h3 className="text-xl font-black text-white mb-4">System Status</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 text-xs font-bold">API Server</span>
              <span className="text-green-500 text-[10px] font-black uppercase tracking-widest">Online</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 text-xs font-bold">Database</span>
              <span className="text-green-500 text-[10px] font-black uppercase tracking-widest">Connected</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 text-xs font-bold">Stripe Gateway</span>
              <span className="text-green-500 text-[10px] font-black uppercase tracking-widest">Ready</span>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-slate-900 p-8 rounded-[2.5rem] border border-slate-800">
        <div className="flex justify-between items-center mb-8">
          <h3 className="text-xl font-black text-white flex items-center gap-3">
            <Terminal size={24} className="text-slate-500" /> Live System Logs
          </h3>
          <div className="flex gap-2">
            <span className="px-3 py-1 bg-green-500/10 text-green-500 rounded-lg text-[10px] font-black uppercase tracking-widest">Healthy</span>
            <span className="px-3 py-1 bg-blue-500/10 text-blue-500 rounded-lg text-[10px] font-black uppercase tracking-widest">V1.2.4</span>
          </div>
        </div>

        <div className="bg-black rounded-3xl p-6 font-mono text-xs space-y-2 overflow-auto max-h-[500px] custom-scrollbar">
          {logs.map((log) => (
            <p key={log.id} className="text-slate-500 flex gap-2">
              <span className="text-slate-600">[{log.timestamp && typeof log.timestamp.toDate === 'function' ? log.timestamp.toDate().toLocaleString() : log.timestamp instanceof Date ? log.timestamp.toLocaleString() : typeof log.timestamp === 'string' ? new Date(log.timestamp).toLocaleString() : 'N/A'}]</span>
              <span className={cn(
                "font-bold",
                log.type === 'INFO' ? 'text-green-400' :
                log.type === 'WARN' ? 'text-orange-400' :
                log.type === 'ERROR' ? 'text-red-400' :
                log.type === 'DEBUG' ? 'text-blue-400' : 'text-slate-400'
              )}>{log.type}</span>: {log.message}
            </p>
          ))}
          {logs.length === 0 && (
            <p className="text-slate-600 italic">Waiting for system events...</p>
          )}
        </div>
      </div>
    </div>
  );
}

function AdminSupport({ getAuthHeaders }: { getAuthHeaders: () => Promise<any> }) {
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [targetRole, setTargetRole] = useState<'all' | 'trader' | 'customer' | 'manager'>('all');
  const [sending, setSending] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [settings, setSettings] = useState({
    maintenanceMode: false,
    registrationOpen: true,
    p2pEnabled: true
  });

  useEffect(() => {
    const fetchProducts = async () => {
      const snap = await getDocs(collection(db, 'products'));
      setProducts(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setLoadingProducts(false);
    };
    
    const fetchSettings = async () => {
      const docSnap = await getDocs(collection(db, 'system_config'));
      const global = docSnap.docs.find(d => d.id === 'global')?.data();
      if (global) setSettings(global as any);
    };

    fetchProducts();
    fetchSettings();
  }, []);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastMsg.trim()) return;
    setSending(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/broadcast-notification', {
        method: 'POST',
        headers,
        body: JSON.stringify({ message: broadcastMsg, targetRole })
      });
      const data = await res.json();
      if (data.success) {
        alert(`Broadcast sent to ${data.count} users.`);
        setBroadcastMsg('');
      } else throw new Error(data.error);
    } catch (err: any) {
      alert("Failed to send broadcast: " + err.message);
    } finally {
      setSending(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!confirm("Are you sure you want to delete this product? This action is irreversible.")) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/delete-product', {
        method: 'POST',
        headers,
        body: JSON.stringify({ productId })
      });
      const data = await res.json();
      if (data.success) {
        setProducts(prev => prev.filter(p => p.id !== productId));
        alert("Product deleted successfully.");
      } else throw new Error(data.error);
    } catch (err: any) {
      alert("Failed to delete product: " + err.message);
    }
  };

  const handleUpdateSettings = async (newSettings: any) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/update-settings', {
        method: 'POST',
        headers,
        body: JSON.stringify({ settings: newSettings })
      });
      const data = await res.json();
      if (data.success) {
        setSettings(prev => ({ ...prev, ...newSettings }));
      } else throw new Error(data.error);
    } catch (err: any) {
      alert("Failed to update settings: " + err.message);
    }
  };

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Broadcast Section */}
        <div className="bg-slate-900 p-8 rounded-[2.5rem] border border-slate-800">
          <h3 className="text-xl font-black text-white mb-6 flex items-center gap-3">
            <Send size={24} className="text-orange-500" /> Broadcast Notification
          </h3>
          <form onSubmit={handleBroadcast} className="space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Target Audience</label>
              <select 
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value as any)}
                className="w-full px-5 py-4 bg-slate-800 border border-slate-700 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-white"
              >
                <option value="all">All Users</option>
                <option value="trader">Traders Only</option>
                <option value="customer">Customers Only</option>
                <option value="manager">Managers Only</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Message</label>
              <textarea 
                value={broadcastMsg}
                onChange={(e) => setBroadcastMsg(e.target.value)}
                placeholder="Type your system-wide message here..."
                rows={4}
                className="w-full px-5 py-4 bg-slate-800 border border-slate-700 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-white resize-none"
                required
              />
            </div>
            <button 
              type="submit"
              disabled={sending}
              className="w-full py-4 bg-orange-600 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-orange-700 transition-all shadow-lg shadow-orange-900/20 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {sending ? <Loader2 className="animate-spin" /> : <><Send size={18} /> Send Broadcast</>}
            </button>
          </form>
        </div>

        {/* Global Settings Section */}
        <div className="bg-slate-900 p-8 rounded-[2.5rem] border border-slate-800">
          <h3 className="text-xl font-black text-white mb-6 flex items-center gap-3">
            <Settings size={24} className="text-blue-500" /> Global System Settings
          </h3>
          <div className="space-y-6">
            <SettingToggle 
              label="Maintenance Mode" 
              desc="Disable all user actions except for admins." 
              active={settings.maintenanceMode} 
              onToggle={() => handleUpdateSettings({ maintenanceMode: !settings.maintenanceMode })} 
            />
            <SettingToggle 
              label="New Registrations" 
              desc="Allow or block new user signups." 
              active={settings.registrationOpen} 
              onToggle={() => handleUpdateSettings({ registrationOpen: !settings.registrationOpen })} 
            />
            <SettingToggle 
              label="P2P Transfers" 
              desc="Enable or disable wallet-to-wallet transfers." 
              active={settings.p2pEnabled} 
              onToggle={() => handleUpdateSettings({ p2pEnabled: !settings.p2pEnabled })} 
            />
          </div>
        </div>
      </div>

      {/* Product Moderation Section */}
      <div className="bg-slate-900 p-8 rounded-[2.5rem] border border-slate-800">
        <h3 className="text-xl font-black text-white mb-6 flex items-center gap-3">
          <Layers size={24} className="text-purple-500" /> Product Moderation
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest">Product</th>
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest">Trader ID</th>
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest">Price</th>
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest">Stock</th>
                <th className="px-8 py-6 text-[10px] font-black text-slate-500 uppercase tracking-widest text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {loadingProducts ? (
                <tr><td colSpan={5} className="px-8 py-12 text-center text-slate-500 font-bold">Loading products...</td></tr>
              ) : products.length === 0 ? (
                <tr><td colSpan={5} className="px-8 py-12 text-center text-slate-500 font-bold">No products found.</td></tr>
              ) : products.map((product) => (
                <tr key={product.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="px-8 py-6">
                    <p className="font-bold text-white">{product.name}</p>
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest">Code: {product.code}</p>
                  </td>
                  <td className="px-8 py-6 text-xs font-bold text-slate-500">{product.traderId}</td>
                  <td className="px-8 py-6 text-xs font-bold text-white">RWF {formatCurrency(product.price)}</td>
                  <td className="px-8 py-6 text-xs font-bold text-slate-300">{product.stock} units</td>
                  <td className="px-8 py-6 text-right">
                    <button 
                      onClick={() => handleDeleteProduct(product.id)}
                      className="p-2 bg-red-600/10 text-red-500 hover:bg-red-600 hover:text-white rounded-xl transition-all"
                    >
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SettingToggle({ label, desc, active, onToggle }: { label: string; desc: string; active: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-center justify-between p-4 bg-slate-950 rounded-2xl border border-slate-800/50">
      <div>
        <p className="text-sm font-bold text-white">{label}</p>
        <p className="text-[10px] text-slate-500 font-medium">{desc}</p>
      </div>
      <button 
        onClick={onToggle}
        className={cn(
          "w-12 h-6 rounded-full relative transition-all duration-300",
          active ? "bg-orange-600" : "bg-slate-800"
        )}
      >
        <div className={cn(
          "absolute top-1 w-4 h-4 bg-white rounded-full transition-all duration-300",
          active ? "left-7" : "left-1"
        )} />
      </button>
    </div>
  );
}

function AdminSubscriptions({ getAuthHeaders }: { getAuthHeaders: () => Promise<any> }) {
  const [users, setUsers] = useState<any[]>([]);
  const [processing, setProcessing] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);

  if (error) throw error;

  useEffect(() => {
    const q = query(collection(db, 'users'), where('tier', '==', 'premium'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setUsers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'users (premium)');
      } catch (e) {
        setError(e as Error);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleDowngrade = async (userId: string) => {
    if (!confirm("Are you sure you want to downgrade this user to Free tier?")) return;
    setProcessing(userId);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/upgrade-user', {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId, tier: 'free' })
      });
      const data = await res.json();
      if (data.success) alert("User downgraded successfully.");
      else throw new Error(data.error);
    } catch (err: any) {
      alert("Failed to downgrade: " + err.message);
    } finally {
      setProcessing(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-slate-900 p-8 rounded-[2.5rem] border border-slate-800">
        <h3 className="text-xl font-black text-white mb-6">Premium Subscribers</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {users.map((user) => (
            <div key={user.id} className="bg-slate-950 p-6 rounded-3xl border border-slate-800 flex justify-between items-center">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-orange-500/10 text-orange-500 rounded-2xl flex items-center justify-center">
                  <Zap size={24} />
                </div>
                <div>
                  <p className="font-bold text-white">{user.name}</p>
                  <p className="text-xs text-slate-500">{user.email || user.phone}</p>
                  <p className="text-[10px] font-black text-orange-500 uppercase tracking-widest mt-1">Premium Tier</p>
                </div>
              </div>
              <button 
                onClick={() => handleDowngrade(user.id)}
                disabled={processing === user.id}
                className="px-4 py-2 bg-slate-800 text-slate-400 hover:text-red-500 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all"
              >
                Downgrade
              </button>
            </div>
          ))}
          {users.length === 0 && (
            <div className="col-span-full py-12 text-center text-slate-500 font-bold">
              No premium subscribers found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Terminal({ size, className }: any) {
  return (
    <svg 
      width={size} 
      height={size} 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth="2" 
      strokeLinecap="round" 
      strokeLinejoin="round" 
      className={className}
    >
      <polyline points="4 17 10 11 4 5" />
      <line x1="12" y1="19" x2="20" y2="19" />
    </svg>
  );
}
