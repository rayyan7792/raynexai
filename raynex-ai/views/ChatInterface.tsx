
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LANGUAGES, STORAGE_KEYS, APP_THEMES } from '../constants';
import { authService } from '../services/authService';
import { createChatSession, generateMessageStream, generateImage, prepareHistory } from '../services/geminiService';
import { Message, MessageRole, MessageType, StoredChat, ChatSettings, AppTheme } from '../types';
import { Chat, GenerateContentResponse } from '@google/genai';
import { Spinner, Input, Button } from '../components/UI';

// Utility to convert file to base64
const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
       const result = reader.result as string;
       const base64 = result.split(',')[1];
       resolve(base64);
    };
    reader.onerror = error => reject(error);
  });
};

// --- Components ---

const TypingIndicator: React.FC<{ mode: 'thinking' | 'typing' }> = ({ mode }) => (
  <div className="flex items-center gap-2 px-3 py-3 bg-[var(--card-bg)] rounded-2xl w-fit animate-slide-up border border-[var(--border-color)]">
    <div className="flex gap-1">
       {mode === 'thinking' ? (
         <>
            <div className="w-1.5 h-1.5 bg-purple-500 rounded-full animate-pulse"></div>
            <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-pulse delay-75"></div>
            <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse delay-150"></div>
            <span className="text-[10px] text-slate-400 ml-1 font-medium animate-pulse">Thinking...</span>
         </>
       ) : (
         <>
            <div className="w-1.5 h-1.5 bg-[var(--accent-color)] rounded-full animate-bounce"></div>
            <div className="w-1.5 h-1.5 bg-[var(--accent-color)] rounded-full animate-bounce delay-100"></div>
            <div className="w-1.5 h-1.5 bg-[var(--accent-color)] rounded-full animate-bounce delay-200"></div>
         </>
       )}
    </div>
  </div>
);

const CodeBlock: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-4 md:mx-0 mx-1 rounded-lg overflow-hidden border border-[var(--border-color)] shadow-lg bg-[var(--card-bg)] group animate-fade-in relative transition-all duration-300">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--border-color)] bg-black/20">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-[var(--accent-color)] lowercase opacity-90 font-bold tracking-wide">{language || 'code'}</span>
        </div>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 px-2 py-1 rounded hover:bg-white/10 text-[10px] text-slate-400 hover:text-white transition-colors uppercase tracking-wider font-semibold"
        >
           {copied ? <span className="text-[var(--accent-color)]">Copied</span> : <span>Copy</span>}
        </button>
      </div>
      {/* Code Body */}
      <div className="p-4 overflow-x-auto custom-scrollbar bg-black/40">
        <pre className="font-mono text-[13px] md:text-[14px] text-gray-200 leading-relaxed min-w-full">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
};

// --- Settings & Modals ---
const SettingsModal: React.FC<{ isOpen: boolean; onClose: () => void; onClearHistory: () => void }> = ({ isOpen, onClose, onClearHistory }) => {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState<'account' | 'security' | 'data'>('account');
  const [newName, setNewName] = useState(user?.username || '');
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleUpdateProfile = async (e: React.FormEvent) => { e.preventDefault(); setIsLoading(true); try { await authService.updateProfile(user!.username, newName); addToast("Updated. Re-login.", "success"); } catch (err: any) { addToast(err.message, "error"); } finally { setIsLoading(false); } };
  const handleChangePassword = async (e: React.FormEvent) => { e.preventDefault(); setIsLoading(true); try { await authService.changePassword(user!.username, oldPass, newPass); addToast("Password changed.", "success"); setOldPass(''); setNewPass(''); } catch (err: any) { addToast(err.message, "error"); } finally { setIsLoading(false); } };
  const handleDownloadBackup = () => { authService.exportAccountData(); addToast("Backup downloaded", "success"); };
  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files && e.target.files[0]) { authService.importAccountData(e.target.files[0]).then(() => { addToast("Restored! Refreshing...", "success"); setTimeout(() => window.location.reload(), 1500); }).catch(err => addToast("Invalid file", "error")); } };

  return (
    <div className="fixed inset-0 z-[150] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-[#141414] border border-white/10 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col md:flex-row h-[500px]">
        <div className="w-full md:w-48 bg-black/40 border-r border-white/5 p-4 flex flex-col gap-1">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-4 px-2">Settings</div>
          <button onClick={() => setActiveTab('account')} className={`px-3 py-2 rounded-lg text-sm text-left transition-colors ${activeTab === 'account' ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'}`}>Account</button>
          <button onClick={() => setActiveTab('security')} className={`px-3 py-2 rounded-lg text-sm text-left transition-colors ${activeTab === 'security' ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'}`}>Security</button>
          <button onClick={() => setActiveTab('data')} className={`px-3 py-2 rounded-lg text-sm text-left transition-colors ${activeTab === 'data' ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'}`}>Your Data & History</button>
        </div>
        <div className="flex-1 p-6 relative overflow-y-auto">
            <button onClick={onClose} className="absolute top-4 right-4 text-slate-500 hover:text-white"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg></button>
            {activeTab === 'account' && ( <div className="space-y-6"><h3 className="text-lg font-bold text-white">General</h3><form onSubmit={handleUpdateProfile} className="space-y-4"><div><label className="block text-xs text-slate-400 mb-1">Display Name</label><input value={newName} onChange={e => setNewName(e.target.value)} className="w-full bg-black border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:border-white/30 outline-none" maxLength={12} /></div><Button type="submit" variant="secondary" className="w-full text-sm" isLoading={isLoading}>Update Profile</Button></form></div> )}
            {activeTab === 'security' && ( <div className="space-y-6"><h3 className="text-lg font-bold text-white">Security</h3><form onSubmit={handleChangePassword} className="space-y-4"><div><label className="block text-xs text-slate-400 mb-1">Old Password</label><input type="password" value={oldPass} onChange={e => setOldPass(e.target.value)} className="w-full bg-black border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:border-white/30 outline-none" required /></div><div><label className="block text-xs text-slate-400 mb-1">New Password</label><input type="password" value={newPass} onChange={e => setNewPass(e.target.value)} className="w-full bg-black border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:border-white/30 outline-none" required minLength={12} maxLength={25} /></div><Button type="submit" variant="secondary" className="w-full text-sm" isLoading={isLoading}>Change Password</Button></form></div> )}
            {activeTab === 'data' && ( <div className="space-y-6"><div className="space-y-2"><h3 className="text-lg font-bold text-white">Backup & Restore</h3><div className="flex gap-2"><button onClick={handleDownloadBackup} className="flex-1 py-2 px-3 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-bold transition-colors">Download Backup</button><label className="flex-1 py-2 px-3 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold transition-colors text-center cursor-pointer">Restore Backup<input type="file" accept=".raynex" className="hidden" onChange={handleRestoreBackup} /></label></div></div><div className="pt-4 border-t border-white/10 space-y-2"><h3 className="text-lg font-bold text-red-400">Your Data & History</h3><button onClick={onClearHistory} disabled={isLoading} className="w-full py-2 px-4 bg-red-900/20 border border-red-900/50 text-red-500 rounded-lg text-sm font-bold hover:bg-red-900/40 transition-colors">{isLoading ? <Spinner /> : "Clear Chat History"}</button></div></div> )}
        </div>
      </div>
    </div>
  );
};

const ShareExportModal: React.FC<{ isOpen: boolean; onClose: () => void; chat: StoredChat | null }> = ({ isOpen, onClose, chat }) => {
    const { addToast } = useToast();
    if (!isOpen || !chat) return null;
    const createContentHTML = () => { const msgs = chat.messages.filter(m => m.type === MessageType.TEXT); return `<html><body><h1>${chat.title}</h1>${msgs.map(m => `<div><b>${m.role}</b>: ${m.content}</div>`).join('')}</body></html>`; };
    const generatePDF = () => { const w = window.open(); if(w) { w.document.write(createContentHTML()); w.print(); w.close(); } };
    const generateTXT = () => { const blob = new Blob([chat.messages.map(m => `[${m.role}]\n${m.content}`).join('\n\n')], {type:'text/plain'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='chat.txt'; a.click(); URL.revokeObjectURL(url); };
    const copyLink = () => { 
      try { 
        const link = `${window.location.origin}?share=${btoa(encodeURIComponent(JSON.stringify(chat.messages)))}`; 
        navigator.clipboard.writeText(link); 
        addToast("Link copied! Anyone can open it to continue chat.", "success"); 
      } catch(e) { 
        addToast("Error generating link", "error"); 
      } 
    };

    return (
        <div className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
            <div className="bg-[#141414] border border-white/10 w-full max-w-sm rounded-2xl p-6 relative shadow-2xl">
                <button onClick={onClose} className="absolute top-3 right-3 text-slate-500 hover:text-white"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg></button>
                <div className="w-full h-24 bg-gradient-to-r from-slate-800 to-black rounded-xl border border-white/10 mb-5 flex items-center justify-center text-center"><span className="text-white font-bold line-clamp-1 px-4">{chat.title}</span></div>
                <div className="space-y-3">
                    <button onClick={copyLink} className="w-full flex items-center justify-between px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/5 transition-all text-sm text-slate-200 font-medium group">
                        <span>Copy Link <span className="text-[10px] text-emerald-500 ml-1 font-normal">(Public)</span></span>
                        <svg className="w-4 h-4 text-slate-400 group-hover:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>
                    </button>
                    <button onClick={generatePDF} className="w-full flex items-center justify-between px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/5 transition-all text-sm text-slate-200 group">Download PDF <svg className="w-4 h-4 text-slate-400 group-hover:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg></button>
                    <button onClick={generateTXT} className="w-full flex items-center justify-between px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/5 transition-all text-sm text-slate-200 group">Download Text <svg className="w-4 h-4 text-slate-400 group-hover:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg></button>
                </div>
            </div>
        </div>
    );
};


// --- Main Interface ---

export const ChatInterface: React.FC = () => {
  const { user, logout } = useAuth();
  const { addToast } = useToast();
  
  // Theme State
  const [currentTheme, setCurrentTheme] = useState<AppTheme>(APP_THEMES[0]);

  // Core State
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatHistory, setChatHistory] = useState<StoredChat[]>([]);
  const [input, setInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [chatSession, setChatSession] = useState<Chat | null>(null);
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // UI State
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAttachMenuOpen, setIsAttachMenuOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  
  // Menus
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [showThemeSubmenu, setShowThemeSubmenu] = useState(false);

  // Editing / Sharing
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [chatToShare, setChatToShare] = useState<StoredChat | null>(null);

  // Attachment State
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<{url: string, name: string}[]>([]);
  const [attachedLink, setAttachedLink] = useState<string | null>(null);
  
  // Voice Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isHoveringLock, setIsHoveringLock] = useState(false);
  const [recognitionInstance, setRecognitionInstance] = useState<any>(null);
  const [audioLevels, setAudioLevels] = useState<number[]>(new Array(15).fill(0));
  
  // Refs
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const micButtonRef = useRef<HTMLButtonElement>(null); 
  const sidebarRef = useRef<HTMLDivElement>(null);
  const lockZoneRef = useRef<HTMLTextAreaElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const dataArrayRef = useRef<Uint8Array | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);

  // Settings State
  const [settings, setSettings] = useState<ChatSettings>({
    enableSearch: true,
    enableThinking: true
  });

  // --- Theme Loading ---
  useEffect(() => {
      const savedThemeId = localStorage.getItem(STORAGE_KEYS.THEME_PREF);
      if (savedThemeId) {
          const theme = APP_THEMES.find(t => t.id === savedThemeId);
          if (theme) setCurrentTheme(theme);
      }
  }, []);

  const handleThemeChange = (theme: AppTheme) => {
      setCurrentTheme(theme);
      localStorage.setItem(STORAGE_KEYS.THEME_PREF, theme.id);
  };

  // Permission Watcher
  useEffect(() => {
    if (showPermissionModal) {
        const checkPermission = async () => {
            try {
                // @ts-ignore
                const permissionStatus = await navigator.permissions.query({ name: 'microphone' });
                if (permissionStatus.state === 'granted') setShowPermissionModal(false);
                permissionStatus.onchange = () => { if (permissionStatus.state === 'granted') setShowPermissionModal(false); };
            } catch (e) { }
        };
        checkPermission();
        const interval = setInterval(checkPermission, 1000);
        return () => clearInterval(interval);
    }
  }, [showPermissionModal]);

  const scrollToBottom = () => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); };
  useEffect(() => { scrollToBottom(); }, [messages, isProcessing]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => { window.removeEventListener('online', handleOnline); window.removeEventListener('offline', handleOffline); };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(event.target as Node)) setIsAttachMenuOpen(false);
      if (sidebarRef.current && !sidebarRef.current.contains(event.target as Node)) setActiveMenuId(null);
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) { setIsProfileMenuOpen(false); setShowThemeSubmenu(false); }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const savedHistory = localStorage.getItem(STORAGE_KEYS.CHAT_HISTORY);
    if (savedHistory) { try { setChatHistory(JSON.parse(savedHistory)); } catch (e) { } }
    const params = new URLSearchParams(window.location.search);
    const sharedData = params.get('share');
    if (sharedData) {
        try {
            const decoded = decodeURIComponent(atob(sharedData));
            const importedMessages: Message[] = JSON.parse(decoded);
            const newId = 'imported_' + Date.now().toString();
            const title = "Shared: " + (importedMessages.find(m => m.role === MessageRole.USER)?.content.substring(0, 20) || "Conversation");
            const newChat: StoredChat = { id: newId, title: title, messages: importedMessages, timestamp: Date.now() };
            setChatHistory(prev => { const updated = [newChat, ...prev]; localStorage.setItem(STORAGE_KEYS.CHAT_HISTORY, JSON.stringify(updated)); return updated; });
            setCurrentChatId(newId); setMessages(importedMessages); initChat(importedMessages);
            addToast("Shared chat imported. You can now continue.", "success"); 
            window.history.replaceState({}, document.title, window.location.pathname);
        } catch (e) { addToast("Invalid shared link.", "error"); }
    }
  }, []);

  const initChat = async (messagesToRestore: Message[] = []) => {
    const langCode = authService.getLanguage() || 'en';
    const langConfig = LANGUAGES.find(l => l.code === langCode);
    const historyContent = prepareHistory(messagesToRestore);
    const session = createChatSession(langConfig?.systemPromptSnippet || '', historyContent);
    setChatSession(session);
    if (messagesToRestore.length === 0 && !user) {
       setMessages([{ id: 'welcome', role: MessageRole.MODEL, type: MessageType.TEXT, content: `Hello! I am Raynex AI. How can I assist you today?`, timestamp: Date.now() }]);
    } else { setMessages(messagesToRestore); }
  };

  useEffect(() => { if (user && !chatSession) initChat(); }, [user]);

  // --- Voice Recognition ---
  const updateVisualizer = () => {
     if (analyserRef.current && dataArrayRef.current) {
         analyserRef.current.getByteFrequencyData(dataArrayRef.current);
         const array: number[] = Array.from(dataArrayRef.current);
         const step = Math.floor(array.length / 15);
         const levels: number[] = [];
         for(let i=0; i<15; i++) {
             const chunk = array.slice(i*step, (i+1)*step);
             let avg = 0;
             if (chunk.length > 0) { const sum = chunk.reduce((a: number, b: number) => a + b, 0); avg = sum / chunk.length; }
             levels.push(avg);
         }
         setAudioLevels(levels);
         rafRef.current = requestAnimationFrame(updateVisualizer);
     }
  };

  const startRecording = async (e: React.PointerEvent | React.MouseEvent) => {
      e.preventDefault();
      setIsLocked(false);
      setIsHoveringLock(false);
      
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRecognition) { addToast("Voice not supported", "error"); return; }

      try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
          const analyser = audioCtx.createAnalyser(); analyser.fftSize = 64; 
          const source = audioCtx.createMediaStreamSource(stream);
          source.connect(analyser);
          analyserRef.current = analyser; dataArrayRef.current = new Uint8Array(analyser.frequencyBinCount);
          audioContextRef.current = audioCtx; sourceRef.current = source;
          updateVisualizer();

          const recognition = new SpeechRecognition();
          recognition.lang = (authService.getLanguage() === 'ur' || authService.getLanguage() === 'ur-latin') ? 'ur-PK' : 'en-US';
          recognition.continuous = true; recognition.interimResults = true;
          recognition.onstart = () => setIsRecording(true);
          recognition.onresult = (event: any) => {
              let finalTranscript = '';
              for (let i = event.resultIndex; i < event.results.length; ++i) { if (event.results[i].isFinal) finalTranscript += event.results[i][0].transcript; }
              if (finalTranscript) setInput(prev => prev + (prev ? ' ' : '') + finalTranscript);
          };
          recognition.onerror = (event: any) => { if (event.error === 'not-allowed') { stopRecording(); setShowPermissionModal(true); } };
          recognition.start();
          setRecognitionInstance(recognition);
      } catch (e) { addToast("Microphone blocked", "error"); setShowPermissionModal(true); }
  };

  const stopRecording = () => {
      if (recognitionInstance) { recognitionInstance.stop(); setRecognitionInstance(null); }
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (sourceRef.current) { if (sourceRef.current.mediaStream) sourceRef.current.mediaStream.getTracks().forEach(t => t.stop()); sourceRef.current.disconnect(); }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') audioContextRef.current.close();
      setAudioLevels(new Array(15).fill(0));
      setIsRecording(false);
      setIsLocked(false);
      setIsHoveringLock(false);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
      if (!isRecording) return;
      if (isLocked) return; 
      
      const y = e.clientY;
      const rect = micButtonRef.current?.getBoundingClientRect();
      
      if (rect) {
          const distance = rect.top - y;
          if (distance > 60) {
              setIsLocked(true);
          } else {
              stopRecording();
          }
      } else {
          stopRecording();
      }
  };
  
  const handlePointerMove = (e: React.PointerEvent) => {
     if (!isRecording || isLocked) return;
     const y = e.clientY;
     const rect = micButtonRef.current?.getBoundingClientRect();
     if (rect) {
         const distance = rect.top - y;
         if (distance > 60) {
            setIsLocked(true);
            setIsHoveringLock(false);
         } else if (distance > 20) {
            setIsHoveringLock(true);
         } else {
            setIsHoveringLock(false);
         }
     }
  };

  // --- Text to Speech ---
  const handleSpeak = (text: string) => {
      if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(text);
          const isUrduOrHindi = /[\u0600-\u06FF\u0900-\u097F]/.test(text);
          if (isUrduOrHindi) {
              const hiVoice = window.speechSynthesis.getVoices().find(v => v.name.includes("Google") && (v.lang.includes('hi') || v.lang.includes('ur')));
              if (hiVoice) utterance.voice = hiVoice; else utterance.lang = 'hi-IN';
          } else {
              const voice = window.speechSynthesis.getVoices().find(v => v.name === "Google US English") || window.speechSynthesis.getVoices().find(v => v.name.includes("Female"));
              if (voice) utterance.voice = voice;
              utterance.pitch = 1.1; utterance.rate = 1.05;
          }
          window.speechSynthesis.speak(utterance);
      }
  };

  const downloadMessageAsFile = (content: string, type: 'pdf' | 'txt') => {
      if (type === 'txt') {
          const blob = new Blob([content], { type: 'text/plain' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `raynex_content_${Date.now()}.txt`; a.click(); URL.revokeObjectURL(url);
      } else if (type === 'pdf') {
         const printWindow = window.open('', '', 'width=800,height=600');
         if (printWindow) {
            printWindow.document.write(`<html><head><title>RayNex PDF</title></head><body style="font-family:sans-serif;padding:40px;line-height:1.6;">${content.replace(/\n/g, '<br/>').replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')}</body></html>`);
            printWindow.document.close(); printWindow.focus(); printWindow.print(); printWindow.close();
         }
      }
  };

  const handleCopyMessage = (text: string) => {
      navigator.clipboard.writeText(text);
      addToast("Message copied", "info");
  };

  // --- Chat Management ---
  const saveCurrentChatToHistory = () => {
      if (messages.length <= 1) return;
      if (currentChatId) {
          const updatedHistory = chatHistory.map(chat => chat.id === currentChatId ? { ...chat, messages: messages, timestamp: Date.now() } : chat);
          setChatHistory(updatedHistory); localStorage.setItem(STORAGE_KEYS.CHAT_HISTORY, JSON.stringify(updatedHistory));
      } else {
          const newId = Date.now().toString();
          const title = messages.find(m => m.role === MessageRole.USER)?.content.substring(0, 30) + "..." || "New Conversation";
          const newChat: StoredChat = { id: newId, title: title, messages: messages, timestamp: Date.now() };
          const updatedHistory = [newChat, ...chatHistory]; setChatHistory(updatedHistory); localStorage.setItem(STORAGE_KEYS.CHAT_HISTORY, JSON.stringify(updatedHistory));
      }
  };

  const handleNewChat = (skipSave = false) => { 
      if (!skipSave) saveCurrentChatToHistory(); 
      setCurrentChatId(null); 
      setMessages([{ id: 'welcome-' + Date.now(), role: MessageRole.MODEL, type: MessageType.TEXT, content: `Hello! I am Raynex AI. Ready for a new task?`, timestamp: Date.now() }]); 
      initChat([]); 
      setIsSidebarOpen(false); 
      setIsProcessing(false); 
  };

  const loadChatFromHistory = (chatId: string) => { 
      saveCurrentChatToHistory(); 
      const chatToLoad = chatHistory.find(c => c.id === chatId); 
      if (chatToLoad) { 
          setCurrentChatId(chatId); 
          setMessages(chatToLoad.messages); 
          initChat(chatToLoad.messages); 
          setIsSidebarOpen(false); 
          setIsProcessing(false); 
      } 
  };
  
  // --- Sidebar Actions ---
  const toggleMenu = (chatId: string, e: React.MouseEvent) => { e.stopPropagation(); setActiveMenuId(activeMenuId === chatId ? null : chatId); };
  const handleDeleteChat = (chatId: string) => { const updatedHistory = chatHistory.filter(c => c.id !== chatId); setChatHistory(updatedHistory); localStorage.setItem(STORAGE_KEYS.CHAT_HISTORY, JSON.stringify(updatedHistory)); if (currentChatId === chatId) handleNewChat(true); setActiveMenuId(null); addToast("Chat deleted", "info"); };
  const handleShareChat = (chat: StoredChat) => { setChatToShare(chat); setShareModalOpen(true); setActiveMenuId(null); };
  const handleRenameChat = (chat: StoredChat) => { setEditingChatId(chat.id); setEditTitle(chat.title); setActiveMenuId(null); };
  const saveRename = (chatId: string) => { const updated = chatHistory.map(c => c.id === chatId ? { ...c, title: editTitle } : c); setChatHistory(updated); localStorage.setItem(STORAGE_KEYS.CHAT_HISTORY, JSON.stringify(updated)); setEditingChatId(null); };

  const handleClearAllHistory = () => { if (confirm("Clear ALL history?")) { localStorage.removeItem(STORAGE_KEYS.CHAT_HISTORY); setChatHistory([]); handleNewChat(true); addToast("History cleared", "success"); } };

  // --- File/Attach ---
  const handleAttachmentClick = (type: 'image' | 'doc') => { if (fileInputRef.current) { fileInputRef.current.accept = type === 'image' ? "image/*" : ".pdf,.txt,.js,.py,.html,.css,.json,.md,.csv,.xml,.java,.cpp,.c,.sql,.log"; fileInputRef.current.multiple = true; fileInputRef.current.click(); } setIsAttachMenuOpen(false); };
  const processFiles = (files: FileList | File[]) => { const fileArray = Array.from(files).slice(0, 9); setSelectedFiles(prev => [...prev, ...fileArray].slice(0,9)); const newPreviews = [...filePreviews]; fileArray.forEach(file => { if (file.type.startsWith('image/')) newPreviews.push({ url: URL.createObjectURL(file), name: file.name }); else newPreviews.push({ url: '', name: file.name }); }); setFilePreviews(prev => [...prev, ...newPreviews].slice(0,9)); setIsAttachMenuOpen(false); };
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files) processFiles(e.target.files); };
  const startCamera = async () => { setIsAttachMenuOpen(false); setIsCameraOpen(true); try { const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); setCameraStream(stream); if (videoRef.current) videoRef.current.srcObject = stream; } catch (err) { setIsCameraOpen(false); addToast("Camera error", "error"); } };
  const stopCamera = () => { if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); setCameraStream(null); } setIsCameraOpen(false); };
  const capturePhoto = () => { if (videoRef.current && canvasRef.current) { const ctx = canvasRef.current.getContext('2d'); if (ctx) { canvasRef.current.width = videoRef.current.videoWidth; canvasRef.current.height = videoRef.current.videoHeight; ctx.drawImage(videoRef.current, 0, 0); canvasRef.current.toBlob(b => { if (b) { processFiles([new File([b], `cam_${Date.now()}.jpg`, {type:'image/jpeg'})]); stopCamera(); } }, 'image/jpeg'); } } };

  // --- Drag and Drop Handlers ---
  const handleDragEnter = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); if (e.currentTarget.contains(e.relatedTarget as Node)) return; setIsDragging(false); };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); };
  const handleDrop = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); if (e.dataTransfer.files && e.dataTransfer.files.length > 0) { processFiles(e.dataTransfer.files); } };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!input.trim() && selectedFiles.length === 0 && !attachedLink) || isProcessing || !chatSession) return;
    
    if (isRecording) stopRecording();
    if (chatSession && !chatSession.sendMessageStream) initChat(messages);

    const userMsgId = Date.now().toString();
    let currentInput = input;
    const currentFiles = [...selectedFiles];
    const currentSettings = { ...settings }; 
    if (attachedLink) currentInput += `\n\n[Analyze this Link: ${attachedLink}]`;
    
    let contentDisplay = currentInput;
    if (currentFiles.length > 0) contentDisplay += currentFiles.map(f => `|FILE:${f.name}|${f.type}`).join('');

    const newMessage: Message = { id: userMsgId, role: MessageRole.USER, type: currentFiles.length > 0 && currentFiles[0].type.startsWith('image/') ? MessageType.IMAGE_UPLOAD : MessageType.TEXT, content: contentDisplay, attachments: await Promise.all(currentFiles.map(async f => ({ base64: await fileToBase64(f), mimeType: f.type }))), timestamp: Date.now() };
    setMessages(prev => [...prev, newMessage]); setInput(''); setSelectedFiles([]); setFilePreviews([]); setAttachedLink(null); setIsProcessing(true);

    try {
      const lowerInput = currentInput.toLowerCase();
      const isGenerationRequest = lowerInput.startsWith('/imagine') || lowerInput.includes('generate an image') || lowerInput.includes('tasveer banao') || lowerInput.includes('make an image');
      
      if (isGenerationRequest && currentFiles.length === 0) {
        const aiMsgId = (Date.now()+1).toString();
        setMessages(prev => [...prev, { id: aiMsgId, role: MessageRole.MODEL, type: MessageType.TEXT, content: "Generating image...", timestamp: Date.now() }]);
        const imageBase64 = await generateImage(currentInput);
        setMessages(prev => prev.map(msg => msg.id === aiMsgId ? { ...msg, type: MessageType.IMAGE_GENERATED, content: `data:image/jpeg;base64,${imageBase64}` } : msg));
      } else {
        const attachments = await Promise.all(currentFiles.map(async f => ({ base64: await fileToBase64(f), mimeType: f.type })));
        const aiMsgId = (Date.now()+1).toString();
        setMessages(prev => [...prev, { id: aiMsgId, role: MessageRole.MODEL, type: MessageType.TEXT, content: '', timestamp: Date.now() }]);
        
        const langPrompt = LANGUAGES.find(l => l.code === (authService.getLanguage() || 'en'))?.systemPromptSnippet;
        const streamResult = await generateMessageStream(chatSession, currentInput, attachments, currentSettings, langPrompt);
        let fullText = '';
        for await (const chunk of streamResult) {
            const res = chunk as GenerateContentResponse;
            const parts = res.candidates?.[0]?.content?.parts;
            const grounding = res.candidates?.[0]?.groundingMetadata;
            if (parts) {
                for (const part of parts) {
                    if (part.inlineData) {
                        const url = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
                        setMessages(prev => prev.map(msg => msg.id === aiMsgId ? { ...msg, type: MessageType.IMAGE_GENERATED, content: url } : msg));
                    } else if (part.text) {
                        fullText += part.text;
                        setMessages(prev => prev.map(msg => msg.id === aiMsgId && msg.type === MessageType.TEXT ? { ...msg, content: fullText, groundingMetadata: grounding } : msg));
                    }
                }
            }
        }
      }
    } catch (error: any) {
      let msg = error.message || "Error";
      if (msg.includes('403') || msg.toLowerCase().includes('permission denied') || msg.includes('API key')) {
          msg = "Access Denied: Invalid API Key. Please check your Vercel deployment settings.";
      }
      else if (msg.includes('503')) msg = "Servers busy. Retrying...";
      else if (msg.includes('quota') || msg.includes('429')) msg = "Too many requests. Please wait a moment.";
      
      addToast(msg, 'error');
      setMessages(prev => { const last = prev[prev.length-1]; if(last.role===MessageRole.MODEL && !last.content) return prev.map(m => m.id === last.id ? {...m, content: "Error: "+msg, isError: true} : m); return [...prev, {id: Date.now().toString(), role:MessageRole.SYSTEM, type:MessageType.TEXT, content:"Error: "+msg, timestamp:Date.now(), isError:true}]; });
    } finally { setIsProcessing(false); }
  };

  // --- FORMATTING ENGINE ---
  const renderMessageContent = (text: string) => {
    let displayText = text.replace(/\|FILE:.*?\|.*?(?=(\||$))/g, '');
    
    const parts: ({ type: 'text'; content: string } | { type: 'code'; language: string; content: string })[] = [];
    const regex = /```(\w*)\n([\s\S]*?)```/g;
    let lastIndex = 0, match;
    while ((match = regex.exec(displayText)) !== null) {
      if (match.index > lastIndex) parts.push({ type: 'text', content: displayText.substring(lastIndex, match.index) });
      parts.push({ type: 'code', language: match[1], content: match[2] });
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < displayText.length) parts.push({ type: 'text', content: displayText.substring(lastIndex) });
    
    return parts.map((part, index) => {
      if (part.type === 'code') return <CodeBlock key={index} language={part.language} code={part.content} />;
      
      const content = part.content;
      
      return (
        <div key={index} className="prose prose-invert max-w-none">
           {content.split('\n').map((line, i) => {
               // ChatGPT-style Headers
               if (line.startsWith('## ')) return <h2 key={i} className="text-[18px] font-bold text-[var(--text-color)] mt-5 mb-2 leading-tight">{line.replace('## ', '')}</h2>;
               if (line.startsWith('# ')) return <h1 key={i} className="text-[22px] font-extrabold text-[var(--text-color)] mt-6 mb-4 leading-tight">{line.replace('# ', '')}</h1>;
               
               // Lists
               if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) return (
                   <div key={i} className="flex gap-3 mb-1.5 ml-1 items-start">
                       <span className="text-gray-400 mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--text-color)] shrink-0"></span>
                       <span className="text-gray-200 leading-relaxed">{parseBold(line.substring(2))}</span>
                   </div>
               );
               if (/^\d+\.\s/.test(line)) {
                   const [num, ...rest] = line.split('.');
                   return (
                       <div key={i} className="flex gap-2 mb-1.5 ml-1 items-start">
                           <span className="text-[var(--text-color)] font-semibold shrink-0">{num}.</span>
                           <span className="text-gray-200 leading-relaxed">{parseBold(rest.join('.').trim())}</span>
                       </div>
                   );
               }
               
               if (line.trim() === '') return <div key={i} className="h-4"></div>;
               
               return <p key={i} className="mb-2 leading-7 text-gray-100 font-normal tracking-wide">{parseBold(line)}</p>;
           })}
        </div>
      );
    });
  };

  const parseBold = (text: string) => {
      const parts = text.split(/(\*\*.*?\*\*)/g);
      return parts.map((pt, i) => {
          if (pt.startsWith('**') && pt.endsWith('**')) return <strong key={i} className="text-[var(--text-color)] font-bold">{pt.slice(2, -2)}</strong>;
          return pt;
      });
  };

  const hasInput = input.trim().length > 0 || selectedFiles.length > 0 || attachedLink;

  // --- DYNAMIC STYLE CONTAINER ---
  const appStyle = {
      '--bg-primary': currentTheme.colors.bg,
      '--bg-sidebar': currentTheme.colors.sidebar,
      '--card-bg': currentTheme.colors.card,
      '--accent-color': currentTheme.colors.accent,
      '--text-color': currentTheme.colors.text,
      '--border-color': currentTheme.colors.border,
  } as React.CSSProperties;

  return (
    <div 
      className="flex h-screen text-slate-100 overflow-hidden font-sans selection:bg-[var(--accent-color)]/20 text-[15px]" 
      style={{ background: currentTheme.colors.bg, ...appStyle }}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {isDragging && (
        <div className="fixed inset-0 z-[300] bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center border-4 border-dashed border-[var(--accent-color)] m-4 rounded-3xl animate-fade-in pointer-events-none">
          <div className="w-24 h-24 bg-[var(--accent-color)]/20 rounded-full flex items-center justify-center mb-4 animate-bounce">
             <svg className="w-12 h-12 text-[var(--accent-color)]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
          </div>
          <h2 className="text-2xl font-bold text-white">Drop files here</h2>
          <p className="text-slate-400 mt-2">Images, Documents, or Code</p>
        </div>
      )}
      
      <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileSelect} />
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} onClearHistory={handleClearAllHistory} />
      <ShareExportModal isOpen={shareModalOpen} onClose={() => setShareModalOpen(false)} chat={chatToShare} />
      {showPermissionModal && <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200]"><div className="bg-[#141414] p-6 rounded-xl border border-white/10"><h3 className="text-white font-bold mb-2">Microphone Blocked</h3><p className="text-slate-400 text-sm mb-4">Please allow access in browser settings (Lock icon).</p><button onClick={() => setShowPermissionModal(false)} className="bg-white text-black px-4 py-2 rounded-lg font-bold">Close</button></div></div>}
      
      {/* Camera Overlay */}
      {isCameraOpen && (
        <div className="fixed inset-0 z-[200] bg-black flex flex-col animate-fade-in">
            <div className="relative flex-1 bg-black overflow-hidden">
                <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover"></video>
                <canvas ref={canvasRef} className="hidden"></canvas>
                <button onClick={stopCamera} className="absolute top-6 left-6 p-2 rounded-full bg-black/40 text-white backdrop-blur-md border border-white/10">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
            </div>
            <div className="h-32 bg-black flex items-center justify-center pb-8">
                 <button onClick={capturePhoto} className="w-20 h-20 rounded-full border-4 border-white/30 flex items-center justify-center hover:border-white/50 transition-colors">
                     <div className="w-16 h-16 bg-white rounded-full active:scale-90 transition-transform shadow-[0_0_20px_rgba(255,255,255,0.5)]"></div>
                 </button>
            </div>
        </div>
      )}

      {/* Mobile Sidebar Overlay (New) */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden cursor-pointer transition-opacity duration-300" 
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-[260px] md:relative transform transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0 backdrop-blur-md border-r border-[var(--border-color)]`} style={{ background: currentTheme.colors.sidebar }} ref={sidebarRef}>
         {/* ... Sidebar Content ... */}
         <div className="p-4 h-full flex flex-col">
            <div className="flex items-center justify-between mb-6 px-2">
                <div className="flex items-center gap-2">
                   <div className="w-8 h-8 bg-[#1A1A1A] rounded-xl flex items-center justify-center border border-[var(--border-color)] relative overflow-hidden group">
                      <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                      <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                   </div>
                   <div className="flex flex-col">
                      <span className="font-bold text-sm text-white tracking-wide">RayNex AI</span>
                      <span className="text-[9px] font-bold text-[var(--accent-color)] tracking-widest uppercase">Limitless</span>
                   </div>
                </div>
                <div className="hidden md:block text-[9px] font-bold text-[var(--accent-color)] bg-[var(--accent-color)]/10 px-1.5 py-0.5 rounded border border-[var(--accent-color)]/20">PRO</div>
            </div>

            <div className="mb-4 px-2">
                <div className="text-[10px] font-bold text-[var(--accent-color)] uppercase tracking-wider mb-1">Created By Rayyan</div>
            </div>

            <button onClick={() => handleNewChat(false)} className="w-full flex items-center gap-2 px-4 py-3 bg-[var(--card-bg)] hover:bg-white/5 rounded-xl text-sm font-medium text-white transition-colors mb-6 border border-[var(--border-color)] group">
                <svg className="w-4 h-4 text-slate-400 group-hover:text-white transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg> 
                <span>New Chat</span>
            </button>
            
            <div className="flex-1 overflow-y-auto custom-scrollbar">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 px-2">History</div>
                {chatHistory.map(chat => (
                    <div key={chat.id} className="group relative mb-1">
                        {editingChatId === chat.id ? (
                            <input 
                                autoFocus
                                value={editTitle} 
                                onChange={e => setEditTitle(e.target.value)}
                                onBlur={() => saveRename(chat.id)}
                                onKeyDown={e => e.key === 'Enter' && saveRename(chat.id)}
                                className="w-full bg-[#1A1A1A] text-white text-sm px-3 py-2 rounded-lg border border-[var(--accent-color)]/50 outline-none"
                            />
                        ) : (
                            <button onClick={() => loadChatFromHistory(chat.id)} className={`w-full text-left px-3 py-2 text-sm rounded-lg truncate transition-all pr-8 ${currentChatId === chat.id ? 'bg-[var(--card-bg)] text-white border border-[var(--border-color)]' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}>
                                {chat.title}
                            </button>
                        )}

                        {/* Three Dots Menu Trigger */}
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                             <button onClick={(e) => toggleMenu(chat.id, e)} className="text-slate-400 hover:text-white p-1"><svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M12 13a1 1 0 100-2 1 1 0 000 2zm-6 0a1 1 0 100-2 1 1 0 000 2zm12 0a1 1 0 100-2 1 1 0 000 2z"/></svg></button>
                        </div>

                        {/* Dropdown Menu */}
                        {activeMenuId === chat.id && (
                             <div className="absolute right-0 top-full mt-1 w-32 bg-[#1A1A1A] border border-white/10 rounded-lg shadow-xl z-50 overflow-hidden animate-fade-in">
                                 <button onClick={(e) => { e.stopPropagation(); handleShareChat(chat); }} className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-white/10 hover:text-white flex items-center gap-2"><svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg> Share</button>
                                 <button onClick={(e) => { e.stopPropagation(); handleRenameChat(chat); }} className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-white/10 hover:text-white flex items-center gap-2"><svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg> Rename</button>
                                 <div className="h-px bg-white/5 my-0.5"></div>
                                 <button onClick={(e) => { e.stopPropagation(); handleDeleteChat(chat.id); }} className="w-full text-left px-3 py-2 text-xs text-red-400 hover:bg-red-900/20 flex items-center gap-2"><svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg> Delete</button>
                             </div>
                        )}
                    </div>
                ))}
            </div>
            
            {/* Profile Menu Trigger */}
            <div className="pt-4 mt-4 border-t border-[var(--border-color)] relative" ref={profileMenuRef}>
                <button 
                  onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                  className="w-full flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-white/5 transition-colors group"
                >
                   <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[var(--accent-color)] to-blue-600 flex items-center justify-center text-xs font-bold text-white relative shadow-lg">
                      {user?.username.substring(0, 2).toUpperCase()}
                      <div className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-black ${isOnline ? 'bg-green-500' : 'bg-red-500'}`}></div>
                   </div>
                   <div className="flex flex-col items-start">
                      <span className="text-xs font-bold text-white">{user?.username}</span>
                      <span className="text-[9px] text-slate-400">Pro Account</span>
                   </div>
                   <svg className="w-4 h-4 text-slate-500 ml-auto group-hover:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>
                </button>

                {/* POPUP MENU (Screenshot Style) */}
                {isProfileMenuOpen && (
                    <div className="absolute bottom-full left-0 w-full mb-2 bg-[#1A1A1A] border border-white/10 rounded-xl shadow-2xl overflow-hidden animate-slide-up z-[60]">
                        {/* Header */}
                        <div className="p-3 border-b border-white/5">
                            <p className="text-xs text-slate-400">{user?.username}@raynex.ai</p>
                        </div>
                        
                        {/* Personalization (Themes) */}
                        <div className="p-1">
                           <button 
                             onClick={(e) => { e.stopPropagation(); setShowThemeSubmenu(!showThemeSubmenu); }}
                             className="w-full flex items-center justify-between px-3 py-2 text-sm text-slate-200 hover:bg-white/5 rounded-lg"
                           >
                             <div className="flex items-center gap-2">
                               <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" /></svg>
                               <span>Personalization</span>
                             </div>
                             <svg className={`w-3 h-3 text-slate-500 transition-transform ${showThemeSubmenu ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                           </button>
                           
                           {showThemeSubmenu && (
                             <div className="pl-9 pr-2 pb-2 space-y-1">
                               {APP_THEMES.map(theme => (
                                 <button
                                   key={theme.id}
                                   onClick={() => handleThemeChange(theme)}
                                   className={`w-full text-left text-xs px-2 py-1.5 rounded flex items-center gap-2 ${currentTheme.id === theme.id ? 'text-[var(--accent-color)] bg-white/5' : 'text-slate-400 hover:text-white'}`}
                                 >
                                   <div className="w-3 h-3 rounded-full border border-white/20" style={{ background: theme.colors.accent }}></div>
                                   {theme.name}
                                 </button>
                               ))}
                             </div>
                           )}

                           <button onClick={() => { setIsSettingsOpen(true); setIsProfileMenuOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-200 hover:bg-white/5 rounded-lg">
                             <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                             <span>Settings</span>
                           </button>
                        </div>

                        <div className="h-px bg-white/5 my-1"></div>

                        <div className="p-1">
                            <button onClick={logout} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-200 hover:bg-white/5 rounded-lg">
                                <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                                <span>Log out</span>
                            </button>
                        </div>
                    </div>
                )}
            </div>
         </div>
      </aside>

      <main className="flex-1 flex flex-col relative w-full h-full bg-transparent">
        {/* Header Mobile */}
        <div className="md:hidden p-4 flex justify-between items-center border-b border-[var(--border-color)]" style={{ background: currentTheme.colors.bg }}>
             <button onClick={() => setIsSidebarOpen(true)}><svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg></button>
             <span className="font-bold text-white">RayNex AI</span>
             <button onClick={() => handleNewChat(false)}><svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg></button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 pb-32">
            {messages.map(msg => (
                <div key={msg.id} className={`mb-8 flex ${msg.role === MessageRole.USER ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[90%] md:max-w-[80%] ${msg.role === MessageRole.USER ? 'text-white px-5 py-3.5 rounded-3xl rounded-tr-md shadow-sm' : 'text-gray-100 px-2'}`}
                         style={msg.role === MessageRole.USER ? { background: 'var(--card-bg)', border: '1px solid var(--border-color)' } : {}}>
                        {msg.content ? renderMessageContent(msg.content) : <TypingIndicator mode={settings.enableThinking ? 'thinking' : 'typing'} />}
                        
                        {/* Images */}
                        {msg.type === MessageType.IMAGE_GENERATED && <img src={msg.content} className="mt-3 rounded-xl border border-[var(--border-color)] shadow-lg max-w-full h-auto" />}
                        {msg.attachments && msg.attachments.length > 0 && (
                             <div className="mt-3 flex gap-2 flex-wrap">
                                {msg.attachments.map((att, i) => att.mimeType.startsWith('image/') && <img key={i} src={`data:${att.mimeType};base64,${att.base64}`} className="w-24 h-24 object-cover rounded-lg border border-[var(--border-color)]" />)}
                             </div>
                        )}

                        {/* Action Bar */}
                        {msg.role === MessageRole.MODEL && msg.type === MessageType.TEXT && msg.content && (
                            <div className="flex items-center gap-2 mt-4 pt-2 opacity-90 transition-opacity">
                                <div className="flex items-center bg-[#222] rounded-full p-1 border border-white/5">
                                    <button onClick={() => handleSpeak(msg.content)} className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white transition-colors" title="Speak">
                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /></svg>
                                    </button>
                                    <div className="w-px h-3 bg-white/10 mx-1"></div>
                                    <button onClick={() => handleCopyMessage(msg.content)} className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white transition-colors" title="Copy">
                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                                    </button>
                                </div>

                                <button onClick={() => downloadMessageAsFile(msg.content, 'pdf')} className="flex items-center gap-1 px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded-full text-[10px] font-bold text-red-400 uppercase tracking-wide transition-all ml-2">
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                                    PDF
                                </button>
                                
                                <button onClick={() => downloadMessageAsFile(msg.content, 'txt')} className="flex items-center gap-1 px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full text-[10px] font-bold text-slate-400 uppercase tracking-wide transition-all">
                                    TXT
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            ))}
            <div ref={messagesEndRef} />
        </div>

        {/* INPUT AREA */}
        <div className="absolute bottom-0 left-0 w-full p-4 pb-6 pt-2 backdrop-blur-lg" style={{ background: currentTheme.type === 'glass' ? 'rgba(0,0,0,0.4)' : currentTheme.colors.bg }}>
             
             {/* Settings Toggles */}
             <div className="max-w-4xl mx-auto mb-2 flex gap-2 justify-end px-2">
                <button onClick={() => setSettings(prev => ({...prev, enableSearch: !prev.enableSearch}))} className={`flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold transition-all ${settings.enableSearch ? 'bg-emerald-900/30 text-emerald-400 border border-emerald-500/30' : 'bg-[#1A1A1A] text-slate-500 border border-white/5'}`}>
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg> Deep Search
                </button>
                <button onClick={() => setSettings(prev => ({...prev, enableThinking: !prev.enableThinking}))} className={`flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold transition-all ${settings.enableThinking ? 'bg-purple-900/30 text-purple-400 border border-purple-500/30' : 'bg-[#1A1A1A] text-slate-500 border border-white/5'}`}>
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg> Deep Think
                </button>
             </div>

             {/* Attachments Preview */}
             {selectedFiles.length > 0 && (
                 <div className="flex gap-2 mb-2 overflow-x-auto pb-2 px-4 max-w-4xl mx-auto">
                     {filePreviews.map((p,i) => (
                         <div key={i} className="relative w-14 h-14 bg-[#222] rounded-lg border border-white/10 flex-shrink-0 overflow-hidden group">
                             <img src={p.url || 'https://via.placeholder.com/100?text=FILE'} className="w-full h-full object-cover opacity-80" />
                             <button onClick={() => {const n=[...selectedFiles]; n.splice(i,1); setSelectedFiles(n); const p=[...filePreviews]; p.splice(i,1); setFilePreviews(p);}} className="absolute top-0 right-0 bg-black/80 text-white p-0.5 rounded-bl"><svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg></button>
                         </div>
                     ))}
                 </div>
             )}

             <div className="flex items-end gap-2 max-w-4xl mx-auto relative">
                 
                 {/* SLIDE TO LOCK UI (FIXED POS) */}
                 {isRecording && !isLocked && (
                     <div className="absolute bottom-[60px] right-0 flex flex-col items-center gap-2 animate-slide-up z-50 pointer-events-none">
                         <div className="flex flex-col items-center gap-1 opacity-70">
                             <span className="text-[9px] font-bold tracking-widest text-slate-300 uppercase" style={{writingMode:'vertical-rl'}}>Slide to Lock</span>
                             <svg className="w-3 h-3 text-slate-300 animate-bounce" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" /></svg>
                         </div>
                         {/* Lock Icon Target */}
                         <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${isHoveringLock ? 'bg-emerald-500 scale-125 shadow-[0_0_20px_rgba(16,185,129,0.6)]' : 'bg-[#1A1A1A] border border-white/20'}`}>
                             {isHoveringLock ? (
                                 <svg className="w-5 h-5 text-white animate-ping" fill="currentColor" viewBox="0 0 24 24"><path d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                             ) : (
                                 <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                             )}
                         </div>
                     </div>
                 )}

                 {/* TEXT INPUT CAPSULE */}
                 <div className="flex-1 bg-[#1a1a1a] border border-[var(--border-color)] rounded-[26px] px-3 py-2 flex items-end min-h-[48px] focus-within:border-[var(--accent-color)] transition-colors relative shadow-sm" style={{ background: currentTheme.colors.card }}>
                     {/* Locked Recording State UI */}
                     {isRecording && isLocked ? (
                         <div className="flex items-center justify-between w-full h-[32px]">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center border border-emerald-500/50 animate-pulse">
                                     <svg className="w-4 h-4 text-emerald-500" fill="currentColor" viewBox="0 0 24 24"><path d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                                </div>
                                <span className="text-white font-mono text-sm">Recording...</span>
                            </div>
                            <button onClick={stopRecording} className="text-red-400 text-xs font-bold uppercase hover:text-red-300 px-2 py-1 rounded hover:bg-red-900/20">Cancel</button>
                         </div>
                     ) : isRecording && !isLocked ? (
                         // Active Holding State
                         <div className="flex items-center justify-center w-full gap-1 h-[32px]">
                             {audioLevels.map((l,i) => (
                                 <div key={i} className="w-1 bg-white rounded-full transition-all duration-75" style={{height: `${Math.max(4, l/3)}px`}}></div>
                             ))}
                         </div>
                     ) : (
                         // Normal Input
                         <>
                             {/* INTERNAL ATTACH BUTTON */}
                             <div className="relative flex-shrink-0 mr-2 mb-1">
                                <button onClick={() => setIsAttachMenuOpen(!isAttachMenuOpen)} className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors">
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                                </button>
                                {/* ATTACH MENU (POPOVER) */}
                                {isAttachMenuOpen && (
                                     <div className="absolute bottom-12 left-0 bg-[#1F1F1F] border border-white/10 rounded-xl p-1.5 flex flex-col gap-0.5 shadow-2xl z-50 animate-slide-up w-40" ref={attachMenuRef}>
                                         <button onClick={startCamera} className="flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 rounded-lg text-[13px] text-gray-200 font-medium"><svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg> Camera</button>
                                         <button onClick={() => handleAttachmentClick('image')} className="flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 rounded-lg text-[13px] text-gray-200 font-medium"><svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg> Photos</button>
                                         <button onClick={() => handleAttachmentClick('doc')} className="flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 rounded-lg text-[13px] text-gray-200 font-medium"><svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg> Document</button>
                                     </div>
                                 )}
                             </div>
                             
                             <textarea 
                                ref={lockZoneRef} 
                                value={input} 
                                onChange={e => setInput(e.target.value)} 
                                onKeyDown={e => { if(e.key==='Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); } }}
                                placeholder="Message"
                                className="w-full bg-transparent text-white placeholder-gray-500 text-[15px] border-none focus:ring-0 resize-none h-auto max-h-36 custom-scrollbar py-2"
                                rows={1}
                             />
                         </>
                     )}
                 </div>

                 {/* MIC / SEND BUTTON */}
                 <button 
                    ref={micButtonRef}
                    onPointerDown={hasInput || isLocked ? handleSendMessage : startRecording}
                    onPointerUp={hasInput || isLocked ? undefined : handlePointerUp}
                    onPointerMove={hasInput || isLocked ? undefined : handlePointerMove}
                    disabled={isProcessing}
                    className={`w-11 h-11 rounded-full flex items-center justify-center transition-all shadow-lg flex-shrink-0 z-20 mb-1 ${hasInput || isLocked ? 'bg-white text-black' : 'bg-[#212121] text-white hover:bg-[#333]'}`}
                 >
                    {isProcessing ? <div className="w-5 h-5 border-2 border-black/20 border-t-black rounded-full animate-spin" /> : 
                     hasInput || isLocked ? <svg className="w-5 h-5 transform rotate-90" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 19V5m0 0l-7 7m7-7l7 7" /></svg> : 
                     <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
                    }
                 </button>
             </div>
        </div>
      </main>
    </div>
  );
};
