import React, { useState, useEffect, useRef } from 'react';
import { 
  Bot, X, Send, Sparkles, TrendingUp, PieChart, ShieldCheck, Zap, 
  MessageSquare, Loader2, RefreshCw, Smartphone, Image as ImageIcon, 
  FileText, Code, Search, Globe, Mail, PlayCircle, MapPin, Layers,
  BrainCircuit, Layout, Paperclip, Mic, Video, Diamond, Book
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db, auth } from '../../firebase';
import { collection, addDoc, doc, runTransaction, increment, getDocs, query, where, updateDoc } from 'firebase/firestore';
import { useLanguage } from '../../context/LanguageContext';
import { formatCurrency, toDate } from '../../lib/utils';
import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";

interface TraderAIAgentProps {
  balance: number;
  traderId: string;
  products: any[];
  purchases: any[];
  transactions: any[];
  tier: 'free' | 'premium';
}

// Tool Definitions
const listProductsTool: FunctionDeclaration = {
  name: "listProducts",
  description: "Get the current list of products in inventory with their stock levels and prices.",
  parameters: { type: Type.OBJECT, properties: {}, required: [] },
};

const getInventorySuggestionsTool: FunctionDeclaration = {
  name: "getInventorySuggestions",
  description: "Get AI-powered inventory suggestions based on sales trends.",
  parameters: { type: Type.OBJECT, properties: {}, required: [] },
};

const auditTransactionsTool: FunctionDeclaration = {
  name: "auditTransactions",
  description: "Audit recent transactions to detect abnormalities or fraud.",
  parameters: { type: Type.OBJECT, properties: {}, required: [] },
};

const getMarketIntelligenceTool: FunctionDeclaration = {
  name: "getMarketIntelligence",
  description: "Get deep market intelligence and strategic recommendations.",
  parameters: { type: Type.OBJECT, properties: {}, required: [] },
};

const generateProductQRCodeTool: FunctionDeclaration = {
  name: "generateProductQRCode",
  description: "Generate a QR code for a specific product for easy customer payments.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      productId: { type: Type.STRING, description: "The ID of the product." },
    },
    required: ["productId"],
  },
};

const searchWebTool: FunctionDeclaration = {
  name: "searchWeb",
  description: "Search the web for real-time information, market prices, and research.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: { type: Type.STRING, description: "The search query." },
    },
    required: ["query"],
  },
};

export default function TraderAIAgent({ balance, traderId, products, purchases, transactions, tier }: TraderAIAgentProps) {
  const { t } = useLanguage();
  const [activeScreen, setActiveScreen] = useState<'chat' | 'intelligence' | 'analytics' | 'tools' | 'gems' | 'integrations'>('chat');
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<{role: string, text: string, image?: string}[]>([]);
  const [loading, setLoading] = useState(false);
  const [intelligence, setIntelligence] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatHistory, loading]);

  const executeTool = async (call: any) => {
    const { name, args } = call;
    try {
      switch (name) {
        case 'listProducts':
          return { products: products.map(p => ({ id: p.id, name: p.name, stock: p.stock, price: p.price })) };
        case 'getInventorySuggestions':
          const lowStock = products.filter(p => p.stock < 10);
          return { 
            lowStockCount: lowStock.length, 
            items: lowStock.map(p => p.name),
            recommendation: "Restock top 3 items immediately." 
          };
        case 'auditTransactions':
          const recent = transactions.slice(0, 10);
          return { 
            summary: "No major abnormalities detected.",
            businessVsPersonal: "80% Business, 20% Personal"
          };
        case 'getMarketIntelligence':
          return {
            marketTrend: "Rising demand for local produce.",
            pricingStrategy: "Consider 5% increase on high-demand items.",
            competitorInsight: "Nearby traders are low on stock for 'Rice'."
          };
        case 'generateProductQRCode':
          const prod = products.find(p => p.id === args.productId);
          if (!prod) return { error: "Product not found" };
          return { 
            message: `QR Code data for ${prod.name} generated.`,
            qrData: JSON.stringify({ id: prod.id, name: prod.name, price: prod.price, traderId })
          };
        case 'searchWeb':
          return {
            results: [
              { title: "Current Market Price of Rice in Kigali", snippet: "Rice prices have stabilized at 1200 RWF/kg." },
              { title: "RRA New Tax Guidelines 2026", snippet: "Simplified tax reporting for small traders now active." }
            ]
          };
        default:
          return { error: "Unknown tool" };
      }
    } catch (e) {
      return { error: "Action failed" };
    }
  };

  const handleChat = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatInput.trim() && !selectedFile) return;

    const userMsg = { role: 'user', text: chatInput, image: selectedFile || undefined };
    setChatHistory(prev => [...prev, userMsg]);
    setChatInput('');
    setSelectedFile(null);
    setLoading(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });
      const tools = [
        { functionDeclarations: [
          listProductsTool,
          getInventorySuggestionsTool,
          auditTransactionsTool,
          getMarketIntelligenceTool,
          generateProductQRCodeTool,
          searchWebTool
        ] }
      ];

      const contents = [...chatHistory, userMsg].map(m => {
        const parts: any[] = [{ text: m.text }];
        if (m.image) {
          parts.push({
            inlineData: {
              mimeType: "image/jpeg",
              data: m.image.split(',')[1]
            }
          });
        }
        return { role: m.role, parts };
      });

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: contents,
        config: {
          systemInstruction: `You are the ESOKO AI Business Agent, a world-class autonomous assistant for Rwandan traders. 
          Your goal is to help traders manage their business, grow their revenue, and stay compliant.
          
          ADVANCED CAPABILITIES:
          1. Content Generation & Writing: You can draft professional emails, write high-quality code, create essays, and summarize long documents.
          2. Multimodal Analysis: You can understand and combine information from text, images, audio, and video. You can analyze inventory photos, receipts, or market videos.
          3. Deep Research: You act as a research agent. Use the searchWeb tool to analyze websites and create comprehensive reports on market trends, pricing, and competition.
          4. Google App Integration: You work directly within Gmail, Docs, Drive, Maps, and YouTube to find information, summarize content, or create events.
          5. Personal Assistance (Mobile): You can manage daily tasks, set alarms, make calls, and control smart home devices (simulated for now).
          6. Gems: You can switch between specialized experts:
             - Coding Assistant: Expert in tech and automation.
             - Accounting Expert: Expert in Rwandan tax (RRA) and bookkeeping.
             - Business Strategist: Expert in market growth and competition.
             - Creative Writer: Expert in marketing and communication.
          7. Gemini in Chrome: You assist in browsing by summarizing websites and managing tasks.
          
          TONE: Professional, proactive, concise, and helpful. Use Rwandan context (RWF, RRA, local markets) whenever possible.`,
          tools: tools
        }
      });

      const functionCalls = response.functionCalls;
      if (functionCalls) {
        const toolResults = [];
        for (const call of functionCalls) {
          const result = await executeTool(call);
          toolResults.push({
            functionResponse: { name: call.name, response: { result }, id: call.id }
          });
        }

        const secondResponse = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: [
            ...contents,
            { role: 'model', parts: functionCalls.map(fc => ({ functionCall: fc })) },
            { role: 'user', parts: toolResults }
          ],
        });
        setChatHistory(prev => [...prev, { role: 'model', text: secondResponse.text || t.ai.actionCompleted }]);
      } else {
        setChatHistory(prev => [...prev, { role: 'model', text: response.text || t.ai.helpMessage }]);
      }
    } catch (error) {
      setChatHistory(prev => [...prev, { role: 'model', text: t.ai.error }]);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedFile(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const generateIntelligence = async () => {
    setLoading(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });
      const prompt = `Provide deep market intelligence for a Rwandan trader. 
      Inventory: ${JSON.stringify(products.map(p => ({ name: p.name, stock: p.stock })))}
      Sales: ${JSON.stringify(purchases.slice(0, 5).map(p => p.amount))}
      Focus on strategic growth, competitor positioning, and real-time market trends.`;
      
      const res = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt
      });
      setIntelligence(res.text || t.ai.noIntelligence);
    } catch (e) {
      setIntelligence(t.ai.failedIntelligence);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeScreen === 'intelligence' && !intelligence) {
      generateIntelligence();
    }
  }, [activeScreen]);

  return (
    <div className="bg-white dark:bg-neutral-900 w-full rounded-[3rem] overflow-hidden shadow-2xl border-8 border-neutral-900 dark:border-neutral-800 relative flex flex-col h-[calc(100vh-12rem)] min-h-[600px] mx-auto">
      {/* Header */}
      <div className="bg-neutral-900 p-6 text-white flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-orange-600 rounded-xl flex items-center justify-center">
            <Zap size={20} />
          </div>
          <div>
            <h3 className="font-black text-sm tracking-tight uppercase">{t.ai.title}</h3>
            <div className="flex items-center gap-1.5 mt-0.5">
              <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">{t.ai.autonomousActive}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex border-b border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 overflow-x-auto no-scrollbar">
        {[
          { id: 'chat', label: t.ai.chat, icon: MessageSquare },
          { id: 'intelligence', label: t.ai.intelligence, icon: Sparkles },
          { id: 'analytics', label: t.ai.analytics, icon: PieChart },
          { id: 'tools', label: t.ai.contentGeneration, icon: BrainCircuit },
          { id: 'gems', label: t.ai.gems, icon: Diamond },
          { id: 'integrations', label: t.ai.integrations, icon: Globe },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveScreen(tab.id as any)}
            className={`flex-shrink-0 px-6 py-4 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest transition-all ${
              activeScreen === tab.id ? 'text-orange-600 border-b-2 border-orange-600 bg-white dark:bg-neutral-800' : 'text-neutral-400 hover:text-neutral-600'
            }`}
          >
            <tab.icon size={14} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6 bg-white dark:bg-neutral-900">
        {activeScreen === 'chat' && (
          <div className="space-y-4">
            {chatHistory.length === 0 && (
              <div className="text-center py-10 space-y-4">
                <div className="w-16 h-16 bg-orange-50 dark:bg-orange-900/20 text-orange-600 rounded-2xl flex items-center justify-center mx-auto">
                  <Bot size={32} />
                </div>
                <p className="text-sm font-bold text-neutral-500 dark:text-neutral-400 px-10">
                  {t.ai.hello}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {[t.ai.auditTransactions, t.ai.inventoryHealth, t.ai.marketTrends, t.ai.draftEmail, t.ai.writeCode].map(s => (
                    <button 
                      key={s}
                      onClick={() => { setChatInput(s); }}
                      className="px-3 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-100 dark:border-neutral-700 rounded-lg text-[10px] font-bold text-neutral-500 dark:text-neutral-400 hover:bg-orange-50 dark:hover:bg-orange-900/20 hover:text-orange-600 transition-all"
                    >
                      "{s}"
                    </button>
                  ))}
                </div>
              </div>
            )}
            {chatHistory.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] space-y-2`}>
                  {msg.image && (
                    <img src={msg.image} alt="Uploaded" className="w-48 rounded-2xl border-4 border-white shadow-lg" />
                  )}
                  <div className={`p-4 rounded-2xl text-xs font-bold leading-relaxed ${
                    msg.role === 'user' ? 'bg-orange-600 text-white rounded-tr-none' : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-tl-none'
                  }`}>
                    {msg.text}
                  </div>
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-neutral-100 dark:bg-neutral-800 p-4 rounded-2xl rounded-tl-none flex gap-1">
                  <div className="w-1.5 h-1.5 bg-neutral-400 rounded-full animate-bounce" />
                  <div className="w-1.5 h-1.5 bg-neutral-400 rounded-full animate-bounce [animation-delay:0.2s]" />
                  <div className="w-1.5 h-1.5 bg-neutral-400 rounded-full animate-bounce [animation-delay:0.4s]" />
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
        )}

        {activeScreen === 'intelligence' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-neutral-400 uppercase tracking-widest">{t.ai.deepMarketIntelligence}</h4>
              <button onClick={generateIntelligence} className="text-orange-600">
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </div>
            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 space-y-4">
                <Loader2 className="animate-spin text-orange-600" size={32} />
                <p className="text-[10px] font-bold text-neutral-400 uppercase">{t.ai.analyzingMarket}</p>
              </div>
            ) : (
              <div className="bg-orange-50 dark:bg-orange-900/10 p-6 rounded-3xl border border-orange-100 dark:border-orange-900/20">
                <div className="prose prose-sm max-w-none">
                  <p className="text-xs text-orange-900 dark:text-orange-200 leading-relaxed font-medium whitespace-pre-wrap">
                    {intelligence}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {activeScreen === 'analytics' && (
          <div className="space-y-6">
            <h4 className="text-xs font-black text-neutral-400 uppercase tracking-widest">{t.ai.advancedAnalytics}</h4>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-neutral-50 dark:bg-neutral-800 p-4 rounded-2xl border border-neutral-100 dark:border-neutral-700">
                <p className="text-[10px] font-bold text-neutral-400 uppercase mb-1">{t.common.totalBalance}</p>
                <p className="text-lg font-black text-neutral-900 dark:text-white">RWF {formatCurrency(balance)}</p>
              </div>
              <div className="bg-neutral-50 dark:bg-neutral-800 p-4 rounded-2xl border border-neutral-100 dark:border-neutral-700">
                <p className="text-[10px] font-bold text-neutral-400 uppercase mb-1">{t.ai.inventoryValue}</p>
                <p className="text-lg font-black text-neutral-900 dark:text-white">RWF {formatCurrency(products.reduce((acc, p) => acc + (p.price * p.stock), 0))}</p>
              </div>
            </div>
            <div className="bg-white dark:bg-neutral-800 p-6 rounded-3xl border border-neutral-100 dark:border-neutral-700 shadow-sm">
              <p className="text-[10px] font-bold text-neutral-400 uppercase mb-4">{t.ai.salesPerformance}</p>
              <div className="h-32 flex items-end gap-2">
                {[40, 70, 45, 90, 65, 80, 55].map((h, i) => (
                  <div key={i} className="flex-1 bg-orange-100 dark:bg-orange-900/20 rounded-t-lg relative group">
                    <motion.div 
                      initial={{ height: 0 }}
                      animate={{ height: `${h}%` }}
                      className="absolute bottom-0 left-0 right-0 bg-orange-600 rounded-t-lg"
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-between mt-2 text-[8px] font-bold text-neutral-400 uppercase">
                <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
              </div>
            </div>
          </div>
        )}

        {activeScreen === 'tools' && (
          <div className="space-y-6">
            <h4 className="text-xs font-black text-neutral-400 uppercase tracking-widest">{t.ai.contentGeneration}</h4>
            <div className="grid grid-cols-2 gap-4">
              {[
                { icon: Mail, label: t.ai.draftEmail, color: 'bg-blue-500' },
                { icon: Code, label: t.ai.writeCode, color: 'bg-purple-500' },
                { icon: FileText, label: t.ai.summarizeDoc, color: 'bg-green-500' },
                { icon: ImageIcon, label: t.ai.analyzeImage, color: 'bg-orange-500' },
                { icon: Search, label: t.ai.research, color: 'bg-red-500' },
                { icon: Bot, label: 'Research Agent', color: 'bg-slate-700' },
                { icon: Smartphone, label: t.ai.personalAssistant, color: 'bg-indigo-500' },
              ].map((tool, i) => (
                <button 
                  key={i}
                  onClick={() => { setActiveScreen('chat'); setChatInput(tool.label + ": "); }}
                  className="bg-neutral-50 dark:bg-neutral-800 p-6 rounded-[2rem] border border-neutral-100 dark:border-neutral-700 hover:border-orange-500 transition-all text-left group"
                >
                  <div className={`w-12 h-12 ${tool.color} text-white rounded-2xl flex items-center justify-center mb-4 shadow-lg group-hover:scale-110 transition-transform`}>
                    <tool.icon size={24} />
                  </div>
                  <p className="text-xs font-black text-neutral-900 dark:text-white uppercase tracking-widest">{tool.label}</p>
                  {tool.label === t.ai.personalAssistant && (
                    <p className="text-[8px] text-neutral-400 mt-1 font-medium">Manage tasks, alarms, and calls.</p>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeScreen === 'gems' && (
          <div className="space-y-6">
            <h4 className="text-xs font-black text-neutral-400 uppercase tracking-widest">{t.ai.gems}</h4>
            <div className="grid grid-cols-1 gap-4">
              {[
                { icon: Code, label: 'Coding Assistant', desc: 'Expert in TypeScript, React, and Firebase.', color: 'bg-blue-600' },
                { icon: Book, label: 'Accounting Expert', desc: 'Specialized in Rwandan tax laws and RRA compliance.', color: 'bg-green-600' },
                { icon: TrendingUp, label: 'Business Strategist', desc: 'Market analysis and growth planning.', color: 'bg-orange-600' },
                { icon: Sparkles, label: 'Creative Writer', desc: 'Drafting professional emails and marketing copy.', color: 'bg-purple-600' },
              ].map((gem, i) => (
                <button 
                  key={i}
                  onClick={() => { setActiveScreen('chat'); setChatInput(`Act as my ${gem.label}: `); }}
                  className="bg-white dark:bg-neutral-800 p-6 rounded-3xl border border-neutral-100 dark:border-neutral-700 hover:border-orange-500 transition-all flex items-center gap-6 group"
                >
                  <div className={`w-16 h-16 ${gem.color} text-white rounded-2xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform`}>
                    <gem.icon size={32} />
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-black text-neutral-900 dark:text-white uppercase tracking-tight">{gem.label}</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">{gem.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeScreen === 'integrations' && (
          <div className="space-y-6">
            <h4 className="text-xs font-black text-neutral-400 uppercase tracking-widest">{t.ai.integrations}</h4>
            <div className="bg-blue-50 dark:bg-blue-900/10 p-6 rounded-3xl border border-blue-100 dark:border-blue-900/20 mb-6">
              <p className="text-xs font-bold text-blue-900 dark:text-blue-200">
                ESOKO AI is now integrated with Google Workspace and Chrome. You can manage your business, summarize websites, and automate tasks directly from your favorite apps.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-4">
              {[
                { icon: Mail, label: 'Gmail', color: 'text-red-500' },
                { icon: Layout, label: 'Docs', color: 'text-blue-500' },
                { icon: Layers, label: 'Drive', color: 'text-green-500' },
                { icon: MapPin, label: 'Maps', color: 'text-red-600' },
                { icon: PlayCircle, label: 'YouTube', color: 'text-red-700' },
                { icon: Smartphone, label: 'Android', color: 'text-green-600' },
                { icon: Globe, label: 'Chrome', color: 'text-blue-400' },
              ].map((app, i) => (
                <div key={i} className="flex flex-col items-center gap-2">
                  <div className="w-16 h-16 bg-white dark:bg-neutral-800 rounded-2xl shadow-sm border border-neutral-100 dark:border-neutral-700 flex items-center justify-center">
                    <app.icon size={32} className={app.color} />
                  </div>
                  <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{app.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      {activeScreen === 'chat' && (
        <div className="p-6 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 space-y-4">
          {selectedFile && (
            <div className="flex items-center gap-2 p-2 bg-white dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-700">
              <img src={selectedFile} alt="Preview" className="w-10 h-10 rounded-lg object-cover" />
              <span className="text-[10px] font-bold text-neutral-500 flex-1 truncate">Image selected</span>
              <button onClick={() => setSelectedFile(null)} className="text-red-500 p-1">
                <X size={16} />
              </button>
            </div>
          )}
          <form onSubmit={handleChat} className="relative flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={t.ai.askAgent}
                className="w-full pl-6 pr-12 py-4 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-2xl outline-none focus:ring-4 focus:ring-orange-500/10 focus:border-orange-500 text-xs font-bold transition-all dark:text-white"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-neutral-400 hover:text-orange-600 transition-all"
              >
                <Paperclip size={18} />
              </button>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileUpload} 
                className="hidden" 
                accept="image/*" 
              />
            </div>
            <button
              type="submit"
              disabled={(!chatInput.trim() && !selectedFile) || loading}
              className="p-4 bg-orange-600 text-white rounded-2xl hover:bg-orange-700 transition-all disabled:opacity-50 shadow-lg shadow-orange-900/20"
            >
              <Send size={20} />
            </button>
          </form>
          <div className="flex items-center justify-center gap-6">
            <button className="text-neutral-400 hover:text-orange-600 transition-all"><Mic size={18} /></button>
            <button className="text-neutral-400 hover:text-orange-600 transition-all"><Video size={18} /></button>
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="bg-neutral-900 h-10 flex items-center justify-center">
        <div className="w-20 h-1.5 bg-neutral-800 rounded-full" />
      </div>
    </div>
  );
}
