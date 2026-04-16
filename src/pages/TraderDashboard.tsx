import React, { useState, useEffect } from 'react';
import { db, auth, serverTimestamp } from '../firebase';
import { collection, query, where, onSnapshot, doc, getDocs, orderBy, limit, updateDoc, getDoc, addDoc } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrorHandler';
import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  Wallet, 
  QrCode, 
  TrendingUp, 
  Settings,
  LogOut,
  User,
  Plus,
  Menu,
  X,
  Bell,
  Book,
  Users,
  Gift,
  ShieldCheck as VerifiedIcon,
  CheckCircle2,
  AlertCircle,
  Truck,
  PlusCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { cn, formatCurrency, toDate } from '../lib/utils';
import ThemeToggle from '../components/ThemeToggle';
import Logo from '../components/Logo';

// Sub-components
import TraderOverview from '../components/trader/TraderOverview';
import TraderProducts from '../components/trader/TraderProducts';
import TraderPurchases from '../components/trader/TraderPurchases';
import TraderAnalytics from '../components/trader/TraderAnalytics';
import TraderQRCodes from '../components/trader/TraderQRCodes';
import TraderWallet from '../components/trader/TraderWallet';
import TraderAIAgent from '../components/trader/TraderAIAgent';
import TraderProfile from '../components/trader/TraderProfile';
import TraderAccounting from '../components/trader/TraderAccounting';
import TraderTeamManagement from '../components/trader/TraderTeamManagement';
import TraderIncentives from '../components/trader/TraderIncentives';
import TraderDeliveries from '../components/trader/TraderDeliveries';
import TraderCustomers from '../components/trader/TraderCustomers';
import QRScanner from '../components/QRScanner';
import QuickSaleModal from '../components/trader/QuickSaleModal';
import NotificationCenter from '../components/NotificationCenter';

type Tab = 'overview' | 'products' | 'purchases' | 'analytics' | 'qrcodes' | 'wallet' | 'ai' | 'profile' | 'accounting' | 'team' | 'incentives' | 'deliveries' | 'customers';

export default function TraderDashboard() {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [products, setProducts] = useState<any[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [userData, setUserData] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [scannedProduct, setScannedProduct] = useState<any>(null);
  const [initialEditProductId, setInitialEditProductId] = useState<string | null>(null);
  const [upgradeStatus, setUpgradeStatus] = useState<'success' | 'cancel' | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  if (error) throw error;

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const upgrade = params.get('upgrade');
    if (upgrade === 'success') {
      setUpgradeStatus('success');
      // Remove param from URL
      navigate('/trader', { replace: true });
    } else if (upgrade === 'cancel') {
      setUpgradeStatus('cancel');
      navigate('/trader', { replace: true });
    }
  }, [location, navigate]);

  useEffect(() => {
    if (!auth.currentUser) return;
    
    const unsubUser = onSnapshot(doc(db, 'users', auth.currentUser.uid), (docSnap) => {
      const data = docSnap.data();
      setUserData(data);
      
      if (data && !data.trialEndsAt) {
        const trialEndsAt = new Date();
        trialEndsAt.setDate(trialEndsAt.getDate() + 30);
        updateDoc(doc(db, 'users', auth.currentUser!.uid), {
          trialEndsAt: trialEndsAt.toISOString()
        }).catch(err => {
          try {
            handleFirestoreError(err, OperationType.UPDATE, `users/${auth.currentUser!.uid}`);
          } catch (e) {
            setError(e as Error);
          }
        });
      }
    }, (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `users/${auth.currentUser!.uid}`);
      } catch (e) {
        setError(e as Error);
      }
    });

    const qProducts = query(collection(db, 'products'), where('traderId', '==', auth.currentUser.uid));
    const unsubProducts = onSnapshot(qProducts, (snapshot) => {
      const productsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setProducts(productsData);
      
      // Check for low stock and create notifications
      productsData.forEach(async (product: any) => {
        if ((product.stock || 0) < 10 && auth.currentUser) {
          // Check if notification already exists for this product today
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          
          const notifQuery = query(
            collection(db, 'notifications'),
            where('userId', '==', auth.currentUser.uid),
            where('type', '==', 'low_stock'),
            where('productId', '==', product.id),
            where('timestamp', '>=', today)
          );
          
          const notifSnap = await getDocs(notifQuery);
          if (notifSnap.empty) {
            await addDoc(collection(db, 'notifications'), {
              userId: auth.currentUser.uid,
              type: 'low_stock',
              productId: product.id,
              title: t.trader.lowStockAlertTitle,
              message: t.trader.lowStockAlertMessage.replace('{name}', product.name).replace('{stock}', product.stock.toString()),
              read: false,
              timestamp: serverTimestamp()
            });
          }
        }
      });
    }, (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'products');
      } catch (e) {
        setError(e as Error);
      }
    });

    const qPurchases = query(
      collection(db, 'purchases'),
      where('traderId', '==', auth.currentUser.uid),
      limit(50)
    );
    const unsubPurchases = onSnapshot(qPurchases, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setPurchases(data.sort((a: any, b: any) => toDate(b.timestamp).getTime() - toDate(a.timestamp).getTime()));
    }, (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'purchases');
      } catch (e) {
        setError(e as Error);
      }
    });

    const qTransactions = query(
      collection(db, 'transactions'),
      where('userId', '==', auth.currentUser.uid),
      limit(50)
    );
    const unsubTransactions = onSnapshot(qTransactions, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setTransactions(data.sort((a: any, b: any) => toDate(b.timestamp).getTime() - toDate(a.timestamp).getTime()));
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
      console.error("Trader notifications error:", err);
    });

    return () => {
      unsubUser();
      unsubProducts();
      unsubPurchases();
      unsubTransactions();
      unsubNotifs();
    };
  }, []);

  if (loading) return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
      <div className="w-12 h-12 border-4 border-orange-100 border-t-orange-600 rounded-full animate-spin"></div>
      <p className="text-neutral-400 font-medium animate-pulse">{t.common.loadingShop}</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 flex flex-col md:flex-row selection:bg-orange-100 selection:text-orange-900 transition-colors duration-300">
      {/* Sidebar */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-slate-900 text-white transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0",
        isSidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="h-full flex flex-col p-6">
          <div className="flex items-center justify-between mb-10">
            <Logo dark className="scale-90 origin-left" />
            <button onClick={() => setIsSidebarOpen(false)} className="md:hidden p-2 hover:bg-white/10 rounded-xl">
              <X size={20} />
            </button>
          </div>

          <nav className="flex-1 space-y-1">
            <SidebarItem active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} icon={<LayoutDashboard size={20} />} label={t.common.dashboard} />
            <SidebarItem active={activeTab === 'products'} onClick={() => setActiveTab('products')} icon={<Package size={20} />} label={t.trader.inventory} />
            <SidebarItem active={activeTab === 'purchases'} onClick={() => setActiveTab('purchases')} icon={<ShoppingCart size={20} />} label={t.common.payments} />
            
            {userData?.features?.includes('supply_chain') && (
              <SidebarItem active={activeTab === 'deliveries'} onClick={() => setActiveTab('deliveries')} icon={<Truck size={20} />} label={t.common.deliveries} />
            )}
            
            <SidebarItem active={activeTab === 'wallet'} onClick={() => setActiveTab('wallet')} icon={<Wallet size={20} />} label={t.common.wallet} />
            
            {userData?.features?.includes('analytics_pro') && (
              <SidebarItem active={activeTab === 'analytics'} onClick={() => setActiveTab('analytics')} icon={<TrendingUp size={20} />} label={t.common.analytics} />
            )}
            
            <SidebarItem active={activeTab === 'qrcodes'} onClick={() => setActiveTab('qrcodes')} icon={<QrCode size={20} />} label={t.trader.qrCode} />
            <SidebarItem active={activeTab === 'profile'} onClick={() => setActiveTab('profile')} icon={<User size={20} />} label={t.common.profile} />
            
            {userData?.features?.includes('loyalty_engine') && (
              <SidebarItem active={activeTab === 'incentives'} onClick={() => setActiveTab('incentives')} icon={<Gift size={20} />} label={t.common.incentives} />
            )}
            
            {userData?.features?.includes('tax_compliance') && (
              <SidebarItem active={activeTab === 'accounting'} onClick={() => setActiveTab('accounting')} icon={<Book size={20} />} label={t.trader.accounting} />
            )}
            
            {userData?.features?.includes('team_management') && (
              <SidebarItem active={activeTab === 'team'} onClick={() => setActiveTab('team')} icon={<Users size={20} />} label={t.trader.teamManagement} />
            )}

            <SidebarItem active={activeTab === 'customers'} onClick={() => setActiveTab('customers')} icon={<Users size={20} />} label={t.common.customers} />

            <div className="pt-4 mt-4 border-t border-white/10 space-y-1">
              <SidebarItem active={false} onClick={() => navigate('/features')} icon={<PlusCircle size={20} />} label={t.common.addFeatures} />
              <SidebarItem active={activeTab === 'ai'} onClick={() => setActiveTab('ai')} icon={<VerifiedIcon size={20} />} label={t.common.aiAssistant} />
              <SidebarItem active={activeTab === 'profile'} onClick={() => setActiveTab('profile')} icon={<Settings size={20} />} label={t.common.settings} />
            </div>
          </nav>

          <div className="mt-auto pt-6 border-t border-white/10">
            <div className="flex items-center gap-3 mb-6 p-2 rounded-2xl bg-white/5">
              <div className="w-10 h-10 rounded-xl bg-orange-600 flex items-center justify-center font-black text-sm">
                {userData?.name?.[0] || 'T'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold truncate">{userData?.name || t.common.trader}</p>
                <p className="text-[10px] text-white/40 font-black uppercase tracking-widest">{t.common.traderId}: {userData?.appNumber || '---'}</p>
              </div>
            </div>
            <button 
              onClick={() => auth.signOut().then(() => navigate('/login'))}
              className="w-full flex items-center gap-3 p-3 text-white/60 hover:text-white hover:bg-white/5 rounded-xl transition-all font-bold text-sm"
            >
              <LogOut size={18} /> {t.common.logout}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 h-screen overflow-y-auto relative">
        {/* Mobile Header */}
        <header className="md:hidden bg-white dark:bg-neutral-900 border-b border-neutral-100 dark:border-neutral-800 p-4 sticky top-0 z-40 flex items-center justify-between">
          <Logo className="scale-90 origin-left" />
          <div className="flex items-center gap-2">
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
            <button onClick={() => setIsSidebarOpen(true)} className="p-2 bg-neutral-50 dark:bg-neutral-800 rounded-xl">
              <Menu size={24} className="text-neutral-600 dark:text-neutral-400" />
            </button>
          </div>
        </header>

        <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8">
          <AnimatePresence>
            {upgradeStatus && (
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className={cn(
                  "p-4 rounded-2xl flex items-center justify-between gap-4 shadow-lg",
                  upgradeStatus === 'success' ? "bg-green-600 text-white" : "bg-red-600 text-white"
                )}
              >
                <div className="flex items-center gap-3">
                  {upgradeStatus === 'success' ? <CheckCircle2 size={24} /> : <AlertCircle size={24} />}
                  <div>
                    <p className="font-black text-sm uppercase tracking-widest">
                      {upgradeStatus === 'success' ? t.common.upgradeSuccessful : t.common.upgradeCancelled}
                    </p>
                    <p className="text-xs opacity-80 font-medium">
                      {upgradeStatus === 'success' 
                        ? t.common.upgradeSuccessMessage 
                        : t.common.upgradeCancelMessage}
                    </p>
                  </div>
                </div>
                <button onClick={() => setUpgradeStatus(null)} className="p-2 hover:bg-white/10 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Horizontal Stats Row */}
          <div className="flex gap-4 overflow-x-auto pb-4 no-scrollbar">
            <StatCard label={t.common.todaySales} value={`${(userData?.dailySales || 0).toLocaleString()} RWF`} trend="+12%" />
            <StatCard label={t.common.lowStock} value={products.filter(p => (p.stock || 0) < 10).length} trend="Alert" isAlert />
            <StatCard label={t.common.loyaltyIssued} value={(userData?.loyaltyPointsIssued || 0).toLocaleString()} trend="Points" />
            <StatCard label={t.common.totalProducts} value={products.length} trend="Active" />
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {activeTab === 'overview' && <TraderOverview products={products} purchases={purchases} transactions={transactions} userData={userData} setActiveTab={setActiveTab} />}
              {activeTab === 'products' && (
                <TraderProducts 
                  products={products} 
                  traderId={auth.currentUser?.uid || ''} 
                  traderTin={userData?.tin || '---'} 
                  initialEditProductId={initialEditProductId}
                  setInitialEditProductId={setInitialEditProductId}
                />
              )}
              {activeTab === 'purchases' && (
                <TraderPurchases 
                  purchases={purchases} 
                  traderName={userData?.name || t.common.trader} 
                  traderTin={userData?.tin || '---'} 
                />
              )}
              {activeTab === 'analytics' && (
                <TraderAnalytics 
                  data={{
                    monthlyRevenue: Array.from({ length: 6 }).map((_, i) => {
                      const d = new Date();
                      d.setMonth(d.getMonth() - (5 - i));
                      const monthName = d.toLocaleString('default', { month: 'short' });
                      const revenue = purchases
                        .filter(p => {
                          const pDate = toDate(p.timestamp);
                          return pDate.getMonth() === d.getMonth() && pDate.getFullYear() === d.getFullYear() && p.status === 'approved';
                        })
                        .reduce((acc, p) => acc + (p.amount || 0), 0);
                      return { month: monthName, revenue };
                    }),
                    dailySales: Array.from({ length: 7 }).map((_, i) => {
                      const d = new Date();
                      d.setDate(d.getDate() - (6 - i));
                      const dateStr = d.toLocaleDateString(undefined, { weekday: 'short' });
                      const sales = purchases
                        .filter(p => {
                          const pDate = toDate(p.timestamp);
                          return pDate.toDateString() === d.toDateString() && p.status === 'approved';
                        })
                        .reduce((acc, p) => acc + (p.amount || 0), 0);
                      return { date: dateStr, sales };
                    }),
                    topProducts: Object.entries(
                      purchases
                        .filter(p => p.status === 'approved')
                        .reduce((acc: any, p) => {
                          const name = p.productName || 'Unknown';
                          acc[name] = (acc[name] || 0) + (p.amount || 0);
                          return acc;
                        }, {})
                    )
                    .map(([name, value]) => ({ name, value: value as number }))
                    .sort((a, b) => b.value - a.value)
                    .slice(0, 5),
                    expenseBreakdown: [
                      { name: 'Inventory', value: 450000 },
                      { name: 'Logistics', value: 120000 },
                      { name: 'Marketing', value: 80000 },
                      { name: 'Staff', value: 300000 },
                      { name: 'Other', value: 50000 }
                    ],
                    vatSummary: {
                      totalSales: purchases.filter(p => p.status === 'approved').reduce((acc, p) => acc + (p.amount || 0), 0),
                      totalVat: purchases.filter(p => p.status === 'approved').reduce((acc, p) => acc + (p.vat || 0), 0),
                      payableToRRA: purchases.filter(p => p.status === 'approved').reduce((acc, p) => acc + (p.vat || 0), 0)
                    }
                  }} 
                />
              )}
              {activeTab === 'qrcodes' && (
                <TraderQRCodes 
                  products={products} 
                  traderId={auth.currentUser?.uid || ''} 
                  traderName={userData?.name || t.common.trader} 
                  traderTin={userData?.tin || '---'} 
                />
              )}
              {activeTab === 'wallet' && (
                <TraderWallet 
                  balance={userData?.walletBalance || 0} 
                  userId={auth.currentUser?.uid || ''} 
                  transactions={transactions} 
                  tier={userData?.tier || 'free'}
                />
              )}
              {activeTab === 'ai' && (
                <TraderAIAgent 
                  balance={userData?.walletBalance || 0}
                  traderId={auth.currentUser?.uid || ''}
                  products={products} 
                  purchases={purchases} 
                  transactions={transactions}
                  tier={userData?.tier || 'free'}
                />
              )}
              {activeTab === 'profile' && <TraderProfile userData={userData} />}
              {activeTab === 'accounting' && <TraderAccounting traderId={auth.currentUser?.uid || ''} tier={userData?.tier || 'standard'} />}
              {activeTab === 'team' && <TraderTeamManagement traderId={auth.currentUser?.uid || ''} tier={userData?.tier || 'standard'} />}
              {activeTab === 'incentives' && <TraderIncentives traderId={auth.currentUser?.uid || ''} />}
              {activeTab === 'deliveries' && <TraderDeliveries traderId={auth.currentUser?.uid || ''} />}
              {activeTab === 'customers' && <TraderCustomers purchases={purchases} />}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Floating Action Buttons */}
        <div className="fixed bottom-8 right-8 flex flex-col gap-4 z-50">
          <button 
            onClick={() => setShowScanner(true)}
            className="w-16 h-16 bg-white text-orange-600 rounded-2xl shadow-2xl border border-orange-100 flex items-center justify-center hover:scale-110 active:scale-95 transition-all group"
          >
            <QrCode size={32} className="group-hover:scale-110 transition-transform" />
          </button>
          <button 
            onClick={() => setActiveTab('products')}
            className="w-16 h-16 bg-orange-600 text-white rounded-2xl shadow-2xl shadow-orange-200 flex items-center justify-center hover:scale-110 active:scale-95 transition-all group"
          >
            <Plus size={32} className="group-hover:rotate-90 transition-transform duration-300" />
          </button>
        </div>
      </main>

      <AnimatePresence>
        {showScanner && (
          <QRScanner 
            onScan={async (data) => {
              setShowScanner(false);
              setLoading(true);
              try {
                let productId = '';
                let productCode = data;

                // Try to parse as JSON first
                try {
                  const parsed = JSON.parse(data);
                  if (parsed.id) productId = parsed.id;
                  if (parsed.code) productCode = parsed.code;
                } catch (e) {}

                let productDocSnap = null;
                if (productId) {
                  const snap = await getDoc(doc(db, 'products', productId));
                  if (snap.exists()) productDocSnap = snap;
                }

                if (!productDocSnap) {
                  const q = query(collection(db, 'products'), where('code', '==', productCode), where('traderId', '==', auth.currentUser?.uid));
                  const snapshot = await getDocs(q);
                  if (!snapshot.empty) productDocSnap = snapshot.docs[0];
                }

                if (!productDocSnap) {
                  const snap = await getDoc(doc(db, 'products', data));
                  if (snap.exists()) productDocSnap = snap;
                }

                if (productDocSnap) {
                  setScannedProduct({ id: productDocSnap.id, ...productDocSnap.data() });
                } else {
                  alert("Product not found in your inventory.");
                }
              } catch (err) {
                console.error("Scan error:", err);
              } finally {
                setLoading(false);
              }
            }}
            onClose={() => setShowScanner(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {scannedProduct && (
          <QuickSaleModal 
            product={scannedProduct}
            traderId={auth.currentUser?.uid || ''}
            traderName={userData?.businessName || userData?.name || 'Trader'}
            onClose={() => setScannedProduct(null)}
            onSuccess={() => {
              setScannedProduct(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function SidebarItem({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 p-3 rounded-xl transition-all font-bold text-sm",
        active ? "bg-orange-600 text-white shadow-lg shadow-orange-900/20" : "text-white/60 hover:text-white hover:bg-white/5"
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function StatCard({ label, value, trend, isAlert }: { label: string; value: string | number; trend: string; isAlert?: boolean }) {
  return (
    <div className="stat-card min-w-[200px]">
      <p className="text-[10px] font-black text-neutral-400 dark:text-neutral-500 uppercase tracking-widest">{label}</p>
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-2xl font-black text-slate-900 dark:text-white">{value}</h4>
        <span className={cn(
          "text-[10px] font-black px-2 py-1 rounded-lg uppercase tracking-tighter",
          isAlert ? "bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400" : "bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400"
        )}>
          {trend}
        </span>
      </div>
    </div>
  );
}
