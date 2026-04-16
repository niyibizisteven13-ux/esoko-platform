import React, { useState, useRef } from 'react';
import { auth, db } from '../../firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { User, Phone, ShieldCheck, Save, Loader2, CheckCircle2, Camera, Upload, Trash2, Hash, Award } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';
import { cn } from '../../lib/utils';

interface CustomerProfileProps {
  userData: any;
}

export default function CustomerProfile({ userData }: CustomerProfileProps) {
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const [formData, setFormData] = useState({
    name: userData?.name || '',
    phone: userData?.phone || '',
    photoURL: userData?.photoURL || '',
    category: userData?.category || 'individual'
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    
    setSaving(true);
    setError('');
    setSuccess(false);

    try {
      const updates: any = {
        name: formData.name,
        phone: formData.phone,
        photoURL: formData.photoURL,
        category: formData.category
      };

      await updateDoc(doc(db, 'users', auth.currentUser.uid), updates);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      console.error(err);
      setError('Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 500000) {
        setError('Image size too large. Please choose an image under 500KB.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData({ ...formData, photoURL: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="card overflow-hidden"
      >
        <div className="p-8 border-b border-neutral-50 bg-neutral-50/30">
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">My Profile</h2>
          <p className="text-neutral-500 font-bold text-sm mt-1 uppercase tracking-widest">Manage your personal information and account preferences</p>
        </div>

        <form onSubmit={handleSave} className="p-8 space-y-8">
          {error && (
            <div className="p-4 bg-red-50 text-red-600 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-red-100">
              {error}
            </div>
          )}

          {success && (
            <div className="p-4 bg-green-50 text-green-600 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-green-100 flex items-center gap-2">
              <CheckCircle2 size={18} /> Profile updated successfully!
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
            {/* Left Column: Photo */}
            <div className="space-y-6">
              <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] flex items-center gap-2">
                <Camera size={14} className="text-orange-600" /> {t.common.profilePicture}
              </h3>
              
              <div className="flex flex-col items-center gap-6">
                <div className="relative group">
                  <div className="w-48 h-48 bg-neutral-50 rounded-[2.5rem] overflow-hidden border-4 border-white shadow-xl group-hover:border-orange-500 transition-all">
                    {formData.photoURL ? (
                      <img src={formData.photoURL} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-neutral-200">
                        <User size={64} />
                      </div>
                    )}
                  </div>
                  <label className="absolute -bottom-4 -right-4 w-12 h-12 bg-orange-600 text-white rounded-2xl flex items-center justify-center cursor-pointer shadow-xl hover:bg-orange-700 transition-all hover:scale-110 active:scale-95">
                    <Camera size={20} />
                    <input 
                      type="file" 
                      ref={fileInputRef}
                      className="hidden" 
                      accept="image/*" 
                      onChange={handleFileChange} 
                    />
                  </label>
                </div>
                <div className="text-center">
                  <p className="text-[10px] font-black text-slate-900 uppercase tracking-widest">{t.common.uploadPhoto}</p>
                  <p className="text-[10px] text-neutral-400 font-bold mt-1">Recommended: Square, max 500KB</p>
                  <div className="flex items-center justify-center gap-4 mt-4">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2 text-[10px] font-black text-orange-600 uppercase tracking-widest hover:text-orange-700 transition-colors"
                    >
                      <Upload size={14} /> {t.common.chooseImage}
                    </button>
                    {formData.photoURL && (
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, photoURL: '' })}
                        className="flex items-center gap-2 text-[10px] font-black text-red-600 uppercase tracking-widest hover:text-red-700 transition-colors"
                      >
                        <Trash2 size={14} /> {t.common.removePhoto}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Details */}
            <div className="lg:col-span-2 space-y-8">
              <div className="space-y-6">
                <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] flex items-center gap-2">
                  <User size={14} className="text-orange-600" /> Personal Information
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">{t.common.name}</label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-5 py-4 bg-neutral-50 border border-neutral-100 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-sm text-slate-900"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">{t.common.phone}</label>
                    <div className="relative">
                      <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                      <input
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full pl-12 pr-5 py-4 bg-neutral-50 border border-neutral-100 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-sm text-slate-900"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">{t.common.category}</label>
                    <select
                      value={formData.category}
                      onChange={(e: any) => setFormData({ ...formData, category: e.target.value })}
                      className="w-full px-5 py-4 bg-neutral-50 border border-neutral-100 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-sm text-slate-900"
                    >
                      <option value="individual">{t.common.individual}</option>
                      <option value="organization">{t.common.organization}</option>
                      <option value="business">{t.common.business}</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-6">
                  <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] flex items-center gap-2">
                    <Hash size={14} className="text-blue-600" /> App Identity
                  </h3>
                  <div className="p-6 bg-blue-50/50 rounded-3xl border border-blue-100">
                    <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest mb-1">Your App Number</p>
                    <p className="text-2xl font-black text-blue-900 tracking-tighter">{userData?.appNumber || 'Not Assigned'}</p>
                  </div>
                </div>

                <div className="space-y-6">
                  <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] flex items-center gap-2">
                    <Award size={14} className="text-purple-600" /> Loyalty Points
                  </h3>
                  <div className="p-6 bg-purple-50/50 rounded-3xl border border-purple-100">
                    <p className="text-[10px] font-black text-purple-400 uppercase tracking-widest mb-1">Total Points</p>
                    <p className="text-2xl font-black text-purple-900 tracking-tighter">{userData?.points || 0} PTS</p>
                  </div>
                </div>
              </div>

              <div className="pt-8 border-t border-neutral-50 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-10 py-4 bg-orange-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-orange-700 transition-all flex items-center justify-center gap-2 shadow-xl shadow-orange-200 disabled:opacity-50 min-w-[200px]"
                >
                  {saving ? <Loader2 className="animate-spin" /> : <><Save size={18} /> {t.common.saveSettings}</>}
                </button>
              </div>
            </div>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
