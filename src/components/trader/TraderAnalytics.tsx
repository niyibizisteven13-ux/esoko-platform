import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell, Legend } from 'recharts';
import { TrendingUp, DollarSign, PieChart as PieChartIcon, Calendar, Sparkles, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';
import { formatCurrency } from '../../lib/utils';

interface AnalyticsData {
  monthlyRevenue: { month: string; revenue: number }[];
  dailySales: { date: string; sales: number }[];
  topProducts: { name: string; value: number }[];
  expenseBreakdown: { name: string; value: number }[];
  vatSummary: {
    totalSales: number;
    totalVat: number;
    payableToRRA: number;
  };
}

interface TraderAnalyticsProps {
  data?: AnalyticsData;
  purchases?: any[];
  products?: any[];
  onGenerateIntelligence?: () => Promise<string>;
}

const COLORS = ['#F97316', '#3B82F6', '#8B5CF6', '#10B981', '#EF4444'];

export default function TraderAnalytics({ data, onGenerateIntelligence }: TraderAnalyticsProps) {
  const { t } = useLanguage();
  const [intelligence, setIntelligence] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const handleGenerate = async () => {
    if (!onGenerateIntelligence) return;
    setLoading(true);
    try {
      const res = await onGenerateIntelligence();
      setIntelligence(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <div className="space-y-6">
      {/* Market Intelligence Section */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-br from-neutral-900 to-neutral-800 p-6 rounded-[2rem] text-white shadow-xl relative overflow-hidden group"
      >
        <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-opacity">
          <Sparkles size={120} />
        </div>
        <div className="relative z-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-orange-600 rounded-xl flex items-center justify-center shadow-lg shadow-orange-900/20">
                <Sparkles size={24} />
              </div>
              <div>
                <h3 className="text-xl font-black tracking-tight">Deep Market Intelligence</h3>
                <p className="text-neutral-400 text-[10px] font-bold uppercase tracking-widest mt-0.5">AI-Powered Strategic Insights</p>
              </div>
            </div>
            <button 
              onClick={handleGenerate}
              disabled={loading}
              className="px-6 py-3 bg-white text-neutral-900 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-orange-50 transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {loading ? <Loader2 className="animate-spin" size={16} /> : <TrendingUp size={16} />}
              {intelligence ? "Refresh Intelligence" : "Generate Deep Insights"}
            </button>
          </div>

          {intelligence ? (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-white/5 backdrop-blur-md border border-white/10 p-6 rounded-2xl"
            >
              <div className="prose prose-invert max-w-none">
                <p className="text-neutral-300 leading-relaxed font-medium text-base whitespace-pre-wrap">
                  {intelligence}
                </p>
              </div>
            </motion.div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { label: "Predictive Analysis", desc: "Forecast future sales trends based on historical data patterns." },
                { label: "Competitor Benchmarking", desc: "Analyze your positioning relative to local market standards." },
                { label: "Inventory Optimization", desc: "Deep insights into stock rotation and reorder timing." }
              ].map((item, i) => (
                <div key={i} className="p-4 bg-white/5 border border-white/10 rounded-xl">
                  <p className="font-black text-orange-500 text-[10px] uppercase tracking-wider mb-1">{item.label}</p>
                  <p className="text-neutral-400 text-[10px] font-bold leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="lg:col-span-2 card p-8 bg-white dark:bg-neutral-900 border-neutral-100 dark:border-neutral-800"
        >
          <div className="flex items-center justify-between mb-8">
            <div>
              <p className="micro-label mb-1">{t.trader.monthlyRevenue}</p>
              <h3 className="text-2xl font-black text-slate-900 dark:text-neutral-100">Performance Index</h3>
            </div>
            <select className="bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl px-4 py-2 text-[10px] font-black uppercase tracking-widest outline-none focus:ring-2 focus:ring-orange-500 text-neutral-600 dark:text-neutral-400">
              <option>{t.trader.last6Months}</option>
              <option>{t.trader.last12Months}</option>
            </select>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.monthlyRevenue || []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" className="dark:stroke-neutral-800" />
                <XAxis 
                  dataKey="month" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700 }} 
                  dy={10}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700 }}
                  tickFormatter={(value) => `RWF ${value / 1000}k`}
                />
                <Tooltip
                  contentStyle={{ 
                    backgroundColor: '#0f172a', 
                    borderRadius: '16px', 
                    border: 'none', 
                    boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)',
                    color: '#fff'
                  }}
                  itemStyle={{ color: '#fb923c', fontWeight: 800, fontSize: '12px' }}
                  labelStyle={{ color: '#94a3b8', fontWeight: 700, fontSize: '10px', marginBottom: '4px' }}
                  cursor={{ fill: '#f8fafc' }}
                />
                <Bar dataKey="revenue" fill="#f97316" radius={[6, 6, 0, 0]} barSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1 }}
          className="bg-white dark:bg-neutral-900 p-6 rounded-2xl shadow-sm border border-neutral-100 dark:border-neutral-800"
        >
          <div className="flex items-center gap-2 mb-6">
            <div className="w-8 h-8 bg-purple-100 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 rounded-lg flex items-center justify-center">
              <PieChartIcon size={18} />
            </div>
            <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">{t.trader.topProducts}</h3>
          </div>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.topProducts || []}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={70}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {(data?.topProducts || []).map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" align="center" iconType="circle" wrapperStyle={{ fontSize: '10px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15 }}
          className="bg-white dark:bg-neutral-900 p-6 rounded-2xl shadow-sm border border-neutral-100 dark:border-neutral-800"
        >
          <div className="flex items-center gap-2 mb-6">
            <div className="w-8 h-8 bg-red-100 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg flex items-center justify-center">
              <PieChartIcon size={18} />
            </div>
            <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">Expense Breakdown</h3>
          </div>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.expenseBreakdown || []}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={70}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {(data?.expenseBreakdown || []).map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" align="center" iconType="circle" wrapperStyle={{ fontSize: '10px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
          className="bg-white dark:bg-neutral-900 p-8 rounded-3xl shadow-sm border border-neutral-100 dark:border-neutral-800"
        >
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 bg-green-100 dark:bg-green-900/20 text-green-600 dark:text-green-400 rounded-xl flex items-center justify-center">
              <Calendar size={20} />
            </div>
            <h3 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">{t.trader.dailySalesTrend}</h3>
          </div>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.dailySales || []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" className="dark:stroke-neutral-800" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                <Tooltip />
                <Line type="monotone" dataKey="sales" stroke="#10B981" strokeWidth={3} dot={{ fill: '#10B981', r: 4 }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.3 }}
          className="bg-orange-600 p-8 rounded-3xl shadow-xl text-white relative overflow-hidden"
        >
          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-white/20 backdrop-blur-md rounded-xl flex items-center justify-center">
                <DollarSign size={20} />
              </div>
              <h3 className="text-xl font-bold">{t.trader.vatSummary} (RRA)</h3>
            </div>
            <div className="space-y-6">
              <div className="flex justify-between items-end">
                <p className="text-orange-100 font-medium">{t.trader.totalTaxableSales}</p>
                <p className="text-2xl font-bold">RWF {formatCurrency(data.vatSummary.totalSales)}</p>
              </div>
              <div className="flex justify-between items-end">
                <p className="text-orange-100 font-medium">{t.trader.totalVatCollected} (18%)</p>
                <p className="text-2xl font-bold">RWF {formatCurrency(data.vatSummary.totalVat)}</p>
              </div>
              <div className="pt-6 border-t border-white/20 flex justify-between items-end">
                <div>
                  <p className="text-orange-100 font-bold text-sm uppercase tracking-wider">{t.trader.payableToRRA}</p>
                  <p className="text-4xl font-black mt-1">RWF {formatCurrency(data.vatSummary.payableToRRA)}</p>
                </div>
                <button className="px-6 py-3 bg-white text-orange-600 rounded-xl font-bold hover:bg-orange-50 transition-all">
                  {t.trader.fileReturn}
                </button>
              </div>
            </div>
          </div>
          <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-white/10 rounded-full blur-3xl"></div>
        </motion.div>
      </div>
    </div>
  );
}
