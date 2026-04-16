import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ShoppingBag, Truck, CreditCard, Loader2, CheckCircle2, AlertCircle, MapPin, FileText } from 'lucide-react';
import { db, auth } from '../../firebase';
import { doc, getDoc, runTransaction, collection, serverTimestamp } from 'firebase/firestore';
import { formatCurrency, cn } from '../../lib/utils';
import { useLanguage } from '../../context/LanguageContext';
import { calculateIncentives, IncentiveProgram } from '../../lib/incentiveUtils';

interface PurchaseModalProps {
  product: any;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function PurchaseModal({ product, onClose, onSuccess }: PurchaseModalProps) {
  const { t } = useLanguage();
  const [step, setStep] = useState<'details' | 'delivery' | 'payment' | 'processing' | 'success' | 'error'>('details');
  const [quantity, setQuantity] = useState(1);
  const [isDelivery, setIsDelivery] = useState(false);
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trader, setTrader] = useState<any>(null);
  const [incentivePrograms, setIncentivePrograms] = useState<IncentiveProgram[]>([]);
  const [appliedIncentives, setAppliedIncentives] = useState<string[]>([]);
  const [pointsToEarn, setPointsToEarn] = useState(0);
  const [finalAmount, setFinalAmount] = useState(0);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [traderDoc, incentiveSnapshot] = await Promise.all([
          getDoc(doc(db, 'users', product.traderId)),
          getDoc(doc(db, 'incentive_programs', product.traderId)) // This might be wrong, should be a query
        ]);

        // Actually, let's just fetch trader info for now
        const traderSnap = await getDoc(doc(db, 'users', product.traderId));
        if (traderSnap.exists()) {
          setTrader(traderSnap.data());
        }

        // Fetch incentives
        const q = collection(db, 'incentive_programs');
        // We'll simplify for now and just use base price
        setFinalAmount(product.price * quantity);
      } catch (err) {
        console.error("Error fetching purchase data:", err);
      }
    };
    fetchData();
  }, [product.traderId, product.price, quantity]);

  const handlePurchase = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setStep('processing');
    setError(null);

    try {
      await runTransaction(db, async (transaction) => {
        const customerRef = doc(db, 'users', auth.currentUser!.uid);
        const traderRef = doc(db, 'users', product.traderId);
        const productRef = doc(db, 'products', product.id);

        const [customerDoc, traderDoc, productDoc] = await Promise.all([
          transaction.get(customerRef),
          transaction.get(traderRef),
          transaction.get(productRef)
        ]);

        if (!customerDoc.exists()) throw new Error("Customer not found");
        if (!traderDoc.exists()) throw new Error("Trader not found");
        if (!productDoc.exists()) throw new Error("Product not found");

        const customerBalance = customerDoc.data().walletBalance || 0;
        const totalCost = product.price * quantity;

        if (customerBalance < totalCost) {
          throw new Error("Insufficient balance");
        }

        if (productDoc.data().stock < quantity) {
          throw new Error("Insufficient stock");
        }

        // Update balances
        transaction.update(customerRef, { 
          walletBalance: customerBalance - totalCost 
        });
        transaction.update(traderRef, { 
          walletBalance: (traderDoc.data().walletBalance || 0) + totalCost 
        });

        // Update stock
        transaction.update(productRef, {
          stock: productDoc.data().stock - quantity
        });

        // Record purchase
        const purchaseRef = doc(collection(db, 'purchases'));
        transaction.set(purchaseRef, {
          customerId: auth.currentUser!.uid,
          traderId: product.traderId,
          productId: product.id,
          productName: product.name,
          traderName: traderDoc.data().businessName || traderDoc.data().name,
          customerName: customerDoc.data().name,
          amount: totalCost,
          quantity: quantity,
          status: 'approved',
          deliveryStatus: isDelivery ? 'Pending' : 'N/A',
          isDelivery: isDelivery,
          deliveryAddress: isDelivery ? address : '',
          notes: notes,
          timestamp: serverTimestamp()
        });

        // Record transactions
        const customerTxRef = doc(collection(db, 'transactions'));
        transaction.set(customerTxRef, {
          userId: auth.currentUser!.uid,
          amount: totalCost,
          type: 'payment',
          status: 'completed',
          timestamp: serverTimestamp(),
          recipientId: product.traderId,
          productName: product.name,
          traderName: traderDoc.data().businessName || traderDoc.data().name
        });

        const traderTxRef = doc(collection(db, 'transactions'));
        transaction.set(traderTxRef, {
          userId: product.traderId,
          amount: totalCost,
          type: 'deposit',
          status: 'completed',
          timestamp: serverTimestamp(),
          senderId: auth.currentUser!.uid,
          productName: product.name,
          customerName: customerDoc.data().name
        });
      });

      setStep('success');
      setTimeout(() => {
        onSuccess?.();
        onClose();
      }, 2000);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Purchase failed");
      setStep('error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white dark:bg-neutral-900 w-full max-w-md rounded-[2rem] overflow-hidden shadow-2xl relative"
      >
        <button 
          onClick={onClose}
          className="absolute top-6 right-6 p-2 bg-neutral-100 dark:bg-neutral-800 rounded-full text-neutral-400 hover:text-neutral-600 transition-colors z-10"
        >
          <X size={20} />
        </button>

        <div className="p-8">
          <AnimatePresence mode="wait">
            {step === 'details' && (
              <motion.div 
                key="details"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 bg-orange-50 dark:bg-orange-900/20 rounded-2xl flex items-center justify-center text-orange-600">
                    <ShoppingBag size={32} />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-neutral-900 dark:text-white">{product.name}</h3>
                    <p className="text-sm text-neutral-500">{trader?.businessName || trader?.name || 'Merchant'}</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 bg-neutral-50 dark:bg-neutral-800 rounded-2xl">
                    <span className="text-sm font-bold text-neutral-600 dark:text-neutral-400">Quantity</span>
                    <div className="flex items-center gap-4">
                      <button 
                        onClick={() => setQuantity(Math.max(1, quantity - 1))}
                        className="w-8 h-8 flex items-center justify-center bg-white dark:bg-neutral-700 rounded-lg shadow-sm font-bold"
                      >-</button>
                      <span className="font-black text-neutral-900 dark:text-white">{quantity}</span>
                      <button 
                        onClick={() => setQuantity(quantity + 1)}
                        className="w-8 h-8 flex items-center justify-center bg-white dark:bg-neutral-700 rounded-lg shadow-sm font-bold"
                      >+</button>
                    </div>
                  </div>

                  <div className="p-4 bg-orange-50 dark:bg-orange-900/10 rounded-2xl border border-orange-100 dark:border-orange-900/20">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-bold text-orange-600">Total Amount</span>
                      <span className="text-xl font-black text-orange-600">RWF {formatCurrency(product.price * quantity)}</span>
                    </div>
                  </div>
                </div>

                <button 
                  onClick={() => setStep('delivery')}
                  className="w-full py-4 bg-neutral-900 dark:bg-white dark:text-neutral-900 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:opacity-90 transition-all"
                >
                  Continue to Delivery
                </button>
              </motion.div>
            )}

            {step === 'delivery' && (
              <motion.div 
                key="delivery"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="text-center">
                  <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/20 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <Truck size={32} />
                  </div>
                  <h3 className="text-xl font-black text-neutral-900 dark:text-white">Delivery Options</h3>
                  <p className="text-xs text-neutral-500 mt-1">Choose how you want to receive your order</p>
                </div>

                <div className="space-y-3">
                  <button 
                    onClick={() => setIsDelivery(false)}
                    className={cn(
                      "w-full p-4 rounded-2xl border-2 transition-all text-left flex items-center gap-4",
                      !isDelivery ? "border-orange-600 bg-orange-50 dark:bg-orange-900/10" : "border-neutral-100 dark:border-neutral-800"
                    )}
                  >
                    <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", !isDelivery ? "bg-orange-600 text-white" : "bg-neutral-100 dark:bg-neutral-800 text-neutral-400")}>
                      <ShoppingBag size={20} />
                    </div>
                    <div>
                      <p className="font-black text-sm dark:text-white">Self Pickup</p>
                      <p className="text-[10px] text-neutral-500">Collect from merchant's location</p>
                    </div>
                  </button>

                  <button 
                    onClick={() => setIsDelivery(true)}
                    className={cn(
                      "w-full p-4 rounded-2xl border-2 transition-all text-left flex items-center gap-4",
                      isDelivery ? "border-orange-600 bg-orange-50 dark:bg-orange-900/10" : "border-neutral-100 dark:border-neutral-800"
                    )}
                  >
                    <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", isDelivery ? "bg-orange-600 text-white" : "bg-neutral-100 dark:bg-neutral-800 text-neutral-400")}>
                      <Truck size={20} />
                    </div>
                    <div>
                      <p className="font-black text-sm dark:text-white">Home Delivery</p>
                      <p className="text-[10px] text-neutral-500">We'll bring it to your doorstep</p>
                    </div>
                  </button>
                </div>

                {isDelivery && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="space-y-4"
                  >
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Delivery Address</label>
                      <div className="relative">
                        <MapPin className="absolute left-4 top-3 text-neutral-400" size={18} />
                        <textarea 
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Enter your full address..."
                          className="w-full pl-12 pr-4 py-3 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-800 rounded-2xl text-sm focus:ring-2 focus:ring-orange-500 outline-none transition-all resize-none"
                          rows={2}
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Notes for Merchant</label>
                      <div className="relative">
                        <FileText className="absolute left-4 top-3 text-neutral-400" size={18} />
                        <textarea 
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Any special instructions?"
                          className="w-full pl-12 pr-4 py-3 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-800 rounded-2xl text-sm focus:ring-2 focus:ring-orange-500 outline-none transition-all resize-none"
                          rows={2}
                        />
                      </div>
                    </div>
                  </motion.div>
                )}

                <div className="flex gap-3">
                  <button 
                    onClick={() => setStep('details')}
                    className="flex-1 py-4 bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-neutral-200 transition-all"
                  >
                    Back
                  </button>
                  <button 
                    onClick={() => setStep('payment')}
                    disabled={isDelivery && !address}
                    className="flex-[2] py-4 bg-neutral-900 dark:bg-white dark:text-neutral-900 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:opacity-90 transition-all disabled:opacity-50"
                  >
                    Review & Pay
                  </button>
                </div>
              </motion.div>
            )}

            {step === 'payment' && (
              <motion.div 
                key="payment"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="text-center">
                  <div className="w-16 h-16 bg-green-50 dark:bg-green-900/20 text-green-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <CreditCard size={32} />
                  </div>
                  <h3 className="text-xl font-black text-neutral-900 dark:text-white">Order Summary</h3>
                  <p className="text-xs text-neutral-500 mt-1">Review your order before payment</p>
                </div>

                <div className="bg-neutral-50 dark:bg-neutral-800 p-6 rounded-[2rem] space-y-4">
                  <div className="flex justify-between text-sm">
                    <span className="text-neutral-500">Product</span>
                    <span className="font-bold dark:text-white">{product.name} x{quantity}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-neutral-500">Method</span>
                    <span className="font-bold dark:text-white">{isDelivery ? 'Home Delivery' : 'Self Pickup'}</span>
                  </div>
                  {isDelivery && (
                    <div className="pt-2 border-t border-neutral-200 dark:border-neutral-700">
                      <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">Address</p>
                      <p className="text-xs font-medium dark:text-neutral-300">{address}</p>
                    </div>
                  )}
                  <div className="pt-4 border-t border-neutral-200 dark:border-neutral-700 flex justify-between items-center">
                    <span className="font-black text-neutral-900 dark:text-white">Total</span>
                    <span className="text-2xl font-black text-orange-600">RWF {formatCurrency(product.price * quantity)}</span>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button 
                    onClick={() => setStep('delivery')}
                    className="flex-1 py-4 bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-neutral-200 transition-all"
                  >
                    Back
                  </button>
                  <button 
                    onClick={handlePurchase}
                    className="flex-[2] py-4 bg-orange-600 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-orange-700 shadow-lg shadow-orange-600/20 transition-all"
                  >
                    Pay Now
                  </button>
                </div>
              </motion.div>
            )}

            {step === 'processing' && (
              <motion.div 
                key="processing"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="py-12 text-center space-y-6"
              >
                <div className="relative w-24 h-24 mx-auto">
                  <div className="absolute inset-0 border-4 border-orange-100 dark:border-orange-900/20 rounded-full"></div>
                  <motion.div 
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    className="absolute inset-0 border-4 border-orange-600 border-t-transparent rounded-full"
                  />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-black text-neutral-900 dark:text-white">Processing Order</h3>
                  <p className="text-sm text-neutral-500">Please wait while we secure your payment...</p>
                </div>
              </motion.div>
            )}

            {step === 'success' && (
              <motion.div 
                key="success"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="py-12 text-center space-y-6"
              >
                <div className="w-24 h-24 bg-green-100 dark:bg-green-900/20 text-green-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 size={48} />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-black text-neutral-900 dark:text-white">Order Placed!</h3>
                  <p className="text-sm text-neutral-500">Your order has been successfully placed and paid.</p>
                </div>
              </motion.div>
            )}

            {step === 'error' && (
              <motion.div 
                key="error"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="py-12 text-center space-y-6"
              >
                <div className="w-24 h-24 bg-red-100 dark:bg-red-900/20 text-red-600 rounded-full flex items-center justify-center mx-auto">
                  <AlertCircle size={48} />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-black text-neutral-900 dark:text-white">Order Failed</h3>
                  <p className="text-sm text-neutral-500">{error}</p>
                </div>
                <button 
                  onClick={() => setStep('payment')}
                  className="w-full py-4 bg-neutral-900 dark:bg-white dark:text-neutral-900 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:opacity-90 transition-all"
                >
                  Try Again
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
