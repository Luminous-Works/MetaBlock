import React, { useState, useEffect } from 'react';
import { 
  Shield, 
  Users, 
  Settings, 
  Download, 
  Trash2, 
  Plus, 
  AlertTriangle, 
  CheckCircle2,
  ExternalLink,
  Code,
  Search,
  MessageSquare,
  Moon,
  Sun,
  ArrowUpDown,
  X,
  Undo2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";

// Initialize Gemini
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const Tooltip = ({ children, text, isDarkMode }: { children: React.ReactNode, text: string, isDarkMode: boolean }) => (
  <div className="group relative flex items-center">
    {children}
    <div className={`invisible group-hover:visible absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2 py-1 text-[10px] font-bold uppercase tracking-widest whitespace-nowrap z-50 transition-all opacity-0 group-hover:opacity-100 ${
      isDarkMode ? 'bg-[#F5F5F5] text-[#1A1A1A]' : 'bg-[#141414] text-white'
    }`}>
      {text}
      <div className={`absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent ${
        isDarkMode ? 'border-t-[#F5F5F5]' : 'border-t-[#141414]'
      }`} />
    </div>
  </div>
);

interface BlockItem {
  id: string;
  username: string;
  displayName?: string;
  platform: 'threads' | 'instagram' | 'facebook';
  reason?: string;
  addedAt: number;
  followersCount?: number;
}

interface LastAction {
  type: 'add' | 'remove' | 'bulk-add' | 'bulk-remove';
  items: BlockItem[];
}

export default function App() {
  const [blockItems, setBlockItems] = useState<BlockItem[]>([]);
  const [newUsername, setNewUsername] = useState('');
  const [newName, setNewName] = useState('');
  const [newReason, setNewReason] = useState('');
  const [newFollowersCount, setNewFollowersCount] = useState<string>('');
  const [isFetching, setIsFetching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState<'threads' | 'instagram' | 'facebook'>('threads');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'scripts' | 'network' | 'extension'>('dashboard');
  const [sourceUsername, setSourceUsername] = useState('');
  const [networkMode, setNetworkMode] = useState<'block' | 'unblock'>('block');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);
  const [isPulsing, setIsPulsing] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('metablock_darkmode');
    return saved ? JSON.parse(saved) : false;
  });
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'username'>('date-desc');
  const [reasonFilter, setReasonFilter] = useState<string>('all');
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [lastAction, setLastAction] = useState<LastAction | null>(null);
  const [showUndo, setShowUndo] = useState(false);

  const triggerUndoNotification = (action: LastAction) => {
    setLastAction(action);
    setShowUndo(true);
    setTimeout(() => setShowUndo(false), 6000);
  };

  const undoLastAction = () => {
    if (!lastAction) return;

    switch (lastAction.type) {
      case 'add':
      case 'bulk-add':
        // Remove the items that were added
        const idsToRemove = new Set(lastAction.items.map(i => i.id));
        setBlockItems(prev => prev.filter(item => !idsToRemove.has(item.id)));
        break;
      case 'remove':
      case 'bulk-remove':
        // Add back the items that were removed
        setBlockItems(prev => [...lastAction.items, ...prev]);
        break;
    }

    setLastAction(null);
    setShowUndo(false);
  };

  const uniqueReasons = React.useMemo(() => {
    const reasons = new Set<string>();
    blockItems.forEach(item => {
      if (item.reason) reasons.add(item.reason);
    });
    return Array.from(reasons).sort();
  }, [blockItems]);

  // Save dark mode preference
  useEffect(() => {
    localStorage.setItem('metablock_darkmode', JSON.stringify(isDarkMode));
  }, [isDarkMode]);

  // Platform Color Mapping
  const platformColors = {
    threads: '#000000',
    instagram: '#E4405F',
    facebook: '#1877F2'
  };

  // Load from storage (Dual Persistence: Extension Storage > Local Storage)
  useEffect(() => {
    const loadData = async () => {
      let savedList: BlockItem[] = [];

      // 1. Try Extension Storage (Chrome/Safari/Firefox)
      const storage = typeof (window as any).chrome !== 'undefined' && (window as any).chrome.storage ? (window as any).chrome.storage : (typeof (window as any).browser !== 'undefined' && (window as any).browser.storage ? (window as any).browser.storage : null);
      
      if (storage && storage.local) {
        const result = await new Promise<{ metablock_list?: BlockItem[] }>((resolve) => {
          storage.local.get(['metablock_list'], (res: any) => resolve(res));
        });
        if (result.metablock_list) {
          savedList = result.metablock_list;
        }
      }

      // 2. Fallback to Local Storage if Extension storage is empty or unavailable
      if (savedList.length === 0) {
        const localSaved = localStorage.getItem('metablock_list');
        if (localSaved) {
          savedList = JSON.parse(localSaved);
        }
      }

      if (savedList.length > 0) {
        setBlockItems(savedList);
      }
    };

    loadData();

    // 3. Listen for external changes (e.g. from the extension popup)
    const storage = typeof (window as any).chrome !== 'undefined' && (window as any).chrome.storage ? (window as any).chrome.storage : (typeof (window as any).browser !== 'undefined' && (window as any).browser.storage ? (window as any).browser.storage : null);
    if (storage && storage.onChanged) {
      const handleStorageChange = (changes: any, areaName: string) => {
        if (areaName === 'local' && changes.metablock_list) {
          setBlockItems(changes.metablock_list.newValue || []);
        }
      };
      storage.onChanged.addListener(handleStorageChange);
      return () => storage.onChanged.removeListener(handleStorageChange);
    }
  }, []);

  // Save to storage (Dual Persistence)
  useEffect(() => {
    // Save to Local Storage
    localStorage.setItem('metablock_list', JSON.stringify(blockItems));

    // Save to Extension Storage if available
    const storage = typeof (window as any).chrome !== 'undefined' && (window as any).chrome.storage ? (window as any).chrome.storage : (typeof (window as any).browser !== 'undefined' && (window as any).browser.storage ? (window as any).browser.storage : null);
    if (storage && storage.local) {
      storage.local.set({ metablock_list: blockItems });
    }
  }, [blockItems]);

  const sortedItems = React.useMemo(() => {
    const items = blockItems.filter(i => {
      const matchesSearch = i.username.toLowerCase().includes(searchQuery.toLowerCase()) || 
        (i.displayName && i.displayName.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesReason = reasonFilter === 'all' || i.reason === reasonFilter;
      return matchesSearch && matchesReason;
    });
    switch (sortBy) {
      case 'date-desc':
        return items.sort((a, b) => b.addedAt - a.addedAt);
      case 'date-asc':
        return items.sort((a, b) => a.addedAt - b.addedAt);
      case 'username':
        return items.sort((a, b) => a.username.localeCompare(b.username));
      default:
        return items;
    }
  }, [blockItems, sortBy, searchQuery, reasonFilter]);

  const fetchProfileInfo = async () => {
    if (!newUsername.trim()) return;
    setIsFetching(true);
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Provide a JSON object for the social media profile of "${newUsername}" on ${selectedPlatform}. 
        Include: "displayName" (string), "followersCount" (number, estimate if unknown), and "reason" (a short reason why they might be blocked, string).
        Format: {"displayName": "...", "followersCount": 1234, "reason": "..."}`,
        config: { responseMimeType: "application/json" }
      });
      
      const data = JSON.parse(response.text);
      if (data.displayName) setNewName(data.displayName);
      if (data.followersCount) setNewFollowersCount(data.followersCount.toString());
      if (data.reason && !newReason) setNewReason(data.reason);
    } catch (error) {
      console.error("Error fetching profile info:", error);
    } finally {
      setIsFetching(false);
    }
  };

  const addBlockItem = () => {
    if (!newUsername.trim()) return;
    const newItem: BlockItem = {
      id: Math.random().toString(36).substr(2, 9),
      username: newUsername.trim().replace('@', ''),
      displayName: newName.trim() || undefined,
      platform: selectedPlatform,
      reason: newReason.trim() || undefined,
      addedAt: Date.now(),
      followersCount: newFollowersCount ? parseInt(newFollowersCount) : undefined,
    };
    setBlockItems([newItem, ...blockItems]);
    triggerUndoNotification({ type: 'add', items: [newItem] });
    setNewUsername('');
    setNewName('');
    setNewReason('');
    setNewFollowersCount('');

    // Trigger shield pulse
    setIsPulsing(true);
    setTimeout(() => setIsPulsing(false), 2500);
  };

  const removeBlockItem = (id: string) => {
    const itemToRemove = blockItems.find(i => i.id === id);
    if (itemToRemove) {
      triggerUndoNotification({ type: 'remove', items: [itemToRemove] });
    }
    setBlockItems(blockItems.filter(item => item.id !== id));
    setSelectedItems(prev => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const removeSelectedItems = () => {
    const itemsToRemove = blockItems.filter(item => selectedItems.has(item.id));
    if (itemsToRemove.length > 0) {
      triggerUndoNotification({ type: 'bulk-remove', items: itemsToRemove });
    }
    setBlockItems(prev => prev.filter(item => !selectedItems.has(item.id)));
    setSelectedItems(new Set());
  };

  const toggleSelectItem = (id: string) => {
    setSelectedItems(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedItems.size === blockItems.length && blockItems.length > 0) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(blockItems.map(i => i.id)));
    }
  };

  const blockFollowersOf = (username: string) => {
    setSourceUsername(username);
    setNetworkMode('block');
    setActiveTab('network');
  };

  const unblockFollowersOfSelected = () => {
    const usernames = blockItems
      .filter(item => selectedItems.has(item.id))
      .map(item => `@${item.username}`)
      .join(', ');
    setSourceUsername(usernames);
    setNetworkMode('unblock');
    setActiveTab('network');
  };

  const blockFollowersOfSelected = () => {
    const usernames = blockItems
      .filter(item => selectedItems.has(item.id))
      .map(item => `@${item.username}`)
      .join(', ');
    setSourceUsername(usernames);
    setNetworkMode('block');
    setActiveTab('network');
  };

  const exportToTxt = () => {
    const content = blockItems.map(item => item.username).join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `metablock_list_${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const analyzeWithAI = async () => {
    if (blockItems.length === 0) return;
    setIsAnalyzing(true);
    try {
      const usernames = blockItems.map(i => `@${i.username} on ${i.platform}`).join(', ');
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Analyze this list of accounts for potential bot-like behavior or common spam patterns. Provide a brief summary of why these might be flagged: ${usernames}. Keep it professional and concise.`,
      });
      setAnalysisResult(response.text || "No specific patterns detected.");
    } catch (error) {
      console.error(error);
      setAnalysisResult("AI analysis failed. Please check your API key.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const generateScript = () => {
    const list = blockItems
      .filter(i => i.platform === selectedPlatform)
      .map(i => i.username);
    
    return `
/**
 * MetaBlock Automation Script for ${selectedPlatform.toUpperCase()}
 * Instructions: 
 * 1. Go to ${selectedPlatform === 'threads' ? 'threads.net' : selectedPlatform === 'instagram' ? 'instagram.com' : 'facebook.com'}
 * 2. Open Console (F12)
 * 3. Paste this script
 */

const accountsToBlock = ${JSON.stringify(list)};
console.log("MetaBlock: Starting automation for", accountsToBlock.length, "accounts...");

// This is a template. Real Meta DOM selectors change frequently.
// Use with caution.
async function blockSequence() {
  for (const user of accountsToBlock) {
    console.log("Attempting to block:", user);
    // Navigation and clicking logic would be implemented here
    await new Promise(r => setTimeout(r, 2000)); // Delay to avoid rate limits
  }
  alert("Blocking sequence complete!");
}

blockSequence();
    `.trim();
  };

  return (
    <div className={`min-h-screen transition-colors duration-300 font-sans selection:bg-[#141414] selection:text-[#E4E3E0] ${
      isDarkMode ? 'bg-[#1A1A1A] text-[#F5F5F5]' : 'bg-[#E4E3E0] text-[#141414]'
    }`}>
      {/* Header */}
      <header className={`border-b p-6 flex justify-between items-center sticky top-0 z-10 transition-colors duration-300 ${
        isDarkMode ? 'bg-[#1A1A1A] border-[#F5F5F5]/20' : 'bg-[#E4E3E0] border-[#141414]'
      }`}>
        <div className="flex items-center gap-3">
          <Tooltip text="MetaBlock Active" isDarkMode={isDarkMode}>
            <motion.div
              animate={isPulsing ? { 
                scale: [1, 1.2, 1],
                fill: [isDarkMode ? '#F5F5F5' : '#141414', '#EF4444', isDarkMode ? '#F5F5F5' : '#141414'],
                filter: ['drop-shadow(0 0 0px rgba(239, 68, 68, 0))', 'drop-shadow(0 0 10px rgba(239, 68, 68, 0.5))', 'drop-shadow(0 0 0px rgba(239, 68, 68, 0))']
              } : {}}
              transition={{ duration: 2.5 }}
            >
              <Shield className={`w-8 h-8 ${isDarkMode ? 'fill-[#F5F5F5]' : 'fill-[#141414]'}`} />
            </motion.div>
          </Tooltip>
          <div className="flex flex-col items-center">
            <h1 className="text-2xl font-bold tracking-tighter uppercase italic font-serif leading-none">MetaBlock</h1>
            <span className={`font-cursive text-[28px] mt-1 tracking-[0.12em] bg-clip-text text-transparent bg-gradient-to-r from-emerald-600 via-emerald-400 to-emerald-600 animate-shimmer drop-shadow-[0_0_4px_rgba(16,185,129,0.3)]`}>
              Luminous.Works
            </span>
          </div>
        </div>
        <nav className="flex items-center gap-8">
          {['dashboard', 'scripts', 'network', 'extension'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab as any)}
              className={`text-xs uppercase tracking-widest font-bold transition-all ${
                activeTab === tab 
                  ? `border-b-2 pb-1 ${isDarkMode ? 'border-[#F5F5F5]' : 'border-[#141414]'}` 
                  : 'opacity-40 hover:opacity-100'
              }`}
            >
              {tab}
            </button>
          ))}
          <Tooltip text="Settings" isDarkMode={isDarkMode}>
            <button
              className={`p-2 rounded-full transition-colors ${
                isDarkMode ? 'bg-white/10 hover:bg-white/20' : 'bg-black/5 hover:bg-black/10'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          </Tooltip>
          <Tooltip text={isDarkMode ? 'Switch to Light' : 'Switch to Dark'} isDarkMode={isDarkMode}>
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className={`p-2 rounded-full transition-colors ${
                isDarkMode ? 'bg-white/10 hover:bg-white/20' : 'bg-black/5 hover:bg-black/10'
              }`}
            >
              {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </Tooltip>
        </nav>
      </header>

      <main className="max-w-6xl mx-auto p-8">
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-8"
            >
              {/* Left Column: Input */}
              <div className="lg:col-span-1 space-y-6">
                <div className={`border p-6 shadow-[4px_4px_0px_0px_#141414] transition-colors ${
                  isDarkMode ? 'bg-[#262626] border-white/10 shadow-[#000]' : 'bg-white border-[#141414]'
                }`}>
                  <h2 className="text-sm font-bold uppercase tracking-widest mb-4 flex items-center gap-2">
                    <Tooltip text="Add new accounts" isDarkMode={isDarkMode}>
                      <Plus className="w-4 h-4" />
                    </Tooltip> 
                    Add Targets
                  </h2>
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] uppercase font-bold opacity-50 block mb-1">Platform</label>
                      <div className="flex gap-2">
                        {(['threads', 'instagram', 'facebook'] as const).map(p => (
                          <button
                            key={p}
                            onClick={() => setSelectedPlatform(p)}
                            style={{ 
                              backgroundColor: selectedPlatform === p ? platformColors[p] : 'transparent',
                              borderColor: isDarkMode ? 'rgba(245,245,245,0.2)' : '#141414',
                              color: selectedPlatform === p ? 'white' : (isDarkMode ? '#F5F5F5' : '#141414')
                            }}
                            className={`flex-1 py-2 text-[10px] uppercase font-bold border transition-all ${
                              selectedPlatform !== p ? (isDarkMode ? 'hover:bg-white/5' : 'hover:bg-[#141414]/5') : ''
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold opacity-50 block mb-1">Name (Optional)</label>
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && addBlockItem()}
                        placeholder="e.g. John Doe"
                        className={`w-full bg-transparent border p-3 focus:outline-none focus:ring-1 transition-all ${
                          isDarkMode ? 'border-white/20 focus:ring-white' : 'border-[#141414] focus:ring-[#141414]'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold opacity-50 block mb-1">Username</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newUsername}
                          onChange={(e) => setNewUsername(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && addBlockItem()}
                          placeholder="@username"
                          className={`flex-1 bg-transparent border p-3 focus:outline-none focus:ring-1 transition-all ${
                            isDarkMode ? 'border-white/20 focus:ring-white' : 'border-[#141414] focus:ring-[#141414]'
                          }`}
                        />
                        <button
                          onClick={fetchProfileInfo}
                          disabled={isFetching || !newUsername.trim()}
                          className={`px-4 text-[10px] font-bold uppercase border transition-all ${
                            isDarkMode 
                              ? 'bg-white/10 border-white/20 hover:bg-white/20 disabled:opacity-30' 
                              : 'bg-black/5 border-[#141414] hover:bg-black/10 disabled:opacity-30'
                          }`}
                        >
                          {isFetching ? '...' : 'Fetch'}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold opacity-50 block mb-1">Follower Count (Optional)</label>
                      <input
                        type="number"
                        value={newFollowersCount}
                        onChange={(e) => setNewFollowersCount(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && addBlockItem()}
                        placeholder="e.g. 1500"
                        className={`w-full bg-transparent border p-3 focus:outline-none focus:ring-1 transition-all ${
                          isDarkMode ? 'border-white/20 focus:ring-white' : 'border-[#141414] focus:ring-[#141414]'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold opacity-50 block mb-1">Reason (Optional)</label>
                      <input
                        type="text"
                        value={newReason}
                        onChange={(e) => setNewReason(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && addBlockItem()}
                        placeholder="e.g. Spam bot"
                        className={`w-full bg-transparent border p-3 focus:outline-none focus:ring-1 transition-all ${
                          isDarkMode ? 'border-white/20 focus:ring-white' : 'border-[#141414] focus:ring-[#141414]'
                        }`}
                      />
                    </div>
                    <button
                      onClick={addBlockItem}
                      className={`w-full py-3 font-bold uppercase tracking-widest transition-colors ${
                        isDarkMode ? 'bg-[#F5F5F5] text-[#141414] hover:bg-[#E4E3E0]' : 'bg-[#141414] text-white hover:bg-[#333]'
                      }`}
                    >
                      Add to List
                    </button>
                  </div>
                </div>

                <div className={`p-6 shadow-[4px_4px_0px_0px_#141414] transition-colors ${
                  isDarkMode ? 'bg-[#000] text-white shadow-[#000]' : 'bg-[#141414] text-white shadow-[4px_4px_0px_0px_#E4E3E0]'
                }`}>
                  <h2 className="text-sm font-bold uppercase tracking-widest mb-4 flex items-center gap-2">
                    <Tooltip text="AI Bot Detection" isDarkMode={isDarkMode}>
                      <Search className="w-4 h-4" />
                    </Tooltip>
                    AI Analysis
                  </h2>
                  <p className="text-xs opacity-70 mb-4">
                    Use Gemini to analyze your current block list for common bot patterns.
                  </p>
                  <button
                    onClick={analyzeWithAI}
                    disabled={isAnalyzing || blockItems.length === 0}
                    className={`w-full border py-3 font-bold uppercase tracking-widest transition-all disabled:opacity-30 ${
                      isDarkMode ? 'border-white/30 hover:bg-white hover:text-[#141414]' : 'border-white/30 hover:bg-white hover:text-[#141414]'
                    }`}
                  >
                    {isAnalyzing ? 'Analyzing...' : 'Run Analysis'}
                  </button>
                  {analysisResult && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="mt-4 p-3 bg-white/10 text-[11px] font-mono leading-relaxed border-l-2 border-white"
                    >
                      {analysisResult}
                    </motion.div>
                  )}
                </div>
              </div>

              {/* Right Column: List */}
              <div className="lg:col-span-2">
                <div className={`border shadow-[4px_4px_0px_0px_#141414] transition-colors ${
                  isDarkMode ? 'bg-[#262626] border-white/10 shadow-[#000]' : 'bg-white border-[#141414]'
                }`}>
                  <div className={`p-4 border-b flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${
                    isDarkMode ? 'border-white/10' : 'border-[#141414]'
                  }`}>
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="flex items-center gap-2">
                        <input 
                          type="checkbox"
                          checked={selectedItems.size === blockItems.length && blockItems.length > 0}
                          onChange={toggleSelectAll}
                          className={`w-4 h-4 rounded-none border transition-all cursor-pointer ${
                            isDarkMode ? 'bg-transparent border-white/30' : 'bg-transparent border-black/30'
                          }`}
                        />
                        <h2 className="text-sm font-bold uppercase tracking-widest">Queue ({blockItems.length})</h2>
                      </div>
                      <div className={`flex items-center gap-2 border-l pl-4 ${isDarkMode ? 'border-white/10' : 'border-[#141414]'}`}>
                        <ArrowUpDown className="w-3 h-3 opacity-50" />
                        <select 
                          value={sortBy}
                          onChange={(e) => setSortBy(e.target.value as any)}
                          className="bg-transparent text-[10px] font-bold uppercase outline-none cursor-pointer"
                        >
                          <option value="date-desc" className={isDarkMode ? 'bg-[#262626]' : 'bg-white'}>Newest</option>
                          <option value="date-asc" className={isDarkMode ? 'bg-[#262626]' : 'bg-white'}>Oldest</option>
                          <option value="username" className={isDarkMode ? 'bg-[#262626]' : 'bg-white'}>User</option>
                        </select>
                      </div>
                      <div className={`flex items-center gap-2 border-l pl-4 ${isDarkMode ? 'border-white/10' : 'border-[#141414]'}`}>
                        <Shield className="w-3 h-3 opacity-50" />
                        <select 
                          value={reasonFilter}
                          onChange={(e) => setReasonFilter(e.target.value)}
                          className="bg-transparent text-[10px] font-bold uppercase outline-none cursor-pointer max-w-[80px]"
                        >
                          <option value="all" className={isDarkMode ? 'bg-[#262626]' : 'bg-white'}>All</option>
                          {uniqueReasons.map(reason => (
                            <option key={reason} value={reason} className={isDarkMode ? 'bg-[#262626]' : 'bg-white'}>
                              {reason}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className={`flex items-center gap-2 border-l pl-4 ${isDarkMode ? 'border-white/10' : 'border-[#141414]'}`}>
                        <Search className="w-3 h-3 opacity-50" />
                        <div className="relative flex items-center">
                          <input 
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="SEARCH..."
                            className="bg-transparent text-[10px] font-bold uppercase outline-none w-20 focus:w-32 transition-all pr-4"
                          />
                          {searchQuery && (
                            <button 
                              onClick={() => setSearchQuery('')}
                              className="absolute right-0 hover:opacity-100 opacity-50 transition-opacity"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      {selectedItems.size > 0 && (
                        <div className="flex items-center gap-3 pr-4 border-r border-current/10">
                          <button 
                            onClick={removeSelectedItems}
                            className="text-[10px] uppercase font-bold text-red-500 hover:underline"
                          >
                            Remove ({selectedItems.size})
                          </button>
                          <button 
                            onClick={blockFollowersOfSelected}
                            className="text-[10px] uppercase font-bold text-emerald-500 hover:underline"
                          >
                            Block Followers
                          </button>
                        </div>
                      )}
                      <button 
                        onClick={exportToTxt}
                        className="text-[10px] uppercase font-bold text-emerald-500 hover:underline flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        Export
                      </button>
                      <button 
                        onClick={() => setBlockItems([])}
                        className="text-[10px] uppercase font-bold text-red-500 hover:underline"
                      >
                        Clear Queue
                      </button>
                    </div>
                  </div>
                  <div className="max-h-[600px] overflow-y-auto overflow-x-hidden">
                    <AnimatePresence initial={false}>
                      {sortedItems.length === 0 ? (
                        <motion.div 
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="p-20 text-center opacity-30 italic font-serif"
                        >
                          Queue is empty. Add accounts to begin.
                        </motion.div>
                      ) : (
                        sortedItems.map((item) => {
                          const isRecentlyAdded = Date.now() - item.addedAt < 3000;
                          return (
                            <motion.div 
                              layout
                              key={item.id}
                              initial={{ opacity: 0, x: -20, height: 0 }}
                              animate={{ opacity: 1, x: 0, height: 'auto' }}
                              exit={{ opacity: 0, x: 20, height: 0 }}
                              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                              className={`group flex items-center justify-between p-4 border-b transition-all relative overflow-hidden ${
                                isDarkMode 
                                  ? 'border-[#F5F5F5]/10 hover:bg-[#F5F5F5] hover:text-[#141414]' 
                                  : 'border-[#141414] hover:bg-[#141414] hover:text-white'
                              } ${selectedItems.has(item.id) ? (isDarkMode ? 'bg-white/5' : 'bg-black/5') : ''} ${
                                isRecentlyAdded ? (isDarkMode ? 'bg-emerald-500/10' : 'bg-emerald-50') : ''
                              }`}
                            >
                              {isRecentlyAdded && (
                                <motion.div 
                                  initial={{ scaleX: 0 }}
                                  animate={{ scaleX: 1 }}
                                  transition={{ duration: 3 }}
                                  className="absolute bottom-0 left-0 h-0.5 bg-emerald-500 origin-left w-full"
                                />
                              )}
                              <div className="flex items-center gap-4">
                                <input 
                                  type="checkbox"
                                  checked={selectedItems.has(item.id)}
                                  onChange={() => toggleSelectItem(item.id)}
                                  className={`w-4 h-4 rounded-none border transition-all cursor-pointer ${
                                    isDarkMode ? 'bg-transparent border-white/30' : 'bg-transparent border-black/30'
                                  }`}
                                />
                                <div className={`w-8 h-8 flex items-center justify-center font-mono text-xs transition-colors ${
                                  isDarkMode 
                                    ? 'bg-[#F5F5F5] text-[#141414] group-hover:bg-[#141414] group-hover:text-white' 
                                    : 'bg-[#141414] text-white group-hover:bg-white group-hover:text-[#141414]'
                                }`}>
                                  {item.platform[0].toUpperCase()}
                                </div>
                                <div>
                                  <div className="font-bold tracking-tight flex items-center gap-2">
                                    {item.displayName ? (
                                      <>
                                        <span>{item.displayName}</span>
                                        <span className="opacity-40 text-[10px] font-normal">(@{item.username})</span>
                                      </>
                                    ) : (
                                      <span>@{item.username}</span>
                                    )}
                                    {item.followersCount !== undefined && (
                                      <span className={`text-[10px] px-1.5 py-0.5 font-bold uppercase tracking-tighter border ${
                                        isDarkMode ? 'border-white/20 text-white/60' : 'border-[#141414]/20 text-[#141414]/60'
                                      }`}>
                                        {item.followersCount.toLocaleString()} followers
                                      </span>
                                    )}
                                    {isRecentlyAdded && (
                                      <motion.span 
                                        initial={{ scale: 0 }}
                                        animate={{ scale: 1 }}
                                        className="text-[8px] px-1.5 py-0.5 bg-emerald-500 text-white font-bold uppercase tracking-tighter"
                                      >
                                        New
                                      </motion.span>
                                    )}
                                  </div>
                                  <div className="text-[10px] uppercase opacity-50">
                                    {item.platform} • Added {new Date(item.addedAt).toLocaleTimeString()}
                                    {item.reason && <span className={`${isDarkMode ? 'text-red-400' : 'text-red-500'} ml-2 italic`}>[{item.reason}]</span>}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => blockFollowersOf(item.username)}
                                  className={`flex items-center gap-2 px-3 py-1 text-[10px] font-bold uppercase border transition-all opacity-0 group-hover:opacity-100 ${
                                    isDarkMode 
                                      ? 'bg-white text-[#141414] border-white hover:bg-emerald-500 hover:border-emerald-500 hover:text-white' 
                                      : 'bg-[#141414] text-white border-[#141414] hover:bg-emerald-500 hover:border-emerald-500'
                                  }`}
                                >
                                  <Users className="w-3 h-3" />
                                  Block Followers
                                </button>
                                <Tooltip text="Remove Target" isDarkMode={isDarkMode}>
                                  <button
                                    onClick={() => removeBlockItem(item.id)}
                                    className="opacity-0 group-hover:opacity-100 p-2 hover:bg-red-500 hover:text-white rounded transition-all"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </Tooltip>
                              </div>
                            </motion.div>
                          );
                        })
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'scripts' && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="max-w-3xl mx-auto space-y-8"
            >
              <div className={`border p-8 shadow-[8px_8px_0px_0px_#141414] transition-colors ${
                isDarkMode ? 'bg-[#262626] border-white/10 shadow-[#000]' : 'bg-white border-[#141414]'
              }`}>
                <div className="flex items-center gap-3 mb-6">
                  <Tooltip text="Console Script" isDarkMode={isDarkMode}>
                    <Code className="w-6 h-6" />
                  </Tooltip>
                  <h2 className="text-xl font-bold uppercase tracking-tighter">Automation Script</h2>
                </div>
                <p className="text-sm mb-6 leading-relaxed">
                  If you don't want to install the extension, you can copy this script and run it directly in your browser's console on the target site.
                </p>
                
                <div className="flex gap-2 mb-4">
                  {(['threads', 'instagram', 'facebook'] as const).map(p => (
                    <button
                      key={p}
                      onClick={() => setSelectedPlatform(p)}
                      style={{ 
                        backgroundColor: selectedPlatform === p ? platformColors[p] : 'transparent',
                        borderColor: isDarkMode ? 'rgba(245,245,245,0.2)' : '#141414',
                        color: selectedPlatform === p ? 'white' : (isDarkMode ? '#F5F5F5' : '#141414')
                      }}
                      className={`px-4 py-2 text-[10px] uppercase font-bold border transition-all ${
                        selectedPlatform !== p ? (isDarkMode ? 'hover:bg-white/5' : 'hover:bg-[#141414]/5') : ''
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <pre className={`p-6 rounded-sm font-mono text-xs overflow-x-auto max-h-[400px] ${
                    isDarkMode ? 'bg-[#000] text-emerald-500' : 'bg-[#141414] text-white'
                  }`}>
                    {generateScript()}
                  </pre>
                  <button
                    onClick={() => navigator.clipboard.writeText(generateScript())}
                    className={`absolute top-4 right-4 px-3 py-1 text-[10px] font-bold uppercase border transition-all ${
                      isDarkMode 
                        ? 'bg-[#262626] text-white border-white/20 hover:bg-white hover:text-[#141414]' 
                        : 'bg-white text-[#141414] border-[#141414] hover:bg-[#E4E3E0]'
                    }`}
                  >
                    Copy
                  </button>
                </div>

                <div className={`mt-8 p-4 border-l-4 flex gap-4 ${
                  isDarkMode ? 'bg-yellow-900/20 border-yellow-600 text-yellow-200' : 'bg-yellow-50 border-yellow-400 text-yellow-800'
                }`}>
                  <Tooltip text="Safety Warning" isDarkMode={isDarkMode}>
                    <AlertTriangle className="w-6 h-6 text-yellow-600 shrink-0" />
                  </Tooltip>
                  <div className="text-xs">
                    <p className="font-bold uppercase mb-1">Warning</p>
                    Automation can lead to account restrictions if used excessively. Meta's algorithms detect rapid repetitive actions. Use reasonable delays between blocks.
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'network' && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="max-w-3xl mx-auto space-y-8"
            >
              <div className={`border p-8 shadow-[8px_8px_0px_0px_#141414] transition-colors ${
                isDarkMode ? 'bg-[#262626] border-white/10 shadow-[#000]' : 'bg-white border-[#141414]'
              }`}>
                <div className="flex items-center gap-3 mb-6">
                  <Tooltip text={networkMode === 'block' ? "Network Blocking" : "Network Unblocking"} isDarkMode={isDarkMode}>
                    <Users className={`w-6 h-6 ${networkMode === 'unblock' ? 'text-emerald-500' : ''}`} />
                  </Tooltip>
                  <h2 className="text-xl font-bold uppercase tracking-tighter">
                    Interaction Network {networkMode === 'block' ? 'Block' : 'Unblock'}
                  </h2>
                </div>
                
                <p className="text-sm mb-6 leading-relaxed">
                  {networkMode === 'block' 
                    ? "Target an account to block its entire follower network or everyone who liked a specific post. This is effective for neutralizing coordinated harassment, bot swarms, or toxic interaction bubbles."
                    : "Target an account to unblock its entire follower network. This is useful for reversing mass blocks or restoring access to a previously isolated community."}
                </p>

                <div className="space-y-4 mb-8">
                  <div>
                    <label className="text-[10px] uppercase font-bold opacity-50 block mb-1">Source Account / Post Context</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={sourceUsername}
                        onChange={(e) => setSourceUsername(e.target.value)}
                        placeholder="@source_username or context"
                        className={`flex-1 bg-transparent border p-3 focus:outline-none focus:ring-1 transition-all ${
                          isDarkMode ? 'border-white/20 focus:ring-white' : 'border-[#141414] focus:ring-[#141414]'
                        }`}
                      />
                    </div>
                  </div>
                </div>

                <div className={`p-6 border-l-4 mb-8 ${
                  isDarkMode ? 'bg-emerald-900/20 border-emerald-500 text-emerald-500' : 'bg-emerald-50 border-emerald-500 text-emerald-800'
                }`}>
                  <h3 className="text-xs font-bold uppercase mb-2">How it works:</h3>
                  <ol className="text-xs list-decimal list-inside space-y-2 opacity-80">
                    <li>Go to the <span className="font-bold">Followers</span> or <span className="font-bold">Likes</span> page on the target platform.</li>
                    <li>Open the browser console (F12).</li>
                    <li>Paste the extraction script below.</li>
                    <li>The script will scroll and collect usernames. When finished, run <code className="font-bold">window.exportMetaBlock()</code>.</li>
                    <li>Paste the resulting JSON into the Bulk Import field below.</li>
                  </ol>
                </div>

                <div className="relative">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-[10px] uppercase font-bold opacity-50">Extraction Script</span>
                  </div>
                  <pre className={`p-6 rounded-sm font-mono text-xs overflow-x-auto max-h-[300px] ${
                    isDarkMode ? 'bg-[#000] text-emerald-500' : 'bg-[#141414] text-white'
                  }`}>
{`/**
 * MetaBlock Follower ${networkMode === 'block' ? 'Extractor' : 'Unblocker'}
 * Target: ${sourceUsername || 'username'}
 */
(async () => {
  console.log("MetaBlock: Scanning followers for ${networkMode}...");
  const followers = new Set();
  
  // Scrape logic for ${selectedPlatform}
  const scrape = () => {
    const links = document.querySelectorAll('a[role="link"], a[href*="/"]');
    links.forEach(l => {
      const text = l.innerText.trim();
      if (text.startsWith('@')) followers.add(text.slice(1));
      else if (l.href.includes('threads.net/@')) {
        const parts = l.href.split('@');
        if (parts[1]) followers.add(parts[1].split('/')[0]);
      }
    });
    console.log("Detected:", followers.size, "unique accounts");
  };

  // Auto-scroll to load more
  const interval = setInterval(scrape, 2000);
  console.log("Scrolling... Press Ctrl+C to stop and save.");

  // In a real extension, this would send data to storage
  // For the script version, we'll export a JSON
  window.exportMetaBlock = () => {
    clearInterval(interval);
    console.log("Final List:", Array.from(followers));
    const data = JSON.stringify(Array.from(followers).map(u => ({
      username: u,
      platform: "${selectedPlatform}",
      reason: "${networkMode === 'block' ? 'Follower' : 'Unblock target'} of ${sourceUsername}",
      addedAt: Date.now()
    })));
    console.log("Copy this to your MetaBlock storage or import manually.");
    return data;
  };
})();`}
                  </pre>
                  <button
                    onClick={() => navigator.clipboard.writeText(`/**
 * MetaBlock Follower Extractor
 * Target: @${sourceUsername || 'username'}
 */
(async () => {
  console.log("MetaBlock: Scanning followers...");
  const followers = new Set();
  
  const scrape = () => {
    const links = document.querySelectorAll('a[role="link"], a[href*="/"]');
    links.forEach(l => {
      const text = l.innerText.trim();
      if (text.startsWith('@')) followers.add(text.slice(1));
      else if (l.href.includes('threads.net/@')) {
        const parts = l.href.split('@');
        if (parts[1]) followers.add(parts[1].split('/')[0]);
      }
    });
    console.log("Detected:", followers.size, "unique accounts");
  };

  const interval = setInterval(scrape, 2000);
  console.log("Scrolling... Run window.exportMetaBlock() when done.");

  window.exportMetaBlock = () => {
    clearInterval(interval);
    const data = JSON.stringify(Array.from(followers).map(u => ({
      id: Math.random().toString(36).substr(2, 9),
      username: u,
      platform: "${selectedPlatform}",
      reason: "Follower of @${sourceUsername}",
      addedAt: Date.now()
    })));
    console.log("COPY THE LINE BELOW:");
    console.log(data);
    return data;
  };
})();`)}
                    className={`absolute top-12 right-4 px-3 py-1 text-[10px] font-bold uppercase border transition-all ${
                      isDarkMode 
                        ? 'bg-[#262626] text-white border-white/20 hover:bg-white hover:text-[#141414]' 
                        : 'bg-white text-[#141414] border-[#141414] hover:bg-[#E4E3E0]'
                    }`}
                  >
                    Copy Script
                  </button>
                </div>

                <div className="mt-12">
                  <h3 className="text-sm font-bold uppercase mb-4">Bulk Import</h3>
                  <p className="text-xs opacity-70 mb-4">Paste the JSON output from the script above to add all followers to your queue.</p>
                  <textarea
                    placeholder='Paste JSON here... [{"username": "user1", ...}]'
                    className={`w-full h-32 bg-transparent border p-4 font-mono text-xs focus:outline-none focus:ring-1 transition-all ${
                      isDarkMode ? 'border-white/20 focus:ring-white' : 'border-[#141414] focus:ring-[#141414]'
                    }`}
                    onChange={(e) => {
                      try {
                        const data = JSON.parse(e.target.value);
                        if (Array.isArray(data)) {
                          const itemsWithFollowers = data.map(item => ({
                            ...item,
                            followersCount: item.followersCount !== undefined ? item.followersCount : undefined
                          }));
                          setBlockItems(prev => [...itemsWithFollowers, ...prev]);
                          triggerUndoNotification({ type: 'bulk-add', items: itemsWithFollowers });
                          e.target.value = '';
                          setActiveTab('dashboard');
                          setIsPulsing(true);
                          setTimeout(() => setIsPulsing(false), 2500);
                        }
                      } catch (err) {
                        // Silent fail for partial input
                      }
                    }}
                  />
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'extension' && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="max-w-3xl mx-auto"
            >
              <div className={`border p-8 shadow-[8px_8px_0px_0px_#141414] transition-colors ${
                isDarkMode ? 'bg-[#262626] border-white/10 shadow-[#000]' : 'bg-white border-[#141414]'
              }`}>
                <div className="flex items-center gap-3 mb-6">
                  <Tooltip text="Extension Setup" isDarkMode={isDarkMode}>
                    <Download className="w-6 h-6" />
                  </Tooltip>
                  <h2 className="text-xl font-bold uppercase tracking-tighter">Browser Extension</h2>
                </div>
                
                <div className="space-y-6">
                  <section>
                    <h3 className="text-sm font-bold uppercase mb-2">1. Export Source</h3>
                    <p className="text-xs opacity-70 mb-4">
                      Download the project as a ZIP using the settings menu (top right) to get the extension files.
                    </p>
                    <div className="grid grid-cols-2 gap-4">
                      <div className={`p-4 border transition-colors ${
                        isDarkMode ? 'bg-[#000] border-white/10' : 'bg-[#f9f9f9] border-[#141414]'
                      }`}>
                        <div className="text-[10px] font-bold uppercase opacity-50 mb-1">Manifest</div>
                        <div className="text-xs font-mono">/public/extension/manifest.json</div>
                      </div>
                      <div className={`p-4 border transition-colors ${
                        isDarkMode ? 'bg-[#000] border-white/10' : 'bg-[#f9f9f9] border-[#141414]'
                      }`}>
                        <div className="text-[10px] font-bold uppercase opacity-50 mb-1">Content Script</div>
                        <div className="text-xs font-mono">/public/extension/content.js</div>
                      </div>
                    </div>
                  </section>

                  <section>
                    <h3 className="text-sm font-bold uppercase mb-2">2. Installation</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-3">
                        <h4 className="text-[10px] font-bold uppercase opacity-50">Chrome / Edge</h4>
                        <ol className="text-xs space-y-2 list-decimal list-inside opacity-80">
                          <li>Unzip the downloaded project.</li>
                          <li>Go to <code className={`px-1 ${isDarkMode ? 'bg-white/10' : 'bg-[#141414] text-white'}`}>chrome://extensions</code>.</li>
                          <li>Enable <strong>Developer Mode</strong>.</li>
                          <li>Click <strong>Load unpacked</strong> and select <code className="font-bold">/public/extension</code>.</li>
                        </ol>
                      </div>
                      <div className="space-y-3">
                        <h4 className="text-[10px] font-bold uppercase opacity-50">Safari</h4>
                        <ol className="text-xs space-y-2 list-decimal list-inside opacity-80">
                          <li>Open <strong>Safari Settings</strong> {'>'} <strong>Advanced</strong>.</li>
                          <li>Enable <strong>"Show Develop menu in menu bar"</strong>.</li>
                          <li>In the <strong>Develop</strong> menu, click <strong>"Allow Unsigned Extensions"</strong>.</li>
                          <li>Use <code className="font-bold">xcrun safari-web-extension-converter</code> to build for Safari.</li>
                        </ol>
                      </div>
                    </div>
                  </section>

                  <section className={`p-6 transition-colors ${
                    isDarkMode ? 'bg-[#000] text-white border border-white/10' : 'bg-[#141414] text-white'
                  }`}>
                    <h3 className="text-sm font-bold uppercase mb-4 flex items-center gap-2">
                      <Tooltip text="Verified Features" isDarkMode={isDarkMode}>
                        <CheckCircle2 className="w-4 h-4" />
                      </Tooltip>
                      Features Included
                    </h3>
                    <ul className="text-[10px] uppercase tracking-widest space-y-2 font-bold">
                      <li className="flex items-center gap-2">• Multi-platform support</li>
                      <li className="flex items-center gap-2">• Background sync</li>
                      <li className="flex items-center gap-2">• Rate-limit protection</li>
                      <li className="flex items-center gap-2">• Stealth mode</li>
                    </ul>
                  </section>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Undo Notification */}
      <AnimatePresence>
        {showUndo && lastAction && (
          <motion.div
            initial={{ opacity: 0, y: 50, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 50, x: '-50%' }}
            className="fixed bottom-8 left-1/2 z-[100]"
          >
            <div className={`flex items-center gap-4 px-6 py-3 border shadow-[4px_4px_0px_0px_#141414] transition-all ${
              isDarkMode ? 'bg-[#262626] border-white/20 text-white shadow-[#000]' : 'bg-white border-[#141414] text-[#141414]'
            }`}>
              <div className="text-xs font-bold uppercase tracking-widest">
                {lastAction.type.includes('add') ? 'Added' : 'Removed'} {lastAction.items.length} {lastAction.items.length === 1 ? 'target' : 'targets'}
              </div>
              <button
                onClick={undoLastAction}
                className={`flex items-center gap-2 px-3 py-1 text-[10px] font-bold uppercase border transition-all ${
                  isDarkMode 
                    ? 'bg-white text-[#141414] border-white hover:bg-[#E4E3E0]' 
                    : 'bg-[#141414] text-white border-[#141414] hover:bg-white hover:text-[#141414]'
                }`}
              >
                <Undo2 className="w-3 h-3" />
                Undo
              </button>
              <button 
                onClick={() => setShowUndo(false)}
                className="opacity-40 hover:opacity-100 transition-opacity"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <footer className={`mt-20 border-t p-12 text-center transition-colors ${
        isDarkMode ? 'border-white/10' : 'border-[#141414]'
      }`}>
        <div className="text-[10px] uppercase tracking-[0.3em] font-bold opacity-30">
          MetaBlock v1.0.0 • Open Source Utility
        </div>
      </footer>
    </div>
  );
}
