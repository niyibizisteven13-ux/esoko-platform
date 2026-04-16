import React, { useState, useRef } from 'react';
import { Plus, Search, Edit2, Trash2, Package, QrCode, Loader2, Download, X, Filter, ChevronDown, ChevronUp, Maximize, Camera, Image as ImageIcon, Upload } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db, storage } from '../../firebase';
import { collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { QRCodeCanvas } from 'qrcode.react';
import QRScanner from '../QRScanner';
import { useLanguage } from '../../context/LanguageContext';
import { cn, formatCurrency, formatCurrencyInput, parseCurrencyInput } from '../../lib/utils';

interface ProductVariant {
  id: string;
  name: string;
  price: number;
  stock: number;
}

interface Product {
  id: string;
  traderId: string;
  code?: string;
  name: string;
  description?: string;
  price: number;
  stock: number;
  qrCode?: string;
  imageUrl?: string;
  category?: string;
  variants?: ProductVariant[];
}

interface TraderProductsProps {
  products: Product[];
  traderId?: string;
  traderTin?: string;
  lowStockThreshold?: number;
  initialStockFilter?: 'all' | 'low' | 'in-stock' | 'out-of-stock';
  initialEditProductId?: string | null;
  setInitialEditProductId?: (id: string | null) => void;
}

export default function TraderProducts({ 
  products, 
  traderId = '', 
  traderTin = '', 
  lowStockThreshold = 10,
  initialStockFilter = 'all',
  initialEditProductId = null,
  setInitialEditProductId
}: TraderProductsProps) {
  const { t } = useLanguage();
  const [isAdding, setIsAdding] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showQRModal, setShowQRModal] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [variantError, setVariantError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Filter states
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'in-stock' | 'out-of-stock'>(initialStockFilter);
  const [minPrice, setMinPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');

  const qrRef = useRef<HTMLDivElement>(null);
  const productsListRef = useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (initialStockFilter !== 'all') {
      setStockFilter(initialStockFilter);
      setShowFilters(true);
      // Scroll to the products list
      productsListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [initialStockFilter]);

  React.useEffect(() => {
    if (initialEditProductId) {
      const product = products.find(p => p.id === initialEditProductId);
      if (product) {
        setSearchTerm(product.name);
        setEditingProduct(product);
        setFormError(null);
        setFormData({
          name: product.name,
          description: product.description || '',
          price: formatCurrencyInput(product.price.toString()),
          stock: product.stock.toString(),
          code: product.code || '',
          imageUrl: product.imageUrl || '',
          category: product.category || '',
          variants: product.variants || [],
        });
        setIsAdding(true);
        // Scroll to top to see the modal
        window.scrollTo({ top: 0, behavior: 'smooth' });
        // Clear the initial edit ID so it doesn't re-open
        setInitialEditProductId?.(null);
      }
    }
  }, [initialEditProductId, products, setInitialEditProductId]);

  const [formData, setFormData] = useState<{
    name: string;
    description: string;
    price: string;
    stock: string;
    code: string;
    imageUrl: string;
    category: string;
    variants: ProductVariant[];
  }>({
    name: '',
    description: '',
    price: '',
    stock: '',
    code: '',
    imageUrl: '',
    category: '',
    variants: [],
  });

  const [newVariant, setNewVariant] = useState({
    name: '',
    price: '',
    stock: '',
  });

  const addVariantToForm = () => {
    setVariantError(null);
    if (!newVariant.name || !newVariant.price || !newVariant.stock) {
      setVariantError("Please fill in all variant fields");
      return;
    }
    
    const price = Number(parseCurrencyInput(newVariant.price));
    if (isNaN(price) || price <= 0) {
      setVariantError("Price must be a positive number");
      return;
    }

    const stock = Number(newVariant.stock);
    if (isNaN(stock) || stock < 0) {
      setVariantError("Stock must be a non-negative number");
      return;
    }

    if (editingVariantId) {
      setFormData({
        ...formData,
        variants: formData.variants.map(v => 
          v.id === editingVariantId 
            ? { ...v, name: newVariant.name, price, stock }
            : v
        ),
      });
      setEditingVariantId(null);
    } else {
      const variant: ProductVariant = {
        id: Date.now().toString(),
        name: newVariant.name,
        price: price,
        stock: stock,
      };
      setFormData({
        ...formData,
        variants: [...formData.variants, variant],
      });
    }
    setNewVariant({ name: '', price: '', stock: '' });
  };

  const editVariantInForm = (variant: ProductVariant) => {
    setVariantError(null);
    setNewVariant({
      name: variant.name,
      price: formatCurrencyInput(variant.price.toString()),
      stock: variant.stock.toString(),
    });
    setEditingVariantId(variant.id);
  };

  const removeVariantFromForm = (id: string) => {
    setFormData({
      ...formData,
      variants: formData.variants.filter(v => v.id !== id),
    });
  };

  const [isRestocking, setIsRestocking] = useState(false);
  const [restockData, setRestockData] = useState({ productId: '', quantity: '', cost: '' });

  const handleRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const product = products.find(p => p.id === restockData.productId);
      if (!product) return;

      const qty = Number(restockData.quantity);
      const cost = Number(parseCurrencyInput(restockData.cost));

      await runTransaction(db, async (transaction) => {
        const productRef = doc(db, 'products', restockData.productId);
        const pDoc = await transaction.get(productRef);
        if (!pDoc.exists()) throw new Error("Product not found");

        // Update stock
        transaction.update(productRef, {
          stock: (pDoc.data().stock || 0) + qty
        });

        // Record transaction
        const txRef = doc(collection(db, 'transactions'));
        transaction.set(txRef, {
          userId: traderId,
          amount: cost,
          type: 'supply',
          method: 'cash',
          status: 'completed',
          category: 'business',
          description: `Restock: ${product.name} (+${qty})`,
          timestamp: serverTimestamp()
        });
      });

      setIsRestocking(false);
      setRestockData({ productId: '', quantity: '', cost: '' });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Basic validation
    if (!file.type.startsWith('image/')) {
      setFormError("Please select an image file");
      return;
    }

    if (file.size > 500 * 1024) { // 500KB limit for base64 in Firestore
      setFormError("Image size must be less than 500KB");
      return;
    }

    setUploading(true);
    setFormError(null);
    try {
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData(prev => ({ ...prev, imageUrl: reader.result as string }));
        setUploading(false);
      };
      reader.onerror = () => {
        setFormError("Failed to read image file");
        setUploading(false);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error("Upload error:", err);
      setFormError("Failed to process image. Please try again.");
      setUploading(false);
    }
  };

  const generateProductQRCode = (product: Product) => {
    setShowQRModal(product);
  };

  const downloadQRCode = () => {
    if (!qrRef.current) return;
    const canvas = qrRef.current.querySelector('canvas');
    if (canvas) {
      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `qr-${showQRModal?.name || 'product'}.png`;
      link.href = url;
      link.click();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.name.trim()) {
      setFormError("Product name is required");
      return;
    }
    
    const mainPrice = Number(parseCurrencyInput(formData.price));
    if (isNaN(mainPrice) || mainPrice <= 0) {
      setFormError("Product price must be a positive number");
      return;
    }

    const stockNum = Number(formData.stock);
    if (isNaN(stockNum) || stockNum < 0) {
      setFormError("Stock quantity must be a valid non-negative number");
      return;
    }

    setLoading(true);
    try {
      const productData = {
        traderId,
        name: formData.name,
        description: formData.description,
        price: mainPrice,
        stock: Number(formData.stock),
        code: (formData.code || `PRD-${Date.now()}`).toUpperCase().trim(),
        qrCode: `esoko-product-${(formData.code || Date.now()).toString().toUpperCase().trim()}`,
        imageUrl: formData.imageUrl,
        category: formData.category,
        variants: formData.variants,
      };

      if (editingProduct) {
        await updateDoc(doc(db, 'products', editingProduct.id), productData);
      } else {
        await addDoc(collection(db, 'products'), productData);
      }
      setIsAdding(false);
      setEditingProduct(null);
      setFormError(null);
      setFormData({ name: '', description: '', price: '', stock: '', code: '', imageUrl: '', category: '', variants: [] });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingProduct) return;
    setLoading(true);
    try {
      await deleteDoc(doc(db, 'products', deletingProduct.id));
      setDeletingProduct(null);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         p.code.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStock = stockFilter === 'all' || 
                        (stockFilter === 'low' && p.stock > 0 && p.stock < lowStockThreshold) ||
                        (stockFilter === 'in-stock' && p.stock >= lowStockThreshold) ||
                        (stockFilter === 'out-of-stock' && p.stock === 0);

    const matchesMinPrice = minPrice === '' || p.price >= Number(minPrice);
    const matchesMaxPrice = maxPrice === '' || p.price <= Number(maxPrice);

    return matchesSearch && matchesStock && matchesMinPrice && matchesMaxPrice;
  });

  const resetFilters = () => {
    setStockFilter('all');
    setMinPrice('');
    setMaxPrice('');
    setSearchTerm('');
  };

  const exportToCSV = () => {
    if (filteredProducts.length === 0) return;

    const headers = ['Name', 'Code', 'Category', 'Price (RWF)', 'Stock', 'Description'];
    const rows = filteredProducts.map(p => [
      `"${p.name.replace(/"/g, '""')}"`,
      `"${(p.code || '').replace(/"/g, '""')}"`,
      `"${(p.category || '').replace(/"/g, '""')}"`,
      p.price,
      p.stock,
      `"${(p.description || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `products_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-4" ref={productsListRef}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
            <input
              type="text"
              placeholder={t.trader.searchProducts}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-11 pr-4 py-2.5 bg-white border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-medium"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={cn(
                "flex items-center gap-2 px-3 py-2.5 rounded-xl font-bold transition-all border text-sm",
                showFilters || stockFilter !== 'all' || minPrice !== '' || maxPrice !== ''
                  ? "bg-orange-50 border-orange-200 text-orange-600"
                  : "bg-white border-neutral-200 text-neutral-600 hover:bg-neutral-50"
              )}
            >
              <Filter size={18} />
              {t.common.filter}
              {showFilters ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            <button
              onClick={exportToCSV}
              disabled={filteredProducts.length === 0}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-neutral-200 text-neutral-600 rounded-xl font-bold text-sm hover:bg-neutral-50 transition-all shadow-sm disabled:opacity-50"
              title="Export to CSV"
            >
              <Download size={18} />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              onClick={() => setIsRestocking(true)}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-neutral-900 text-white rounded-xl font-bold text-sm hover:bg-neutral-800 transition-all shadow-sm"
            >
              <Package size={18} /> Restock
            </button>
            <button
              onClick={() => {
                setFormError(null);
                setIsAdding(true);
              }}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-orange-600 text-white rounded-xl font-bold text-sm hover:bg-orange-700 transition-all shadow-sm"
            >
              <Plus size={18} /> {t.trader.addProduct}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="bg-white p-6 rounded-3xl border border-neutral-100 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <label className="block text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">
                    {t.common.stockStatus}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(['all', 'in-stock', 'low', 'out-of-stock'] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => setStockFilter(s)}
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-xs font-bold transition-all border",
                          stockFilter === s
                            ? "bg-orange-600 border-orange-600 text-white"
                            : "bg-neutral-50 border-neutral-200 text-neutral-500 hover:bg-neutral-100"
                        )}
                      >
                        {s === 'all' ? t.common.all : 
                         s === 'in-stock' ? t.common.inStock : 
                         s === 'low' ? t.common.lowStock : 
                         t.common.outOfStock}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="md:col-span-2 grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">
                      {t.common.minPrice} (RWF)
                    </label>
                    <input
                      type="number"
                      value={minPrice}
                      onChange={(e) => setMinPrice(e.target.value)}
                      placeholder="0"
                      className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">
                      {t.common.maxPrice} (RWF)
                    </label>
                    <input
                      type="number"
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                      placeholder="Any"
                      className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none text-sm"
                    />
                  </div>
                </div>

                <div className="md:col-span-3 flex justify-end">
                  <button
                    onClick={resetFilters}
                    className="text-sm font-bold text-neutral-400 hover:text-orange-600 transition-colors"
                  >
                    Reset All Filters
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredProducts.map((product) => (
          <motion.div
            key={product.id}
            layout
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="card p-0 overflow-hidden hover:shadow-xl transition-all group"
          >
            {product.imageUrl && (
              <div className="relative h-40 w-full overflow-hidden bg-neutral-100">
                <img 
                  src={product.imageUrl} 
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            )}
            <div className="p-4 flex items-start justify-between gap-4 relative">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  generateProductQRCode(product);
                }}
                className="absolute top-4 right-4 p-2 bg-orange-50 text-orange-600 rounded-xl hover:bg-orange-100 transition-all shadow-sm z-10"
                title="Generate QR Code"
              >
                <QrCode size={18} />
              </button>
              <div className="flex items-center gap-4 min-w-0">
                {!product.imageUrl && (
                  <div className={cn(
                    "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-colors",
                    product.stock < lowStockThreshold ? "bg-red-50 text-red-600" : "bg-orange-50 text-orange-600"
                  )}>
                    <Package size={24} />
                  </div>
                )}
                <div className="min-w-0">
                  <h4 className="font-black text-slate-900 text-sm truncate">{product.name}</h4>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] font-black text-white bg-slate-900 px-2 py-0.5 rounded-lg uppercase tracking-widest">
                      #{product.code}
                    </span>
                    <span className={cn(
                      "text-[10px] font-black uppercase tracking-widest",
                      product.stock < lowStockThreshold ? "text-red-600" : "text-neutral-400"
                    )}>
                      {product.stock} in stock
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <p className="font-black text-orange-600 text-sm">RWF {formatCurrency(product.price)}</p>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => setShowQRModal(product)}
                    className="p-2 text-neutral-400 hover:text-blue-600 transition-colors"
                    title="Product QR Code"
                  >
                    <QrCode size={16} />
                  </button>
                  <button
                    onClick={() => {
                      setEditingProduct(product);
                      setFormError(null);
                      setFormData({
                        name: product.name,
                        description: product.description || '',
                        price: formatCurrencyInput(product.price.toString()),
                        stock: product.stock.toString(),
                        code: product.code || '',
                        imageUrl: product.imageUrl || '',
                        category: product.category || '',
                        variants: product.variants || [],
                      });
                      setIsAdding(true);
                    }}
                    className="p-2 text-neutral-400 hover:text-orange-600 transition-colors"
                  >
                    <Edit2 size={16} />
                  </button>
                  <button
                    onClick={() => setDeletingProduct(product)}
                    className="p-2 text-neutral-400 hover:text-red-600 transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>

            {product.variants && product.variants.length > 0 && (
              <div className="bg-neutral-50 p-3 space-y-1 border-t border-neutral-100">
                {product.variants.map((v) => (
                  <div key={v.id} className="flex justify-between items-center text-[10px] font-bold text-neutral-500">
                    <span className="truncate max-w-[100px]">{v.name}</span>
                    <div className="flex gap-3">
                      <span className="text-orange-600">RWF {formatCurrency(v.price)}</span>
                      <span className={v.stock < (lowStockThreshold / 2) ? "text-red-600" : "text-slate-900"}>{v.stock} left</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        ))}
      </div>

      <AnimatePresence>
        {isRestocking && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-md rounded-[2rem] p-8 shadow-2xl"
            >
              <h3 className="text-xl font-black text-neutral-900 mb-6">Restock Inventory</h3>
              <form onSubmit={handleRestock} className="space-y-4">
                <div>
                  <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">Select Product</label>
                  <select
                    required
                    value={restockData.productId}
                    onChange={(e) => setRestockData(prev => ({ ...prev, productId: e.target.value }))}
                    className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-sm"
                  >
                    <option value="">Select a product...</option>
                    {products.map(p => (
                      <option key={p.id} value={p.id}>{p.name} (Current: {p.stock})</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">Quantity</label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={restockData.quantity}
                      onChange={(e) => setRestockData(prev => ({ ...prev, quantity: e.target.value }))}
                      className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">Total Cost (RWF)</label>
                    <input
                      type="text"
                      required
                      value={restockData.cost}
                      onChange={(e) => setRestockData(prev => ({ ...prev, cost: formatCurrencyInput(e.target.value) }))}
                      className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-sm"
                    />
                  </div>
                </div>
                <div className="flex gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setIsRestocking(false)}
                    className="flex-1 py-3 bg-neutral-100 text-neutral-600 rounded-xl font-bold hover:bg-neutral-200 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-3 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 transition-all flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="animate-spin" /> : 'Confirm Restock'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showQRModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-sm rounded-3xl p-8 shadow-2xl text-center"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold text-neutral-900">{t.trader.productQrCode}</h3>
                <button 
                  onClick={() => setShowQRModal(null)}
                  className="p-2 text-neutral-400 hover:text-neutral-600 transition-colors"
                >
                  <X size={20} />
                </button>
              </div>
              
              <div className="bg-neutral-50 p-6 rounded-2xl mb-6 flex flex-col items-center" ref={qrRef}>
                <QRCodeCanvas 
                  value={JSON.stringify({
                    id: showQRModal.id,
                    traderId: traderId,
                    name: showQRModal.name,
                    description: showQRModal.description || '',
                    code: showQRModal.code,
                    tin: traderTin,
                    price: showQRModal.price
                  })}
                  size={200}
                  level="H"
                  includeMargin={true}
                />
                <p className="mt-4 font-bold text-neutral-900">{showQRModal.name}</p>
                {showQRModal.description && (
                  <p className="text-xs text-neutral-500 mt-1 max-w-[200px] line-clamp-2">{showQRModal.description}</p>
                )}
                <p className="text-xs text-neutral-500 mt-2">{t.common.tin}: {traderTin}</p>
              </div>

              <button
                onClick={downloadQRCode}
                className="w-full py-4 bg-orange-600 text-white rounded-2xl font-bold hover:bg-orange-700 transition-all flex items-center justify-center gap-2"
              >
                <Download size={20} /> {t.trader.downloadPng}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {deletingProduct && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl text-center"
            >
              <div className="w-16 h-16 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <Trash2 size={32} />
              </div>
              <h3 className="text-2xl font-black text-neutral-900 mb-2">{t.common.confirmDelete}</h3>
              <p className="text-neutral-500 font-medium mb-8">
                Are you sure you want to delete <span className="text-neutral-900 font-bold">"{deletingProduct.name}"</span>? This action cannot be undone.
              </p>
              
              <div className="flex gap-4">
                <button
                  onClick={() => setDeletingProduct(null)}
                  className="flex-1 py-4 bg-neutral-100 text-neutral-600 rounded-2xl font-bold hover:bg-neutral-200 transition-all"
                >
                  {t.common.cancel}
                </button>
                <button
                  onClick={confirmDelete}
                  disabled={loading}
                  className="flex-1 py-4 bg-red-600 text-white rounded-2xl font-bold hover:bg-red-700 transition-all flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 className="animate-spin" /> : t.common.reject}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-lg rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto scrollbar-hide"
            >
              <div className="flex items-center justify-between mb-6 sticky top-0 bg-white z-10 pb-2 border-b border-neutral-50">
                <h3 className="text-2xl font-bold text-neutral-900">
                  {editingProduct ? t.trader.editProduct : t.trader.addProduct}
                </h3>
                <button 
                  onClick={() => {
                    setIsAdding(false);
                    setEditingProduct(null);
                    setFormError(null);
                    setFormData({ name: '', description: '', price: '', stock: '', code: '', imageUrl: '', category: '', variants: [] });
                  }}
                  className="p-2 hover:bg-neutral-100 rounded-full transition-colors"
                >
                  <X size={24} className="text-neutral-400" />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="space-y-6">
                {formError && (
                  <p className="text-sm text-red-500 font-bold bg-red-50 p-3 rounded-xl border border-red-100 flex items-center gap-2">
                    <X size={16} /> {formError}
                  </p>
                )}

                {/* Image Upload Section */}
                <div className="space-y-3">
                  <label className="block text-sm font-semibold text-neutral-700">Product Image</label>
                  <div className="flex flex-col items-center gap-4">
                    {formData.imageUrl ? (
                      <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-neutral-100 border border-neutral-200 group">
                        <img 
                          src={formData.imageUrl} 
                          alt="Product preview" 
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="p-3 bg-white text-neutral-900 rounded-xl font-bold hover:bg-orange-50 transition-all flex items-center gap-2"
                          >
                            <Camera size={18} /> Change
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, imageUrl: '' }))}
                            className="p-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-all flex items-center gap-2"
                          >
                            <Trash2 size={18} /> Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className="w-full aspect-video rounded-2xl border-2 border-dashed border-neutral-200 flex flex-col items-center justify-center gap-3 hover:border-orange-500 hover:bg-orange-50/30 transition-all group disabled:opacity-50"
                      >
                        {uploading ? (
                          <Loader2 className="animate-spin text-orange-600" size={32} />
                        ) : (
                          <>
                            <div className="w-12 h-12 bg-neutral-100 text-neutral-400 rounded-xl flex items-center justify-center group-hover:bg-orange-100 group-hover:text-orange-600 transition-colors">
                              <Upload size={24} />
                            </div>
                            <div className="text-center">
                              <p className="text-sm font-bold text-neutral-900">Upload Product Image</p>
                              <p className="text-[10px] text-neutral-400 font-bold uppercase tracking-widest mt-1">PNG, JPG up to 500KB</p>
                            </div>
                          </>
                        )}
                      </button>
                    )}
                    <input 
                      type="file"
                      ref={fileInputRef}
                      onChange={handleImageUpload}
                      accept="image/*"
                      className="hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-neutral-700 mb-2">Product Image</label>
                  <div className="flex items-center gap-4">
                    <div className="w-24 h-24 bg-neutral-50 rounded-2xl border-2 border-dashed border-neutral-200 flex items-center justify-center overflow-hidden relative group">
                      {formData.imageUrl ? (
                        <>
                          <img src={formData.imageUrl} alt="Preview" className="w-full h-full object-cover" />
                          <button 
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, imageUrl: '' }))}
                            className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X size={20} className="text-white" />
                          </button>
                        </>
                      ) : (
                        <ImageIcon className="text-neutral-300" size={24} />
                      )}
                    </div>
                    <div className="flex-1 space-y-2">
                      <div className="flex gap-2">
                        <button 
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-4 py-2 bg-neutral-100 text-neutral-600 rounded-xl text-xs font-bold hover:bg-neutral-200 transition-all flex items-center gap-2"
                        >
                          <Upload size={14} /> Upload Image
                        </button>
                        <input 
                          type="file"
                          ref={fileInputRef}
                          onChange={handleImageUpload}
                          accept="image/*"
                          className="hidden"
                        />
                      </div>
                      <p className="text-[10px] text-neutral-400">Max 500KB. Recommended: Square aspect ratio.</p>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-neutral-700 mb-2">{t.trader.productName}</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-neutral-700 mb-2">Description</label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all resize-none"
                    rows={3}
                    placeholder="Enter product description..."
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-neutral-700 mb-2">Category</label>
                  <select
                    required
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-sm"
                  >
                    <option value="">Select Category</option>
                    <option value="Food">Food</option>
                    <option value="Electronics">Electronics</option>
                    <option value="Clothing">Clothing</option>
                    <option value="Home">Home</option>
                    <option value="Beauty">Beauty</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-neutral-700 mb-2">{t.common.price} (RWF)</label>
                    <input
                      type="text"
                      required
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: formatCurrencyInput(e.target.value) })}
                      className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                      placeholder="0"
                    />
                    {formData.price && (
                      <div className="mt-2 p-3 bg-orange-50/50 rounded-xl border border-orange-100 space-y-1">
                        <div className="flex justify-between text-[10px] font-bold">
                          <span className="text-neutral-400 uppercase tracking-widest">Base Price:</span>
                          <span className="text-neutral-900">RWF {formatCurrency(Number(parseCurrencyInput(formData.price)))}</span>
                        </div>
                        <div className="flex justify-between text-[10px] font-bold">
                          <span className="text-neutral-400 uppercase tracking-widest">VAT (18%):</span>
                          <span className="text-orange-600">RWF {formatCurrency(Number(parseCurrencyInput(formData.price)) * 0.18)}</span>
                        </div>
                        <div className="flex justify-between text-xs font-black pt-1 border-t border-orange-100">
                          <span className="text-neutral-900 uppercase tracking-widest">Total (Inc. VAT):</span>
                          <span className="text-orange-600">RWF {formatCurrency(Number(parseCurrencyInput(formData.price)) * 1.18)}</span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-neutral-700 mb-2">{t.trader.stockQuantity}</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={formData.stock}
                      onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                      className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="pt-6 border-t border-neutral-100">
                  <h4 className="text-sm font-bold text-neutral-900 mb-4 flex items-center gap-2">
                    <Plus size={16} className="text-orange-600" /> {t.trader.variants}
                  </h4>
                  
                  <div className="space-y-3 mb-6">
                    {formData.variants.map((v) => (
                      <div key={v.id} className="flex items-center justify-between bg-neutral-50 p-3 rounded-2xl border border-neutral-100">
                        <div className="flex-1">
                          <p className="text-sm font-bold text-neutral-900">{v.name}</p>
                          <p className="text-xs text-neutral-500">{formatCurrency(v.price)} RWF • {v.stock} {t.trader.stock}</p>
                        </div>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => editVariantInForm(v)}
                            className="p-2 text-neutral-400 hover:text-orange-600 transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeVariantFromForm(v.id)}
                            className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="bg-orange-50/50 p-4 rounded-2xl border border-orange-100 space-y-4">
                    <div className="space-y-3">
                      {variantError && (
                        <p className="text-xs text-red-500 font-bold bg-red-50 p-2 rounded-lg border border-red-100 flex items-center gap-2">
                          <X size={12} /> {variantError}
                        </p>
                      )}
                      <input
                        type="text"
                        placeholder={t.trader.variantName}
                        value={newVariant.name}
                        onChange={(e) => setNewVariant({ ...newVariant, name: e.target.value })}
                        className="w-full px-4 py-2 text-sm bg-white border border-orange-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <input
                            type="text"
                            placeholder={t.trader.variantPrice}
                            value={newVariant.price}
                            onChange={(e) => setNewVariant({ ...newVariant, price: formatCurrencyInput(e.target.value) })}
                            className="w-full px-4 py-2 text-sm bg-white border border-orange-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                          />
                          {newVariant.price && (
                            <p className="text-[10px] text-neutral-500 font-medium px-1">
                              {newVariant.price} RWF
                            </p>
                          )}
                        </div>
                        <input
                          type="number"
                          placeholder={t.trader.variantStock}
                          min="0"
                          value={newVariant.stock}
                          onChange={(e) => setNewVariant({ ...newVariant, stock: e.target.value })}
                          className="w-full px-4 py-2 text-sm bg-white border border-orange-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={addVariantToForm}
                      className="w-full py-3 bg-orange-100 text-orange-700 text-sm font-bold rounded-xl hover:bg-orange-200 transition-all flex items-center justify-center gap-2"
                    >
                      {editingVariantId ? <Edit2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      {editingVariantId ? t.trader.editVariant : t.trader.addVariant}
                    </button>
                    {editingVariantId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVariantId(null);
                          setVariantError(null);
                          setNewVariant({ name: '', price: '', stock: '' });
                        }}
                        className="w-full py-2 text-xs text-neutral-500 hover:text-neutral-700 transition-colors"
                      >
                        {t.common.cancel}
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-neutral-700 mb-2">{t.trader.productCode} ({t.common.optional})</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={formData.code}
                      onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                      placeholder={`e.g. PRD-${Date.now()}`}
                      className="flex-1 px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowScanner(true)}
                      className="px-4 bg-white border border-neutral-200 rounded-xl text-orange-600 hover:bg-orange-50 transition-all flex items-center justify-center"
                      title="Scan Barcode"
                    >
                      <Camera size={20} />
                    </button>
                  </div>
                </div>
                <div className="flex gap-4 sticky bottom-0 bg-white pt-4 border-t border-neutral-50">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAdding(false);
                      setEditingProduct(null);
                      setFormError(null);
                      setFormData({ name: '', description: '', price: '', stock: '', code: '', imageUrl: '', category: '', variants: [] });
                    }}
                    className="flex-1 py-4 bg-neutral-100 text-neutral-600 rounded-2xl font-bold hover:bg-neutral-200 transition-all"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={loading || uploading}
                    className="flex-1 py-4 bg-orange-600 text-white rounded-2xl font-bold hover:bg-orange-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-orange-200 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="animate-spin" /> : editingProduct ? t.common.update : t.trader.addProduct}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showScanner && (
          <QRScanner 
            onScan={(data) => {
              setFormData({ ...formData, code: data });
              setShowScanner(false);
            }}
            onClose={() => setShowScanner(false)}
            placeholder="Scan product barcode"
          />
        )}
      </AnimatePresence>
    </div>
  );
}
