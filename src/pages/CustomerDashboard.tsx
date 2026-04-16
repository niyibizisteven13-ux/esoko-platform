import { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { collection, query, where, onSnapshot, doc, orderBy, limit, getDocs, addDoc, serverTimestamp, getDoc, runTransaction } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrorHandler';
import { 
  History, 
  QrCode, 
  LayoutDashboard,
  CreditCard,
  Smartphone,
  User,
  Eye,
  EyeOff,
  Send,
  TrendingUp,
  X,
  Search,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Package,
  PlusCircle,
  Bell
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import WalletComponent from '../components/WalletComponent';
import { Marketplace } from '../components/customer/Marketplace';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { cn } from '../lib/utils';
import { generateReceipt } from '../lib/pdfGenerator';
import { Download } from 'lucide-react';

// Sub-components
import PurchaseHistory from '../components/customer/PurchaseHistory';
import QRScanner from '../components/customer/QRScanner';
import PayCodeForm from '../components/customer/PayCodeForm';
import NotificationCenter from '../components/NotificationCenter';

import Logo from '../components/Logo';
import ThemeToggle from '../components/ThemeToggle';

type Tab = 'overview' | 'purchases' | 'wallet' | 'marketplace';

export default function CustomerDashboard() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [userData, setUserData] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  if (error) throw error;

  const [showBalance, setShowBalance] = useState(true);
  const [showScanner, setShowScanner] = useState(false);
  const [showPayCode, setShowPayCode] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  useEffect(() => {
    if (!auth.currentUser) return;
    
    const unsubUser = onSnapshot(doc(db, 'users', auth.currentUser.uid), (doc) => {
      setUserData(doc.data());
    }, (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `users/${auth.currentUser!.uid}`);
      } catch (e) {
        setError(e as Error);
      }
    });

    const q = query(
      collection(db, 'transactions'),
      where('userId', '==', auth.currentUser.uid),
      limit(10)
    );
    
    const unsubTx = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setTransactions(data.sort((a: any, b: any) => {
        const timeA = a.timestamp?.toDate ? a.timestamp.toDate().getTime() : 0;
        const timeB = b.timestamp?.toDate ? b.timestamp.toDate().getTime() : 0;
        return timeB - timeA;
      }));
      setLoading(false);
    }, (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'transactions');
      } catch (e) {
        setError(e as Error);
      }
    });

    const qNotifs = query(
      collection(db, 'notifications'),
      where('userId', '==', auth.currentUser.uid),
      where('read', '==', false)
    );
    const unsubNotifs = onSnapshot(qNotifs, (snapshot) => {
      setNotifications(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => {
      console.error("Customer notifications error:", err);
    });

    return () => {
      unsubUser();
      unsubTx();
      unsubNotifs();
    };
  }, []);

  if (loading) return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
      <div className="w-12 h-12 border-4 border-orange-100 border-t-orange-600 rounded-full animate-spin"></div>
      <p className="text-neutral-400 font-medium animate-pulse">{t.common.loadingWallet}</p>
    </div>
  );

  const preference = userData?.dashboardPreference || 'full';

  return (
    <div className="max-w-md mx-auto space-y-6 pb-24 selection:bg-orange-100 selection:text-orange-900 dark:selection:bg-orange-900/30">
      {/* Header with Logo */}
      <div className="flex items-center justify-between px-2 pt-4">
        <Logo className="scale-90 origin-left" />
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <div className="relative">
            <button 
              onClick={() => setShowNotifications(!showNotifications)}
              className="p-2.5 text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-xl relative transition-all"
            >
              <Bell size={20} />
              {notifications.length > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 bg-orange-600 rounded-full border-2 border-white dark:border-neutral-900"></span>
              )}
            </button>
            <AnimatePresence>
              {showNotifications && (
                <NotificationCenter 
                  notifications={notifications} 
                  onClose={() => setShowNotifications(false)} 
                />
              )}
            </AnimatePresence>
          </div>
          <div className="w-10 h-10 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-600 dark:text-neutral-400">
            <User size={20} />
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showScanner && (
          <QRScanner 
            onClose={() => setShowScanner(false)} 
            tier={userData?.tier || 'free'}
            onSuccess={() => {
              setActiveTab('overview');
            }}
          />
        )}
        {showPayCode && (
          <PayCodeForm 
            onClose={() => setShowPayCode(false)} 
            userBalance={userData?.walletBalance || 0}
            tier={userData?.tier || 'free'}
            onSuccess={() => {
              setActiveTab('overview');
            }}
          />
        )}
      </AnimatePresence>

      {/* Wallet Card */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className={cn(
          "wallet-card",
          preference === 'simple' && "bg-slate-900 border-none shadow-none"
        )}
      >
        <div className="flex justify-between items-start mb-8">
          <div>
            <p className="text-orange-100 text-[10px] font-black uppercase tracking-[0.2em] mb-1">{t.common.totalBalance}</p>
            <div className="flex items-center gap-3">
              <h2 className="text-4xl font-black">
                {showBalance ? `${(userData?.walletBalance || 0).toLocaleString()} RWF` : '••••••'}
              </h2>
              <button 
                onClick={() => setShowBalance(!showBalance)}
                className="p-2 hover:bg-white/10 rounded-full transition-colors"
              >
                {showBalance ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>
          <div className="bg-white/20 p-3 rounded-2xl backdrop-blur-md">
            <CreditCard size={24} />
          </div>
        </div>
        
        <div className="flex justify-between items-end">
          <div>
            <p className="text-orange-100 text-[10px] font-black uppercase tracking-[0.2em] mb-1">{t.common.appNumber}</p>
            <p className="font-mono font-bold tracking-wider text-sm">{userData?.appNumber || '--- ---'}</p>
          </div>
          <div className="text-right">
            <p className="text-orange-100 text-[10px] font-black uppercase tracking-[0.2em] mb-1">{t.common.loyalty}</p>
            <p className="font-bold text-lg">{userData?.loyaltyPoints || 0} <span className="text-[10px] uppercase">{t.common.pts}</span></p>
          </div>
        </div>
      </motion.div>

      {/* The Big Three Actions */}
      <div className="grid grid-cols-3 gap-4 px-2">
        <QuickAction 
          icon={<QrCode size={24} />} 
          label={t.common.scan} 
          onClick={() => setShowScanner(true)} 
          color="bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
        />
        <QuickAction 
          icon={<Send size={24} />} 
          label={t.common.send} 
          onClick={() => setActiveTab('wallet')} 
          color="bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400"
        />
        <QuickAction 
          icon={<Smartphone size={24} />} 
          label={t.common.payCode} 
          onClick={() => setShowPayCode(true)} 
          color="bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400"
        />
      </div>

      {/* Tabs */}
      {preference !== 'simple' && (
        <div className="flex p-1 bg-neutral-100 dark:bg-neutral-900 rounded-2xl mx-2">
          <TabButton active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} label={t.common.activity} />
          <TabButton active={activeTab === 'marketplace'} onClick={() => setActiveTab('marketplace')} label={t.common.marketplace} />
          <TabButton active={activeTab === 'wallet'} onClick={() => setActiveTab('wallet')} label={t.common.wallet} />
          <TabButton active={activeTab === 'purchases'} onClick={() => setActiveTab('purchases')} label={t.common.history} />
        </div>
      )}

      {/* Content */}
      <div className="px-2">
        <AnimatePresence mode="wait">
          {(activeTab === 'overview' || preference === 'simple') && (
            <motion.div 
              key="overview"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="space-y-6"
            >
              {/* Social Preference: Focus on Rewards */}
              {preference === 'social' && (
                <div className="card p-6 bg-gradient-to-br from-purple-600 to-indigo-700 text-white border-none relative overflow-hidden">
                  <div className="relative z-10">
                    <h4 className="text-xl font-black mb-2">Refer & Earn</h4>
                    <p className="text-white/60 text-xs mb-4">Invite friends and get 500 RWF for each successful signup.</p>
                    <button className="w-full py-3 bg-white text-indigo-600 rounded-xl font-bold text-sm shadow-lg">Invite Friends</button>
                  </div>
                  <div className="absolute -right-10 -bottom-10 w-32 h-32 bg-white/10 rounded-full blur-2xl"></div>
                </div>
              )}

              {/* Savings Goal Bento */}
              {userData?.features?.includes('analytics_pro') && (
                <div className="card p-6 bg-slate-900 dark:bg-neutral-950 text-white border-none relative overflow-hidden">
                  <div className="relative z-10">
                    <div className="flex justify-between items-center mb-4">
                      <p className="micro-label text-white/40">{t.common.savingsGoal}</p>
                      <span className="text-[10px] font-black text-orange-400">75% {t.common.achieved}</span>
                    </div>
                    <h4 className="text-xl font-black mb-4">{t.common.newBusinessFund}</h4>
                    <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: '75%' }}
                        transition={{ duration: 1, delay: 0.5 }}
                        className="h-full bg-orange-500"
                      />
                    </div>
                    <div className="flex justify-between mt-2">
                      <p className="text-[10px] font-bold text-white/60">RWF 750,000</p>
                      <p className="text-[10px] font-bold text-white/60">{t.common.target}: 1M</p>
                    </div>
                  </div>
                  <div className="absolute -right-10 -bottom-10 w-32 h-32 bg-orange-600/20 rounded-full blur-2xl"></div>
                </div>
              )}

              <button 
                onClick={() => navigate('/features')}
                className="w-full p-4 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-2xl flex items-center justify-between group hover:border-orange-500 transition-all"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-orange-50 dark:bg-orange-900/20 text-orange-600 rounded-xl flex items-center justify-center">
                    <PlusCircle size={20} />
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-bold text-slate-900 dark:text-neutral-100">Add Features</p>
                    <p className="text-[10px] text-neutral-400">Customize your dashboard</p>
                  </div>
                </div>
                <TrendingUp size={16} className="text-neutral-300 group-hover:text-orange-500 transition-colors" />
              </button>

              {/* Quick Pay Section */}
              <div className="space-y-3">
                <p className="micro-label px-1">{t.common.quickPay}</p>
                <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
                  {[
                    { name: "MTN", icon: "M" },
                    { name: "Airtel", icon: "A" },
                    { name: "RRA", icon: "R" },
                    { name: "Irembo", icon: "I" },
                    { name: "WASAC", icon: "W" }
                  ].map((item, i) => (
                    <button key={i} className="flex flex-col items-center gap-2 shrink-0">
                      <div className="w-12 h-12 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 shadow-sm flex items-center justify-center font-black text-slate-900 dark:text-neutral-100 hover:border-orange-500 transition-all active:scale-90">
                        {item.icon}
                      </div>
                      <span className="text-[9px] font-bold text-slate-500 dark:text-neutral-500">{item.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-between items-center px-1">
                <h3 className="micro-label">{t.common.recentTransactions}</h3>
                <button onClick={() => setActiveTab('purchases')} className="text-orange-600 text-[10px] font-black uppercase tracking-widest hover:underline">{t.common.viewAll}</button>
              </div>
              
              <div className="space-y-2">
                {transactions.length > 0 ? transactions.map((tx) => (
                  <TransactionItem key={tx.id} tx={tx} />
                )) : (
                  <div className="card text-center py-12">
                    <History className="mx-auto text-neutral-200 dark:text-neutral-800 mb-4" size={48} />
                    <p className="text-neutral-400 dark:text-neutral-600 font-medium">{t.wallet.noTransactions}</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'marketplace' && (
            <motion.div 
              key="marketplace"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="pb-24"
            >
              <Marketplace />
            </motion.div>
          )}

          {activeTab === 'marketplace' && (
            <motion.div 
              key="marketplace"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="pb-24"
            >
              <Marketplace />
            </motion.div>
          )}

          {activeTab === 'wallet' && (
            <motion.div 
              key="wallet"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
            >
            <WalletComponent 
              balance={userData?.walletBalance || 0} 
              userId={auth.currentUser?.uid || ''} 
              transactions={transactions} 
              tier={userData?.tier || 'free'}
              loyaltyPoints={userData?.loyaltyPoints || 0}
            />
            </motion.div>
          )}

          {activeTab === 'purchases' && (
            <motion.div 
              key="purchases"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
            >
              <PurchaseHistory />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function QuickAction({ icon, label, onClick, color }: { icon: React.ReactNode; label: string; onClick: () => void; color: string }) {
  return (
    <button 
      onClick={onClick}
      className="flex flex-col items-center gap-2 group"
    >
      <div className={cn("w-full aspect-square rounded-[1.5rem] flex items-center justify-center transition-all group-active:scale-90 shadow-sm", color)}>
        {icon}
      </div>
      <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{label}</span>
    </button>
  );
}

function TabButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all",
        active ? "bg-white dark:bg-neutral-800 text-orange-600 shadow-sm" : "text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
      )}
    >
      {label}
    </button>
  );
}

function TransactionItem({ tx }: { tx: any }) {
  const { t } = useLanguage();
  const isDeposit = tx.type === 'deposit';
  return (
    <div className="card p-4 flex items-center justify-between hover:scale-[1.02] active:scale-[0.98] cursor-pointer">
      <div className="flex items-center gap-4">
        <div className={cn(
          "w-10 h-10 rounded-xl flex items-center justify-center",
          isDeposit ? "bg-green-50 dark:bg-green-900/20 text-green-600" : "bg-red-50 dark:bg-red-900/20 text-red-600"
        )}>
          {isDeposit ? <TrendingUp size={20} /> : <History size={20} />}
        </div>
        <div>
          <p className="font-bold text-slate-900 dark:text-neutral-100 text-sm capitalize">
            {tx.productName || tx.traderName || tx.customerName || tx.method || tx.type}
          </p>
          <p className="text-[10px] text-neutral-400 dark:text-neutral-500 font-medium">
            {tx.timestamp?.toDate ? format(tx.timestamp.toDate(), 'MMM dd, HH:mm') : 'Just now'}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <p className={cn("font-black text-sm", isDeposit ? "text-green-600" : "text-slate-900 dark:text-neutral-100")}>
          {isDeposit ? '+' : '-'}{tx.amount.toLocaleString()} RWF
        </p>
        <button 
          onClick={(e) => {
            e.stopPropagation();
            generateReceipt({
              transactionId: tx.id,
              date: tx.timestamp?.toDate ? format(tx.timestamp.toDate(), 'PPP p') : 'Just now',
              amount: tx.amount,
              type: tx.type,
              method: tx.method || 'wallet',
              status: tx.status || 'completed',
              senderName: tx.senderName,
              recipientName: tx.recipientName || tx.traderName,
              productName: tx.productName
            });
          }}
          className="p-2 text-neutral-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-900/20 rounded-xl transition-all"
          title={t.common.downloadReceipt}
        >
          <Download size={16} />
        </button>
      </div>
    </div>
  );
}

