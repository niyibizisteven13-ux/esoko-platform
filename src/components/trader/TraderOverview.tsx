import React, { useState } from 'react';
import { ShoppingBag, TrendingUp, Users, AlertTriangle, Wallet, Zap, UserCircle, ShieldCheck as VerifiedIcon, ChevronRight, ArrowUpRight, ArrowDownRight, Sparkles, Loader2, Package, CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';
import { formatCurrency, cn, toDate } from '../../lib/utils';

interface Stats {
  totalSales: number;
  totalRevenue: number;
  totalCustomers: number;
  lowStockCount: number;
}

interface Product {
  id: string;
  name: string;
  stock: number;
  price: number;
  code?: string;
}

interface TraderOverviewProps {
  products: Product[];
  purchases: any[];
  transactions: any[];
  userData: any;
  setActiveTab: (tab: any) => void;
}

function CompactStatCard({ label, value, trend, icon, color }: any) {
  return (
    <div className="bg-white dark:bg-neutral-900 p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
      <div className="flex items-center gap-2 mb-1">
        <div className={cn("p-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-800", color)}>
          {icon}
        </div>
        <span className="text-[9px] font-black text-neutral-400 uppercase tracking-widest">{label}</span>
      </div>
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-black text-slate-900 dark:text-neutral-100">{value}</span>
        <span className="text-[8px] font-bold text-neutral-400">{trend}</span>
      </div>
    </div>
  );
}

function VisualStatCard({ title, value, icon, color }: any) {
  return (
    <div className={cn("p-8 rounded-[2.5rem] text-white relative overflow-hidden group", color)}>
      <div className="relative z-10">
        <div className="mb-4 opacity-40 group-hover:scale-110 transition-transform duration-500">
          {icon}
        </div>
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 mb-1">{title}</p>
        <h4 className="text-2xl font-black">{value}</h4>
      </div>
      <div className="absolute -right-10 -bottom-10 w-32 h-32 bg-white/10 rounded-full blur-2xl group-hover:bg-white/20 transition-colors"></div>
    </div>
  );
}

export default function TraderOverview({ 
  products, 
  purchases,
  transactions,
  userData,
  setActiveTab
}: TraderOverviewProps) {
  const { t } = useLanguage();
  const [upgrading, setUpgrading] = useState(false);
  const preference = userData?.dashboardPreference || 'classic';
  
  const lowStockThreshold = userData?.lowStockThreshold || 10;
  const lowStockProducts = products.filter(p => p.stock < lowStockThreshold);

  const handleUpgrade = async () => {
    setUpgrading(true);
    try {
      const response = await fetch('/api/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          userId: userData.uid,
          email: userData.email 
        }),
      });
      const { url, error } = await response.json();
      if (error) throw new Error(error);
      if (url) window.location.href = url;
    } catch (err) {
      console.error("Upgrade failed:", err);
      alert("Failed to initiate upgrade. Please try again.");
    } finally {
      setUpgrading(false);
    }
  };

  if (preference === 'compact') {
    return (
      <div className="space-y-4">
        {/* Compact Header */}
        <div className="flex items-center justify-between bg-white dark:bg-neutral-900 p-4 rounded-2xl border border-neutral-100 dark:border-neutral-800">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-neutral-100 tracking-tight">Dashboard</h2>
            <p className="text-[10px] text-neutral-400 font-medium uppercase tracking-widest">Compact View</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-[9px] font-black text-neutral-400 uppercase tracking-widest leading-none mb-1">Balance</p>
              <p className="text-sm font-black text-slate-900 dark:text-neutral-100">RWF {formatCurrency(userData?.walletBalance || 0)}</p>
            </div>
            <div className="w-8 h-8 bg-orange-50 dark:bg-orange-900/20 text-orange-600 rounded-lg flex items-center justify-center">
              <Wallet size={16} />
            </div>
          </div>
        </div>

        {/* Compact Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <CompactStatCard 
            label="Revenue" 
            value={`RWF ${formatCurrency(purchases.reduce((acc, p) => acc + p.amount, 0))}`} 
            trend="+12%" 
            icon={<TrendingUp size={14} />}
            color="text-blue-600"
          />
          <CompactStatCard 
            label="Items" 
            value={products.length} 
            trend={`${lowStockProducts.length} low`} 
            icon={<Package size={14} />}
            color="text-orange-600"
          />
          <CompactStatCard 
            label="Customers" 
            value={new Set(purchases.map(p => p.customerId)).size} 
            trend="+8%" 
            icon={<Users size={14} />}
            color="text-indigo-600"
          />
          <CompactStatCard 
            label="Compliance" 
            value="98%" 
            trend="Good" 
            icon={<VerifiedIcon size={14} />}
            color="text-emerald-600"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Compact Recent Sales */}
          <div className="lg:col-span-2 bg-white dark:bg-neutral-900 p-4 rounded-2xl border border-neutral-100 dark:border-neutral-800">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[10px] font-black uppercase tracking-widest text-neutral-400">Recent Sales</h3>
              <button onClick={() => setActiveTab('purchases')} className="text-[10px] text-orange-600 font-bold hover:underline">All</button>
            </div>
            <div className="space-y-1">
              {purchases.slice(0, 5).map((sale) => (
                <div key={sale.id} className="flex items-center justify-between py-2 border-b border-neutral-50 dark:border-neutral-800 last:border-0">
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono text-neutral-400">#{sale.id.slice(-4).toUpperCase()}</span>
                    <span className="text-xs font-bold text-slate-900 dark:text-neutral-100 truncate max-w-[120px]">{sale.customerName || 'Customer'}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-black text-slate-900 dark:text-neutral-100">RWF {formatCurrency(sale.amount)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Compact Quick Actions */}
          <div className="bg-white dark:bg-neutral-900 p-4 rounded-2xl border border-neutral-100 dark:border-neutral-800">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-neutral-400 mb-3">Quick Actions</h3>
            <div className="grid grid-cols-2 gap-2">
              <button className="p-3 bg-neutral-50 dark:bg-neutral-800 rounded-xl flex flex-col items-center gap-1 hover:bg-orange-50 transition-all">
                <ShoppingBag size={16} className="text-orange-600" />
                <span className="text-[9px] font-bold">Sale</span>
              </button>
              <button className="p-3 bg-neutral-50 dark:bg-neutral-800 rounded-xl flex flex-col items-center gap-1 hover:bg-orange-50 transition-all">
                <Zap size={16} className="text-blue-600" />
                <span className="text-[9px] font-bold">Stock</span>
              </button>
              <button className="p-3 bg-neutral-50 dark:bg-neutral-800 rounded-xl flex flex-col items-center gap-1 hover:bg-orange-50 transition-all">
                <TrendingUp size={16} className="text-emerald-600" />
                <span className="text-[9px] font-bold">Report</span>
              </button>
              <button className="p-3 bg-neutral-50 dark:bg-neutral-800 rounded-xl flex flex-col items-center gap-1 hover:bg-orange-50 transition-all">
                <Users size={16} className="text-indigo-600" />
                <span className="text-[9px] font-bold">Team</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (preference === 'visual') {
    return (
      <div className="space-y-8">
        {/* Visual Header */}
        <div className="relative h-48 rounded-3xl overflow-hidden bg-slate-900 flex items-center px-10">
          <div className="absolute inset-0 opacity-20">
            <img src="https://picsum.photos/seed/business/1200/400" alt="Banner" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-slate-900 via-slate-900/80 to-transparent"></div>
          <div className="relative z-10 space-y-2">
            <h2 className="text-4xl font-black text-white tracking-tight">Welcome Back, {userData?.name?.split(' ')[0]}</h2>
            <p className="text-orange-400 font-bold uppercase tracking-widest text-xs">Your business is growing</p>
          </div>
          <div className="absolute right-10 top-1/2 -translate-y-1/2 hidden md:block">
            <div className="bg-white/10 backdrop-blur-md p-6 rounded-3xl border border-white/10 text-right">
              <p className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-1">Wallet Balance</p>
              <p className="text-3xl font-black text-white">RWF {formatCurrency(userData?.walletBalance || 0)}</p>
            </div>
          </div>
        </div>

        {/* Visual Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <VisualStatCard 
            title="Revenue" 
            value={`RWF ${formatCurrency(purchases.reduce((acc, p) => acc + p.amount, 0))}`}
            icon={<TrendingUp size={32} />}
            color="bg-blue-600"
          />
          <VisualStatCard 
            title="Inventory" 
            value={`${products.length} Items`}
            icon={<Package size={32} />}
            color="bg-orange-600"
          />
          <VisualStatCard 
            title="Customers" 
            value={new Set(purchases.map(p => p.customerId)).size}
            icon={<Users size={32} />}
            color="bg-indigo-600"
          />
        </div>

        {/* Visual Charts Placeholder */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card p-8 bg-white dark:bg-neutral-900 border-none shadow-xl shadow-neutral-200/50 dark:shadow-none">
            <div className="flex items-center justify-between mb-8">
              <h3 className="text-xl font-black tracking-tight">Sales Performance</h3>
              <div className="flex gap-2">
                <div className="w-3 h-3 rounded-full bg-orange-500"></div>
                <div className="w-3 h-3 rounded-full bg-blue-500"></div>
              </div>
            </div>
            <div className="h-64 flex items-end gap-4">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="flex-1 flex flex-col gap-2">
                  <div className="flex-1 bg-neutral-100 dark:bg-neutral-800 rounded-2xl relative overflow-hidden">
                    <motion.div 
                      initial={{ height: 0 }}
                      animate={{ height: `${Math.random() * 80 + 20}%` }}
                      className="absolute bottom-0 w-full bg-orange-500 rounded-t-2xl"
                    />
                  </div>
                  <span className="text-[10px] font-black text-neutral-400 text-center">Day {i+1}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-8 bg-white dark:bg-neutral-900 border-none shadow-xl shadow-neutral-200/50 dark:shadow-none">
            <div className="flex items-center justify-between mb-8">
              <h3 className="text-xl font-black tracking-tight">Top Products</h3>
              <button className="text-orange-600 font-bold text-xs">View All</button>
            </div>
            <div className="space-y-6">
              {products.slice(0, 4).map((p, i) => (
                <div key={p.id} className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center font-black text-neutral-400">
                    {i + 1}
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between mb-1">
                      <span className="text-sm font-bold">{p.name}</span>
                      <span className="text-sm font-black">RWF {formatCurrency(p.price)}</span>
                    </div>
                    <div className="h-1.5 w-full bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${Math.random() * 60 + 40}%` }}></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Welcome Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-neutral-100 tracking-tight">Shop Insights</h2>
          <p className="text-neutral-400 dark:text-neutral-500 font-medium">Real-time performance of your business</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <p className="text-[10px] font-black text-neutral-400 dark:text-neutral-500 uppercase tracking-widest leading-none mb-1">Wallet Balance</p>
            <p className="text-lg font-black text-slate-900 dark:text-neutral-100 leading-none">RWF {formatCurrency(userData?.walletBalance || 0)}</p>
          </div>
          <div className="w-12 h-12 bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 rounded-2xl flex items-center justify-center shadow-sm">
            <Wallet size={24} />
          </div>
        </div>
      </div>

      {/* Upgrade Banner */}
      {userData?.tier === 'free' && (
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-3xl p-8 text-white relative overflow-hidden group"
        >
          <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2 text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start gap-2 text-orange-500 font-black uppercase tracking-[0.2em] text-[10px]">
                <Sparkles size={14} /> Limited Offer
              </div>
              <h3 className="text-2xl font-black">Upgrade to Premium Access</h3>
              <p className="text-white/60 text-sm max-w-md">
                Unlock advanced analytics, unlimited products, team management, and priority support to scale your business.
              </p>
            </div>
            <button 
              onClick={handleUpgrade}
              disabled={upgrading}
              className="px-8 py-4 bg-orange-600 hover:bg-orange-700 text-white rounded-2xl font-black text-sm uppercase tracking-widest transition-all shadow-xl shadow-orange-900/40 flex items-center gap-2 disabled:opacity-50"
            >
              {upgrading ? <Loader2 className="animate-spin" /> : <><Zap size={18} /> Upgrade Now</>}
            </button>
          </div>
          <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-orange-600/10 rounded-full blur-3xl group-hover:bg-orange-600/20 transition-colors"></div>
        </motion.div>
      )}

      {/* Main Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Revenue Bento Item */}
        {userData?.features?.includes('analytics_pro') && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bento-item lg:col-span-2 bg-slate-900 text-white border-none"
          >
            <div className="relative z-10 flex flex-col h-full justify-between">
              <div>
                <p className="micro-label text-white/40 mb-2">Revenue Growth</p>
                <div className="flex items-baseline gap-2">
                  <h3 className="text-5xl font-black">+24.8%</h3>
                  <span className="text-green-400 text-xs font-bold flex items-center gap-0.5">
                    <ArrowUpRight size={14} /> 12%
                  </span>
                </div>
              </div>
              
              <div className="flex gap-1.5 items-end h-24 mt-8">
                {Array.from({ length: 24 }).map((_, i) => (
                  <div 
                    key={i} 
                    className="flex-1 bg-white/10 rounded-t-sm transition-all hover:bg-orange-500"
                    style={{ height: `${Math.random() * 80 + 20}%` }}
                  />
                ))}
              </div>
            </div>
            <div className="absolute -right-20 -top-20 w-64 h-64 bg-orange-600/20 rounded-full blur-3xl"></div>
          </motion.div>
        )}

        {/* Inventory Status Bento Item */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className={cn(
            "bento-item",
            lowStockProducts.length > 0 
              ? "border-red-100 dark:border-red-900/30 bg-red-50/30 dark:bg-red-900/10" 
              : "border-green-100 dark:border-green-900/30 bg-green-50/30 dark:bg-green-900/10"
          )}
        >
          <div className="flex items-center justify-between mb-4">
            <p className="micro-label">Inventory</p>
            {lowStockProducts.length > 0 ? (
              <AlertTriangle className="text-red-600 dark:text-red-400" size={18} />
            ) : (
              <VerifiedIcon className="text-green-600 dark:text-green-400" size={18} />
            )}
          </div>
          
          <div className="mt-auto">
            <h4 className="text-3xl font-black text-slate-900 dark:text-neutral-100">
              {products.length - lowStockProducts.length}
              <span className="text-sm text-neutral-400 dark:text-neutral-500 font-bold ml-1">/ {products.length}</span>
            </h4>
            <p className="text-[10px] font-bold text-neutral-500 dark:text-neutral-500 uppercase tracking-wider mt-1">Items in Stock</p>
          </div>

          {lowStockProducts.length > 0 && (
            <div className="mt-4 pt-4 border-t border-red-100 dark:border-red-900/30 space-y-2">
              {lowStockProducts.slice(0, 2).map(p => (
                <div key={p.id} className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-600 dark:text-neutral-400 font-bold truncate max-w-[80px]">{p.name}</span>
                  <span className="font-black text-red-600 dark:text-red-400">{p.stock} left</span>
                </div>
              ))}
            </div>
          )}
        </motion.div>

        {/* Customers Bento Item */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          onClick={() => setActiveTab('customers')}
          className="bento-item bg-indigo-50/30 dark:bg-indigo-900/10 border-indigo-100 dark:border-indigo-900/30 cursor-pointer hover:scale-[1.02] transition-all"
        >
          <div className="flex items-center justify-between mb-4">
            <p className="micro-label text-indigo-400 dark:text-indigo-500">Customers</p>
            <Users className="text-indigo-600 dark:text-indigo-400" size={18} />
          </div>
          <div className="mt-auto">
            <h4 className="text-3xl font-black text-slate-900 dark:text-neutral-100">
              {new Set(purchases.map(p => p.customerId)).size}
            </h4>
            <div className="flex items-center gap-1 text-green-600 dark:text-green-400 text-[10px] font-bold mt-1">
              <ArrowUpRight size={12} /> +8% this week
            </div>
          </div>
          
          <div className="flex -space-x-2 mt-4">
            {Array.from({ length: Math.min(4, new Set(purchases.map(p => p.customerId)).size) }).map((_, i) => (
              <div key={i} className="w-8 h-8 rounded-full border-2 border-white dark:border-neutral-900 bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                <img src={`https://picsum.photos/seed/${i + 20}/32/32`} alt="User" referrerPolicy="no-referrer" />
              </div>
            ))}
            {new Set(purchases.map(p => p.customerId)).size > 4 && (
              <div className="w-8 h-8 rounded-full border-2 border-white dark:border-neutral-900 bg-indigo-600 text-white flex items-center justify-center text-[10px] font-bold">
                +{new Set(purchases.map(p => p.customerId)).size - 4}
              </div>
            )}
          </div>
        </motion.div>

        {/* Loyalty Bento Item */}
        {userData?.features?.includes('loyalty_engine') && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            onClick={() => setActiveTab('incentives')}
            className="bento-item bg-purple-50/30 dark:bg-purple-900/10 border-purple-100 dark:border-purple-900/30 cursor-pointer hover:scale-[1.02] transition-all"
          >
            <div className="flex items-center justify-between mb-4">
              <p className="micro-label text-purple-400 dark:text-purple-500">Loyalty</p>
              <Sparkles className="text-purple-600 dark:text-purple-400" size={18} />
            </div>
            <div className="mt-auto">
              <h4 className="text-3xl font-black text-slate-900 dark:text-neutral-100">
                {(userData?.loyaltyPointsIssued || 0).toLocaleString()}
              </h4>
              <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider mt-1">Points Issued</p>
            </div>
          </motion.div>
        )}

        {/* Tax Compliance Bento Item */}
        {userData?.features?.includes('tax_compliance') && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.28 }}
            onClick={() => setActiveTab('accounting')}
            className="bento-item bg-emerald-50/30 dark:bg-emerald-900/10 border-emerald-100 dark:border-emerald-900/30 cursor-pointer hover:scale-[1.02] transition-all"
          >
            <div className="flex items-center justify-between mb-4">
              <p className="micro-label text-emerald-400 dark:text-emerald-500">Tax Status</p>
              <VerifiedIcon className="text-emerald-600 dark:text-emerald-400" size={18} />
            </div>
            <div className="mt-auto">
              <h4 className="text-xl font-black text-slate-900 dark:text-neutral-100">Compliant</h4>
              <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider mt-1">RRA Connected</p>
            </div>
          </motion.div>
        )}

        {/* Quick Actions Bento Item */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bento-item lg:col-span-2 bg-gradient-to-br from-orange-500 to-orange-600 text-white border-none"
        >
          <div className="relative z-10">
            <p className="micro-label text-white/60 mb-4">Quick Actions</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { icon: ShoppingBag, label: "New Sale", color: "bg-white/20" },
                { icon: Zap, label: "Restock", color: "bg-white/20" },
                { icon: Users, label: "Staff", color: "bg-white/20" },
                { icon: TrendingUp, label: "Reports", color: "bg-white/20" }
              ].map((action, i) => (
                <button 
                  key={i}
                  className={cn(
                    "flex flex-col items-center justify-center gap-2 p-4 rounded-2xl transition-all hover:scale-105 active:scale-95",
                    action.color
                  )}
                >
                  <action.icon size={20} />
                  <span className="text-[10px] font-black uppercase tracking-widest">{action.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-white/10 rounded-full blur-3xl"></div>
        </motion.div>

        {/* Recent Sales Bento Item */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bento-item lg:col-span-2"
        >
          <div className="flex items-center justify-between mb-6">
            <p className="micro-label">Recent Sales</p>
            <button 
              onClick={() => setActiveTab('purchases')}
              className="text-orange-600 dark:text-orange-400 text-[10px] font-black uppercase tracking-widest hover:underline"
            >
              View All
            </button>
          </div>
          <div className="space-y-3">
            {purchases.slice(0, 3).map((sale) => (
              <div key={sale.id} className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-100 dark:border-neutral-800 hover:border-orange-200 dark:hover:border-orange-900/50 transition-all group">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white dark:bg-neutral-800 rounded-xl flex items-center justify-center shadow-sm group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">
                    <ShoppingBag size={18} />
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 dark:text-neutral-100 text-xs">{sale.customerName || `Sale #${sale.id.slice(-6).toUpperCase()}`}</p>
                    <p className="data-value text-[10px] dark:text-neutral-500">{sale.productName || 'Multiple items'}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-black text-slate-900 dark:text-neutral-100 text-xs">RWF {formatCurrency(sale.amount)}</p>
                  <p className="text-[9px] text-green-600 dark:text-green-400 font-black uppercase tracking-tighter">{sale.status || 'Completed'}</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
