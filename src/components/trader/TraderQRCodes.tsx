import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Share2, Store, Package, Printer, Zap } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';

interface Product {
  id: string;
  name: string;
  code?: string;
  qrCode?: string;
}

interface TraderQRCodesProps {
  products: Product[];
  traderId: string;
  traderName: string;
  traderTin: string;
}

export default function TraderQRCodes({ products, traderId, traderName, traderTin }: TraderQRCodesProps) {
  const { t } = useLanguage();
  const [customAmount, setCustomAmount] = useState('');
  const [showCustomQR, setShowCustomQR] = useState(false);

  const shopQR = `esoko-trader-${traderId}`;

  const downloadQR = (id: string, name: string) => {
    const svg = document.getElementById(id);
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx?.drawImage(img, 0, 0);
      const pngFile = canvas.toDataURL('image/png');
      const downloadLink = document.createElement('a');
      downloadLink.download = `ESOKO_QR_${name.replace(/\s+/g, '_')}.png`;
      downloadLink.href = pngFile;
      downloadLink.click();
    };
    img.src = 'data:image/svg+xml;base64,' + btoa(svgData);
  };

  return (
    <div className="space-y-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white p-8 rounded-3xl shadow-sm border border-neutral-100"
      >
        <div className="flex flex-col md:flex-row items-center gap-8">
          <div className="p-6 bg-neutral-50 rounded-3xl border border-neutral-100">
            <QRCodeSVG
              id="shop-qr"
              value={shopQR}
              size={200}
              level="H"
              includeMargin={true}
              imageSettings={{
                src: "https://picsum.photos/seed/esoko/40/40",
                x: undefined,
                y: undefined,
                height: 40,
                width: 40,
                excavate: true,
              }}
            />
          </div>
          <div className="flex-1 text-center md:text-left">
            <div className="flex items-center justify-center md:justify-start gap-3 mb-2">
              <div className="w-10 h-10 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center">
                <Store size={20} />
              </div>
              <h3 className="text-2xl font-bold text-neutral-900">{t.trader.officialShopQR}</h3>
            </div>
            <p className="text-neutral-500 mb-6">
              {t.trader.shopQRDescription}
            </p>
            <div className="flex flex-wrap justify-center md:justify-start gap-3">
              <button
                onClick={() => downloadQR('shop-qr', traderName)}
                className="flex items-center gap-2 px-6 py-3 bg-orange-600 text-white rounded-2xl font-bold hover:bg-orange-700 transition-all"
              >
                <Download size={20} /> {t.common.download} PNG
              </button>
              <button className="flex items-center gap-2 px-6 py-3 bg-neutral-100 text-neutral-600 rounded-2xl font-bold hover:bg-neutral-200 transition-all">
                <Printer size={20} /> {t.common.print}
              </button>
              <button className="flex items-center gap-2 px-6 py-3 bg-neutral-100 text-neutral-600 rounded-2xl font-bold hover:bg-neutral-200 transition-all">
                <Share2 size={20} /> {t.common.share}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
      
      {/* Dynamic Payment QR */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-slate-900 p-8 rounded-[2.5rem] text-white relative overflow-hidden"
      >
        <div className="relative z-10 flex flex-col lg:flex-row items-center gap-10">
          <div className="flex-1 space-y-6">
            <div>
              <div className="flex items-center gap-2 text-orange-500 font-black uppercase tracking-widest text-[10px] mb-2">
                <Zap size={14} /> Instant Payment
              </div>
              <h3 className="text-3xl font-black tracking-tight">Dynamic Payment QR</h3>
              <p className="text-slate-400 text-sm mt-2">
                Generate a QR code for a specific amount. Perfect for custom services or bulk orders.
              </p>
            </div>

            <div className="space-y-4">
              <div className="relative">
                <span className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-500 font-black">RWF</span>
                <input 
                  type="number" 
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  placeholder="Enter amount"
                  className="w-full pl-16 pr-5 py-5 bg-slate-800 border border-slate-700 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all font-bold text-white placeholder:text-slate-600"
                />
              </div>
              <button 
                onClick={() => setShowCustomQR(!!customAmount)}
                className="w-full py-5 bg-orange-600 hover:bg-orange-700 text-white rounded-2xl font-black text-sm uppercase tracking-widest transition-all shadow-xl shadow-orange-900/40"
              >
                Generate Payment QR
              </button>
            </div>
          </div>

          {showCustomQR && (
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-white p-6 rounded-[2rem] flex flex-col items-center gap-4"
            >
              <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100">
                <QRCodeSVG
                  id="custom-payment-qr"
                  value={JSON.stringify({
                    type: 'direct_payment',
                    traderId: traderId,
                    traderName: traderName,
                    amount: Number(customAmount)
                  })}
                  size={180}
                  level="H"
                  includeMargin={true}
                />
              </div>
              <div className="text-center">
                <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Amount to Pay</p>
                <p className="text-xl font-black text-slate-900">RWF {Number(customAmount).toLocaleString()}</p>
              </div>
              <button 
                onClick={() => downloadQR('custom-payment-qr', `Payment_${customAmount}`)}
                className="w-full py-3 bg-neutral-100 text-neutral-600 rounded-xl font-bold text-xs hover:bg-neutral-200 transition-all flex items-center justify-center gap-2"
              >
                <Download size={16} /> Download
              </button>
            </motion.div>
          )}
        </div>
        <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-orange-600/10 rounded-full blur-3xl"></div>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {products.map((product) => (
          <motion.div
            key={product.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white p-6 rounded-3xl shadow-sm border border-neutral-100 flex flex-col items-center text-center"
          >
            <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100 mb-4">
              <QRCodeSVG
                id={`product-qr-${product.id}`}
                value={JSON.stringify({
                  id: product.id,
                  traderId: traderId,
                  name: product.name,
                  description: (product as any).description || '',
                  code: product.code,
                  tin: traderTin,
                  price: (product as any).price
                })}
                size={120}
                level="M"
                includeMargin={true}
              />
            </div>
            <div className="flex items-center gap-2 mb-1">
              <Package size={16} className="text-neutral-400" />
              <h4 className="font-bold text-neutral-900">{product.name}</h4>
            </div>
            <p className="text-xs text-neutral-500 mb-4">{t.trader.productCode}: {product.code}</p>
            <button
              onClick={() => downloadQR(`product-qr-${product.id}`, product.name)}
              className="w-full flex items-center justify-center gap-2 py-2 bg-neutral-50 text-neutral-600 rounded-xl text-sm font-bold hover:bg-neutral-100 transition-all"
            >
              <Download size={16} /> {t.common.download}
            </button>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
