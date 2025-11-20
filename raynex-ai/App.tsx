import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { authService } from './services/authService';
import { Auth } from './views/Auth';
import { Onboarding } from './views/Onboarding';
import { ChatInterface } from './views/ChatInterface';
import { Spinner } from './components/UI';

// --- Privacy & Permission Modal Component (Glassmorphism) ---
const PrivacyModal: React.FC<{ onAccept: () => void }> = ({ onAccept }) => {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 animate-fade-in">
       {/* Ultra Blur Backdrop */}
       <div className="absolute inset-0 bg-black/60 backdrop-blur-2xl"></div>
       
       <div className="relative z-10 w-full max-w-sm bg-white/10 border border-white/20 rounded-3xl p-6 shadow-[0_0_60px_-15px_rgba(255,255,255,0.2)] backdrop-blur-md text-center overflow-hidden">
          
          {/* Shimmer Effect on Card */}
          <div className="absolute top-0 -left-[100%] w-[50%] h-full bg-gradient-to-r from-transparent via-white/5 to-transparent skew-x-12 animate-shimmer pointer-events-none"></div>

          <div className="w-14 h-14 bg-white/10 rounded-2xl mx-auto mb-5 flex items-center justify-center border border-white/20 shadow-inner">
             <svg className="w-7 h-7 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          </div>
          
          <h2 className="text-xl font-bold text-white mb-2 tracking-tight">Welcome to RayNex AI</h2>
          <p className="text-slate-300 text-sm mb-6 font-light leading-relaxed">
            Experience limitless AI. Before we start, please accept our privacy terms.
          </p>

          {/* Privacy Points */}
          <div className="text-left space-y-3 mb-8 bg-black/20 rounded-2xl p-4 border border-white/5">
              <div className="flex items-start gap-3">
                  <div className="mt-0.5 w-4 h-4 rounded-full bg-emerald-500/20 flex items-center justify-center border border-emerald-500/50 flex-shrink-0">
                      <svg className="w-2.5 h-2.5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                  </div>
                  <div>
                      <span className="text-xs font-bold text-white block">No Data Collection</span>
                      <span className="text-[11px] text-slate-400 leading-tight">No Gmail. No Number. No Documents required.</span>
                  </div>
              </div>
              
              <div className="flex items-start gap-3">
                  <div className="mt-0.5 w-4 h-4 rounded-full bg-emerald-500/20 flex items-center justify-center border border-emerald-500/50 flex-shrink-0">
                      <svg className="w-2.5 h-2.5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                  </div>
                  <div>
                      <span className="text-xs font-bold text-white block">Local Privacy</span>
                      <span className="text-[11px] text-slate-400 leading-tight">Here no data is leaked, it stays only within your device.</span>
                  </div>
              </div>

              <div className="flex items-start gap-3 opacity-80">
                  <div className="mt-0.5 w-4 h-4 rounded-full bg-blue-500/20 flex items-center justify-center border border-blue-500/50 flex-shrink-0">
                       <svg className="w-2.5 h-2.5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                  </div>
                  <div>
                      <span className="text-xs font-bold text-slate-200 block">Device Access</span>
                      <span className="text-[11px] text-slate-500 leading-tight">Camera & Mic access will be asked when needed.</span>
                  </div>
              </div>
          </div>
          
          <button 
            onClick={onAccept}
            className="w-full bg-white text-black font-bold py-3.5 rounded-xl shadow-[0_0_25px_-5px_rgba(255,255,255,0.5)] hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 text-sm"
          >
            Accept & Continue
          </button>
          
          <div className="mt-4 text-[10px] text-slate-500">
              Free forever by <span className="text-slate-300 font-medium">Rayyan</span>
          </div>
       </div>
    </div>
  );
};

// Route Wrapper component to handle logic inside AuthProvider
const AppRoutes: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const [needsLanguage, setNeedsLanguage] = useState(true);
  const [checkingLang, setCheckingLang] = useState(true);

  useEffect(() => {
    // Check if language is already set
    const lang = authService.getLanguage();
    if (lang) {
      setNeedsLanguage(false);
    }
    setCheckingLang(false);
  }, []);

  if (isLoading || checkingLang) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-dark-bg">
        <Spinner />
      </div>
    );
  }

  // 1. First time user? Show Language Selection
  if (needsLanguage) {
    return <Onboarding onComplete={() => setNeedsLanguage(false)} />;
  }

  // 2. Not Authenticated? Show Login/Signup
  if (!isAuthenticated) {
    return <Auth />;
  }

  // 3. Authenticated? Show Chat
  return <ChatInterface />;
};

const App: React.FC = () => {
  const [privacyAccepted, setPrivacyAccepted] = useState(false);

  useEffect(() => {
    // CHANGED KEY TO 'v2' TO FORCE SHOW AGAIN FOR YOU
    const accepted = localStorage.getItem('raynex_privacy_v2');
    if (accepted === 'true') {
      setPrivacyAccepted(true);
    }
  }, []);

  const handleAcceptPrivacy = () => {
    localStorage.setItem('raynex_privacy_v2', 'true');
    setPrivacyAccepted(true);
  };

  return (
    <ToastProvider>
      {!privacyAccepted ? (
        <PrivacyModal onAccept={handleAcceptPrivacy} />
      ) : (
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      )}
    </ToastProvider>
  );
};

export default App;