import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { db, auth } from '../firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowRight, 
  ArrowLeft, 
  CheckCircle2, 
  Store, 
  ShoppingBag, 
  Truck, 
  Smartphone, 
  Globe, 
  Zap,
  TrendingUp,
  ShieldCheck,
  Package
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import Logo from '../components/Logo';

type Step = 1 | 2 | 3 | 4 | 5;

export default function OnboardingPage() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>(1);
  const [loading, setLoading] = useState(false);
  const [userData, setUserData] = useState<any>(null);
  
  const [surveyData, setSurveyData] = useState({
    businessType: '',
    businessSize: '',
    primaryDevice: 'Smartphone',
    interests: [] as string[],
    district: '',
    shoppingHabit: '',
    savingsGoal: false,
    dashboardPreference: 'classic',
  });

  useEffect(() => {
    if (!auth.currentUser) {
      navigate('/login');
      return;
    }
    const fetchUser = async () => {
      const userDoc = await (await import('firebase/firestore')).getDoc(doc(db, 'users', auth.currentUser!.uid));
      if (userDoc.exists()) {
        setUserData(userDoc.data());
      }
    };
    fetchUser();
  }, [navigate]);

  const handleComplete = async () => {
    if (!auth.currentUser || !userData) return;
    setLoading(true);
    try {
      const userRef = doc(db, 'users', auth.currentUser.uid);
      
      // Map survey data to features
      const suggestedFeatures = [...(userData.features || [])];
      
      if (userData.role === 'trader') {
        if (surveyData.businessSize === 'Large' || surveyData.businessSize === 'Medium') {
          suggestedFeatures.push('analytics_pro', 'inventory_advanced', 'team_management');
        }
        if (surveyData.businessType === 'Wholesaler') {
          suggestedFeatures.push('supply_chain');
        }
        if (surveyData.primaryDevice === 'Smartphone') {
          suggestedFeatures.push('mobile_pos');
        }
        if (surveyData.interests.includes('sales')) suggestedFeatures.push('loyalty_engine');
        if (surveyData.interests.includes('stock')) suggestedFeatures.push('inventory_advanced');
        if (surveyData.interests.includes('compliance')) suggestedFeatures.push('tax_compliance');
      } else {
        // Customer features
        if (surveyData.savingsGoal) suggestedFeatures.push('analytics_pro');
        if (surveyData.interests.includes('deals')) suggestedFeatures.push('loyalty_engine');
      }

      // Remove duplicates
      const uniqueFeatures = Array.from(new Set(suggestedFeatures));

      await updateDoc(userRef, {
        ...surveyData,
        features: uniqueFeatures,
        onboardingComplete: true
      });

      navigate(`/${userData.role}`);
    } catch (err) {
      console.error("Onboarding error:", err);
    } finally {
      setLoading(false);
    }
  };

  const toggleInterest = (interest: string) => {
    setSurveyData(prev => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter(i => i !== interest)
        : [...prev.interests, interest]
    }));
  };

  if (!userData) return null;

  const isTrader = userData.role === 'trader';

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 flex flex-col items-center justify-center p-4 transition-colors duration-300">
      <div className="max-w-2xl w-full">
        <div className="text-center mb-8">
          <Logo className="justify-center mb-6" />
          <div className="flex justify-center gap-2 mb-4">
            {[1, 2, 3, 4].map((s) => (
              <div 
                key={s} 
                className={`h-1.5 rounded-full transition-all ${step >= s ? 'w-8 bg-orange-600' : 'w-4 bg-neutral-200 dark:bg-neutral-800'}`}
              />
            ))}
          </div>
          <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
            {t.onboarding.step} {step} {t.onboarding.of} 4
          </p>
        </div>

        <div className="bg-white dark:bg-neutral-900 p-8 rounded-[2.5rem] shadow-xl shadow-neutral-200 dark:shadow-none border border-neutral-100 dark:border-neutral-800 relative overflow-hidden">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <h2 className="text-3xl font-black text-neutral-900 dark:text-white tracking-tight">
                    {isTrader ? t.onboarding.businessType : t.onboarding.shoppingHabits}
                  </h2>
                  <p className="text-neutral-500 dark:text-neutral-400">{t.onboarding.subtitle}</p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {isTrader ? (
                    [
                      { id: 'Retailer', icon: <Store />, label: t.onboarding.traderTitle },
                      { id: 'Wholesaler', icon: <Truck />, label: 'Wholesaler / Distributor' },
                      { id: 'Market stall', icon: <ShoppingBag />, label: 'Market Stall / Vendor' },
                      { id: 'Service Provider', icon: <Zap />, label: 'Service Provider' }
                    ].map((item) => (
                      <button
                        key={item.id}
                        onClick={() => setSurveyData({ ...surveyData, businessType: item.id })}
                        className={`p-5 rounded-2xl border-2 transition-all flex items-center gap-4 text-left ${surveyData.businessType === item.id ? 'border-orange-600 bg-orange-50 dark:bg-orange-900/20 text-orange-600' : 'border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 text-neutral-600 dark:text-neutral-400 hover:border-orange-200 dark:hover:border-orange-900/30'}`}
                      >
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${surveyData.businessType === item.id ? 'bg-orange-600 text-white' : 'bg-white dark:bg-neutral-800 text-neutral-400'}`}>
                          {item.icon}
                        </div>
                        <span className="font-bold">{item.label}</span>
                      </button>
                    ))
                  ) : (
                    [
                      { id: 'daily', label: 'Daily', desc: 'I buy small items every day' },
                      { id: 'weekly', label: 'Weekly', desc: 'I do a big shop once a week' },
                      { id: 'monthly', label: 'Monthly', desc: 'I stock up once a month' },
                      { id: 'occasional', label: 'Occasional', desc: 'I only shop when I need something specific' }
                    ].map((item) => (
                      <button
                        key={item.id}
                        onClick={() => setSurveyData({ ...surveyData, shoppingHabit: item.id })}
                        className={`p-5 rounded-2xl border-2 transition-all flex flex-col gap-1 text-left ${surveyData.shoppingHabit === item.id ? 'border-orange-600 bg-orange-50 dark:bg-orange-900/20 text-orange-600' : 'border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 text-neutral-600 dark:text-neutral-400 hover:border-orange-200 dark:hover:border-orange-900/30'}`}
                      >
                        <span className="font-bold">{item.label}</span>
                        <span className="text-xs opacity-60">{item.desc}</span>
                      </button>
                    ))
                  )}
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <h2 className="text-3xl font-black text-neutral-900 dark:text-white tracking-tight">
                    {isTrader ? 'Business Size' : 'Savings Goals'}
                  </h2>
                  <p className="text-neutral-500 dark:text-neutral-400">
                    {isTrader ? 'How large is your operation?' : 'Do you want to track your spending and set savings goals?'}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {isTrader ? (
                    [
                      { id: 'Small', label: 'Small (1-2 employees)', desc: 'Perfect for individual vendors' },
                      { id: 'Medium', label: 'Medium (3-10 employees)', desc: 'Growing businesses' },
                      { id: 'Large', label: 'Large (10+ employees)', desc: 'Enterprise level operations' }
                    ].map((item) => (
                      <button
                        key={item.id}
                        onClick={() => setSurveyData({ ...surveyData, businessSize: item.id })}
                        className={`p-5 rounded-2xl border-2 transition-all flex flex-col gap-1 text-left ${surveyData.businessSize === item.id ? 'border-orange-600 bg-orange-50 dark:bg-orange-900/20 text-orange-600' : 'border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 text-neutral-600 dark:text-neutral-400 hover:border-orange-200 dark:hover:border-orange-900/30'}`}
                      >
                        <span className="font-bold">{item.label}</span>
                        <span className="text-xs opacity-60">{item.desc}</span>
                      </button>
                    ))
                  ) : (
                    [
                      { id: true, label: 'Yes, help me save', desc: 'I want to set budgets and track my progress' },
                      { id: false, label: 'No, just payments', desc: 'I only want to use the wallet for quick transactions' }
                    ].map((item) => (
                      <button
                        key={String(item.id)}
                        onClick={() => setSurveyData({ ...surveyData, savingsGoal: item.id })}
                        className={`p-5 rounded-2xl border-2 transition-all flex flex-col gap-1 text-left ${surveyData.savingsGoal === item.id ? 'border-orange-600 bg-orange-50 dark:bg-orange-900/20 text-orange-600' : 'border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 text-neutral-600 dark:text-neutral-400 hover:border-orange-200 dark:hover:border-orange-900/30'}`}
                      >
                        <span className="font-bold">{item.label}</span>
                        <span className="text-xs opacity-60">{item.desc}</span>
                      </button>
                    ))
                  )}
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <h2 className="text-3xl font-black text-neutral-900 dark:text-white tracking-tight">Primary Device</h2>
                  <p className="text-neutral-500 dark:text-neutral-400">Which device do you use most for ESOKO?</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {[
                    { id: 'Smartphone', icon: <Smartphone />, label: 'Smartphone' },
                    { id: 'Computer', icon: <Globe />, label: 'Computer / Laptop' }
                  ].map((item) => (
                    <button
                      key={item.id}
                      onClick={() => setSurveyData({ ...surveyData, primaryDevice: item.id })}
                      className={`p-8 rounded-3xl border-2 transition-all flex flex-col items-center gap-4 text-center ${surveyData.primaryDevice === item.id ? 'border-orange-600 bg-orange-50 dark:bg-orange-900/20 text-orange-600' : 'border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 text-neutral-600 dark:text-neutral-400 hover:border-orange-200 dark:hover:border-orange-900/30'}`}
                    >
                      <div className={`w-16 h-16 rounded-2xl flex items-center justify-center ${surveyData.primaryDevice === item.id ? 'bg-orange-600 text-white' : 'bg-white dark:bg-neutral-800 text-neutral-400'}`}>
                        {item.icon}
                      </div>
                      <span className="font-bold">{item.label}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 4 && (
              <motion.div
                key="step4"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <h2 className="text-3xl font-black text-neutral-900 dark:text-white tracking-tight">Interests & Goals</h2>
                  <p className="text-neutral-500 dark:text-neutral-400">Select what you want to achieve with ESOKO.</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {(isTrader ? [
                    { id: 'sales', icon: <TrendingUp size={16} />, label: 'Increase Sales' },
                    { id: 'stock', icon: <Package size={16} />, label: 'Manage Stock' },
                    { id: 'compliance', icon: <ShieldCheck size={16} />, label: 'Tax Compliance' },
                    { id: 'payments', icon: <Zap size={16} />, label: 'Digital Payments' }
                  ] : [
                    { id: 'deals', icon: <TrendingUp size={16} />, label: 'Find Best Deals' },
                    { id: 'savings', icon: <ShieldCheck size={16} />, label: 'Save Money' },
                    { id: 'convenience', icon: <Smartphone size={16} />, label: 'Fast Payments' },
                    { id: 'security', icon: <ShieldCheck size={16} />, label: 'Secure Wallet' }
                  ]).map((item) => (
                    <button
                      key={item.id}
                      onClick={() => toggleInterest(item.id)}
                      className={`p-4 rounded-2xl border-2 transition-all flex items-center gap-3 text-left ${surveyData.interests.includes(item.id) ? 'border-orange-600 bg-orange-50 dark:bg-orange-900/20 text-orange-600' : 'border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 text-neutral-600 dark:text-neutral-400 hover:border-orange-200 dark:hover:border-orange-900/30'}`}
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${surveyData.interests.includes(item.id) ? 'bg-orange-600 text-white' : 'bg-white dark:bg-neutral-800 text-neutral-400'}`}>
                        {item.icon}
                      </div>
                      <span className="font-bold text-xs">{item.label}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 5 && (
              <motion.div
                key="step5"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <h2 className="text-3xl font-black text-neutral-900 dark:text-white tracking-tight">
                    {t.onboarding.dashboardPreference}
                  </h2>
                  <p className="text-neutral-500 dark:text-neutral-400">
                    Choose the layout that works best for you.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {(isTrader ? [
                    { id: 'classic', label: t.onboarding.classic, desc: 'Standard balanced layout' },
                    { id: 'compact', label: t.onboarding.compact, desc: 'High data density, less scrolling' },
                    { id: 'visual', label: t.onboarding.visual, desc: 'Focus on charts and images' },
                  ] : [
                    { id: 'simple', label: t.onboarding.simple, desc: 'Clean, focus on payments' },
                    { id: 'full', label: t.onboarding.full, desc: 'All features at a glance' },
                    { id: 'social', label: t.onboarding.social, desc: 'Focus on rewards and community' },
                  ]).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => setSurveyData({ ...surveyData, dashboardPreference: opt.id })}
                      className={`p-5 rounded-2xl border-2 transition-all flex flex-col gap-1 text-left ${surveyData.dashboardPreference === opt.id ? 'border-orange-600 bg-orange-50 dark:bg-orange-900/20 text-orange-600' : 'border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 text-neutral-600 dark:text-neutral-400 hover:border-orange-200 dark:hover:border-orange-900/30'}`}
                    >
                      <span className="font-bold">{opt.label}</span>
                      <span className="text-xs opacity-60">{opt.desc}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-10 flex items-center justify-between gap-4">
            {step > 1 && (
              <button
                onClick={() => setStep((step - 1) as Step)}
                className="px-6 py-4 bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 rounded-2xl font-bold hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-all flex items-center gap-2"
              >
                <ArrowLeft size={20} /> {t.onboarding.back}
              </button>
            )}
            
            <button
              onClick={() => {
                if (step < 5) setStep((step + 1) as Step);
                else handleComplete();
              }}
              disabled={loading || (step === 1 && (isTrader ? !surveyData.businessType : !surveyData.shoppingHabit)) || (step === 2 && (isTrader ? !surveyData.businessSize : surveyData.savingsGoal === undefined))}
              className="flex-1 py-4 bg-orange-600 text-white rounded-2xl font-bold hover:bg-orange-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg shadow-orange-900/20"
            >
              {loading ? (
                <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  {step === 5 ? t.onboarding.complete : t.onboarding.next} 
                  {step === 5 ? <CheckCircle2 size={20} /> : <ArrowRight size={20} />}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
