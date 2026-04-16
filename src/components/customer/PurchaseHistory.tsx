import { useState, useEffect } from 'react';
import { db, auth } from '../../firebase';
import { collection, query, where, onSnapshot, orderBy, limit } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../../lib/firestoreErrorHandler';
import { 
  ShoppingBag, 
  Search, 
  Filter, 
  Calendar,
  ChevronRight,
  Package,
  Store,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import { cn } from '../../lib/utils';
import { useLanguage } from '../../context/LanguageContext';
import { generateReceipt } from '../../lib/pdfGenerator';
import { Download } from 'lucide-react';

interface Purchase {
  id: string;
  productId: string;
  productName: string;
  traderId: string;
  traderName: string;
  amount: number;
  status: 'completed' | 'pending' | 'failed' | 'cancelled';
  timestamp: any;
  productCode?: string;
  quantity?: number;
  method?: string;
}

export default function PurchaseHistory() {
  const { t } = useLanguage();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'completed' | 'pending' | 'failed'>('all');

  useEffect(() => {
    if (!auth.currentUser) return;

    const q = query(
      collection(db, 'transactions'),
      where('userId', '==', auth.currentUser.uid),
      where('type', '==', 'payment'),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const purchaseData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as any[];
      setPurchases(purchaseData.sort((a: any, b: any) => {
        const timeA = a.timestamp?.toDate ? a.timestamp.toDate().getTime() : 0;
        const timeB = b.timestamp?.toDate ? b.timestamp.toDate().getTime() : 0;
        return timeB - timeA;
      }));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'transactions');
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const filteredPurchases = purchases.filter(p => {
    const matchesSearch = 
      p.productName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.traderName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.id.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStatus = filterStatus === 'all' || p.status === filterStatus;
    
    return matchesSearch && matchesStatus;
  });

  if (loading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map(i => (
          <div key={i} className="card p-4 animate-pulse">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-neutral-100 rounded-2xl"></div>
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-neutral-100 rounded w-1/3"></div>
                <div className="h-3 bg-neutral-100 rounded w-1/4"></div>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Search and Filter */}
      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" size={14} />
          <input 
            type="text"
            placeholder="Search purchases..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-xl text-xs font-bold focus:ring-2 focus:ring-orange-500 outline-none transition-all shadow-sm dark:text-neutral-100"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
          {['all', 'completed', 'pending', 'failed'].map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status as any)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest whitespace-nowrap transition-all border",
                filterStatus === status 
                  ? "bg-slate-900 dark:bg-neutral-700 text-white border-slate-900 dark:border-neutral-700 shadow-sm" 
                  : "bg-white dark:bg-neutral-900 text-neutral-400 border-neutral-100 dark:border-neutral-800 hover:border-neutral-200 dark:hover:border-neutral-700"
              )}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Purchase List */}
      <div className="space-y-3">
        {filteredPurchases.length > 0 ? filteredPurchases.map((purchase) => (
          <motion.div
            key={purchase.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="card p-4 group hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-all cursor-pointer bg-white dark:bg-neutral-900 border-neutral-100 dark:border-neutral-800"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm">
                  <ShoppingBag size={28} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-black text-slate-900 dark:text-neutral-100 text-sm tracking-tight">{purchase.productName || 'Purchase'}</h4>
                    {purchase.productCode && (
                      <span className="px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 rounded-lg text-[8px] font-black uppercase tracking-widest">
                        #{purchase.productCode}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-1">
                    <div className="flex items-center gap-1 text-[10px] text-neutral-400 dark:text-neutral-500 font-bold uppercase tracking-widest">
                      <Store size={12} />
                      {purchase.traderName || 'ESOKO Merchant'}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-neutral-400 dark:text-neutral-500 font-bold uppercase tracking-widest">
                      <Clock size={12} />
                      {purchase.timestamp?.toDate ? format(purchase.timestamp.toDate(), 'MMM dd, HH:mm') : 'Just now'}
                    </div>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm font-black text-slate-900 dark:text-neutral-100">
                  {purchase.amount.toLocaleString()} RWF
                </p>
                <div className={cn(
                  "inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[8px] font-black uppercase tracking-widest mt-1",
                  purchase.status === 'completed' ? "bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400" : 
                  purchase.status === 'pending' ? "bg-yellow-50 dark:bg-yellow-900/20 text-yellow-600 dark:text-yellow-400" : "bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400"
                )}>
                  {purchase.status === 'completed' && <CheckCircle2 size={8} />}
                  {purchase.status === 'pending' && <Clock size={8} />}
                  {purchase.status === 'failed' && <XCircle size={8} />}
                  {purchase.status || 'completed'}
                </div>
              </div>
            </div>
            
            <div className="mt-4 pt-4 border-t border-neutral-50 dark:border-neutral-800 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1 text-[10px] text-neutral-400 dark:text-neutral-500 font-bold uppercase tracking-widest">
                  <Package size={12} />
                  Qty: {purchase.quantity || 1}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-neutral-400 dark:text-neutral-500 font-bold uppercase tracking-widest">
                  <AlertCircle size={12} />
                  ID: {purchase.id.slice(0, 8)}...
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    generateReceipt({
                      transactionId: purchase.id,
                      date: purchase.timestamp?.toDate ? format(purchase.timestamp.toDate(), 'PPP p') : 'Just now',
                      amount: purchase.amount,
                      type: 'payment',
                      method: purchase.method || 'wallet',
                      status: purchase.status || 'completed',
                      businessName: purchase.traderName,
                      productName: purchase.productName,
                      quantity: purchase.quantity
                    });
                  }}
                  className="p-2 text-neutral-400 dark:text-neutral-500 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/20 rounded-xl transition-all"
                  title="Download Receipt"
                >
                  <Download size={16} />
                </button>
                <button className="flex items-center gap-1 text-orange-600 dark:text-orange-400 text-[10px] font-black uppercase tracking-widest group-hover:translate-x-1 transition-transform">
                  Details <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </motion.div>
        )) : (
          <div className="card text-center py-20 bg-neutral-50 dark:bg-neutral-900/50 border-dashed border-neutral-200 dark:border-neutral-800">
            <div className="w-16 h-16 bg-white dark:bg-neutral-800 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
              <ShoppingBag className="text-neutral-200 dark:text-neutral-700" size={32} />
            </div>
            <h3 className="text-slate-900 dark:text-neutral-100 font-black text-lg tracking-tight">No purchases found</h3>
            <p className="text-neutral-400 dark:text-neutral-500 text-sm mt-1">Try adjusting your filters or search term</p>
          </div>
        )}
      </div>
    </div>
  );
}
