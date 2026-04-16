import React, { useState } from 'react';
import { 
  Book, 
  FileText, 
  PieChart, 
  TrendingUp, 
  ArrowRightLeft, 
  Receipt, 
  ShoppingCart, 
  Package, 
  BarChart3, 
  Lock,
  Zap,
  Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';
import { cn, formatCurrency } from '../../lib/utils';
import { generateAccountingReport } from '../../lib/pdfGenerator';
import { db } from '../../firebase';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { format } from 'date-fns';

type AccountingTab = 
  | 'ledger' 
  | 'journal' 
  | 'cashbook' 
  | 'sales' 
  | 'purchase' 
  | 'inventory' 
  | 'trial_balance' 
  | 'financials';

export default function TraderAccounting({ traderId, tier }: { traderId: string, tier: string }) {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<AccountingTab>('ledger');
  const [bookType, setBookType] = useState<'managerial' | 'tax'>('managerial');
  
  // Trial logic: Allow viewing the first tab once if not premium
  const isPremium = tier === 'premium';
  const [hasUsedTrial, setHasUsedTrial] = useState(() => {
    return localStorage.getItem(`accounting_trial_used_${traderId}`) === 'true';
  });

  const handleUseTrial = () => {
    if (!isPremium && !hasUsedTrial) {
      setHasUsedTrial(true);
      localStorage.setItem(`accounting_trial_used_${traderId}`, 'true');
    }
  };

  if (!isPremium && hasUsedTrial) {
    return (
      <div className="bg-white p-12 rounded-[3rem] border-2 border-orange-100 shadow-xl shadow-orange-50 text-center max-w-2xl mx-auto">
        <div className="w-20 h-20 bg-orange-100 text-orange-600 rounded-3xl flex items-center justify-center mx-auto mb-8">
          <Lock size={40} />
        </div>
        <h3 className="text-3xl font-black text-neutral-900 mb-4">{t.accounting.upgradeToAccounting}</h3>
        <p className="text-neutral-500 font-medium mb-8">
          Your one-time trial has ended. Professional accounting is essential for scaling your business and staying tax compliant.
        </p>
        <div className="bg-neutral-50 p-6 rounded-2xl mb-8 border border-neutral-100">
          <p className="text-sm font-black text-neutral-400 uppercase tracking-widest mb-2">Subscription Fee</p>
          <p className="text-4xl font-black text-orange-600">{t.accounting.monthlyFee}</p>
        </div>
        <button className="w-full py-5 bg-orange-600 text-white rounded-2xl font-black text-xl hover:bg-orange-700 transition-all shadow-lg shadow-orange-200 flex items-center justify-center gap-3">
          <Zap size={24} /> Upgrade to Premium
        </button>
      </div>
    );
  }

  const tabs: { id: AccountingTab; label: string; icon: any }[] = [
    { id: 'ledger', label: t.accounting.generalLedger, icon: Book },
    { id: 'journal', label: t.accounting.generalJournal, icon: FileText },
    { id: 'cashbook', label: t.accounting.cashBook, icon: Receipt },
    { id: 'sales', label: t.accounting.salesJournal, icon: ShoppingCart },
    { id: 'purchase', label: t.accounting.purchaseJournal, icon: Package },
    { id: 'inventory', label: t.accounting.inventoryBook, icon: BarChart3 },
    { id: 'trial_balance', label: t.accounting.trialBalance, icon: TrendingUp },
    { id: 'financials', label: t.accounting.financialStatements, icon: PieChart },
  ];

  const handleExport = async () => {
    const tabLabel = tabs.find(t => t.id === activeTab)?.label || 'Report';
    let headers: string[] = [];
    let body: any[][] = [];

    if (activeTab === 'ledger') {
      headers = ['Account Name', 'Balance (RWF)'];
      body = [
        [t.accounting.assets, '12,500,000'],
        [t.accounting.liabilities, '4,200,000'],
        [t.accounting.equity, '8,300,000'],
        [t.accounting.revenue, '15,800,000'],
        [t.accounting.expenses, '7,500,000'],
      ];
    } else if (activeTab === 'journal') {
      headers = ['Date', 'Description', 'Ref', 'Debit', 'Credit'];
      body = [
        ['Apr 06, 2026', 'Inventory Purchase - Batch #442', 'GJ-001', '450,000', '0'],
        ['Apr 05, 2026', 'Sales Revenue - POS #12', 'GJ-002', '0', '125,000'],
      ];
    } else if (activeTab === 'sales') {
      // Fetch real sales data
      const q = query(collection(db, 'purchases'), where('traderId', '==', traderId), orderBy('timestamp', 'desc'), limit(50));
      const snap = await getDocs(q);
      headers = ['Date', 'Product', 'Customer', 'Amount (RWF)'];
      body = snap.docs.map(doc => {
        const data = doc.data();
        return [
          data.timestamp?.toDate ? format(data.timestamp.toDate(), 'yyyy-MM-dd') : 'N/A',
          data.productName || 'N/A',
          data.customerName || 'N/A',
          formatCurrency(data.amount)
        ];
      });
    } else {
      headers = ['Data', 'Value'];
      body = [['Sample Data', 'Sample Value']];
    }

    generateAccountingReport(tabLabel, headers, body, 'ESOKO Merchant');
  };

  return (
    <div className="space-y-8" onClick={handleUseTrial}>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black text-neutral-900 tracking-tight">{t.accounting.title}</h2>
          <p className="text-neutral-500 font-medium">Professional multi-book accounting system</p>
        </div>
        
        <div className="flex bg-neutral-100 p-1 rounded-2xl border border-neutral-200 shadow-inner">
          <button 
            onClick={() => setBookType('managerial')}
            className={cn(
              "px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all",
              bookType === 'managerial' ? "bg-white text-orange-600 shadow-sm" : "text-neutral-400 hover:text-neutral-600"
            )}
          >
            {t.accounting.managerialBooks}
          </button>
          <button 
            onClick={() => setBookType('tax')}
            className={cn(
              "px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all",
              bookType === 'tax' ? "bg-white text-orange-600 shadow-sm" : "text-neutral-400 hover:text-neutral-600"
            )}
          >
            {t.accounting.taxBooks}
          </button>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "flex items-center gap-2 px-6 py-3 rounded-2xl font-bold text-sm whitespace-nowrap transition-all border-2",
              activeTab === tab.id 
                ? "bg-orange-600 text-white border-orange-600 shadow-lg shadow-orange-200" 
                : "bg-white text-neutral-500 border-neutral-100 hover:border-neutral-200"
            )}
          >
            <tab.icon size={18} />
            {tab.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-[3rem] border-2 border-neutral-100 shadow-xl shadow-neutral-100/50 overflow-hidden min-h-[500px]">
        <div className="p-8 border-b border-neutral-100 flex justify-between items-center bg-neutral-50/50">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-white rounded-2xl shadow-sm flex items-center justify-center text-orange-600 border border-neutral-100">
              {tabs.find(t => t.id === activeTab)?.icon && React.createElement(tabs.find(t => t.id === activeTab)!.icon, { size: 24 })}
            </div>
            <div>
              <h4 className="text-xl font-black text-neutral-900">{tabs.find(t => t.id === activeTab)?.label}</h4>
              <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest">
                {bookType === 'managerial' ? "Internal Management View" : "Tax Compliance View"}
              </p>
            </div>
          </div>
          <button 
            onClick={handleExport}
            className="px-6 py-3 bg-neutral-900 text-white rounded-xl font-bold text-sm hover:bg-neutral-800 transition-all flex items-center gap-2"
          >
            <ArrowRightLeft size={18} /> Export Data
          </button>
        </div>

        <div className="p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab + bookType}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              className="space-y-6"
            >
              {activeTab === 'ledger' && <LedgerView bookType={bookType} />}
              {activeTab === 'journal' && <JournalView traderId={traderId} bookType={bookType} />}
              {activeTab === 'cashbook' && <CashBookView traderId={traderId} bookType={bookType} />}
              {activeTab === 'sales' && <SalesJournalView traderId={traderId} bookType={bookType} />}
              {activeTab === 'purchase' && <PurchaseJournalView bookType={bookType} />}
              {activeTab === 'inventory' && <InventoryBookView bookType={bookType} />}
              {activeTab === 'trial_balance' && <TrialBalanceView bookType={bookType} />}
              {activeTab === 'financials' && <FinancialStatementsView bookType={bookType} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function LedgerView({ bookType }: { bookType: 'managerial' | 'tax' }) {
  const { t } = useLanguage();
  const accounts = [
    { name: t.accounting.assets, balance: 12500000, color: 'bg-blue-50 text-blue-600' },
    { name: t.accounting.liabilities, balance: 4200000, color: 'bg-red-50 text-red-600' },
    { name: t.accounting.equity, balance: 8300000, color: 'bg-purple-50 text-purple-600' },
    { name: t.accounting.revenue, balance: 15800000, color: 'bg-green-50 text-green-600' },
    { name: t.accounting.expenses, balance: 7500000, color: 'bg-orange-50 text-orange-600' },
  ];

  if (bookType === 'tax') {
    accounts.push({ name: 'VAT Payable (RRA)', balance: 2844000, color: 'bg-yellow-50 text-yellow-600' });
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {accounts.map((acc, i) => (
        <div key={i} className="p-6 rounded-3xl border-2 border-neutral-50 hover:border-orange-100 transition-all group">
          <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center mb-4 font-black", acc.color)}>
            {acc.name[0]}
          </div>
          <p className="text-xs font-black text-neutral-400 uppercase tracking-widest mb-1">{acc.name}</p>
          <p className="text-2xl font-black text-neutral-900">RWF {formatCurrency(acc.balance)}</p>
          <div className="mt-4 pt-4 border-t border-neutral-50 flex justify-between items-center">
            <span className="text-[10px] font-black text-neutral-400 uppercase">Last Entry: 2h ago</span>
            <button className="text-orange-600 text-xs font-black hover:underline">View Details</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function JournalView({ traderId, bookType }: { traderId: string, bookType: 'managerial' | 'tax' }) {
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  React.useEffect(() => {
    const fetchTransactions = async () => {
      try {
        const q = query(
          collection(db, 'transactions'),
          where('userId', '==', traderId),
          orderBy('timestamp', 'desc'),
          limit(50)
        );
        const snap = await getDocs(q);
        setTransactions(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchTransactions();
  }, [traderId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="animate-spin text-orange-600" size={32} />
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead>
          <tr className="text-[10px] font-black text-neutral-400 uppercase tracking-widest border-b border-neutral-100">
            <th className="pb-4">Date</th>
            <th className="pb-4">Description</th>
            <th className="pb-4">Ref</th>
            <th className="pb-4 text-right">Debit</th>
            <th className="pb-4 text-right">Credit</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-50">
          {transactions.map((tx, i) => {
            const isDebit = tx.type === 'deposit' || tx.type === 'sale';
            return (
              <tr key={tx.id} className="group hover:bg-neutral-50/50 transition-colors">
                <td className="py-4 text-sm font-bold text-neutral-600">
                  {tx.timestamp?.toDate ? format(tx.timestamp.toDate(), 'MMM dd, yyyy') : 'N/A'}
                </td>
                <td className="py-4">
                  <p className="text-sm font-black text-neutral-900">{tx.description || tx.type.toUpperCase()}</p>
                  <p className="text-[10px] font-bold text-neutral-400">{tx.method.replace('_', ' ').toUpperCase()}</p>
                </td>
                <td className="py-4 text-xs font-black text-neutral-400">TX-{tx.id.slice(0, 5).toUpperCase()}</td>
                <td className="py-4 text-sm font-black text-neutral-900 text-right">
                  {isDebit ? `RWF ${formatCurrency(tx.amount)}` : 'RWF 0'}
                </td>
                <td className="py-4 text-sm font-black text-neutral-900 text-right">
                  {!isDebit ? `RWF ${formatCurrency(tx.amount)}` : 'RWF 0'}
                </td>
              </tr>
            );
          })}
          {transactions.length === 0 && (
            <tr>
              <td colSpan={5} className="py-12 text-center text-neutral-400 font-medium">
                No journal entries found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function CashBookView({ traderId, bookType }: { traderId: string, bookType: 'managerial' | 'tax' }) {
  const { t } = useLanguage();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  React.useEffect(() => {
    const fetchTransactions = async () => {
      try {
        const q = query(
          collection(db, 'transactions'),
          where('userId', '==', traderId),
          orderBy('timestamp', 'desc'),
          limit(100)
        );
        const snap = await getDocs(q);
        setTransactions(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchTransactions();
  }, [traderId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="animate-spin text-orange-600" size={32} />
      </div>
    );
  }

  const receipts = transactions
    .filter(tx => tx.type === 'deposit' || tx.type === 'sale')
    .reduce((sum, tx) => sum + tx.amount, 0);
  
  const disbursements = transactions
    .filter(tx => tx.type === 'withdrawal' || tx.type === 'payment' || tx.type === 'payroll' || tx.type === 'supply')
    .reduce((sum, tx) => sum + tx.amount, 0);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-4">
          <h5 className="text-sm font-black text-green-600 uppercase tracking-widest flex items-center gap-2">
            <div className="w-2 h-2 bg-green-600 rounded-full animate-pulse" />
            {t.accounting.receipts}
          </h5>
          <div className="bg-green-50/30 rounded-3xl p-6 border border-green-100">
            <p className="text-3xl font-black text-green-700">RWF {formatCurrency(receipts)}</p>
            <p className="text-xs font-bold text-green-600/60 mt-1">Total cash inflows</p>
          </div>
        </div>
        <div className="space-y-4">
          <h5 className="text-sm font-black text-red-600 uppercase tracking-widest flex items-center gap-2">
            <div className="w-2 h-2 bg-red-600 rounded-full animate-pulse" />
            {t.accounting.disbursements}
          </h5>
          <div className="bg-red-50/30 rounded-3xl p-6 border border-red-100">
            <p className="text-3xl font-black text-red-700">RWF {formatCurrency(disbursements)}</p>
            <p className="text-xs font-bold text-red-600/60 mt-1">Total cash outflows</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function SalesJournalView({ traderId, bookType }: { traderId: string, bookType: 'managerial' | 'tax' }) {
  const [sales, setSales] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  React.useEffect(() => {
    const fetchSales = async () => {
      try {
        const q = query(
          collection(db, 'purchases'), 
          where('traderId', '==', traderId), 
          orderBy('timestamp', 'desc'), 
          limit(20)
        );
        const snap = await getDocs(q);
        setSales(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchSales();
  }, [traderId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="animate-spin text-orange-600" size={32} />
      </div>
    );
  }

  if (sales.length === 0) {
    return (
      <div className="bg-neutral-50 rounded-3xl p-8 border border-neutral-100 text-center">
        <ShoppingCart size={48} className="mx-auto text-neutral-200 mb-4" />
        <p className="text-neutral-500 font-bold">Sales Journal data will appear here after your first credit sale.</p>
      </div>
    );
  }

  const totalVat = sales.reduce((sum, s) => sum + (s.amount * 0.18), 0);

  return (
    <div className="space-y-6">
      {bookType === 'tax' && (
        <div className="p-6 bg-orange-50 rounded-3xl border border-orange-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black text-orange-400 uppercase tracking-widest mb-1">RRA VAT Declaration Summary</p>
            <h5 className="text-xl font-black text-neutral-900">Total VAT to Declare</h5>
          </div>
          <div className="text-right">
            <p className="text-2xl font-black text-orange-600">RWF {formatCurrency(totalVat)}</p>
            <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">Based on {sales.length} transactions</p>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-[10px] font-black text-neutral-400 uppercase tracking-widest border-b border-neutral-100">
              <th className="pb-4">Date</th>
              <th className="pb-4">Product</th>
              <th className="pb-4">Customer</th>
              <th className="pb-4 text-right">Base Amount</th>
              {bookType === 'tax' && <th className="pb-4 text-right">VAT (18%)</th>}
              <th className="pb-4 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-50">
            {sales.map((sale) => (
              <tr key={sale.id} className="group hover:bg-neutral-50/50 transition-colors">
                <td className="py-4 text-sm font-bold text-neutral-600">
                  {sale.timestamp?.toDate ? format(sale.timestamp.toDate(), 'MMM dd, yyyy') : 'N/A'}
                </td>
                <td className="py-4">
                  <p className="text-sm font-black text-neutral-900">{sale.productName}</p>
                  <p className="text-[10px] font-bold text-neutral-400">Qty: {sale.quantity}</p>
                </td>
                <td className="py-4 text-sm font-bold text-neutral-600">{sale.customerName || 'Walk-in'}</td>
                <td className="py-4 text-sm font-black text-neutral-900 text-right">RWF {formatCurrency(sale.amount)}</td>
                {bookType === 'tax' && (
                  <td className="py-4 text-sm font-black text-orange-600 text-right">RWF {formatCurrency(sale.amount * 0.18)}</td>
                )}
                <td className="py-4 text-sm font-black text-neutral-900 text-right">
                  RWF {formatCurrency(bookType === 'tax' ? sale.amount * 1.18 : sale.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PurchaseJournalView({ bookType }: { bookType: 'managerial' | 'tax' }) {
  return (
    <div className="bg-neutral-50 rounded-3xl p-8 border border-neutral-100 text-center">
      <Package size={48} className="mx-auto text-neutral-200 mb-4" />
      <p className="text-neutral-500 font-bold">Purchase Journal data will appear here after your first inventory restock.</p>
    </div>
  );
}

function InventoryBookView({ bookType }: { bookType: 'managerial' | 'tax' }) {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <p className="text-xs font-black text-neutral-400 uppercase tracking-widest">Fixed Assets & Depreciation</p>
        <button className="text-orange-600 text-xs font-black hover:underline">+ Add Asset</button>
      </div>
      <div className="grid grid-cols-1 gap-4">
        {[
          { name: 'Delivery Motorcycle', value: 1200000, dep: '15% p.a.', book: 1020000 },
          { name: 'Point of Sale System', value: 450000, dep: '20% p.a.', book: 360000 },
          { name: 'Store Furniture', value: 800000, dep: '10% p.a.', book: 720000 },
        ].map((asset, i) => (
          <div key={i} className="flex items-center justify-between p-6 bg-white border border-neutral-100 rounded-3xl hover:shadow-md transition-all">
            <div>
              <p className="font-black text-neutral-900">{asset.name}</p>
              <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">Depreciation: {asset.dep}</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-black text-neutral-900">RWF {formatCurrency(asset.book)}</p>
              <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest line-through">Cost: {formatCurrency(asset.value)}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TrialBalanceView({ bookType }: { bookType: 'managerial' | 'tax' }) {
  return (
    <div className="bg-white rounded-3xl border border-neutral-100 overflow-hidden">
      <table className="w-full text-left">
        <thead className="bg-neutral-50">
          <tr className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
            <th className="px-8 py-4">Account Name</th>
            <th className="px-8 py-4 text-right">Debit Balance</th>
            <th className="px-8 py-4 text-right">Credit Balance</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-50">
          <tr className="font-bold text-sm">
            <td className="px-8 py-4">Cash at Bank</td>
            <td className="px-8 py-4 text-right">RWF 4,500,000</td>
            <td className="px-8 py-4 text-right">-</td>
          </tr>
          <tr className="font-bold text-sm">
            <td className="px-8 py-4">Inventory</td>
            <td className="px-8 py-4 text-right">RWF 8,200,000</td>
            <td className="px-8 py-4 text-right">-</td>
          </tr>
          <tr className="font-bold text-sm">
            <td className="px-8 py-4">Accounts Payable</td>
            <td className="px-8 py-4 text-right">-</td>
            <td className="px-8 py-4 text-right">RWF 1,200,000</td>
          </tr>
          <tr className="bg-neutral-900 text-white font-black">
            <td className="px-8 py-4">TOTAL</td>
            <td className="px-8 py-4 text-right">RWF 12,700,000</td>
            <td className="px-8 py-4 text-right">RWF 12,700,000</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function FinancialStatementsView({ bookType }: { bookType: 'managerial' | 'tax' }) {
  const { t } = useLanguage();
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {[
        { label: t.accounting.balanceSheet, icon: PieChart, color: 'text-blue-600 bg-blue-50' },
        { label: t.accounting.profitAndLoss, icon: BarChart3, color: 'text-green-600 bg-green-50' },
        { label: t.accounting.cashFlow, icon: TrendingUp, color: 'text-orange-600 bg-orange-50' },
      ].map((sheet, i) => (
        <button key={i} className="p-8 rounded-[2.5rem] border-2 border-neutral-50 hover:border-orange-600 hover:shadow-xl transition-all group text-center">
          <div className={cn("w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6 transition-transform group-hover:scale-110", sheet.color)}>
            <sheet.icon size={32} />
          </div>
          <h5 className="text-lg font-black text-neutral-900 mb-2">{sheet.label}</h5>
          <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Generate Annual Report</p>
        </button>
      ))}
    </div>
  );
}
