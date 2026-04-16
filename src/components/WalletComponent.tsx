import React, { useState } from 'react';
import { Wallet, ArrowUpRight, ArrowDownLeft, CreditCard, Smartphone, History, Loader2, ShieldCheck, TrendingUp, Send, Search, Filter, ChevronDown, CheckCircle2, XCircle, Clock, Globe, Download } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db, serverTimestamp } from '../firebase';
import { collection, addDoc, updateDoc, doc, increment, runTransaction, query, where, getDocs, onSnapshot, getDoc } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrorHandler';
import { useLanguage } from '../context/LanguageContext';
import { cn, formatCurrency, formatCurrencyInput, parseCurrencyInput, toDate } from '../lib/utils';
import LinkedAccounts from './LinkedAccounts';
import { 
  RWANDAN_BANKS, 
  MOBILE_MONEY_PROVIDERS, 
  DIGITAL_WALLETS, 
  GOV_UTILITY_PAYMENTS, 
  REMITTANCE_SERVICES, 
  CARD_SCHEMES 
} from '../constants/rwandaPayments';

import { generateReceipt } from '../lib/pdfGenerator';

interface Transaction {
  id: string;
  userId: string;
  amount: number;
  type: 'deposit' | 'withdrawal' | 'payment' | 'payroll' | 'supply' | 'refund';
  method: string;
  status: 'pending' | 'completed' | 'failed';
  timestamp: any;
  category: 'business' | 'personal';
  fromCustomer?: string;
  productName?: string;
  senderName?: string;
  recipientName?: string;
  traderName?: string;
}

interface LinkedAccount {
  id: string;
  userId: string;
  type: any;
  provider: string;
  accountNumber: string;
  accountName: string;
  isDefault: boolean;
  createdAt: any;
}

interface WalletComponentProps {
  balance: number;
  userId: string;
  transactions: Transaction[];
  title?: string;
  tier?: 'free' | 'premium';
  loyaltyPoints?: number;
}

export default function WalletComponent({ balance, userId, transactions, title, tier = 'free', loyaltyPoints = 0 }: WalletComponentProps) {
  const { t } = useLanguage();
  const [isDepositing, setIsDepositing] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawAccount, setWithdrawAccount] = useState('');
  const [sendAmount, setSendAmount] = useState('');
  const [recipientId, setRecipientId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'mobile_money' | 'card' | 'bnr_emoney' | 'bank_transfer' | 'mpesa' | 'regional_momo' | 'digital_wallet' | 'gov_services'>('mobile_money');
  const [withdrawMethod, setWithdrawMethod] = useState<'mobile_money' | 'card' | 'bnr_emoney' | 'bank_transfer' | 'mpesa' | 'regional_momo' | 'digital_wallet'>('mobile_money');
  const [paymentDetails, setPaymentDetails] = useState({
    phoneNumber: '',
    accountNumber: '',
    bankName: '',
    cardHolder: '',
    cardNumber: '',
    walletEmail: '',
    billId: '',
    provider: ''
  });

  // Filtering and Search State
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'deposit' | 'withdrawal' | 'payment' | 'payroll' | 'supply'>('all');
  const [filterCategory, setFilterCategory] = useState<'all' | 'business' | 'personal'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'amount_high' | 'amount_low'>('newest');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  // Simulated Gateway State
  const [gatewayStatus, setGatewayStatus] = useState<'idle' | 'processing' | 'success' | 'failed'>('idle');
  const [showMoMoPrompt, setShowMoMoPrompt] = useState(false);
  const [momoPin, setMomoPin] = useState('');
  const [linkedAccounts, setLinkedAccounts] = useState<any[]>([]);
  const [selectedLinkedAccount, setSelectedLinkedAccount] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showPinModal, setShowPinModal] = useState(false);
  const [enteredPin, setEnteredPin] = useState('');
  const [pinAction, setPinAction] = useState<{ type: 'withdraw' | 'send', data: any } | null>(null);
  const [userPin, setUserPin] = useState<string | null>(null);
  const [isSettingPin, setIsSettingPin] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifiedRecipient, setVerifiedRecipient] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [systemConfig, setSystemConfig] = useState<any>(null);

  React.useEffect(() => {
    const unsubConfig = onSnapshot(doc(db, 'system_config', 'global'), (snap) => {
      if (snap.exists()) setSystemConfig(snap.data());
    }, (err) => {
      console.error("Wallet system config error:", err);
    });
    return () => unsubConfig();
  }, []);

  const verifyRecipient = async (appNum: string) => {
    if (appNum.length !== 8) {
      setVerifiedRecipient(null);
      return;
    }
    setIsVerifying(true);
    try {
      const q = query(collection(db, 'users'), where("appNumber", "==", appNum));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const data = snap.docs[0].data();
        setVerifiedRecipient(data.name || data.businessName || "Unknown User");
      } else {
        setVerifiedRecipient(null);
      }
    } catch (err) {
      console.error("Verification error:", err);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.length < 4 || newPin.length > 6) {
      setPinError("PIN must be 4-6 digits");
      return;
    }
    if (newPin !== confirmPin) {
      setPinError("PINs do not match");
      return;
    }

    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', userId), {
        transactionPin: newPin
      });
      setUserPin(newPin);
      setIsSettingPin(false);
      setNewPin('');
      setConfirmPin('');
      setPinError(null);
    } catch (err) {
      console.error("Error setting PIN:", err);
      setPinError("Failed to set PIN. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Fetch user's PIN
  React.useEffect(() => {
    if (!userId) return;
    const fetchPin = async () => {
      try {
        const userDoc = await getDoc(doc(db, 'users', userId));
        if (userDoc.exists()) {
          setUserPin(userDoc.data().transactionPin || null);
        }
      } catch (err) {
        console.error("Error fetching user PIN:", err);
      }
    };
    fetchPin();
  }, [userId]);

  // Fee Calculations
  React.useEffect(() => {
    if (!userId) return;
    const q = query(collection(db, 'linked_accounts'), where('userId', '==', userId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const accounts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as LinkedAccount));
      setLinkedAccounts(accounts);
      
      // Auto-select default account if none selected
      if (!selectedLinkedAccount) {
        const defaultAcc = accounts.find(acc => acc.isDefault);
        if (defaultAcc) {
          setSelectedLinkedAccount(defaultAcc.id);
          setPaymentMethod(defaultAcc.type);
          setPaymentDetails(prev => ({
            ...prev,
            provider: defaultAcc.provider,
            accountNumber: defaultAcc.accountNumber,
            phoneNumber: defaultAcc.accountNumber,
            bankName: defaultAcc.provider
          }));
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'linked_accounts');
    });
    return () => unsubscribe();
  }, [userId, selectedLinkedAccount]);

  // Fee Calculations
  const calculateFees = (amount: number) => {
    const merchantFeeRate = tier === 'premium' ? 0.003 : 0.006;
    const apiFeeRate = 0.001;
    
    const merchantFee = amount * merchantFeeRate;
    const apiFee = amount * apiFeeRate;
    const totalFee = merchantFee + apiFee;
    
    const cashback = merchantFee * 0.05;
    const agentCommission = totalFee * 0.03;
    
    // Loyalty Points Calculation: 1 point per 1000 RWF spent, 2x for premium
    const pointsMultiplier = tier === 'premium' ? 2 : 1;
    const pointsEarned = Math.floor(amount / 1000) * pointsMultiplier;
    
    return {
      merchantFee,
      apiFee,
      totalFee,
      cashback,
      agentCommission,
      pointsEarned
    };
  };

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (paymentMethod === 'mobile_money' && !showMoMoPrompt) {
      setShowMoMoPrompt(true);
      return;
    }

    setLoading(true);
    setGatewayStatus('processing');
    setShowMoMoPrompt(false);
    setMomoPin('');
    
    try {
      const amount = Number(parseCurrencyInput(depositAmount));
      
      // Create pending transaction record first
      let txRef;
      try {
        txRef = await addDoc(collection(db, 'transactions'), {
          userId,
          amount,
          type: 'deposit',
          method: paymentMethod,
          status: 'pending',
          category: 'business',
          timestamp: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'transactions');
      }

      // Simulate Gateway Delay
      await new Promise(resolve => setTimeout(resolve, 2000));

      if (txRef) {
        await runTransaction(db, async (transaction) => {
          const userRef = doc(db, 'users', userId);
          const userDoc = await transaction.get(userRef);
          
          if (!userDoc.exists()) {
            throw new Error("User not found");
          }

          const newBalance = (userDoc.data().walletBalance || 0) + amount;
          
          // Update transaction record to completed
          transaction.update(txRef, { status: 'completed' });

          // Update user balance
          transaction.update(userRef, { walletBalance: newBalance });
        }).catch(err => handleFirestoreError(err, OperationType.WRITE, null));
      }

      setGatewayStatus('success');
      setTimeout(() => {
        setIsDepositing(false);
        setDepositAmount('');
        setGatewayStatus('idle');
      }, 1500);
    } catch (err) {
      console.error(err);
      setGatewayStatus('failed');
    } finally {
      setLoading(false);
    }
  };

  const handleWithdraw = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const amount = Number(parseCurrencyInput(withdrawAmount));
    
    if (amount > balance) {
      setError(t.wallet.insufficientBalance);
      return;
    }

    if (userPin && !showPinModal) {
      setPinAction({ type: 'withdraw', data: { amount } });
      setShowPinModal(true);
      return;
    }

    setLoading(true);
    setError(null);
    setGatewayStatus('processing');

    try {
      // Create pending transaction record first
      let txRef;
      try {
        txRef = await addDoc(collection(db, 'transactions'), {
          userId,
          amount,
          type: 'withdrawal',
          method: withdrawMethod,
          status: 'pending',
          category: 'business',
          timestamp: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'transactions');
      }

      // Simulate Gateway Delay
      await new Promise(resolve => setTimeout(resolve, 2000));

      if (txRef) {
        await runTransaction(db, async (transaction) => {
          const userRef = doc(db, 'users', userId);
          const userDoc = await transaction.get(userRef);
          
          if (!userDoc.exists()) {
            throw new Error("User not found");
          }

          const currentBalance = userDoc.data().walletBalance || 0;
          if (currentBalance < amount) {
            throw new Error("Insufficient balance");
          }

          const newBalance = currentBalance - amount;
          
          // Update transaction record to completed
          transaction.update(txRef, { status: 'completed' });

          // Update user balance
          transaction.update(userRef, { walletBalance: newBalance });
        }).catch(err => handleFirestoreError(err, OperationType.WRITE, null));
      }

      setGatewayStatus('success');
      setTimeout(() => {
        setIsWithdrawing(false);
        setWithdrawAmount('');
        setGatewayStatus('idle');
      }, 1500);
    } catch (err) {
      console.error(err);
      setGatewayStatus('failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const amount = Number(parseCurrencyInput(sendAmount));
    
    if (amount > balance) {
      setError(t.wallet.insufficientBalance);
      return;
    }

    if (!recipientId || recipientId.length !== 8) {
      setError(t.wallet.invalidAppNumber);
      return;
    }

    if (userPin && !showPinModal) {
      setPinAction({ type: 'send', data: { amount, recipientId } });
      setShowPinModal(true);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { totalFee, cashback } = calculateFees(amount);
      const totalDeduction = amount + totalFee;

      // Find recipient by appNumber
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where("appNumber", "==", recipientId));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        throw new Error(t.wallet.userNotFound);
      }

      const recipientDoc = querySnapshot.docs[0];
      const recipientUid = recipientDoc.id;

      if (recipientUid === userId) {
        throw new Error("Cannot send money to yourself");
      }

      await runTransaction(db, async (transaction) => {
        const senderRef = doc(db, 'users', userId);
        const recipientRef = doc(db, 'users', recipientUid);
        
        const [senderDoc, rDoc] = await Promise.all([
          transaction.get(senderRef),
          transaction.get(recipientRef)
        ]);

        if (!senderDoc.exists()) throw new Error("Sender not found");
        if (!rDoc.exists()) throw new Error("Recipient not found");

        const senderBalance = senderDoc.data().walletBalance || 0;
        const currentPoints = senderDoc.data().loyaltyPoints || 0;
        const { totalFee, cashback, pointsEarned } = calculateFees(amount);

        if (senderBalance < totalDeduction) {
          throw new Error("Insufficient balance to cover fees");
        }

        // 1. Update balances and points
        transaction.update(senderRef, { 
          walletBalance: senderBalance - totalDeduction + cashback,
          loyaltyPoints: currentPoints + pointsEarned
        });
        transaction.update(recipientRef, { 
          walletBalance: (rDoc.data().walletBalance || 0) + amount 
        });

        // 2. Record transactions
        const senderTxRef = doc(collection(db, 'transactions'));
        transaction.set(senderTxRef, {
          userId,
          amount: totalDeduction,
          type: 'payment',
          method: 'wallet',
          status: 'completed',
          category: 'business',
          timestamp: serverTimestamp(),
          recipientId: recipientUid,
          recipientAppNumber: recipientId,
          fee: totalFee
        });

        const recipientTxRef = doc(collection(db, 'transactions'));
        transaction.set(recipientTxRef, {
          userId: recipientUid,
          amount: amount,
          type: 'deposit',
          method: 'wallet',
          status: 'completed',
          category: 'business',
          timestamp: serverTimestamp(),
          senderId: userId
        });

        // 3. Record cashback if any
        if (cashback > 0) {
          const cashbackTxRef = doc(collection(db, 'transactions'));
          transaction.set(cashbackTxRef, {
            userId,
            amount: cashback,
            type: 'deposit',
            method: 'cashback',
            status: 'completed',
            category: 'business',
            timestamp: serverTimestamp(),
          });
        }
      }).catch(err => handleFirestoreError(err, OperationType.WRITE, null));

      setGatewayStatus('success');
      setTimeout(() => {
        setIsSending(false);
        setSendAmount('');
        setRecipientId('');
        setGatewayStatus('idle');
      }, 1500);
    } catch (err: any) {
      console.error(err);
      setError(err.message || t.wallet.transferFailed);
    } finally {
      setLoading(false);
    }
  };

  // Filter and Sort Transactions
  const filteredTransactions = transactions
    .filter(tx => {
      const matchesSearch = 
        tx.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        tx.productName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        tx.fromCustomer?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        tx.method.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesType = filterType === 'all' || tx.type === filterType;
      const matchesCategory = filterCategory === 'all' || tx.category === filterCategory;
      
      const txDate = toDate(tx.timestamp);
      const matchesStartDate = !startDate || txDate >= new Date(startDate);
      const matchesEndDate = !endDate || txDate <= new Date(new Date(endDate).setHours(23, 59, 59, 999));
      
      return matchesSearch && matchesType && matchesCategory && matchesStartDate && matchesEndDate;
    })
    .sort((a, b) => {
      if (sortBy === 'newest') return toDate(b.timestamp).getTime() - toDate(a.timestamp).getTime();
      if (sortBy === 'oldest') return toDate(a.timestamp).getTime() - toDate(b.timestamp).getTime();
      if (sortBy === 'amount_high') return b.amount - a.amount;
      if (sortBy === 'amount_low') return a.amount - b.amount;
      return 0;
    });

  const handlePinSubmit = async () => {
    if (enteredPin === userPin) {
      setShowPinModal(false);
      const action = pinAction;
      setPinAction(null);
      setEnteredPin('');
      
      if (action?.type === 'withdraw') {
        await handleWithdraw();
      } else if (action?.type === 'send') {
        await handleSend();
      }
    } else {
      setError(t.common.pinMismatch);
      setEnteredPin('');
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="lg:col-span-1 wallet-card p-8 text-white relative overflow-hidden"
        >
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-8">
              <div className="w-12 h-12 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center">
                <Wallet size={24} />
              </div>
              <div className="flex items-center gap-2 px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-[10px] font-black uppercase tracking-widest">
                <ShieldCheck size={14} /> {t.common.secure}
              </div>
            </div>
            <p className="text-orange-100 font-black text-[10px] uppercase tracking-[0.2em] mb-1">{t.wallet.availableBalance}</p>
            <h3 className="text-4xl font-black mt-2 mb-8">RWF {formatCurrency(balance)}</h3>
            
            <div className="flex items-center justify-between mb-8 p-4 bg-white/10 backdrop-blur-md rounded-[2rem] border border-white/10">
              <div>
                <p className="text-orange-100 text-[8px] font-black uppercase tracking-widest mb-1">Loyalty Tier</p>
                <div className="flex items-center gap-2">
                  <div className={cn(
                    "w-2 h-2 rounded-full animate-pulse",
                    tier === 'premium' ? "bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.6)]" : "bg-blue-400"
                  )} />
                  <p className="font-bold text-xs capitalize tracking-tight">{tier} Member</p>
                </div>
              </div>
              <div className="text-right">
                {!userPin ? (
                  <button 
                    onClick={() => setIsSettingPin(true)}
                    className="flex items-center gap-1 text-[8px] font-black uppercase tracking-widest text-white bg-orange-500 px-2 py-1 rounded-full hover:bg-orange-400 transition-all"
                  >
                    <ShieldCheck size={10} /> Set Security PIN
                  </button>
                ) : (
                  <>
                    <p className="text-orange-100 text-[8px] font-black uppercase tracking-widest mb-1">Points Balance</p>
                    <p className="font-black text-lg leading-none">{loyaltyPoints.toLocaleString()} <span className="text-[8px] uppercase">pts</span></p>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setIsDepositing(true)}
                className="py-4 bg-white text-orange-600 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-orange-50 transition-all flex items-center justify-center gap-2"
              >
                <ArrowUpRight size={18} /> {t.wallet.deposit}
              </button>
              <button 
                onClick={() => setIsWithdrawing(true)}
                className="py-4 bg-white/20 backdrop-blur-md text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-white/30 transition-all flex items-center justify-center gap-2"
              >
                <ArrowDownLeft size={18} /> {t.wallet.withdraw}
              </button>
              <button 
                onClick={() => {
                  if (systemConfig && systemConfig.p2pEnabled === false) {
                    alert("P2P Transfers are currently disabled by the administrator.");
                    return;
                  }
                  setIsSending(true);
                }}
                className={cn(
                  "col-span-2 py-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2 border",
                  systemConfig?.p2pEnabled === false 
                    ? "bg-slate-800 text-slate-500 border-slate-700 cursor-not-allowed" 
                    : "bg-orange-500 text-white hover:bg-orange-400 border-orange-400"
                )}
              >
                <Send size={18} /> {t.wallet.sendMoney || 'Send Money'}
              </button>
            </div>
          </div>
          <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-white/10 rounded-full blur-3xl"></div>
        </motion.div>

        <div className="lg:col-span-2 space-y-8">
          <LinkedAccounts userId={userId} />
          
          <div className="card p-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-neutral-50 text-slate-900 rounded-xl flex items-center justify-center">
                <History size={20} />
              </div>
              <h3 className="text-xl font-black text-slate-900 tracking-tight">{t.wallet.recentTransactions}</h3>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 md:flex-none">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
                <input 
                  type="text"
                  placeholder={t.common.searchTransactions}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full md:w-64 pl-11 pr-4 py-3 bg-neutral-50 border border-neutral-100 rounded-2xl text-xs font-bold focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                />
              </div>
              <button 
                onClick={() => setShowFilters(!showFilters)}
                className={cn(
                  "p-3 rounded-2xl border transition-all",
                  showFilters ? "bg-slate-900 text-white border-slate-900" : "bg-white text-neutral-400 border-neutral-100 hover:border-neutral-200"
                )}
              >
                <Filter size={20} />
              </button>
            </div>
          </div>

          <AnimatePresence>
            {showFilters && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden mb-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-neutral-50 rounded-2xl border border-neutral-100">
                  <div>
                    <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2">{t.common.filterByType}</label>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { id: 'all', label: t.common.allTypes },
                        { id: 'deposit', label: t.common.deposits },
                        { id: 'withdrawal', label: t.common.withdrawals },
                        { id: 'payment', label: t.common.payments }
                      ].map(type => (
                        <button
                          key={type.id}
                          onClick={() => setFilterType(type.id as any)}
                          className={cn(
                            "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                            filterType === type.id ? "bg-orange-600 text-white" : "bg-white text-neutral-500 border border-neutral-200 hover:border-neutral-300"
                          )}
                        >
                          {type.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2">Category</label>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { id: 'all', label: 'All' },
                        { id: 'business', label: 'Business' },
                        { id: 'personal', label: 'Personal' }
                      ].map(cat => (
                        <button
                          key={cat.id}
                          onClick={() => setFilterCategory(cat.id as any)}
                          className={cn(
                            "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                            filterCategory === cat.id ? "bg-orange-600 text-white" : "bg-white text-neutral-500 border border-neutral-200 hover:border-neutral-300"
                          )}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2">{t.common.sortBy}</label>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="newest">{t.common.newest}</option>
                      <option value="oldest">{t.common.oldest}</option>
                      <option value="amount_high">{t.common.amountHigh}</option>
                      <option value="amount_low">{t.common.amountLow}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2">{t.common.startDate}</label>
                    <input 
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2">{t.common.endDate}</label>
                    <input 
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <div className="md:col-span-2 flex justify-end">
                    <button 
                      onClick={() => {
                        setSearchTerm('');
                        setFilterType('all');
                        setSortBy('newest');
                        setStartDate('');
                        setEndDate('');
                      }}
                      className="text-xs font-bold text-orange-600 hover:text-orange-700 underline underline-offset-4"
                    >
                      {t.common.clear || 'Clear All Filters'}
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="space-y-3">
            {filteredTransactions.map((tx) => (
              <div key={tx.id} className="card p-4 flex items-center justify-between hover:bg-neutral-50 transition-all group">
                <div className="flex items-center gap-4">
                  <div className={cn(
                    "w-12 h-12 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 shadow-sm",
                    tx.type === 'deposit' ? 'bg-green-50 text-green-600' : 
                    tx.type === 'payment' ? 'bg-blue-50 text-blue-600' : 'bg-red-50 text-red-600'
                  )}>
                    {tx.type === 'deposit' ? <ArrowUpRight size={24} /> : <ArrowDownLeft size={24} />}
                  </div>
                  <div>
                    <p className="font-black text-slate-900 text-sm capitalize">
                      {tx.type === 'deposit' ? t.common.deposits : 
                       tx.type === 'withdrawal' ? t.common.withdrawals : 
                       tx.type === 'payroll' ? 'Payroll' :
                       tx.type === 'supply' ? 'Supply' :
                       t.common.payments}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <p className="text-[10px] text-neutral-400 font-bold uppercase tracking-widest">
                        {toDate(tx.timestamp).toLocaleDateString()} • {tx.method.replace('_', ' ')}
                      </p>
                      <button 
                        onClick={async () => {
                          const newCat = tx.category === 'business' ? 'personal' : 'business';
                          await updateDoc(doc(db, 'transactions', tx.id), { category: newCat });
                        }}
                        className={cn(
                          "px-2 py-0.5 rounded-lg text-[8px] font-black uppercase tracking-widest transition-all",
                          tx.category === 'business' ? "bg-blue-50 text-blue-600 hover:bg-blue-100" : "bg-purple-50 text-purple-600 hover:bg-purple-100"
                        )}
                      >
                        {tx.category || 'business'}
                      </button>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className={cn(
                      "text-sm font-black",
                      tx.type === 'deposit' ? 'text-green-600' : 'text-slate-900'
                    )}>
                      {tx.type === 'deposit' ? '+' : '-'} {formatCurrency(tx.amount)}
                    </p>
                    <div className={cn(
                      "inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[8px] font-black uppercase tracking-widest mt-1",
                      tx.status === 'completed' ? "bg-green-50 text-green-600" : 
                      tx.status === 'pending' ? "bg-yellow-50 text-yellow-600" : "bg-red-50 text-red-600"
                    )}>
                      {tx.status === 'completed' && <CheckCircle2 size={8} />}
                      {tx.status === 'pending' && <Clock size={8} />}
                      {tx.status === 'failed' && <XCircle size={8} />}
                      {tx.status}
                    </div>
                  </div>
                  <button
                    onClick={() => generateReceipt({
                      transactionId: tx.id,
                      date: toDate(tx.timestamp).toLocaleString(),
                      amount: tx.amount,
                      type: tx.type,
                      method: tx.method,
                      status: tx.status,
                      senderName: tx.senderName,
                      recipientName: tx.recipientName || tx.traderName,
                      productName: tx.productName
                    })}
                    className="p-2 text-neutral-400 hover:text-orange-600 hover:bg-orange-50 rounded-xl transition-all"
                    title="Download Receipt"
                  >
                    <Download size={16} />
                  </button>
                </div>
              </div>
            ))}
            {filteredTransactions.length === 0 && (
              <div className="text-center py-20 bg-neutral-50 rounded-[2rem] border border-dashed border-neutral-200">
                <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
                  <Search className="text-neutral-200" size={32} />
                </div>
                <p className="text-neutral-500 font-bold">{t.wallet.noTransactions}</p>
                <p className="text-xs text-neutral-400 mt-1">Try adjusting your filters or search term</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>

    <AnimatePresence>
        {isDepositing && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-lg rounded-[2.5rem] p-8 shadow-2xl relative overflow-hidden"
            >
              {gatewayStatus !== 'idle' && (
                <div className="absolute inset-0 bg-white/90 backdrop-blur-sm z-10 flex flex-col items-center justify-center p-8 text-center">
                  {gatewayStatus === 'processing' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-6"
                    >
                      <div className="relative">
                        <div className="w-20 h-20 border-4 border-orange-100 rounded-full mx-auto"></div>
                        <motion.div 
                          animate={{ rotate: 360 }}
                          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                          className="absolute inset-0 w-20 h-20 border-4 border-orange-600 border-t-transparent rounded-full mx-auto"
                        ></motion.div>
                      </div>
                      <div>
                        <h4 className="text-xl font-black text-neutral-900">{t.common.processing}</h4>
                        <p className="text-sm text-neutral-500 mt-2">{t.common.gatewayMessage}</p>
                      </div>
                    </motion.div>
                  )}
                  {gatewayStatus === 'success' && (
                    <motion.div
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="space-y-4"
                    >
                      <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto">
                        <CheckCircle2 size={40} />
                      </div>
                      <h4 className="text-xl font-black text-neutral-900">{t.common.transactionCompleted}</h4>
                    </motion.div>
                  )}
                  {gatewayStatus === 'failed' && (
                    <motion.div
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="space-y-4"
                    >
                      <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
                        <XCircle size={40} />
                      </div>
                      <h4 className="text-xl font-black text-neutral-900">{t.common.transactionFailed}</h4>
                      <button 
                        onClick={() => setGatewayStatus('idle')}
                        className="px-6 py-2 bg-neutral-900 text-white rounded-xl font-bold"
                      >
                        Try Again
                      </button>
                    </motion.div>
                  )}
                </div>
              )}
              <h3 className="text-lg font-black text-neutral-900 mb-3">{t.wallet.depositFunds}</h3>
              
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-xl text-red-600 text-[10px] font-bold flex items-center gap-2">
                  <XCircle size={14} />
                  {error}
                </div>
              )}

              {showMoMoPrompt ? (
                <motion.div 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="space-y-4"
                >
                  <div className="text-center">
                    <div className="w-12 h-12 bg-yellow-100 text-yellow-600 rounded-full flex items-center justify-center mx-auto mb-2">
                      <Smartphone size={24} />
                    </div>
                    <h4 className="text-lg font-black">Mobile Money</h4>
                    <p className="text-[10px] text-neutral-500">Enter PIN to authorize RWF {depositAmount}</p>
                  </div>

                  <div className="flex justify-center gap-3">
                    {[1, 2, 3, 4].map((i) => (
                      <div 
                        key={i} 
                        className={cn(
                          "w-12 h-12 rounded-xl border-2 flex items-center justify-center text-2xl font-black transition-all",
                          momoPin.length >= i ? "border-orange-600 bg-orange-50 text-orange-600" : "border-neutral-200 bg-neutral-50"
                        )}
                      >
                        {momoPin.length >= i ? '•' : ''}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, 'OK'].map((num) => (
                      <button
                        key={num.toString()}
                        type="button"
                        onClick={() => {
                          if (num === 'C') setMomoPin('');
                          else if (num === 'OK') {
                            if (momoPin.length === 4) handleDeposit({ preventDefault: () => {} } as any);
                          }
                          else if (momoPin.length < 4) setMomoPin(prev => prev + num);
                        }}
                        className={cn(
                          "py-3 rounded-xl font-black text-base transition-all active:scale-95",
                          num === 'OK' ? "bg-orange-600 text-white col-span-1" : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                        )}
                      >
                        {num}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowMoMoPrompt(false)}
                    className="w-full py-2 text-neutral-500 font-bold text-xs hover:text-neutral-700 transition-colors"
                  >
                    Back to methods
                  </button>
                </motion.div>
              ) : (
                <form onSubmit={handleDeposit} className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">{t.common.amount} (RWF)</label>
                    <input
                      type="text"
                      required
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(formatCurrencyInput(e.target.value))}
                      placeholder={t.wallet.enterAmount}
                      className="w-full px-4 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-base font-bold"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">{t.wallet.paymentMethod}</label>
                    <div className="grid grid-cols-1 gap-1.5 max-h-[220px] overflow-y-auto pr-1 custom-scrollbar">
                      {/* Linked Accounts */}
                      {linkedAccounts.length > 0 && (
                        <div className="mb-2">
                          <p className="text-[9px] font-bold text-neutral-400 uppercase mb-1.5 px-1">{t.wallet.savedMethods}</p>
                          <div className="space-y-1.5">
                            {linkedAccounts.map(acc => (
                              <button
                                key={acc.id}
                                type="button"
                                onClick={() => {
                                  setSelectedLinkedAccount(acc.id);
                                  setPaymentMethod(acc.type);
                                  setPaymentDetails({
                                    ...paymentDetails,
                                    provider: acc.provider,
                                    accountNumber: acc.accountNumber,
                                    phoneNumber: acc.accountNumber,
                                    bankName: acc.provider
                                  });
                                }}
                                className={`w-full flex items-center gap-3 p-2.5 rounded-xl border-2 transition-all ${selectedLinkedAccount === acc.id ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                              >
                                <div className="w-7 h-7 bg-white border border-neutral-200 rounded-lg flex items-center justify-center shrink-0">
                                  {acc.type === 'bank' ? <TrendingUp size={14} className="text-blue-600" /> : <Smartphone size={14} className="text-yellow-600" />}
                                </div>
                                <div className="text-left flex-1 min-w-0">
                                  <p className="font-bold text-xs text-neutral-900 truncate">{acc.provider}</p>
                                  <p className="text-[10px] text-neutral-500 truncate">{acc.accountNumber}</p>
                                </div>
                                {selectedLinkedAccount === acc.id && <CheckCircle2 size={14} className="text-orange-600" />}
                              </button>
                            ))}
                          </div>
                          <div className="h-px bg-neutral-100 my-3" />
                          <p className="text-[9px] font-bold text-neutral-400 uppercase mb-1.5 px-1">{t.wallet.otherMethods}</p>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLinkedAccount(null);
                          setPaymentMethod('bank_transfer');
                        }}
                        className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all ${paymentMethod === 'bank_transfer' && !selectedLinkedAccount ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                      >
                        <div className="w-8 h-8 bg-green-100 text-green-600 rounded-lg flex items-center justify-center shrink-0">
                          <TrendingUp size={16} />
                        </div>
                        <div className="text-left">
                          <p className="font-bold text-sm text-neutral-900">{t.wallet.rwandanBankTransfer}</p>
                          <p className="text-[10px] text-neutral-500">{t.wallet.bankTransferDesc}</p>
                        </div>
                      </button>

                      {paymentMethod === 'bank_transfer' && (
                        <motion.div 
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          className="px-2 pb-2 space-y-3"
                        >
                          <select 
                            value={paymentDetails.bankName}
                            onChange={(e) => setPaymentDetails(prev => ({ ...prev, bankName: e.target.value }))}
                            className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="">{t.wallet.selectBank}</option>
                            {RWANDAN_BANKS.map(bank => (
                              <option key={bank} value={bank}>{bank}</option>
                            ))}
                          </select>
                          <input 
                            type="text"
                            placeholder={t.wallet.accountNumber}
                            value={paymentDetails.accountNumber}
                            onChange={(e) => setPaymentDetails(prev => ({ ...prev, accountNumber: e.target.value }))}
                            className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                          />
                        </motion.div>
                      )}

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('mobile_money')}
                        className={`flex items-center gap-4 p-4 rounded-2xl border-2 transition-all ${paymentMethod === 'mobile_money' ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                      >
                        <div className="w-10 h-10 bg-yellow-100 text-yellow-600 rounded-xl flex items-center justify-center">
                          <Smartphone size={20} />
                        </div>
                        <div className="text-left">
                          <p className="font-bold text-neutral-900">{t.wallet.mobileMoney}</p>
                          <p className="text-xs text-neutral-500">{t.wallet.mobileMoneyDesc}</p>
                        </div>
                      </button>

                      {paymentMethod === 'mobile_money' && (
                        <motion.div 
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          className="px-2 pb-2 space-y-3"
                        >
                          <select 
                            value={paymentDetails.provider}
                            onChange={(e) => setPaymentDetails(prev => ({ ...prev, provider: e.target.value }))}
                            className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="">{t.wallet.selectProvider}</option>
                            {MOBILE_MONEY_PROVIDERS.filter(p => !p.name.includes('Regional')).map(p => (
                              <option key={p.id} value={p.name}>{p.name}</option>
                            ))}
                          </select>
                          <input 
                            type="text"
                            placeholder={t.wallet.phoneNumber}
                            value={paymentDetails.phoneNumber}
                            onChange={(e) => setPaymentDetails(prev => ({ ...prev, phoneNumber: e.target.value }))}
                            className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                          />
                        </motion.div>
                      )}

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('regional_momo')}
                        className={`flex items-center gap-4 p-4 rounded-2xl border-2 transition-all ${paymentMethod === 'regional_momo' ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                      >
                        <div className="w-10 h-10 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center">
                          <Globe size={20} />
                        </div>
                        <div className="text-left">
                          <p className="font-bold text-neutral-900">{t.wallet.regionalMomo}</p>
                          <p className="text-xs text-neutral-500">{t.wallet.regionalMomoDesc}</p>
                        </div>
                      </button>

                      {paymentMethod === 'regional_momo' && (
                        <motion.div 
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          className="px-2 pb-2 space-y-3"
                        >
                          <select 
                            value={paymentDetails.provider}
                            onChange={(e) => setPaymentDetails(prev => ({ ...prev, provider: e.target.value }))}
                            className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="">{t.wallet.selectProvider}</option>
                            {MOBILE_MONEY_PROVIDERS.filter(p => p.name.includes('Regional')).map(p => (
                              <option key={p.id} value={p.name}>{p.name}</option>
                            ))}
                          </select>
                          <input 
                            type="text"
                            placeholder={t.wallet.phoneNumber}
                            value={paymentDetails.phoneNumber}
                            onChange={(e) => setPaymentDetails(prev => ({ ...prev, phoneNumber: e.target.value }))}
                            className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                          />
                        </motion.div>
                      )}

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('card')}
                        className={`flex items-center gap-4 p-4 rounded-2xl border-2 transition-all ${paymentMethod === 'card' ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                      >
                        <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center">
                          <CreditCard size={20} />
                        </div>
                        <div className="text-left">
                          <p className="font-bold text-neutral-900">{t.common.card}</p>
                          <p className="text-xs text-neutral-500">{t.wallet.cardsDesc}</p>
                        </div>
                      </button>

                      {paymentMethod === 'card' && (
                        <motion.div 
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          className="px-2 pb-2 space-y-3"
                        >
                          <select 
                            value={paymentDetails.provider}
                            onChange={(e) => setPaymentDetails(prev => ({ ...prev, provider: e.target.value }))}
                            className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="">{t.wallet.selectCardScheme}</option>
                            {CARD_SCHEMES.map(s => (
                              <option key={s.id} value={s.name}>{s.name}</option>
                            ))}
                          </select>
                          <input 
                            type="text"
                            placeholder={t.wallet.cardNumber}
                            value={paymentDetails.cardNumber}
                            onChange={(e) => setPaymentDetails(prev => ({ ...prev, cardNumber: e.target.value }))}
                            className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                          />
                        </motion.div>
                      )}

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('digital_wallet')}
                        className={`flex items-center gap-4 p-4 rounded-2xl border-2 transition-all ${paymentMethod === 'digital_wallet' ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                      >
                        <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center">
                          <Wallet size={20} />
                        </div>
                        <div className="text-left">
                          <p className="font-bold text-neutral-900">Digital Wallets</p>
                          <p className="text-xs text-neutral-500">{t.wallet.digitalWalletsDesc}</p>
                        </div>
                      </button>

                      {paymentMethod === 'digital_wallet' && (
                        <motion.div 
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          className="px-2 pb-2 space-y-3"
                        >
                          <select 
                            value={paymentDetails.provider}
                            onChange={(e) => setPaymentDetails(prev => ({ ...prev, provider: e.target.value }))}
                            className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="">{t.wallet.selectWallet}</option>
                            {DIGITAL_WALLETS.map(w => (
                              <option key={w.id} value={w.name}>{w.name}</option>
                            ))}
                          </select>
                          <input 
                            type="text"
                            placeholder={t.wallet.walletEmail}
                            value={paymentDetails.walletEmail}
                            onChange={(e) => setPaymentDetails(prev => ({ ...prev, walletEmail: e.target.value }))}
                            className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                          />
                        </motion.div>
                      )}

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('gov_services')}
                        className={`flex items-center gap-4 p-4 rounded-2xl border-2 transition-all ${paymentMethod === 'gov_services' ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                      >
                        <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center">
                          <ShieldCheck size={20} />
                        </div>
                        <div className="text-left">
                          <p className="font-bold text-neutral-900">Gov & Utility Services</p>
                          <p className="text-xs text-neutral-500">{t.wallet.govServicesDesc}</p>
                        </div>
                      </button>

                      {paymentMethod === 'gov_services' && (
                        <motion.div 
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          className="px-2 pb-2 space-y-3"
                        >
                          <select 
                            value={paymentDetails.provider}
                            onChange={(e) => setPaymentDetails(prev => ({ ...prev, provider: e.target.value }))}
                            className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="">{t.wallet.selectService}</option>
                            {GOV_UTILITY_PAYMENTS.map(s => (
                              <option key={s.id} value={s.name}>{s.name}</option>
                            ))}
                          </select>
                          <input 
                            type="text"
                            placeholder={t.wallet.billId}
                            value={paymentDetails.billId}
                            onChange={(e) => setPaymentDetails(prev => ({ ...prev, billId: e.target.value }))}
                            className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500"
                          />
                        </motion.div>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-3 mt-6">
                    <button
                      type="button"
                      onClick={() => setIsDepositing(false)}
                      className="flex-1 py-3 bg-neutral-100 text-neutral-600 rounded-xl font-bold hover:bg-neutral-200 transition-all text-sm"
                    >
                      {t.common.cancel}
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 py-3 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 transition-all flex items-center justify-center gap-2 text-sm"
                    >
                      {loading ? <Loader2 className="animate-spin" /> : <>{t.wallet.confirmDeposit} <ShieldCheck size={18} /></>}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      
      <AnimatePresence>
        {isWithdrawing && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-lg rounded-[2.5rem] p-8 shadow-2xl relative overflow-hidden"
            >
              {gatewayStatus !== 'idle' && (
                <div className="absolute inset-0 bg-white/90 backdrop-blur-sm z-10 flex flex-col items-center justify-center p-8 text-center">
                  {gatewayStatus === 'processing' && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-6"
                    >
                      <div className="relative">
                        <div className="w-20 h-20 border-4 border-orange-100 rounded-full mx-auto"></div>
                        <motion.div 
                          animate={{ rotate: 360 }}
                          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                          className="absolute inset-0 w-20 h-20 border-4 border-orange-600 border-t-transparent rounded-full mx-auto"
                        ></motion.div>
                      </div>
                      <div>
                        <h4 className="text-xl font-black text-neutral-900">{t.common.processing}</h4>
                        <p className="text-sm text-neutral-500 mt-2">{t.common.gatewayMessage}</p>
                      </div>
                    </motion.div>
                  )}
                  {gatewayStatus === 'success' && (
                    <motion.div
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="space-y-4"
                    >
                      <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto">
                        <CheckCircle2 size={40} />
                      </div>
                      <h4 className="text-xl font-black text-neutral-900">{t.common.transactionCompleted}</h4>
                    </motion.div>
                  )}
                  {gatewayStatus === 'failed' && (
                    <motion.div
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="space-y-4"
                    >
                      <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
                        <XCircle size={40} />
                      </div>
                      <h4 className="text-xl font-black text-neutral-900">{t.common.transactionFailed}</h4>
                      <button 
                        onClick={() => setGatewayStatus('idle')}
                        className="px-6 py-2 bg-neutral-900 text-white rounded-xl font-bold"
                      >
                        Try Again
                      </button>
                    </motion.div>
                  )}
                </div>
              )}
              <h3 className="text-lg font-black text-neutral-900 mb-3">{t.wallet.withdrawFunds}</h3>
              
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-xl text-red-600 text-[10px] font-bold flex items-center gap-2">
                  <XCircle size={14} />
                  {error}
                </div>
              )}

              <form onSubmit={handleWithdraw} className="space-y-3">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest">{t.common.amount} (RWF)</label>
                    <span className="text-[10px] font-bold text-orange-600">Max: RWF {formatCurrency(balance)}</span>
                  </div>
                  <input
                    type="text"
                    required
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(formatCurrencyInput(e.target.value))}
                    placeholder={t.wallet.enterAmount}
                    className="w-full px-4 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-base font-bold"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">
                    {withdrawMethod === 'mobile_money' || withdrawMethod === 'mpesa' ? t.wallet.phoneNumber : 
                     withdrawMethod === 'card' || withdrawMethod === 'bank_transfer' ? t.wallet.bankAccount : 
                     t.wallet.accountNumber}
                  </label>
                  <input
                    type="text"
                    required
                    value={withdrawAccount}
                    onChange={(e) => setWithdrawAccount(e.target.value)}
                    placeholder={
                      withdrawMethod === 'mobile_money' || withdrawMethod === 'mpesa' ? '078... / 079...' : 
                      withdrawMethod === 'card' || withdrawMethod === 'bank_transfer' ? 'Account Number' : 
                      'Enter details'
                    }
                    className="w-full px-4 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-xs"
                  />
                </div>
                
                <div>
                  <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">{t.wallet.withdrawTo}</label>
                  <div className="grid grid-cols-1 gap-1.5 max-h-[200px] overflow-y-auto pr-1 custom-scrollbar">
                    {/* Linked Accounts */}
                    {linkedAccounts.length > 0 && (
                      <div className="mb-2">
                        <p className="text-[9px] font-bold text-neutral-400 uppercase mb-1.5 px-1">{t.wallet.savedMethods}</p>
                        <div className="space-y-1.5">
                          {linkedAccounts.map(acc => (
                            <button
                              key={acc.id}
                              type="button"
                              onClick={() => {
                                setSelectedLinkedAccount(acc.id);
                                setWithdrawMethod(acc.type as any);
                                setWithdrawAccount(acc.accountNumber);
                              }}
                              className={`w-full flex items-center gap-3 p-2.5 rounded-xl border-2 transition-all ${selectedLinkedAccount === acc.id ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                            >
                              <div className="w-7 h-7 bg-white border border-neutral-200 rounded-lg flex items-center justify-center shrink-0">
                                {acc.type === 'bank' ? <TrendingUp size={14} className="text-blue-600" /> : <Smartphone size={14} className="text-yellow-600" />}
                              </div>
                              <div className="text-left flex-1 min-w-0">
                                <p className="font-bold text-xs text-neutral-900 truncate">{acc.provider}</p>
                                <p className="text-[10px] text-neutral-500 truncate">{acc.accountNumber}</p>
                              </div>
                              {selectedLinkedAccount === acc.id && <CheckCircle2 size={14} className="text-orange-600" />}
                            </button>
                          ))}
                        </div>
                        <div className="h-px bg-neutral-100 my-3" />
                        <p className="text-[9px] font-bold text-neutral-400 uppercase mb-1.5 px-1">{t.wallet.otherMethods}</p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLinkedAccount(null);
                        setWithdrawMethod('mobile_money');
                      }}
                      className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all ${withdrawMethod === 'mobile_money' && !selectedLinkedAccount ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                    >
                      <div className="w-8 h-8 bg-yellow-100 text-yellow-600 rounded-lg flex items-center justify-center shrink-0">
                        <Smartphone size={16} />
                      </div>
                      <div className="text-left">
                        <p className="font-bold text-sm text-neutral-900">{t.wallet.mobileMoney}</p>
                        <p className="text-[10px] text-neutral-500">{t.wallet.mobileMoneyDesc}</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setWithdrawMethod('regional_momo')}
                      className={`flex items-center gap-4 p-4 rounded-2xl border-2 transition-all ${withdrawMethod === 'regional_momo' ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                    >
                      <div className="w-10 h-10 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center">
                        <Globe size={20} />
                      </div>
                      <div className="text-left">
                        <p className="font-bold text-neutral-900">{t.wallet.regionalMomo}</p>
                        <p className="text-xs text-neutral-500">{t.wallet.regionalMomoDesc}</p>
                      </div>
                    </button>
                    
                    <button
                      type="button"
                      onClick={() => setWithdrawMethod('bank_transfer')}
                      className={`flex items-center gap-4 p-4 rounded-2xl border-2 transition-all ${withdrawMethod === 'bank_transfer' ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                    >
                      <div className="w-10 h-10 bg-green-100 text-green-600 rounded-xl flex items-center justify-center">
                        <TrendingUp size={20} />
                      </div>
                      <div className="text-left">
                        <p className="font-bold text-neutral-900">{t.wallet.rwandanBankTransfer}</p>
                        <p className="text-xs text-neutral-500">{t.wallet.bankTransferDesc}</p>
                      </div>
                    </button>

                    {withdrawMethod === 'bank_transfer' && (
                      <motion.div 
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="px-2 pb-2"
                      >
                        <select className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-orange-500">
                          <option value="">Select your bank...</option>
                          {RWANDAN_BANKS.map(bank => (
                            <option key={bank} value={bank}>{bank}</option>
                          ))}
                        </select>
                      </motion.div>
                    )}

                    <button
                      type="button"
                      onClick={() => setWithdrawMethod('card')}
                      className={`flex items-center gap-4 p-4 rounded-2xl border-2 transition-all ${withdrawMethod === 'card' ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                    >
                      <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center">
                        <CreditCard size={20} />
                      </div>
                      <div className="text-left">
                        <p className="font-bold text-neutral-900">Cards & Local Schemes</p>
                        <p className="text-xs text-neutral-500">SmartCash, Visa, Mastercard</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setWithdrawMethod('mpesa')}
                      className={`flex items-center gap-4 p-4 rounded-2xl border-2 transition-all ${withdrawMethod === 'mpesa' ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                    >
                      <div className="w-10 h-10 bg-red-100 text-red-600 rounded-xl flex items-center justify-center">
                        <Smartphone size={20} />
                      </div>
                      <div className="text-left">
                        <p className="font-bold text-neutral-900">M-Pesa</p>
                        <p className="text-xs text-neutral-500">Withdraw to M-Pesa</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setWithdrawMethod('bnr_emoney')}
                      className={`flex items-center gap-4 p-4 rounded-2xl border-2 transition-all ${withdrawMethod === 'bnr_emoney' ? 'border-orange-600 bg-orange-50' : 'border-neutral-100 hover:border-neutral-200'}`}
                    >
                      <div className="w-10 h-10 bg-purple-100 text-purple-600 rounded-xl flex items-center justify-center">
                        <TrendingUp size={20} />
                      </div>
                      <div className="text-left">
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-neutral-900">{t.wallet.bnrEmoney}</p>
                          <span className="px-2 py-0.5 bg-purple-100 text-purple-600 text-[10px] font-black rounded-full uppercase tracking-widest">{t.common.testing}</span>
                        </div>
                        <p className="text-xs text-neutral-500">{t.wallet.withdrawToBnr}</p>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="flex gap-3 mt-6">
                  <button
                    type="button"
                    onClick={() => setIsWithdrawing(false)}
                    className="flex-1 py-3 bg-neutral-100 text-neutral-600 rounded-xl font-bold hover:bg-neutral-200 transition-all text-sm"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={loading || !withdrawAmount || !withdrawAccount || Number(parseCurrencyInput(withdrawAmount)) <= 0 || Number(parseCurrencyInput(withdrawAmount)) > balance}
                    className="flex-1 py-3 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50 text-sm"
                  >
                    {loading ? <Loader2 className="animate-spin" /> : <>{t.wallet.confirmWithdrawal} <ArrowDownLeft size={18} /></>}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isSettingPin && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl text-center"
            >
              <div className="w-16 h-16 bg-orange-100 text-orange-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <ShieldCheck size={32} />
              </div>
              <h3 className="text-xl font-black text-neutral-900 mb-2">Set Transaction PIN</h3>
              <p className="text-xs text-neutral-500 mb-8">Create a 4-6 digit PIN to secure your transactions</p>
              
              {pinError && (
                <div className="mb-6 p-3 bg-red-50 text-red-600 rounded-xl text-[10px] font-bold border border-red-100">
                  {pinError}
                </div>
              )}

              <form onSubmit={handleSetPin} className="space-y-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2 text-left">New PIN</label>
                    <input 
                      type="password"
                      maxLength={6}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-5 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-center text-2xl tracking-[0.5em]"
                      placeholder="••••••"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2 text-left">Confirm PIN</label>
                    <input 
                      type="password"
                      maxLength={6}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-5 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-center text-2xl tracking-[0.5em]"
                      placeholder="••••••"
                      required
                    />
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSettingPin(false);
                      setNewPin('');
                      setConfirmPin('');
                      setPinError(null);
                    }}
                    className="flex-1 py-4 bg-neutral-100 text-neutral-600 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-neutral-200 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading || newPin.length < 4}
                    className="flex-1 py-4 bg-orange-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-orange-700 transition-all shadow-xl shadow-orange-200 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="animate-spin" /> : "Set PIN"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isSending && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-md rounded-[2rem] p-5 shadow-2xl"
            >
              <h3 className="text-lg font-black text-neutral-900 mb-3">{t.wallet.sendMoney}</h3>
              
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-xl text-red-600 text-[10px] font-bold flex items-center gap-2">
                  <XCircle size={14} />
                  {error}
                </div>
              )}

              <form onSubmit={handleSend} className="space-y-3">
                <div>
                  <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">{t.wallet.recipientAppNumber}</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      maxLength={8}
                      value={recipientId}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '');
                        setRecipientId(val);
                        if (val.length === 8) verifyRecipient(val);
                        else setVerifiedRecipient(null);
                      }}
                      placeholder={t.wallet.enterAppNumber}
                      className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-xs"
                    />
                    {isVerifying && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        <Loader2 size={14} className="animate-spin text-orange-600" />
                      </div>
                    )}
                  </div>
                  {verifiedRecipient && (
                    <motion.div 
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-2 p-2 bg-green-50 border border-green-100 rounded-lg flex items-center gap-2"
                    >
                      <CheckCircle2 size={12} className="text-green-600" />
                      <span className="text-[10px] font-bold text-green-700">Recipient: {verifiedRecipient}</span>
                    </motion.div>
                  )}
                  {recipientId.length === 8 && !verifiedRecipient && !isVerifying && (
                    <motion.div 
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-2 p-2 bg-red-50 border border-red-100 rounded-lg flex items-center gap-2"
                    >
                      <XCircle size={12} className="text-red-600" />
                      <span className="text-[10px] font-bold text-red-700">User not found</span>
                    </motion.div>
                  )}
                </div>
                <div>
                  <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">{t.common.amount} (RWF)</label>
                  <input
                    type="text"
                    required
                    value={sendAmount}
                    onChange={(e) => setSendAmount(formatCurrencyInput(e.target.value))}
                    placeholder={t.wallet.enterAmount}
                    className="w-full px-4 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-base font-bold"
                  />
                  {sendAmount && (
                    <div className="mt-2 p-2 bg-neutral-50 rounded-lg border border-neutral-100">
                      <div className="flex justify-between text-[9px] font-bold mb-0.5">
                        <span className="text-neutral-400 uppercase tracking-widest">{t.wallet.fee}</span>
                        <span className="text-neutral-900">RWF {formatCurrency(calculateFees(Number(parseCurrencyInput(sendAmount))).totalFee)}</span>
                      </div>
                      <div className="flex justify-between text-[9px] font-black pt-0.5 border-t border-neutral-200">
                        <span className="text-neutral-400 uppercase tracking-widest">{t.wallet.total}</span>
                        <span className="text-orange-600">RWF {formatCurrency(Number(parseCurrencyInput(sendAmount)) + calculateFees(Number(parseCurrencyInput(sendAmount))).totalFee)}</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-2 mt-4">
                  <button
                    type="button"
                    onClick={() => setIsSending(false)}
                    className="flex-1 py-3 bg-neutral-100 text-neutral-600 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-neutral-200 transition-all"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={loading || !sendAmount || recipientId.length !== 8}
                    className="flex-1 py-3 bg-orange-600 text-white rounded-xl font-black text-xs uppercase tracking-widest hover:bg-orange-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="animate-spin" size={16} /> : <>{t.wallet.confirmSend} <Send size={16} /></>}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPinModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl text-center"
            >
              <div className="w-16 h-16 bg-orange-100 text-orange-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <ShieldCheck size={32} />
              </div>
              <h3 className="text-xl font-black text-neutral-900 mb-2">{t.common.enterTransactionPin}</h3>
              <p className="text-xs text-neutral-500 mb-8">{t.common.enterPinToAuthorize}</p>
              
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

              <div className="grid grid-cols-3 gap-3 mb-8">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, 'OK'].map((num) => (
                  <button
                    key={num.toString()}
                    type="button"
                    onClick={() => {
                      if (num === 'C') setEnteredPin('');
                      else if (num === 'OK') {
                        if (enteredPin.length >= 4) handlePinSubmit();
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
                type="button"
                onClick={() => {
                  setShowPinModal(false);
                  setEnteredPin('');
                  setPinAction(null);
                }}
                className="text-sm font-bold text-neutral-400 hover:text-neutral-600 transition-colors"
              >
                {t.common.cancel}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
