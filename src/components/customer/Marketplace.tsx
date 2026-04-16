import React, { useState, useEffect } from 'react';
import { collection, query, onSnapshot, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { useLanguage } from '../../context/LanguageContext';
import { motion, AnimatePresence } from 'motion/react';
import { Search, ShoppingBag, Store, Download, Gift, Star, Percent, Award } from 'lucide-react';
import { cn } from '../../lib/utils';
import PurchaseModal from './PurchaseModal';

export function Marketplace() {
  const { t } = useLanguage();
  const [products, setProducts] = useState<any[]>([]);
  const [incentives, setIncentives] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedProduct, setSelectedProduct] = useState<any>(null);

  useEffect(() => {
    const qProducts = query(collection(db, 'products'));
    const unsubProducts = onSnapshot(qProducts, (snapshot) => {
      const productsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setProducts(productsData);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching products:", error);
      setLoading(false);
    });

    const qIncentives = query(collection(db, 'incentive_programs'), where('active', '==', true));
    const unsubIncentives = onSnapshot(qIncentives, (snapshot) => {
      setIncentives(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    return () => {
      unsubProducts();
      unsubIncentives();
    };
  }, []);

  const filteredProducts = products.filter(product => {
    const matchesSearch = (product.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         product.description?.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = selectedCategory === 'all' || product.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const getProductIncentives = (traderId: string) => {
    return incentives.filter(i => i.traderId === traderId);
  };

  const exportToCSV = () => {
    if (filteredProducts.length === 0) return;

    const headers = ['Name', 'Trader', 'Category', 'Price (RWF)', 'Description'];
    const rows = filteredProducts.map(p => [
      `"${p.name.replace(/"/g, '""')}"`,
      `"${(p.traderName || '').replace(/"/g, '""')}"`,
      `"${(p.category || '').replace(/"/g, '""')}"`,
      p.price,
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
    link.setAttribute('download', `marketplace_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const categories = ['all', ...Array.from(new Set(products.map(p => p.category).filter(Boolean)))];

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-8 h-8 border-4 border-orange-100 border-t-orange-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" size={20} />
            <input
              type="text"
              placeholder={t.common.searchProducts}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500 transition-all"
            />
          </div>
          <button
            onClick={exportToCSV}
            disabled={filteredProducts.length === 0}
            className="p-3 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 text-neutral-400 hover:text-orange-600 rounded-2xl transition-all disabled:opacity-50 shadow-sm"
            title="Export to CSV"
          >
            <Download size={20} />
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
          {categories.map((category) => (
            <button
              key={category}
              onClick={() => setSelectedCategory(category as string)}
              className={cn(
                "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all whitespace-nowrap",
                selectedCategory === category
                  ? "bg-orange-600 text-white shadow-lg shadow-orange-600/20"
                  : "bg-white dark:bg-neutral-900 text-neutral-400 border border-neutral-100 dark:border-neutral-800"
              )}
            >
              {category === 'all' ? t.common.allCategories : category}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {filteredProducts.map((product) => (
          <motion.div
            key={product.id}
            layout
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="card p-4 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 group"
          >
            <div className="aspect-square bg-neutral-50 dark:bg-neutral-800 rounded-2xl mb-4 overflow-hidden relative">
              {product.imageUrl ? (
                <img 
                  src={product.imageUrl} 
                  alt={product.name} 
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
                  referrerPolicy="no-referrer" 
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-neutral-200 dark:text-neutral-700">
                  <ShoppingBag size={48} />
                </div>
              )}
              {product.category && (
                <div className="absolute top-3 right-3 bg-white/90 dark:bg-neutral-900/90 backdrop-blur px-3 py-1 rounded-full text-[10px] font-black text-orange-600 uppercase tracking-widest shadow-sm">
                  {product.category}
                </div>
              )}
            </div>

            <div className="space-y-1 mb-4">
              <h4 className="font-black text-neutral-900 dark:text-white truncate">{product.name}</h4>
              <div className="flex items-center gap-2 text-neutral-400">
                <Store size={12} />
                <span className="text-[10px] font-bold uppercase tracking-wider truncate">{product.traderName || 'Official Store'}</span>
              </div>
              
              {/* Incentive Badges */}
              <div className="flex flex-wrap gap-1 mt-2">
                {getProductIncentives(product.traderId).map((incentive) => (
                  <div 
                    key={incentive.id}
                    className={cn(
                      "flex items-center gap-1 px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-tighter",
                      incentive.type === 'points' ? "bg-orange-100 text-orange-600 dark:bg-orange-900/20 dark:text-orange-400" :
                      incentive.type === 'bulk_discount' ? "bg-blue-100 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400" :
                      "bg-purple-100 text-purple-600 dark:bg-purple-900/20 dark:text-purple-400"
                    )}
                    title={incentive.description}
                  >
                    {incentive.type === 'points' ? <Star size={8} /> :
                     incentive.type === 'bulk_discount' ? <Percent size={8} /> :
                     <Award size={8} />}
                    {incentive.name}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{t.common.price}</p>
                <p className="font-black text-orange-600">{product.price?.toLocaleString()} RWF</p>
              </div>
              <button 
                disabled={product.stock <= 0}
                onClick={() => setSelectedProduct(product)}
                className={cn(
                  "px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                  product.stock > 0 
                    ? "bg-orange-600 text-white hover:bg-orange-700 shadow-lg shadow-orange-600/20"
                    : "bg-neutral-100 text-neutral-400 cursor-not-allowed"
                )}
              >
                {product.stock > 0 ? t.common.buyNow : t.common.outOfStock}
              </button>
            </div>
          </motion.div>
        ))}
      </div>

      <AnimatePresence>
        {selectedProduct && (
          <PurchaseModal 
            product={selectedProduct} 
            onClose={() => setSelectedProduct(null)} 
          />
        )}
      </AnimatePresence>

      {filteredProducts.length === 0 && (
        <div className="text-center py-12">
          <ShoppingBag className="mx-auto text-neutral-200 dark:text-neutral-800 mb-4" size={48} />
          <p className="text-neutral-400 dark:text-neutral-600 font-medium">No products found</p>
        </div>
      )}
    </div>
  );
}
