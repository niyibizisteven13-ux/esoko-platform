import React, { useState, useEffect } from 'react';
import { db, auth } from '../../firebase';
import { collection, query, where, getDocs, addDoc, serverTimestamp, doc, updateDoc, onSnapshot, increment } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  ShoppingCart, 
  Plus, 
  Minus, 
  Trash2, 
  Truck, 
  Package, 
  CheckCircle2, 
  Loader2, 
  Search,
  MapPin,
  Clock,
  ChevronRight,
  Store,
  AlertCircle,
  Hash,
  Download
} from 'lucide-react';
import { formatCurrency, cn } from '../../lib/utils';
import { useLanguage } from '../../context/LanguageContext';

interface TraderShopProps {
  traderId: string;
  traderData: any;
  onClose: () => void;
  userBalance: number;
}

interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
}

export default function TraderShop({ traderId, traderData, onClose, userBalance }: TraderShopProps) {
  const { t } = useLanguage();
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCart, setShowCart] = useState(false);
  const [step, setStep] = useState<'browse' | 'checkout' | 'tracking'>('browse');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [orderId, setOrderId] = useState<string | null>(null);
  const [deliveryStatus, setDeliveryStatus] = useState<any>(null);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const q = query(collection(db, 'products'), where('traderId', '==', traderId));
        const snapshot = await getDocs(q);
        setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      } catch (err) {
        console.error("Error fetching products:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchProducts();
  }, [traderId]);

  // Listen for delivery updates if we have an order
  useEffect(() => {
    if (!orderId) return;
    const unsub = onSnapshot(doc(db, 'deliveries', orderId), (doc) => {
      if (doc.exists()) {
        setDeliveryStatus(doc.data());
      }
    });
    return () => unsub();
  }, [orderId]);

  const addToCart = (product: any) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { id: product.id, name: product.name, price: product.price, quantity: 1, imageUrl: product.imageUrl }];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => prev.filter(item => item.id !== productId));
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.id === productId) {
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  };

  const cartTotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const deliveryFee = 1000; // Flat fee for demo
  const totalAmount = cartTotal + deliveryFee;

  const [error, setError] = useState<string | null>(null);

  const handleCheckout = async () => {
    if (!auth.currentUser) return;
    if (userBalance < totalAmount) {
      setError("Insufficient balance. Please add money to your wallet.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      // 1. Create Order/Delivery
      const orderRef = await addDoc(collection(db, 'deliveries'), {
        customerId: auth.currentUser.uid,
        traderId: traderId,
        items: cart,
        totalAmount,
        cartTotal,
        deliveryFee,
        address: deliveryAddress,
        note: deliveryNote,
        status: 'pending',
        timestamp: serverTimestamp(),
        traderName: traderData.businessName || traderData.name,
        customerName: auth.currentUser.displayName || 'Customer'
      });

      // 2. Record Transaction (Simplified for now, real app would use runTransaction)
      await addDoc(collection(db, 'transactions'), {
        userId: auth.currentUser.uid,
        amount: totalAmount,
        type: 'payment',
        method: 'wallet',
        status: 'completed',
        category: 'shopping',
        description: `Order from ${traderData.businessName || traderData.name}`,
        timestamp: serverTimestamp(),
        recipientId: traderId,
        orderId: orderRef.id
      });

      // Update user balance
      const userRef = doc(db, 'users', auth.currentUser.uid);
      await updateDoc(userRef, {
        walletBalance: increment(-totalAmount)
      });

      setOrderId(orderRef.id);
      setStep('tracking');
      setCart([]);
      setShowCart(false);
    } catch (err) {
      console.error("Checkout error:", err);
      setError("Checkout failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-xl z-[110] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white w-full max-w-md h-[80vh] rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col relative"
      >
        {/* Header */}
        <div className="p-6 border-b border-neutral-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center">
              <Store size={20} />
            </div>
            <div>
              <h3 className="font-black text-neutral-900 leading-tight">{traderData.businessName || traderData.name}</h3>
              <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">TIN: {traderData.tin}</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 bg-neutral-100 rounded-full text-neutral-400 hover:text-neutral-600 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {step === 'browse' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                {products.map(product => (
                  <motion.div 
                    key={product.id}
                    layoutId={product.id}
                    className="bg-neutral-50 rounded-2xl p-3 border border-neutral-100 group"
                  >
                    <div className="aspect-square bg-white rounded-xl mb-3 overflow-hidden relative">
                      {product.imageUrl ? (
                        <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-neutral-200">
                          <Package size={32} />
                        </div>
                      )}
                      <button 
                        onClick={() => addToCart(product)}
                        className="absolute bottom-2 right-2 p-2 bg-orange-600 text-white rounded-lg shadow-lg hover:bg-orange-700 transition-all active:scale-90"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                    <h4 className="font-bold text-neutral-900 text-xs truncate">{product.name}</h4>
                    <p className="text-orange-600 font-black text-xs mt-1">{formatCurrency(product.price)} RWF</p>
                  </motion.div>
                ))}
              </div>
              {products.length === 0 && !loading && (
                <div className="text-center py-12">
                  <Package className="mx-auto text-neutral-200 mb-4" size={48} />
                  <p className="text-neutral-400 font-bold">No products found</p>
                </div>
              )}
            </div>
          )}

          {step === 'checkout' && (
            <div className="space-y-6">
              <div className="bg-neutral-50 p-6 rounded-3xl border border-neutral-100">
                <h4 className="text-xs font-black text-neutral-400 uppercase tracking-widest mb-4">Delivery Details</h4>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Delivery Address</label>
                    <div className="relative">
                      <MapPin className="absolute left-4 top-4 text-neutral-400" size={16} />
                      <textarea 
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Enter your full address..."
                        className="w-full pl-12 pr-4 py-3 bg-white border border-neutral-200 rounded-2xl text-sm font-bold focus:ring-2 focus:ring-orange-500 outline-none transition-all min-h-[100px]"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest ml-1">Note for Driver (Optional)</label>
                    <input 
                      type="text"
                      value={deliveryNote}
                      onChange={(e) => setDeliveryNote(e.target.value)}
                      placeholder="e.g. Gate code, floor number..."
                      className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-2xl text-sm font-bold focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                    />
                  </div>
                </div>
              </div>

              {error && (
                <div className="p-4 bg-red-50 border border-red-100 rounded-2xl flex items-center gap-3 text-red-600">
                  <AlertCircle size={20} />
                  <p className="text-xs font-bold">{error}</p>
                </div>
              )}

              <div className="bg-orange-50 p-6 rounded-3xl border border-orange-100 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-neutral-500 font-bold">Subtotal</span>
                  <span className="text-neutral-900 font-black">{formatCurrency(cartTotal)} RWF</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-neutral-500 font-bold">Delivery Fee</span>
                  <span className="text-neutral-900 font-black">{formatCurrency(deliveryFee)} RWF</span>
                </div>
                <div className="h-px bg-orange-200 my-2" />
                <div className="flex justify-between text-lg">
                  <span className="text-neutral-900 font-black">Total</span>
                  <span className="text-orange-600 font-black">{formatCurrency(totalAmount)} RWF</span>
                </div>
              </div>
            </div>
          )}

          {step === 'tracking' && deliveryStatus && (
            <div className="space-y-8 py-4">
              <div className="text-center">
                <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Truck size={40} />
                </div>
                <h4 className="text-xl font-black text-neutral-900">Order Tracked!</h4>
                <p className="text-xs text-neutral-500 mt-1">Order ID: #{orderId?.slice(-6).toUpperCase()}</p>
              </div>

              <div className="space-y-6">
                <TrackingStep 
                  icon={<Package size={20} />}
                  title="Order Placed"
                  time={new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  active={true}
                  completed={true}
                />
                <TrackingStep 
                  icon={<Store size={20} />}
                  title="Merchant Preparing"
                  time="Processing"
                  active={deliveryStatus.status === 'pending' || deliveryStatus.status === 'preparing'}
                  completed={['preparing', 'on_the_way', 'delivered'].includes(deliveryStatus.status)}
                />
                <TrackingStep 
                  icon={<Truck size={20} />}
                  title="On the Way"
                  time="Estimated 15m"
                  active={deliveryStatus.status === 'on_the_way'}
                  completed={['delivered'].includes(deliveryStatus.status)}
                />
                <TrackingStep 
                  icon={<CheckCircle2 size={20} />}
                  title="Delivered"
                  time="---"
                  active={deliveryStatus.status === 'delivered'}
                  completed={deliveryStatus.status === 'delivered'}
                />
              </div>

              <div className="flex flex-col gap-3">
                <div className="bg-neutral-50 p-4 rounded-2xl border border-neutral-100 flex items-center gap-4">
                  <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-neutral-400">
                    <MapPin size={20} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-neutral-400 uppercase">Delivery to</p>
                    <p className="text-xs font-bold text-neutral-900 truncate max-w-[200px]">{deliveryAddress}</p>
                  </div>
                </div>

                {deliveryStatus.trackingNumber && (
                  <div className="bg-orange-50 p-4 rounded-2xl border border-orange-100 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-orange-600">
                        <Hash size={20} />
                      </div>
                      <div>
                        <p className="text-[10px] font-black text-orange-400 uppercase">Tracking Number</p>
                        <p className="text-xs font-black text-neutral-900 tracking-widest uppercase">{deliveryStatus.trackingNumber}</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => {
                        navigator.clipboard.writeText(deliveryStatus.trackingNumber);
                        // Optional: add a toast or feedback
                      }}
                      className="p-2 text-orange-600 hover:bg-white rounded-lg transition-all"
                    >
                      <Download size={16} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 bg-white border-t border-neutral-100 sticky bottom-0">
          {step === 'browse' && (
            <div className="flex gap-3">
              <button 
                onClick={() => setShowCart(!showCart)}
                className="relative p-4 bg-neutral-100 text-neutral-600 rounded-2xl hover:bg-neutral-200 transition-all"
              >
                <ShoppingCart size={24} />
                {cart.length > 0 && (
                  <span className="absolute -top-1 -right-1 bg-orange-600 text-white text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center border-2 border-white">
                    {cart.length}
                  </span>
                )}
              </button>
              <button 
                disabled={cart.length === 0}
                onClick={() => setStep('checkout')}
                className="flex-1 bg-orange-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
              >
                Checkout {cart.length > 0 && `(${formatCurrency(cartTotal)} RWF)`}
              </button>
            </div>
          )}

          {step === 'checkout' && (
            <div className="flex gap-3">
              <button 
                onClick={() => setStep('browse')}
                className="flex-1 py-4 bg-neutral-100 text-neutral-600 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-neutral-200 transition-all"
              >
                Back
              </button>
              <button 
                disabled={!deliveryAddress || loading}
                onClick={handleCheckout}
                className="flex-[2] py-4 bg-orange-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-orange-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="animate-spin" /> : <>Pay & Order <Truck size={18} /></>}
              </button>
            </div>
          )}

          {step === 'tracking' && (
            <button 
              onClick={onClose}
              className="w-full py-4 bg-neutral-900 text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-neutral-800 transition-all"
            >
              Done
            </button>
          )}
        </div>

        {/* Cart Overlay */}
        <AnimatePresence>
          {showCart && (
            <motion.div 
              initial={{ opacity: 0, y: '100%' }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: '100%' }}
              className="absolute inset-x-0 bottom-0 top-20 bg-white z-20 flex flex-col"
            >
              <div className="p-6 border-b border-neutral-100 flex items-center justify-between">
                <h4 className="text-lg font-black text-neutral-900">Your Cart</h4>
                <button onClick={() => setShowCart(false)} className="p-2 text-neutral-400 hover:text-neutral-600">
                  <X size={20} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {cart.map(item => (
                  <div key={item.id} className="flex items-center gap-4 bg-neutral-50 p-3 rounded-2xl border border-neutral-100">
                    <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center text-neutral-200 overflow-hidden">
                      {item.imageUrl ? <img src={item.imageUrl} className="w-full h-full object-cover" referrerPolicy="no-referrer" /> : <Package size={20} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h5 className="font-bold text-neutral-900 text-xs truncate">{item.name}</h5>
                      <p className="text-orange-600 font-black text-[10px]">{formatCurrency(item.price)} RWF</p>
                    </div>
                    <div className="flex items-center gap-2 bg-white rounded-lg p-1 border border-neutral-200">
                      <button onClick={() => updateQuantity(item.id, -1)} className="p-1 hover:bg-neutral-50 rounded text-neutral-400"><Minus size={14} /></button>
                      <span className="text-xs font-black w-4 text-center">{item.quantity}</span>
                      <button onClick={() => updateQuantity(item.id, 1)} className="p-1 hover:bg-neutral-50 rounded text-orange-600"><Plus size={14} /></button>
                    </div>
                    <button onClick={() => removeFromCart(item.id)} className="p-2 text-neutral-300 hover:text-red-600 transition-colors"><Trash2 size={16} /></button>
                  </div>
                ))}
                {cart.length === 0 && (
                  <div className="text-center py-12">
                    <ShoppingCart className="mx-auto text-neutral-200 mb-4" size={48} />
                    <p className="text-neutral-400 font-bold">Your cart is empty</p>
                  </div>
                )}
              </div>
              <div className="p-6 bg-neutral-50 border-t border-neutral-100">
                <div className="flex justify-between items-center mb-4">
                  <span className="text-neutral-500 font-bold">Total</span>
                  <span className="text-xl font-black text-orange-600">{formatCurrency(cartTotal)} RWF</span>
                </div>
                <button 
                  disabled={cart.length === 0}
                  onClick={() => {
                    setShowCart(false);
                    setStep('checkout');
                  }}
                  className="w-full py-4 bg-orange-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-orange-700 disabled:opacity-50 transition-all"
                >
                  Confirm Order
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function TrackingStep({ icon, title, time, active, completed }: { icon: React.ReactNode; title: string; time: string; active: boolean; completed: boolean }) {
  return (
    <div className="flex gap-4 relative">
      <div className="flex flex-col items-center">
        <div className={cn(
          "w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-500 z-10",
          completed ? "bg-green-600 text-white" : active ? "bg-orange-600 text-white animate-pulse" : "bg-neutral-100 text-neutral-400"
        )}>
          {icon}
        </div>
        <div className={cn(
          "w-0.5 h-full absolute top-10 transition-all duration-500",
          completed ? "bg-green-600" : "bg-neutral-100"
        )} />
      </div>
      <div className="flex-1 pt-1">
        <div className="flex justify-between items-center">
          <h5 className={cn("font-black text-sm", active || completed ? "text-neutral-900" : "text-neutral-400")}>{title}</h5>
          <span className="text-[10px] font-bold text-neutral-400">{time}</span>
        </div>
        <p className="text-[10px] font-bold text-neutral-400 mt-0.5">
          {completed ? "Completed" : active ? "In Progress" : "Waiting"}
        </p>
      </div>
    </div>
  );
}
