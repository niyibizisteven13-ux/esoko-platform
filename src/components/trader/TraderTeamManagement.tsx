import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Plus, 
  LayoutDashboard, 
  TrendingUp, 
  ShieldAlert, 
  Zap, 
  UserPlus, 
  Key, 
  Eye, 
  BarChart3, 
  Target,
  Lock,
  Smartphone,
  CheckCircle2,
  XCircle,
  Activity
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db } from '../../firebase';
import { collection, query, where, onSnapshot, addDoc, updateDoc, doc, Timestamp, getDocs } from 'firebase/firestore';
import { useLanguage } from '../../context/LanguageContext';
import { cn, formatCurrency, toMillis } from '../../lib/utils';
import TraderPayroll from './TraderPayroll';

type TeamTab = 'command' | 'members' | 'tasks' | 'payroll' | 'growth' | 'onboarding';

export default function TraderTeamManagement({ traderId, tier }: { traderId: string, tier: string }) {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<TeamTab>('command');
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Trial logic
  const isPremium = tier === 'premium';
  const [hasUsedTrial, setHasUsedTrial] = useState(() => {
    return localStorage.getItem(`team_trial_used_${traderId}`) === 'true';
  });

  const handleUseTrial = () => {
    if (!isPremium && !hasUsedTrial) {
      setHasUsedTrial(true);
      localStorage.setItem(`team_trial_used_${traderId}`, 'true');
    }
  };

  useEffect(() => {
    const q = query(collection(db, 'team_members'), where('traderId', '==', traderId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setTeamMembers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    }, (err) => {
      console.error("Trader team listener error:", err);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [traderId]);

  if (!isPremium && hasUsedTrial) {
    return (
      <div className="bg-white p-12 rounded-[3rem] border-2 border-orange-100 shadow-xl shadow-orange-50 text-center max-w-2xl mx-auto">
        <div className="w-20 h-20 bg-orange-100 text-orange-600 rounded-3xl flex items-center justify-center mx-auto mb-8">
          <Lock size={40} />
        </div>
        <h3 className="text-3xl font-black text-neutral-900 mb-4">{t.team.upgradeToTeam}</h3>
        <p className="text-neutral-500 font-medium mb-8">
          Manage your growing team with professional tools. Track performance, automate payroll, and secure your business operations.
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

  const tabs: { id: TeamTab; label: string; icon: any }[] = [
    { id: 'command', label: t.team.commandCenter, icon: LayoutDashboard },
    { id: 'members', label: t.team.members, icon: Users },
    { id: 'tasks', label: t.team.tasks, icon: Target },
    { id: 'payroll', label: t.team.payroll, icon: Zap },
    { id: 'growth', label: t.team.growthTracking, icon: TrendingUp },
    { id: 'onboarding', label: t.team.onboarding, icon: UserPlus },
  ];

  return (
    <div className="space-y-8" onClick={handleUseTrial}>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black text-neutral-900 tracking-tight">{t.team.title}</h2>
          <p className="text-neutral-500 font-medium">Centralized oversight & team empowerment</p>
        </div>
        
        <div className="flex items-center gap-3 bg-white px-4 py-2 rounded-2xl border border-neutral-100 shadow-sm">
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
          <span className="text-xs font-black text-neutral-600 uppercase tracking-widest">
            {teamMembers.length} Active Members
          </span>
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

      <div className="min-h-[600px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === 'command' && <CommandCenter members={teamMembers} />}
            {activeTab === 'members' && <MembersList members={teamMembers} />}
            {activeTab === 'tasks' && <TasksManagement traderId={traderId} members={teamMembers} />}
            {activeTab === 'payroll' && <TraderPayroll traderId={traderId} />}
            {activeTab === 'growth' && <GrowthTracking members={teamMembers} />}
            {activeTab === 'onboarding' && <OnboardingView traderId={traderId} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function TasksManagement({ traderId, members }: { traderId: string, members: any[] }) {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<any[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    assignedTo: '',
    dueDate: '',
    priority: 'medium'
  });

  useEffect(() => {
    const q = query(collection(db, 'tasks'), where('traderId', '==', traderId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setTasks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => unsubscribe();
  }, [traderId]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await addDoc(collection(db, 'tasks'), {
        traderId,
        ...formData,
        status: 'pending',
        createdAt: Timestamp.now()
      });
      setShowAddForm(false);
      setFormData({ title: '', description: '', assignedTo: '', dueDate: '', priority: 'medium' });
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'text-red-600 bg-red-50';
      case 'medium': return 'text-orange-600 bg-orange-50';
      case 'low': return 'text-blue-600 bg-blue-50';
      default: return 'text-neutral-600 bg-neutral-50';
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center">
        <h4 className="text-xl font-black text-neutral-900 flex items-center gap-3">
          <Target size={24} className="text-orange-600" /> {t.team.tasks}
        </h4>
        <button 
          onClick={() => setShowAddForm(true)}
          className="px-6 py-3 bg-orange-600 text-white rounded-2xl font-black text-sm hover:bg-orange-700 transition-all shadow-lg shadow-orange-200 flex items-center gap-2"
        >
          <Plus size={20} /> {t.team.assignTask}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {tasks.map((task) => (
          <div key={task.id} className="bg-white p-6 rounded-3xl border-2 border-neutral-50 shadow-sm hover:border-orange-200 transition-all group">
            <div className="flex justify-between items-start mb-4">
              <span className={cn("px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest", getPriorityColor(task.priority))}>
                {task.priority}
              </span>
              <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
                {task.status}
              </span>
            </div>
            <h5 className="text-lg font-black text-neutral-900 mb-2">{task.title}</h5>
            <p className="text-sm text-neutral-500 font-medium mb-6 line-clamp-2">{task.description}</p>
            
            <div className="space-y-3 pt-4 border-t border-neutral-50">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{t.team.assignedTo}</span>
                <span className="text-xs font-bold text-neutral-900">{members.find(m => m.id === task.assignedTo)?.name || 'Unknown'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{t.team.dueDate}</span>
                <span className="text-xs font-bold text-red-600">{task.dueDate || 'No deadline'}</span>
              </div>
            </div>
          </div>
        ))}
        {tasks.length === 0 && (
          <div className="col-span-full py-20 text-center bg-white rounded-[3rem] border-2 border-dashed border-neutral-100">
            <Target size={48} className="mx-auto text-neutral-200 mb-4" />
            <p className="text-neutral-400 font-bold">{t.team.noTasks}</p>
          </div>
        )}
      </div>

      <AnimatePresence>
        {showAddForm && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-lg rounded-[2.5rem] p-8 shadow-2xl"
            >
              <div className="flex justify-between items-center mb-8">
                <h3 className="text-2xl font-black text-neutral-900">{t.team.assignTask}</h3>
                <button onClick={() => setShowAddForm(false)} className="p-2 text-neutral-400 hover:text-neutral-600">
                  <XCircle size={24} />
                </button>
              </div>

              <form onSubmit={handleCreateTask} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-black text-neutral-400 uppercase tracking-widest ml-1">{t.team.taskName}</label>
                  <input 
                    type="text" 
                    required
                    value={formData.title}
                    onChange={e => setFormData({...formData, title: e.target.value})}
                    className="w-full px-6 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold"
                    placeholder="e.g. Monthly Inventory Audit"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-black text-neutral-400 uppercase tracking-widest ml-1">Description</label>
                  <textarea 
                    required
                    value={formData.description}
                    onChange={e => setFormData({...formData, description: e.target.value})}
                    className="w-full px-6 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold min-h-[100px]"
                    placeholder="Describe the task details..."
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-black text-neutral-400 uppercase tracking-widest ml-1">{t.team.assignedTo}</label>
                    <select 
                      required
                      value={formData.assignedTo}
                      onChange={e => setFormData({...formData, assignedTo: e.target.value})}
                      className="w-full px-6 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold"
                    >
                      <option value="">Select Member</option>
                      {members.map(m => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-neutral-400 uppercase tracking-widest ml-1">{t.team.priority}</label>
                    <select 
                      value={formData.priority}
                      onChange={e => setFormData({...formData, priority: e.target.value})}
                      className="w-full px-6 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold"
                    >
                      <option value="low">{t.team.low}</option>
                      <option value="medium">{t.team.medium}</option>
                      <option value="high">{t.team.high}</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-black text-neutral-400 uppercase tracking-widest ml-1">{t.team.dueDate}</label>
                  <input 
                    type="date" 
                    required
                    value={formData.dueDate}
                    onChange={e => setFormData({...formData, dueDate: e.target.value})}
                    className="w-full px-6 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold"
                  />
                </div>

                <button 
                  type="submit"
                  disabled={loading}
                  className="w-full py-5 bg-orange-600 text-white rounded-2xl font-black text-lg hover:bg-orange-700 transition-all shadow-lg shadow-orange-200 flex items-center justify-center gap-3 disabled:opacity-50"
                >
                  {loading ? <Activity className="animate-spin" /> : <Plus size={24} />}
                  {loading ? "Creating..." : t.team.createTask}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function CommandCenter({ members }: { members: any[] }) {
  const { t } = useLanguage();
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <StatCard label="Team Productivity" value="94%" trend="+5%" icon={Activity} color="text-blue-600 bg-blue-50" />
        <StatCard label="Active Trades" value="12" trend="Live" icon={TrendingUp} color="text-green-600 bg-green-50" />
        <StatCard label="Risk Level" value="Low" trend="Safe" icon={ShieldAlert} color="text-orange-600 bg-orange-50" />
        <StatCard label="Team Revenue" value="RWF 4.2M" trend="+18%" icon={Zap} color="text-purple-600 bg-purple-50" />
      </div>

      <div className="bg-white rounded-[3rem] border-2 border-neutral-100 shadow-xl shadow-neutral-100/50 overflow-hidden">
        <div className="p-8 border-b border-neutral-100 flex justify-between items-center bg-neutral-50/50">
          <h4 className="text-xl font-black text-neutral-900 flex items-center gap-3">
            <Eye size={24} className="text-orange-600" /> {t.team.drillDown}
          </h4>
          <button className="px-4 py-2 bg-red-50 text-red-600 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-red-100 transition-all flex items-center gap-2">
            <ShieldAlert size={14} /> {t.team.killSwitch}
          </button>
        </div>
        <div className="p-8">
          <div className="space-y-4">
            {members.map((member, i) => (
              <div key={i} className="flex items-center justify-between p-6 bg-neutral-50 rounded-3xl border border-neutral-100 hover:border-orange-200 transition-all group">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-white border border-neutral-200 flex items-center justify-center font-black text-neutral-400 group-hover:text-orange-600 transition-colors">
                    {member.name?.[0] || 'M'}
                  </div>
                  <div>
                    <p className="font-black text-neutral-900">{member.name}</p>
                    <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">{member.role || 'Trader'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-8">
                  <div className="text-right">
                    <p className="text-sm font-black text-neutral-900">{member.performance || '0'}%</p>
                    <p className="text-[9px] font-bold text-neutral-400 uppercase tracking-widest">Performance</p>
                  </div>
                  <div className="w-px h-8 bg-neutral-200" />
                  <button className="p-3 bg-white text-neutral-400 hover:text-orange-600 rounded-xl border border-neutral-200 shadow-sm transition-all">
                    <Eye size={18} />
                  </button>
                </div>
              </div>
            ))}
            {members.length === 0 && (
              <div className="text-center py-12">
                <Users size={48} className="mx-auto text-neutral-200 mb-4" />
                <p className="text-neutral-400 font-bold">No team members found. Start by onboarding your first member.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MembersList({ members }: { members: any[] }) {
  const { t } = useLanguage();
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {members.map((member, i) => (
        <div key={i} className="bg-white p-8 rounded-[2.5rem] border-2 border-neutral-100 shadow-xl shadow-neutral-100/50 relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
            <Users size={80} />
          </div>
          <div className="relative z-10">
            <div className="w-16 h-16 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center font-black text-2xl mb-6">
              {member.name?.[0] || 'M'}
            </div>
            <h5 className="text-xl font-black text-neutral-900 mb-1">{member.name}</h5>
            <p className="text-xs font-bold text-neutral-400 uppercase tracking-widest mb-6">{member.role || 'Trader'}</p>
            
            <div className="space-y-3 mb-8">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-neutral-400 uppercase tracking-widest">Status</span>
                <span className="text-green-600 uppercase tracking-widest">Active</span>
              </div>
              <div className="flex justify-between text-xs font-bold">
                <span className="text-neutral-400 uppercase tracking-widest">Joined</span>
                <span className="text-neutral-900 uppercase tracking-widest">Apr 2026</span>
              </div>
            </div>

            <button className="w-full py-3 bg-neutral-900 text-white rounded-xl font-bold text-sm hover:bg-neutral-800 transition-all">
              Manage Access
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function GrowthTracking({ members }: { members: any[] }) {
  const { t } = useLanguage();
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white p-8 rounded-[3rem] border-2 border-neutral-100 shadow-xl shadow-neutral-100/50">
          <h5 className="text-lg font-black text-neutral-900 mb-6 flex items-center gap-3">
            <BarChart3 size={20} className="text-orange-600" /> Revenue Growth
          </h5>
          <div className="h-64 bg-neutral-50 rounded-3xl border border-dashed border-neutral-200 flex items-center justify-center">
            <p className="text-neutral-400 font-bold">Growth Chart Placeholder</p>
          </div>
        </div>
        <div className="bg-white p-8 rounded-[3rem] border-2 border-neutral-100 shadow-xl shadow-neutral-100/50">
          <h5 className="text-lg font-black text-neutral-900 mb-6 flex items-center gap-3">
            <Target size={20} className="text-orange-600" /> Team Targets
          </h5>
          <div className="space-y-6">
            {[
              { label: 'Monthly Sales', current: 4200000, target: 5000000 },
              { label: 'New Customers', current: 120, target: 200 },
              { label: 'Trade Success Rate', current: 78, target: 85 },
            ].map((target, i) => (
              <div key={i} className="space-y-2">
                <div className="flex justify-between text-xs font-black uppercase tracking-widest">
                  <span className="text-neutral-400">{target.label}</span>
                  <span className="text-neutral-900">{target.current} / {target.target}</span>
                </div>
                <div className="h-3 bg-neutral-100 rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${(target.current / target.target) * 100}%` }}
                    className="h-full bg-orange-600 rounded-full"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function OnboardingView({ traderId }: { traderId: string }) {
  const { t } = useLanguage();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'Trader'
  });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await addDoc(collection(db, 'team_members'), {
        traderId,
        ...formData,
        performance: 0,
        status: 'active',
        createdAt: Timestamp.now()
      });
      setSuccess(true);
      setFormData({ name: '', email: '', password: '', role: 'Trader' });
      setTimeout(() => setSuccess(false), 3000);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white p-10 rounded-[3rem] border-2 border-neutral-100 shadow-xl shadow-neutral-100/50">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-14 h-14 bg-orange-100 text-orange-600 rounded-2xl flex items-center justify-center">
            <UserPlus size={28} />
          </div>
          <div>
            <h4 className="text-2xl font-black text-neutral-900">{t.team.onboarding}</h4>
            <p className="text-neutral-500 font-medium">{t.team.createCredential}</p>
          </div>
        </div>

        <form onSubmit={handleCreateMember} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-black text-neutral-400 uppercase tracking-widest ml-1">Full Name</label>
              <input 
                type="text" 
                required
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
                className="w-full px-6 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold"
                placeholder="John Doe"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-neutral-400 uppercase tracking-widest ml-1">Role</label>
              <select 
                value={formData.role}
                onChange={e => setFormData({...formData, role: e.target.value})}
                className="w-full px-6 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold"
              >
                <option value="Trader">Trader</option>
                <option value="Analyst">Analyst</option>
                <option value="Support">Support</option>
                <option value="Admin">Admin</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black text-neutral-400 uppercase tracking-widest ml-1">Email Address</label>
            <input 
              type="email" 
              required
              value={formData.email}
              onChange={e => setFormData({...formData, email: e.target.value})}
              className="w-full px-6 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold"
              placeholder="john@example.com"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black text-neutral-400 uppercase tracking-widest ml-1">Temporary Password</label>
            <div className="relative">
              <input 
                type="text" 
                required
                value={formData.password}
                onChange={e => setFormData({...formData, password: e.target.value})}
                className="w-full px-6 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold pr-12"
                placeholder="••••••••"
              />
              <Key size={18} className="absolute right-6 top-1/2 -translate-y-1/2 text-neutral-300" />
            </div>
          </div>

          <button 
            type="submit"
            disabled={loading}
            className="w-full py-5 bg-orange-600 text-white rounded-2xl font-black text-lg hover:bg-orange-700 transition-all shadow-lg shadow-orange-200 flex items-center justify-center gap-3 disabled:opacity-50"
          >
            {loading ? <Activity className="animate-spin" /> : <Plus size={24} />}
            {loading ? "Creating..." : "Create Member Access"}
          </button>

          {success && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 bg-green-50 text-green-600 rounded-2xl border border-green-100 flex items-center gap-3 font-bold text-sm"
            >
              <CheckCircle2 size={20} /> Member onboarded successfully!
            </motion.div>
          )}
        </form>
      </div>
    </div>
  );
}

function StatCard({ label, value, trend, icon: Icon, color }: { label: string, value: string, trend: string, icon: any, color: string }) {
  return (
    <div className="bg-white p-6 rounded-3xl border-2 border-neutral-50 shadow-sm">
      <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center mb-4", color)}>
        <Icon size={24} />
      </div>
      <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">{label}</p>
      <div className="flex items-baseline justify-between">
        <h4 className="text-2xl font-black text-neutral-900">{value}</h4>
        <span className="text-[10px] font-black text-green-600 bg-green-50 px-2 py-1 rounded-lg">{trend}</span>
      </div>
    </div>
  );
}
