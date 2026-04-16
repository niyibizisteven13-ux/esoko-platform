import React, { useState } from 'react';
import { CheckCircle, XCircle, Clock, FileText, Download, Search, Filter, Loader2, ShoppingBag, Truck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db } from '../../firebase';
import { doc, updateDoc, getDoc, runTransaction, increment, collection } from 'firebase/firestore';
import { generateReceiptPDF } from '../../lib/ReceiptGenerator';
import { useLanguage } from '../../context/LanguageContext';
import { formatCurrency, toDate } from '../../lib/utils';

interface Purchase {
  id: string;
  customerId: string;
  traderId: string;
  productId: string;
  quantity: number;
  amount: number;
  vat: number;
  status: 'pending' | 'approved' | 'rejected';
  deliveryStatus?: 'Pending' | 'Shipped' | 'Delivered' | 'N/A';
  isDelivery?: boolean;
  deliveryAddress?: string;
  notes?: string;
  paymentMethod: string;
  timestamp: string;
  customerName?: string;
  productName?: string;
}

interface TraderPurchasesProps {
  purchases: Purchase[];
  traderName?: string;
  traderTin?: string;
}

export default function TraderPurchases({ purchases, traderName, traderTin }: TraderPurchasesProps) {
  const { t } = useLanguage();
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [selectedPurchase, setSelectedPurchase] = useState<Purchase | null>(null);

  const handleStatusUpdate = async (id: string, newStatus: 'approved' | 'rejected') => {
    setLoadingId(id);
    setError(null);
    try {
      if (newStatus === 'approved') {
        await runTransaction(db, async (transaction) => {
          const purchaseRef = doc(db, 'purchases', id);
          const purchaseSnap = await transaction.get(purchaseRef);
          
          if (!purchaseSnap.exists()) throw new Error("Purchase not found");
          
          const purchaseData = purchaseSnap.data();
          if (purchaseData.status !== 'pending') throw new Error("Purchase already processed");

          // Update purchase status and set initial delivery status
          transaction.update(purchaseRef, { 
            status: 'approved',
            deliveryStatus: 'Processing'
          });

          // Update product stock
          if (purchaseData.productId && purchaseData.quantity) {
            const productRef = doc(db, 'products', purchaseData.productId);
            transaction.update(productRef, { 
              stock: increment(-purchaseData.quantity) 
            });
          }

          // Award loyalty points to customer
          if (purchaseData.customerId && purchaseData.pointsEarned) {
            const customerRef = doc(db, 'users', purchaseData.customerId);
            transaction.update(customerRef, { 
              points: increment(purchaseData.pointsEarned) 
            });
          }
        });
      } else {
        await updateDoc(doc(db, 'purchases', id), { status: 'rejected' });
      }
    } catch (err) {
      console.error(err);
      setError('Failed to update status');
    } finally {
      setLoadingId(null);
    }
  };

  const handleDeliveryStatusUpdate = async (id: string, newDeliveryStatus: 'Pending' | 'Shipped' | 'Delivered') => {
    setLoadingId(id);
    setError(null);
    try {
      await updateDoc(doc(db, 'purchases', id), { deliveryStatus: newDeliveryStatus });
    } catch (err) {
      console.error(err);
      setError('Failed to update delivery status');
    } finally {
      setLoadingId(null);
    }
  };

  const handleDownloadReceipt = (purchase: Purchase) => {
    generateReceiptPDF({
      id: purchase.id,
      customerName: purchase.customerName || 'Customer',
      traderName,
      traderTin,
      productName: purchase.productName || 'Product',
      quantity: purchase.quantity,
      amount: purchase.amount,
      vat: purchase.vat,
      timestamp: purchase.timestamp,
      paymentMethod: purchase.paymentMethod,
    });
  };

  const filteredPurchases = purchases.filter(p => {
    const matchesSearch = (p.customerName || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
                         (p.productName || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
          <input
            type="text"
            placeholder={t.trader.searchPurchases}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-11 pr-4 py-2.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-medium dark:text-neutral-100"
          />
        </div>
        <div className="flex items-center gap-1.5 bg-white dark:bg-neutral-900 p-1 rounded-xl border border-neutral-200 dark:border-neutral-800">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${statusFilter === status ? 'bg-orange-600 text-white shadow-sm' : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200'}`}
            >
              {status === 'all' ? t.common.all : 
               status === 'pending' ? t.common.pending : 
               status === 'approved' ? t.common.approved : 
               t.common.rejected}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {error && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="p-4 bg-red-50 border border-red-100 rounded-2xl flex items-center justify-between gap-3 text-red-600"
          >
            <div className="flex items-center gap-2">
              <XCircle size={18} />
              <p className="text-sm font-bold">{error}</p>
            </div>
            <button onClick={() => setError(null)} className="p-1 hover:bg-red-100 rounded-lg transition-all">
              <XCircle size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 border-bottom border-neutral-100">
                <th className="px-4 py-3 text-[10px] font-bold text-neutral-400 uppercase tracking-wider">{t.common.customer}</th>
                <th className="px-4 py-3 text-[10px] font-bold text-neutral-400 uppercase tracking-wider">{t.common.product}</th>
                <th className="px-4 py-3 text-[10px] font-bold text-neutral-400 uppercase tracking-wider">{t.common.amount}</th>
                <th className="px-4 py-3 text-[10px] font-bold text-neutral-400 uppercase tracking-wider">{t.common.status}</th>
                <th className="px-4 py-3 text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Delivery</th>
                <th className="px-4 py-3 text-[10px] font-bold text-neutral-400 uppercase tracking-wider">{t.common.date}</th>
                <th className="px-4 py-3 text-[10px] font-bold text-neutral-400 uppercase tracking-wider text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredPurchases.map((purchase) => (
                <tr key={purchase.id} className="hover:bg-neutral-50 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-bold text-neutral-900 text-sm">{purchase.customerName || t.common.unknownCustomer}</p>
                    <p className="text-[10px] text-neutral-500">{purchase.paymentMethod.replace('_', ' ').toUpperCase()}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-neutral-900 text-sm">{purchase.productName || t.common.unknownProduct}</p>
                    <p className="text-[10px] text-neutral-500">{t.common.qty}: {purchase.quantity}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-orange-600 text-sm">RWF {formatCurrency(purchase.amount)}</p>
                    <p className="text-[10px] text-neutral-400">VAT: RWF {formatCurrency(purchase.vat)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      purchase.status === 'approved' ? 'bg-green-100 text-green-700' :
                      purchase.status === 'rejected' ? 'bg-red-100 text-red-700' :
                      'bg-orange-100 text-orange-700'
                    }`}>
                      {purchase.status === 'approved' ? <CheckCircle size={12} /> :
                       purchase.status === 'rejected' ? <XCircle size={12} /> :
                       <Clock size={12} />}
                      {purchase.status === 'approved' ? t.common.approved.toUpperCase() : 
                       purchase.status === 'rejected' ? t.common.rejected.toUpperCase() : 
                       t.common.pending.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {purchase.status === 'approved' ? (
                      <div className="flex flex-col gap-1.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest w-fit ${
                          purchase.deliveryStatus === 'Delivered' ? 'bg-blue-100 text-blue-700' :
                          purchase.deliveryStatus === 'Shipped' ? 'bg-purple-100 text-purple-700' :
                          purchase.deliveryStatus === 'Pending' ? 'bg-orange-100 text-orange-700' :
                          'bg-neutral-100 text-neutral-700'
                        }`}>
                          {purchase.deliveryStatus || (purchase.isDelivery ? 'Pending' : 'N/A')}
                        </span>
                        {purchase.isDelivery && (
                          <select
                            value={purchase.deliveryStatus || 'Pending'}
                            onChange={(e) => handleDeliveryStatusUpdate(purchase.id, e.target.value as any)}
                            disabled={loadingId === purchase.id}
                            className="text-[10px] font-bold bg-neutral-50 border border-neutral-200 rounded-lg px-2 py-1 focus:ring-1 focus:ring-orange-500 outline-none cursor-pointer hover:bg-white transition-colors"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Shipped">Shipped</option>
                            <option value="Delivered">Delivered</option>
                          </select>
                        )}
                      </div>
                    ) : (
                      <span className="text-[10px] text-neutral-400 font-medium">N/A</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-neutral-500">
                    {toDate(purchase.timestamp).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {purchase.status === 'pending' && (
                        <>
                          <button
                            disabled={loadingId === purchase.id}
                            onClick={() => handleStatusUpdate(purchase.id, 'approved')}
                            className="p-1.5 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 transition-all disabled:opacity-50"
                            title={t.common.approve}
                          >
                            {loadingId === purchase.id ? <Loader2 className="animate-spin" size={16} /> : <CheckCircle size={16} />}
                          </button>
                          <button
                            disabled={loadingId === purchase.id}
                            onClick={() => handleStatusUpdate(purchase.id, 'rejected')}
                            className="p-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-all disabled:opacity-50"
                            title={t.common.reject}
                          >
                            {loadingId === purchase.id ? <Loader2 className="animate-spin" size={16} /> : <XCircle size={16} />}
                          </button>
                        </>
                      )}
                      {purchase.status === 'approved' && (
                        <>
                          <button
                            onClick={() => setSelectedPurchase(purchase)}
                            className="p-1.5 bg-neutral-50 text-neutral-600 rounded-lg hover:bg-neutral-100 transition-all"
                            title="View Details"
                          >
                            <FileText size={16} />
                          </button>
                          <button
                            onClick={() => handleDownloadReceipt(purchase)}
                            className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-all"
                            title={t.common.downloadReceipt}
                          >
                            <Download size={16} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredPurchases.length === 0 && (
            <div className="p-8 text-center">
              <div className="w-12 h-12 bg-neutral-100 text-neutral-400 rounded-xl flex items-center justify-center mx-auto mb-3">
                <FileText size={24} />
              </div>
              <p className="text-neutral-500 text-sm font-medium">{t.trader.noPurchasesFound}</p>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {selectedPurchase && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              className="bg-white dark:bg-neutral-900 w-full max-w-md rounded-[2rem] overflow-hidden shadow-2xl relative"
            >
              <button 
                onClick={() => setSelectedPurchase(null)}
                className="absolute top-6 right-6 p-2 bg-neutral-100 dark:bg-neutral-800 rounded-full text-neutral-400 hover:text-neutral-600 transition-colors z-10"
              >
                <XCircle size={20} />
              </button>

              <div className="p-8">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-16 h-16 bg-orange-50 dark:bg-orange-900/20 rounded-2xl flex items-center justify-center text-orange-600">
                    <ShoppingBag size={32} />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-neutral-900 dark:text-white">Order Details</h3>
                    <p className="text-sm text-neutral-500">ID: {selectedPurchase.id}</p>
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-800 rounded-2xl">
                      <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">Customer</p>
                      <p className="text-sm font-bold dark:text-white">{selectedPurchase.customerName}</p>
                    </div>
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-800 rounded-2xl">
                      <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">Product</p>
                      <p className="text-sm font-bold dark:text-white">{selectedPurchase.productName}</p>
                    </div>
                  </div>

                  <div className="p-4 bg-neutral-50 dark:bg-neutral-800 rounded-2xl">
                    <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">Delivery Method</p>
                    <div className="flex items-center gap-2">
                      {selectedPurchase.isDelivery ? <Truck size={16} className="text-blue-600" /> : <ShoppingBag size={16} className="text-orange-600" />}
                      <p className="text-sm font-bold dark:text-white">{selectedPurchase.isDelivery ? 'Home Delivery' : 'Self Pickup'}</p>
                    </div>
                  </div>

                  {selectedPurchase.isDelivery && (
                    <div className="p-4 bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/20 rounded-2xl">
                      <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest mb-1">Delivery Address</p>
                      <p className="text-sm font-medium dark:text-neutral-300">{selectedPurchase.deliveryAddress || 'No address provided'}</p>
                    </div>
                  )}

                  {selectedPurchase.notes && (
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-800 rounded-2xl">
                      <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">Customer Notes</p>
                      <p className="text-sm font-medium dark:text-neutral-300 italic">"{selectedPurchase.notes}"</p>
                    </div>
                  )}

                  <div className="pt-6 border-t border-neutral-100 dark:border-neutral-800 flex justify-between items-center">
                    <span className="font-black text-neutral-900 dark:text-white">Total Amount</span>
                    <span className="text-2xl font-black text-orange-600">RWF {formatCurrency(selectedPurchase.amount)}</span>
                  </div>
                </div>

                <button 
                  onClick={() => setSelectedPurchase(null)}
                  className="w-full mt-8 py-4 bg-neutral-900 dark:bg-white dark:text-neutral-900 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:opacity-90 transition-all"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
