
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { MIN_PASSWORD_LENGTH, MAX_USERNAME_LENGTH, MAX_PASSWORD_LENGTH } from '../constants';

export const Auth: React.FC = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  
  const { login, signup } = useAuth();
  const { addToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Username Validation
    if (username.length < 4) {
        addToast("Username must be at least 4 characters.", "error");
        return;
    }
    if (username.length > MAX_USERNAME_LENGTH) {
        addToast(`Username cannot exceed ${MAX_USERNAME_LENGTH} characters.`, "error");
        return;
    }
    if (/[ @!]/.test(username)) {
        addToast("Username cannot contain spaces, '@' or '!'", "error");
        return;
    }
    
    if (!isLogin) {
       if (password.length < MIN_PASSWORD_LENGTH) {
          addToast(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`, 'error');
          return;
       }
       if (password.length > MAX_PASSWORD_LENGTH) {
          addToast(`Password cannot exceed ${MAX_PASSWORD_LENGTH} characters.`, 'error');
          return;
       }
    }

    setLoading(true);
    try {
      if (isLogin) {
        await login(username, password);
        addToast('Welcome back!', 'success');
      } else {
        await signup(username, password);
        addToast('Account created successfully!', 'success');
      }
    } catch (error: any) {
      addToast(error.message || 'Authentication failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-black relative overflow-hidden font-sans selection:bg-white selection:text-black">
      
      {/* Subtle Background Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-white/5 rounded-full blur-[100px] opacity-40 pointer-events-none"></div>

      <div className="w-full max-w-[340px] relative z-10 animate-slide-up">
        
        {/* Compact Card */}
        <div className="bg-[#0a0a0a] border border-white/10 rounded-2xl p-6 shadow-2xl relative overflow-hidden">
          
          {/* Top Accent Line */}
          <div className="absolute top-0 left-0 w-full h-0.5 bg-gradient-to-r from-transparent via-white/50 to-transparent opacity-50"></div>

          <div className="text-center mb-6">
             <div className="w-10 h-10 bg-white rounded-lg mx-auto mb-3 flex items-center justify-center shadow-[0_0_10px_rgba(255,255,255,0.3)]">
                 <svg className="w-5 h-5 text-black" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
             </div>
             <h2 className="text-lg font-bold text-white tracking-tight">{isLogin ? 'Sign In' : 'Register'}</h2>
             <p className="text-slate-500 text-xs mt-1">RayNex AI / Limitless Access</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={MAX_USERNAME_LENGTH}
                className="w-full bg-[#111] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-white/40 focus:bg-[#161616] transition-all"
                placeholder="Username"
                required
              />
            </div>
            
            <div className="space-y-1">
               <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                maxLength={MAX_PASSWORD_LENGTH}
                className="w-full bg-[#111] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-white/40 focus:bg-[#161616] transition-all"
                placeholder="Password"
                required
              />
            </div>
            
            <button 
              type="submit" 
              disabled={loading}
              className="w-full bg-white text-black text-sm font-bold py-2.5 rounded-lg shadow-lg hover:bg-slate-100 active:scale-[0.98] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center mt-2"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
              ) : (
                isLogin ? 'Access Account' : 'Create Account'
              )}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-white/5 text-center">
            <button
              onClick={() => setIsLogin(!isLogin)}
              className="text-xs text-slate-500 hover:text-white transition-colors duration-200"
            >
              {isLogin ? "No account? " : "Has account? "}
              <span className="text-white font-semibold underline decoration-white/30 underline-offset-2 hover:decoration-white">{isLogin ? 'Sign Up' : 'Sign In'}</span>
            </button>
          </div>
        </div>
        
        <div className="text-center mt-4 opacity-30">
            <p className="text-[10px] text-slate-500 font-mono tracking-widest uppercase">Secured by RayNex</p>
        </div>
      </div>
    </div>
  );
};
