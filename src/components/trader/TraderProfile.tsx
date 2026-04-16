import React, { useState, useRef, useEffect } from 'react';
import { auth, db } from '../../firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { User, Phone, ShieldCheck, Save, Loader2, CheckCircle2, Camera, Upload, Trash2, Hash, AlertTriangle, Building2, MapPin, Mail } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';
import { cn } from '../../lib/utils';

interface TraderProfileProps {
  userData: any;
}

export default function TraderProfile({ userData }: TraderProfileProps) {
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const [formData, setFormData] = useState({
    name: userData?.name || '',
    phone: userData?.phone || '',
    photoURL: userData?.photoURL || '',
    tin: userData?.tin || '',
    businessName: userData?.businessName || '',
    businessAddress: userData?.businessAddress || '',
    businessCategory: userData?.businessCategory || '',
    lowStockThreshold: userData?.lowStockThreshold || 10
  });

  useEffect(() => {
    if (userData) {
      setFormData(prev => ({
        ...prev,
        name: userData.name || prev.name,
        phone: userData.phone || prev.phone,
        photoURL: userData.photoURL || prev.photoURL,
        tin: userData.tin || prev.tin,
        businessName: userData.businessName || prev.businessName,
        businessAddress: userData.businessAddress || prev.businessAddress,
        businessCategory: userData.businessCategory || prev.businessCategory,
        lowStockThreshold: userData.lowStockThreshold || prev.lowStockThreshold
      }));
    }
  }, [userData]);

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
        tin: formData.tin.toUpperCase().trim(),
        businessName: formData.businessName,
        businessAddress: formData.businessAddress,
        businessCategory: formData.businessCategory,
        lowStockThreshold: Number(formData.lowStockThreshold)
      };

      await updateDoc(doc(db, 'users', auth.currentUser.uid), updates);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      console.error(err);
      setError(t.profile.error);
    } finally {
      setSaving(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 500000) {
        setError(t.profile.imageSizeError);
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
        className="bg-white dark:bg-neutral-900 rounded-[2.5rem] border border-neutral-100 dark:border-neutral-800 shadow-sm overflow-hidden"
      >
        <div className="p-8 border-b border-neutral-100 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-800/50">
          <h2 className="text-3xl font-black text-neutral-900 dark:text-white tracking-tight">{t.profile.title}</h2>
          <p className="text-neutral-500 dark:text-neutral-400 font-medium mt-1">{t.profile.subtitle}</p>
        </div>

        <form onSubmit={handleSave} className="p-8 space-y-8">
          {error && (
            <div className="p-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-2xl text-sm font-bold border border-red-100 dark:border-red-900/30">
              {error}
            </div>
          )}

          {success && (
            <div className="p-4 bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 rounded-2xl text-sm font-bold border border-green-100 dark:border-green-900/30 flex items-center gap-2">
              <CheckCircle2 size={18} /> {t.profile.success}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
            {/* Left Column: Photo */}
            <div className="space-y-6">
              <h3 className="text-lg font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                <Camera size={20} className="text-orange-600" /> {t.common.profilePicture}
              </h3>
              
              <div className="flex flex-col items-center gap-6">
                <div className="relative group">
                  <div className="w-48 h-48 bg-neutral-100 dark:bg-neutral-800 rounded-[2.5rem] overflow-hidden border-4 border-white dark:border-neutral-700 shadow-xl group-hover:border-orange-500 transition-all">
                    {formData.photoURL ? (
                      <img src={formData.photoURL} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-neutral-400">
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
                  <p className="text-sm font-bold text-neutral-900 dark:text-white">{t.common.uploadPhoto}</p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">Recommended: Square, max 500KB</p>
                  <div className="flex items-center justify-center gap-4 mt-4">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2 text-sm font-bold text-orange-600 hover:text-orange-700 transition-colors"
                    >
                      <Upload size={16} /> {t.common.chooseImage}
                    </button>
                    {formData.photoURL && (
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, photoURL: '' })}
                        className="flex items-center gap-2 text-sm font-bold text-red-600 hover:text-red-700 transition-colors"
                      >
                        <Trash2 size={16} /> {t.common.removePhoto}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Details */}
            <div className="lg:col-span-2 space-y-8">
              <div className="space-y-6">
                <h3 className="text-lg font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                  <User size={20} className="text-orange-600" /> {t.profile.businessInfo}
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">{t.profile.fullName}</label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-5 py-4 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium dark:text-white"
                      required
                      placeholder={t.profile.fullNamePlaceholder}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">{t.profile.emailReadOnly}</label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                      <input
                        type="email"
                        value={userData?.email || ''}
                        readOnly
                        className="w-full pl-12 pr-5 py-4 bg-neutral-100 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700 rounded-2xl text-neutral-500 dark:text-neutral-400 cursor-not-allowed font-medium"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">{t.profile.businessName}</label>
                    <div className="relative">
                      <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                      <input
                        type="text"
                        value={formData.businessName}
                        onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                        className="w-full pl-12 pr-5 py-4 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium dark:text-white"
                        required
                        placeholder={t.profile.businessNamePlaceholder}
                      />
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">{t.profile.businessAddress}</label>
                    <div className="relative">
                      <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                      <input
                        type="text"
                        value={formData.businessAddress}
                        onChange={(e) => setFormData({ ...formData, businessAddress: e.target.value })}
                        className="w-full pl-12 pr-5 py-4 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium dark:text-white"
                        required
                        placeholder={t.profile.businessAddressPlaceholder}
                      />
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">{t.profile.businessCategory}</label>
                    <select
                      value={formData.businessCategory}
                      onChange={(e) => setFormData({ ...formData, businessCategory: e.target.value })}
                      className="w-full px-5 py-4 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium dark:text-white"
                      required
                    >
                      <option value="">{t.profile.selectCategory}</option>
                      <option value="Retail">{t.profile.categories.retail}</option>
                      <option value="Wholesale">{t.profile.categories.wholesale}</option>
                      <option value="Manufacturing">{t.profile.categories.manufacturing}</option>
                      <option value="Service">{t.profile.categories.service}</option>
                      <option value="Other">{t.profile.categories.other}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">{t.common.phone}</label>
                    <div className="relative">
                      <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                      <input
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full pl-12 pr-5 py-4 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium dark:text-white"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">{t.common.tin}</label>
                    <input
                      type="text"
                      value={formData.tin}
                      onChange={(e) => setFormData({ ...formData, tin: e.target.value })}
                      className="w-full px-5 py-4 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium dark:text-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2 flex items-center gap-1">
                      {t.profile.lowStockThreshold} <AlertTriangle size={14} className="text-orange-500" />
                    </label>
                    <input
                      type="number"
                      value={formData.lowStockThreshold}
                      onChange={(e) => setFormData({ ...formData, lowStockThreshold: Number(e.target.value) })}
                      className="w-full px-5 py-4 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-medium dark:text-white"
                      min="1"
                    />
                    <p className="text-[10px] text-neutral-400 mt-1">{t.profile.lowStockThresholdDesc}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-6 pt-8 border-t border-neutral-100 dark:border-neutral-800">
                <h3 className="text-lg font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                  <Mail size={20} className="text-orange-600" /> {t.profile.emailTesting}
                </h3>
                <div className="p-6 bg-orange-50 dark:bg-orange-900/10 rounded-3xl border border-orange-100 dark:border-orange-900/20 flex flex-col gap-4">
                  <div>
                    <p className="text-sm font-bold text-orange-900 dark:text-orange-200">{t.profile.testWelcomeEmail}</p>
                    <p className="text-xs text-orange-600/80 dark:text-orange-400/80">{t.profile.testWelcomeEmailDesc.replace('{email}', userData?.email)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await fetch('/api/welcome-email', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ email: userData.email, name: userData.name }),
                        });
                        const data = await res.json();
                        if (data.success) {
                          alert(t.profile.emailSentSuccess);
                        } else {
                          throw new Error(data.error || 'Failed to send');
                        }
                      } catch (err: any) {
                        console.error(err);
                        alert(t.profile.emailSentError + err.message);
                      }
                    }}
                    className="w-full py-3 bg-white dark:bg-neutral-800 text-orange-600 border border-orange-200 dark:border-orange-900/30 rounded-xl font-bold text-sm hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-all flex items-center justify-center gap-2"
                  >
                    <Mail size={18} /> {t.profile.sendTestEmail}
                  </button>
                </div>
              </div>

              <div className="space-y-6 pt-8 border-t border-neutral-100 dark:border-neutral-800">
                <h3 className="text-lg font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                  <Hash size={20} className="text-blue-600" /> {t.profile.appIdentity}
                </h3>
                <div className="p-6 bg-blue-50 dark:bg-blue-900/10 rounded-3xl border border-blue-100 dark:border-blue-900/20 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-black text-blue-400 uppercase tracking-widest mb-1">{t.profile.yourAppNumber}</p>
                    <p className="text-2xl font-black text-blue-900 dark:text-blue-200 tracking-tighter">{userData?.appNumber || t.profile.notAssigned}</p>
                  </div>
                  <div className="w-12 h-12 bg-white dark:bg-neutral-800 rounded-2xl flex items-center justify-center text-blue-600 shadow-sm">
                    <ShieldCheck size={24} />
                  </div>
                </div>
                <p className="text-xs text-neutral-500 italic">{t.profile.appIdentityDesc}</p>
              </div>

              <div className="pt-8 border-t border-neutral-100 dark:border-neutral-800 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-8 py-4 bg-orange-600 text-white rounded-2xl font-bold text-lg hover:bg-orange-700 transition-all flex items-center justify-center gap-2 shadow-xl shadow-orange-200 dark:shadow-none disabled:opacity-50 min-w-[200px]"
                >
                  {saving ? <Loader2 className="animate-spin" /> : <><Save size={20} /> {t.common.saveSettings}</>}
                </button>
              </div>
            </div>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
