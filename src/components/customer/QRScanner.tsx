import React, { useEffect, useState, useRef } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { db, auth } from '../../firebase';
import { collection, query, where, getDocs, doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { X, Loader2, CheckCircle2, AlertCircle, ShoppingCart, User, CreditCard, Zap, ZapOff, Star, ShieldCheck } from 'lucide-react';
import { formatCurrency, cn } from '../../lib/utils';
import { useLanguage } from '../../context/LanguageContext';
import { calculateIncentives, IncentiveProgram } from '../../lib/incentiveUtils';

interface QRScannerProps {
  onClose: () => void;
  onSuccess?: () => void;
  tier?: 'free' | 'premium';
}

export default function QRScanner({ onClose, onSuccess, tier = 'free' }: QRScannerProps) {
  const { t } = useLanguage();
  const [scanning, setScanning] = useState(true);
  const [product, setProduct] = useState<any>(null);
  const [trader, setTrader] = useState<any>(null);
  const [incentivePrograms, setIncentivePrograms] = useState<IncentiveProgram[]>([]);
  const [appliedIncentives, setAppliedIncentives] = useState<string[]>([]);
  const [pointsToEarn, setPointsToEarn] = useState(0);
  const [originalAmount, setOriginalAmount] = useState(0);
  const [amount, setAmount] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error' | 'pin_required'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [hasFlash, setHasFlash] = useState(false);
  const [isFlashOn, setIsFlashOn] = useState(false);
  const [scannerKey, setScannerKey] = useState(0);
  const [userPin, setUserPin] = useState<string | null>(null);
  const [enteredPin, setEnteredPin] = useState('');
  
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const readerId = "reader";

  useEffect(() => {
    const fetchPin = async () => {
      if (!auth.currentUser) return;
      try {
        const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
        if (userDoc.exists()) {
          setUserPin(userDoc.data().transactionPin || null);
        }
      } catch (err) {
        console.error("Error fetching user PIN:", err);
      }
    };
    fetchPin();
  }, []);

  useEffect(() => {
    const html5QrCode = new Html5Qrcode(readerId, {
      formatsToSupport: [
        Html5QrcodeSupportedFormats.QR_CODE,
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.CODE_128,
        Html5QrcodeSupportedFormats.CODE_39,
        Html5QrcodeSupportedFormats.UPC_A,
        Html5QrcodeSupportedFormats.UPC_E,
        Html5QrcodeSupportedFormats.ITF
      ],
      verbose: false
    });
    scannerRef.current = html5QrCode;

    const config = { 
      fps: 20, // Higher FPS for faster scanning
      qrbox: { width: 250, height: 250 },
      aspectRatio: 1.0
    };

    // Start scanning
    html5QrCode.start(
      { facingMode: "environment" }, 
      config, 
      onScanSuccess, 
      onScanFailure
    ).then(() => {
      // Check for flashlight support
      try {
        // Use a small timeout to ensure track is fully ready
        setTimeout(() => {
          if (scannerRef.current) {
            const capabilities = scannerRef.current.getRunningTrackCapabilities();
            if (capabilities && (capabilities as any).torch) {
              setHasFlash(true);
            }
          }
        }, 500);
      } catch (e) {
        console.warn("Flashlight check failed", e);
      }
    }).catch(err => {
      console.error("Failed to start scanner", err);
      setError("Camera access denied or not found.");
      setStatus('error');
    });

    function onScanSuccess(decodedText: string) {
      stopScanner();
      setScanning(false);
      handleProductLookup(decodedText);
    }

    function onScanFailure(error: any) {
      // Ignore frequent scan failures
    }

    return () => {
      stopScanner();
    };
  }, [scannerKey]);

  const stopScanner = () => {
    if (scannerRef.current && scannerRef.current.isScanning) {
      scannerRef.current.stop().catch(err => console.error("Failed to stop scanner", err));
    }
  };

  const toggleFlash = async () => {
    if (!scannerRef.current || !hasFlash) return;
    try {
      const newState = !isFlashOn;
      await scannerRef.current.applyVideoConstraints({
        advanced: [{ torch: newState }] as any
      });
      setIsFlashOn(newState);
    } catch (err) {
      console.error("Failed to toggle flash", err);
    }
  };

  const handleProductLookup = async (scannedData: string) => {
    setLoading(true);
    setError(null);
    try {
      let productId = '';
      let productCode = scannedData.toUpperCase().trim();
      let directAmount = 0;

      // Try to parse as JSON first (for generated QRs that contain full product info or direct payment)
      try {
        const parsed = JSON.parse(scannedData);
        if (parsed.type === 'direct_payment') {
          const traderRef = doc(db, 'users', parsed.traderId);
          const traderSnap = await getDoc(traderRef);
          if (traderSnap.exists()) {
            setTrader({ id: traderSnap.id, ...traderSnap.data() });
            setProduct({
              id: 'direct_payment',
              name: 'Direct Payment',
              traderId: parsed.traderId,
              price: parsed.amount || 0
            });
            setOriginalAmount(parsed.amount || 0);
            setAmount((parsed.amount || 0).toString());
            setLoading(false);
            return;
          }
        }
        if (parsed.id) {
          productId = parsed.id;
        }
        if (parsed.code) {
          productCode = parsed.code.toUpperCase().trim();
        }
      } catch (e) {
        // Not JSON, check for prefixes
        if (scannedData.startsWith('esoko-trader-') || scannedData.startsWith('esoko-shop-')) {
          const actualTraderId = scannedData.replace('esoko-trader-', '').replace('esoko-shop-', '');
          const traderRef = doc(db, 'users', actualTraderId);
          const traderSnap = await getDoc(traderRef);
          if (traderSnap.exists() && traderSnap.data()?.role === 'trader') {
            const traderData = { id: traderSnap.id, ...traderSnap.data() } as any;
            setTrader(traderData);
            setProduct({
              id: 'direct_payment',
              name: 'Direct Payment',
              traderId: traderSnap.id,
              price: 0
            });
            setOriginalAmount(0);
            setAmount('');
            setLoading(false);
            return;
          }
        }
      }

      let productDocSnap: any = null;

      // 1. Try by ID if we have one from JSON
      if (productId) {
        const docRef = doc(db, 'products', productId);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          productDocSnap = snap;
        }
      }

      // 2. If not found, try by code (barcode)
      if (!productDocSnap) {
        const q = query(collection(db, 'products'), where('code', '==', productCode));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          productDocSnap = snapshot.docs[0];
        }
      }

      // 3. If still not found, try the raw scanned data as a direct ID
      if (!productDocSnap) {
        const docRef = doc(db, 'products', scannedData);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          productDocSnap = snap;
        }
      }

      // 4. If still not found, check if it's a Merchant ID (User with role 'trader')
      if (!productDocSnap) {
        const traderRef = doc(db, 'users', scannedData);
        const traderSnap = await getDoc(traderRef);
        if (traderSnap.exists() && traderSnap.data()?.role === 'trader') {
          const traderData = { id: traderSnap.id, ...traderSnap.data() } as any;
          setTrader(traderData);
          setProduct({
            id: 'direct_payment',
            name: 'Direct Payment',
            traderId: traderSnap.id,
            price: 0
          });
          setOriginalAmount(0);
          setAmount('');
          setLoading(false);
          return;
        }
      }

      if (!productDocSnap) {
        setError("Product not found. Please check the code and try again.");
        setStatus('error');
        return;
      }

      const productData = { id: productDocSnap.id, ...productDocSnap.data() } as any;
      setProduct(productData);
      setOriginalAmount(productData.price);
      setAmount(productData.price.toString());

      // Fetch trader info and incentives
      const [traderDoc, incentiveSnapshot] = await Promise.all([
        getDoc(doc(db, 'users', productData.traderId)),
        getDocs(query(collection(db, 'incentive_programs'), where('traderId', '==', productData.traderId), where('active', '==', true)))
      ]);

      if (traderDoc.exists()) {
        setTrader(traderDoc.data());
      }

      const programs = incentiveSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as IncentiveProgram));
      setIncentivePrograms(programs);

      // Initial incentive calculation
      if (auth.currentUser) {
        const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
        if (userDoc.exists()) {
          const { finalAmount, pointsEarned, appliedIncentives: applied } = calculateIncentives(
            productData.price,
            1,
            programs,
            userDoc.data()
          );
          setAmount(finalAmount.toString());
          setPointsToEarn(pointsEarned);
          setAppliedIncentives(applied);
        }
      }
    } catch (err) {
      console.error("Product lookup error:", err);
      setError("An error occurred while looking up the product.");
      setStatus('error');
    } finally {
      setLoading(false);
    }
  };

  const handlePayment = async () => {
    if (!auth.currentUser || !product || !trader) return;
    
    const payAmount = Number(amount);
    if (isNaN(payAmount) || payAmount <= 0) {
      setError("Invalid amount");
      return;
    }

    if (userPin && status !== 'pin_required') {
      setStatus('pin_required');
      return;
    }

    if (userPin && enteredPin !== userPin) {
      setError(t.common.pinMismatch);
      setEnteredPin('');
      return;
    }

    setLoading(true);
    setStatus('processing');
    
    try {

      await runTransaction(db, async (transaction) => {
        const customerRef = doc(db, 'users', auth.currentUser!.uid);
        const traderRef = doc(db, 'users', product.traderId);
        
        const [customerDoc, traderDoc] = await Promise.all([
          transaction.get(customerRef),
          transaction.get(traderRef)
        ]);

        if (!customerDoc.exists()) throw new Error("Customer not found");
        if (!traderDoc.exists()) throw new Error("Trader not found");

        const customerBalance = customerDoc.data().walletBalance || 0;
        const currentPoints = customerDoc.data().points || 0;
        
        if (customerBalance < payAmount) {
          throw new Error("Insufficient balance");
        }

        // Update balances and points
        transaction.update(customerRef, { 
          walletBalance: customerBalance - payAmount,
          points: currentPoints + pointsToEarn
        });
        transaction.update(traderRef, { walletBalance: (traderDoc.data().walletBalance || 0) + payAmount });

        // Record transaction for customer
        const customerTxRef = doc(collection(db, 'transactions'));
        transaction.set(customerTxRef, {
          userId: auth.currentUser!.uid,
          amount: payAmount,
          type: 'payment',
          method: 'wallet',
          status: 'completed',
          category: 'personal',
          timestamp: serverTimestamp(),
          recipientId: product.traderId,
          productName: product.name,
          productId: product.id,
          traderName: traderDoc.data().businessName || traderDoc.data().name
        });

        // Record transaction for trader
        const traderTxRef = doc(collection(db, 'transactions'));
        transaction.set(traderTxRef, {
          userId: product.traderId,
          amount: payAmount,
          type: 'deposit',
          method: 'wallet',
          status: 'completed',
          category: 'business',
          timestamp: serverTimestamp(),
          senderId: auth.currentUser!.uid,
          productName: product.name,
          productId: product.id,
          customerName: customerDoc.data().name
        });

        // Record purchase
        const purchaseRef = doc(collection(db, 'purchases'));
        transaction.set(purchaseRef, {
          customerId: auth.currentUser!.uid,
          traderId: product.traderId,
          productId: product.id,
          productName: product.name,
          traderName: traderDoc.data().businessName || traderDoc.data().name,
          amount: payAmount,
          quantity: 1,
          pointsEarned: pointsToEarn,
          appliedIncentives,
          status: 'approved',
          timestamp: serverTimestamp()
        });
      });

      setStatus('success');
      setTimeout(() => {
        onSuccess?.();
        onClose();
      }, 2000);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Payment failed");
      setStatus('error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-xl z-[100] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white w-full max-w-sm rounded-[2.5rem] overflow-hidden shadow-2xl relative"
      >
        <button 
          onClick={onClose}
          className="absolute top-6 right-6 p-2 bg-neutral-100 rounded-full text-neutral-400 hover:text-neutral-600 z-10 transition-colors"
        >
          <X size={20} />
        </button>

        <div className="p-8">
          {scanning ? (
            <div className="space-y-6">
              <div className="text-center">
                <h3 className="text-xl font-black text-neutral-900 tracking-tight">Scan Product</h3>
                <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mt-1">Point camera at QR or Barcode</p>
              </div>
              
              <div className="relative aspect-square overflow-hidden rounded-3xl bg-neutral-900 border-4 border-orange-100 group">
                <div id={readerId} className="w-full h-full object-cover"></div>
                
                {/* Scanning Overlay */}
                <div className="absolute inset-0 pointer-events-none">
                  <div className="absolute inset-0 border-[40px] border-black/40"></div>
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[170px] h-[170px] border-2 border-orange-500 rounded-2xl shadow-[0_0_0_1000px_rgba(0,0,0,0.3)]">
                    <motion.div 
                      animate={{ top: ['0%', '100%', '0%'] }}
                      transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                      className="absolute left-0 right-0 h-0.5 bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.8)]"
                    />
                  </div>
                </div>

                {/* Flash Toggle */}
                {hasFlash && (
                  <button 
                    onClick={toggleFlash}
                    className={cn(
                      "absolute bottom-4 right-4 p-3 rounded-xl backdrop-blur-md transition-all active:scale-95",
                      isFlashOn ? "bg-orange-500 text-white" : "bg-white/20 text-white hover:bg-white/30"
                    )}
                  >
                    {isFlashOn ? <Zap size={20} /> : <ZapOff size={20} />}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-center gap-2 text-neutral-400">
                <Loader2 className="animate-spin" size={14} />
                <span className="text-[10px] font-black uppercase tracking-widest">Searching for codes...</span>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {status === 'processing' && (
                <div className="text-center py-12 space-y-4">
                  <div className="relative w-20 h-20 mx-auto">
                    <div className="absolute inset-0 border-4 border-orange-100 rounded-full"></div>
                    <motion.div 
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                      className="absolute inset-0 border-4 border-orange-600 border-t-transparent rounded-full"
                    />
                  </div>
                  <p className="text-sm font-black text-neutral-900 uppercase tracking-widest">Securing Payment...</p>
                </div>
              )}

              {status === 'pin_required' && (
                <div className="space-y-6">
                  <div className="text-center">
                    <div className="w-16 h-16 bg-orange-100 text-orange-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                      <ShieldCheck size={32} />
                    </div>
                    <h4 className="text-xl font-black text-neutral-900">{t.common.enterTransactionPin}</h4>
                    <p className="text-xs text-neutral-500 mt-1">{t.common.enterPinToAuthorize}</p>
                  </div>

                  <div className="flex justify-center gap-3 mb-8">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                      <div 
                        key={i} 
                        className={cn(
                          "w-10 h-12 rounded-xl border-2 flex items-center justify-center text-xl font-black transition-all",
                          enteredPin.length >= i ? "border-orange-600 bg-orange-50 text-orange-600" : "border-neutral-200 bg-neutral-50"
                        )}
                      >
                        {enteredPin.length >= i ? '•' : ''}
                      </div>
                    ))}
                  </div>

                  {error && (
                    <div className="p-3 bg-red-50 border border-red-100 rounded-xl flex items-center gap-2 text-red-600 mb-4">
                      <AlertCircle size={16} />
                      <p className="text-[10px] font-bold">{error}</p>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-3">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, 'OK'].map((num) => (
                      <button
                        key={num.toString()}
                        type="button"
                        onClick={() => {
                          if (num === 'C') setEnteredPin('');
                          else if (num === 'OK') {
                            if (enteredPin.length >= 4) handlePayment();
                          }
                          else if (enteredPin.length < 6) setEnteredPin(prev => prev + num);
                        }}
                        className={cn(
                          "py-4 rounded-2xl font-black text-lg transition-all active:scale-95",
                          num === 'OK' ? "bg-orange-600 text-white" : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                        )}
                      >
                        {num}
                      </button>
                    ))}
                  </div>

                  <button 
                    onClick={() => {
                      setStatus('idle');
                      setEnteredPin('');
                      setError(null);
                    }}
                    className="w-full py-3 text-neutral-400 font-bold text-xs hover:text-neutral-600 transition-colors"
                  >
                    {t.common.back}
                  </button>
                </div>
              )}

              {status === 'success' && (
                <div className="text-center py-12 space-y-4">
                  <motion.div 
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto"
                  >
                    <CheckCircle2 size={40} />
                  </motion.div>
                  <h4 className="text-xl font-black text-neutral-900">Payment Successful!</h4>
                  <p className="text-sm text-neutral-500 leading-relaxed">
                    RWF {formatCurrency(amount)} transferred to <br/>
                    <span className="font-bold text-neutral-900">{trader?.businessName || trader?.name}</span>
                  </p>
                </div>
              )}

              {status === 'error' && (
                <div className="text-center py-12 space-y-4">
                  <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
                    <AlertCircle size={40} />
                  </div>
                  <h4 className="text-xl font-black text-neutral-900">Scan Failed</h4>
                  <p className="text-sm text-neutral-500">{error}</p>
                  <button 
                    onClick={() => {
                      setScanning(true);
                      setStatus('idle');
                      setError(null);
                      setProduct(null);
                      setTrader(null);
                      setHasFlash(false);
                      setIsFlashOn(false);
                      setScannerKey(prev => prev + 1);
                    }}
                    className="w-full py-4 bg-neutral-900 text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-neutral-800 transition-colors"
                  >
                    Try Again
                  </button>
                </div>
              )}

              {status === 'idle' && product && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-6"
                >
                  <div className="flex items-center gap-4 p-4 bg-orange-50 rounded-2xl border border-orange-100">
                    <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center text-orange-600 shadow-sm shrink-0">
                      <ShoppingCart size={24} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-black text-orange-400 uppercase tracking-widest">Product Identified</p>
                      <h4 className="font-black text-neutral-900 truncate">{product.name}</h4>
                    </div>
                    {pointsToEarn > 0 && (
                      <div className="bg-orange-600 text-white px-2 py-1 rounded-lg text-[10px] font-black flex items-center gap-1">
                        <Star size={10} /> +{pointsToEarn}
                      </div>
                    )}
                  </div>

                  {appliedIncentives.length > 0 && (
                    <div className="space-y-1">
                      {appliedIncentives.map((inc, i) => (
                        <div key={i} className="flex items-center gap-2 text-[10px] font-bold text-green-600 bg-green-50 px-3 py-1.5 rounded-xl border border-green-100">
                          <CheckCircle2 size={12} /> {inc}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className="flex items-center gap-3 p-3 bg-neutral-50 rounded-xl">
                      <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center text-neutral-500 shadow-sm">
                        <User size={16} />
                      </div>
                      <div>
                        <p className="text-[8px] font-black text-neutral-400 uppercase tracking-widest">Merchant</p>
                        <p className="text-xs font-bold text-neutral-900">{trader?.businessName || trader?.name || 'ESOKO Merchant'}</p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest block ml-1">Payment Amount (RWF)</label>
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-neutral-400">RWF</span>
                        <input 
                          type="number"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          className="w-full pl-16 pr-4 py-4 bg-neutral-50 border border-neutral-100 rounded-2xl text-2xl font-black focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                        />
                      </div>
                      <p className="text-[9px] text-neutral-400 font-bold italic ml-1">* You can adjust the amount for tips or partial payments</p>
                    </div>
                  </div>

                  <button 
                    onClick={handlePayment}
                    disabled={loading}
                    className="w-full py-5 bg-orange-600 text-white rounded-2xl font-black text-lg shadow-lg shadow-orange-200 hover:bg-orange-700 active:scale-95 transition-all flex items-center justify-center gap-3"
                  >
                    {loading ? <Loader2 className="animate-spin" /> : <>Confirm Payment <CheckCircle2 size={24} /></>}
                  </button>
                </motion.div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
