import { db } from '../firebase';
import { doc, updateDoc, writeBatch } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Bell, Check, X, Clock, Info, AlertCircle, CheckCircle2, Package } from 'lucide-react';
import { toDate } from '../lib/utils';
import { format } from 'date-fns';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrorHandler';

interface NotificationCenterProps {
  notifications: any[];
  onClose: () => void;
}

export default function NotificationCenter({ notifications, onClose }: NotificationCenterProps) {
  const navigate = useNavigate();
  const markAsRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  const markAllAsRead = async () => {
    if (notifications.length === 0) return;
    try {
      const batch = writeBatch(db);
      notifications.forEach((n) => {
        const docRef = doc(db, 'notifications', n.id);
        batch.update(docRef, { read: true });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'notifications');
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'success': return <CheckCircle2 size={16} className="text-green-500" />;
      case 'warning': return <AlertCircle size={16} className="text-amber-500" />;
      case 'error': return <AlertCircle size={16} className="text-red-500" />;
      case 'low_stock': return <Package size={16} className="text-red-500" />;
      default: return <Info size={16} className="text-blue-500" />;
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.95 }}
      className="absolute right-0 mt-2 w-80 bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-neutral-100 dark:border-neutral-800 overflow-hidden z-[100]"
    >
      <div className="p-5 border-b border-neutral-50 dark:border-neutral-800 flex items-center justify-between bg-neutral-50/50 dark:bg-neutral-800/50">
        <div className="flex items-center gap-2">
          <Bell size={16} className="text-orange-600" />
          <h3 className="font-black text-xs uppercase tracking-widest text-slate-900 dark:text-neutral-100">Notifications</h3>
        </div>
        <div className="flex gap-3">
          {notifications.length > 0 && (
            <button 
              onClick={markAllAsRead}
              className="text-[10px] font-black text-orange-600 hover:underline uppercase tracking-widest"
            >
              Mark all read
            </button>
          )}
          <button onClick={onClose} className="p-1.5 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl transition-colors">
            <X size={14} className="text-neutral-400" />
          </button>
        </div>
      </div>

      <div className="max-h-96 overflow-y-auto divide-y divide-neutral-50 dark:divide-neutral-800">
        {notifications.length > 0 ? (
          notifications.map((n) => (
            <div key={n.id} className="p-5 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors group relative">
              <div className="flex items-start gap-3 mb-2">
                <div className="mt-0.5 shrink-0">
                  {getIcon(n.type)}
                </div>
                <div className="flex-1">
                  <div className="flex justify-between gap-3">
                    <p className="text-sm text-slate-900 dark:text-neutral-100 font-bold leading-tight tracking-tight">{n.message}</p>
                    <button 
                      onClick={() => markAsRead(n.id)}
                      className="p-1.5 text-neutral-300 hover:text-green-600 opacity-0 group-hover:opacity-100 transition-all bg-white dark:bg-neutral-800 rounded-lg shadow-sm border border-neutral-100 dark:border-neutral-700 shrink-0"
                    >
                      <Check size={14} />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 mt-2 text-[10px] text-neutral-400 dark:text-neutral-500 font-black uppercase tracking-widest">
                    <Clock size={12} />
                    {format(toDate(n.timestamp), 'MMM dd, HH:mm')}
                  </div>
                </div>
              </div>
              {!n.read && (
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-orange-600"></div>
              )}
            </div>
          ))
        ) : (
          <div className="p-12 text-center">
            <div className="w-16 h-16 bg-neutral-50 dark:bg-neutral-800 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
              <Bell size={24} className="text-neutral-200 dark:text-neutral-700" />
            </div>
            <p className="text-xs font-black text-neutral-400 dark:text-neutral-600 uppercase tracking-widest">No new notifications</p>
          </div>
        )}
      </div>
      
      {notifications.length > 0 && (
        <div className="p-4 bg-neutral-50/50 dark:bg-neutral-800/50 border-t border-neutral-50 dark:border-neutral-800 text-center">
          <button 
            onClick={() => {
              navigate('/notifications');
              onClose();
            }}
            className="text-[10px] font-black text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100 uppercase tracking-widest transition-colors"
          >
            View All Notifications
          </button>
        </div>
      )}
    </motion.div>
  );
}
