import React, { useState } from 'react';
import { Zap, ShieldCheck, CheckCircle2, Star, Rocket, MessageSquare, TrendingUp, User } from 'lucide-react';
import { motion } from 'motion/react';
import { db } from '../../firebase';
import { doc, updateDoc } from 'firebase/firestore';

export default function TraderUpgrade({ traderId, currentTier, isTrialActive, onUpgrade }: { traderId: string, currentTier: string, isTrialActive: boolean, onUpgrade: () => void }) {
  const [loading, setLoading] = useState(false);

  const handleUpgrade = async () => {
    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', traderId), {
        tier: 'premium'
      });
      onUpgrade();
    } catch (error) {
      console.error("Upgrade error:", error);
    } finally {
      setLoading(false);
    }
  };

  if (currentTier === 'premium') {
    return (
      <div className="bg-gradient-to-br from-orange-600 to-orange-700 p-8 rounded-[3rem] text-white shadow-xl shadow-orange-200 relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10">
          <ShieldCheck size={160} />
        </div>
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center">
              <Star className="text-white" size={28} />
            </div>
            <div>
              <h3 className="text-2xl font-black tracking-tight leading-none">Premium Business Tier</h3>
              <p className="text-orange-100 text-sm font-bold mt-1 uppercase tracking-widest">
                {isTrialActive ? "30-Day Free Trial Active" : "Active Subscription"}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { icon: MessageSquare, label: "AI Business Agent", desc: "Autonomous operations active" },
              { icon: TrendingUp, label: "Advanced Analytics", desc: "Deep market intelligence" },
              { icon: User, label: "Payroll Management", desc: "Automated staff payments" }
            ].map((feature, i) => (
              <div key={i} className="bg-white/10 backdrop-blur-sm p-4 rounded-2xl border border-white/10">
                <feature.icon size={20} className="mb-2" />
                <p className="font-black text-sm">{feature.label}</p>
                <p className="text-[10px] text-orange-100 font-bold">{feature.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white p-10 rounded-[3rem] border-2 border-orange-100 shadow-xl shadow-orange-50 relative overflow-hidden group">
      <div className="absolute top-0 right-0 p-10 opacity-5 group-hover:opacity-10 transition-opacity">
        <Rocket size={200} />
      </div>
      <div className="relative z-10 max-w-2xl">
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-orange-100 text-orange-600 rounded-full text-xs font-black uppercase tracking-widest mb-6">
          <Zap size={14} /> Recommended for Growth
        </div>
        <h3 className="text-4xl font-black text-neutral-900 tracking-tight mb-4">
          Unlock the Power of <span className="text-orange-600">AI Agents</span>
        </h3>
        <p className="text-neutral-500 font-medium text-lg mb-8 leading-relaxed">
          Upgrade to the Premium Tier to transform your AI Assistant into a full-scale 
          <span className="text-neutral-900 font-bold"> Business Agent</span>. Let AI handle your inventory, 
          manage payroll, and provide deep strategic insights.
        </p>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-10">
          {[
            "Autonomous Inventory Management",
            "Advanced Sales Forecasting",
            "Automated Payroll System",
            "Priority Support & Security",
            "Custom Business Reports",
            "Real-time Market Analytics"
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="w-5 h-5 bg-green-100 text-green-600 rounded-full flex items-center justify-center shrink-0">
                <CheckCircle2 size={12} strokeWidth={3} />
              </div>
              <span className="text-sm font-bold text-neutral-700">{item}</span>
            </div>
          ))}
        </div>

        <button 
          onClick={handleUpgrade}
          disabled={loading}
          className="px-10 py-5 bg-orange-600 text-white rounded-2xl font-black text-lg hover:bg-orange-700 transition-all shadow-lg shadow-orange-200 flex items-center gap-3 disabled:opacity-50"
        >
          {loading ? (
            <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1 }}>
              <Zap size={24} />
            </motion.div>
          ) : (
            <Zap size={24} />
          )}
          Upgrade to Premium Agent
        </button>
        <p className="text-neutral-400 text-xs font-bold mt-4 italic">
          Join 500+ Rwandan traders scaling with ESOKO AI.
        </p>
      </div>
    </div>
  );
}
