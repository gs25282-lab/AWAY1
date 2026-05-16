import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mail, Lock, LogIn, Chrome, Sparkles, Smile } from 'lucide-react';
import { Link } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';

export default function LandingPage({ onSignIn }: { onSignIn: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showEntry, setShowEntry] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowEntry(false);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    
    setLoading(true);
    setError('');
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err: any) {
      console.error(err);
      setError('아이디 또는 비밀번호를 확인해주세요.');
    } finally {
      setLoading(false);
    }
  };

  if (showEntry) {
    return (
      <div className="h-full flex flex-col items-center justify-center bg-white">
        <motion.div
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.5 }}
          className="flex flex-col items-center gap-6"
        >
          <motion.div
            animate={{ y: [0, -30, 0] }}
            transition={{ 
              repeat: Infinity, 
              duration: 0.8,
              ease: "easeInOut"
            }}
            className="w-24 h-24 bg-stone-900 rounded-[2.5rem] flex items-center justify-center text-white shadow-2xl"
          >
            <Smile size={48} />
          </motion.div>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5 }}
            transition={{ delay: 0.5 }}
            className="w-16 h-2 bg-stone-100 rounded-full blur-sm"
          />
          <h1 className="text-2xl font-display font-black italic text-stone-900 tracking-tightest">A:WAY</h1>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col items-center justify-center py-12 px-8 relative overflow-hidden bg-white">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm space-y-12"
      >
        <div className="text-center space-y-6">
          <motion.div
            animate={{ y: [0, -10, 0] }}
            transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
            className="w-20 h-20 bg-white border border-stone-100 rounded-[2rem] flex items-center justify-center mx-auto shadow-sm"
          >
            <Smile size={40} className="text-stone-900" />
          </motion.div>
          <div className="space-y-1">
            <h1 className="text-3xl font-display font-black italic text-stone-900 tracking-tightest">A:WAY</h1>
            <p className="text-[10px] font-black text-stone-300 uppercase tracking-widest">Voyager's Space</p>
          </div>
        </div>

        <form onSubmit={handleEmailLogin} className="space-y-4">
          <div className="space-y-2">
            <input 
              type="email"
              placeholder="아이디(이메일)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-stone-50 border border-stone-100 rounded-lg py-4 px-5 text-sm font-bold focus:ring-1 focus:ring-stone-900 transition-all outline-none"
            />
            <input 
              type="password"
              placeholder="비밀번호"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-stone-50 border border-stone-100 rounded-lg py-4 px-5 text-sm font-bold focus:ring-1 focus:ring-stone-900 transition-all outline-none"
            />
          </div>

          {error && (
            <p className="text-center text-[10px] font-bold text-red-500 bg-red-50 py-2 rounded-lg">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-stone-900 text-white rounded-lg font-black uppercase tracking-widest text-xs hover:bg-stone-800 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-xl shadow-stone-100"
          >
            {loading ? <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" /> : <LogIn size={16} />}
            로그인
          </button>
        </form>

        <div className="space-y-4">
          <div className="relative">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-stone-100"></div></div>
            <div className="relative flex justify-center text-[10px] font-black uppercase tracking-widest text-stone-300">
              <span className="bg-white px-4">또는</span>
            </div>
          </div>

          <button
            onClick={onSignIn}
            className="w-full py-4 bg-white border border-stone-200 text-stone-900 rounded-lg font-bold text-sm hover:bg-stone-50 transition-all flex items-center justify-center gap-3 active:scale-[0.98]"
          >
            <Chrome size={18} />
            Google 계정으로 시작
          </button>
        </div>

        <div className="text-center uppercase tracking-widest">
          <Link to="/signup" className="text-[10px] font-black text-stone-400 hover:text-stone-900 transition-colors">
            회원가입
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
