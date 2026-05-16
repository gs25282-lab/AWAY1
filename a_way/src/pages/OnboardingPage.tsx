import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Lock, User, Phone, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { updateProfile, updatePassword, EmailAuthProvider, linkWithCredential } from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { cn } from '../lib/utils';

export default function OnboardingPage() {
  const [formData, setFormData] = useState({
    password: '',
    confirmPassword: '',
    displayName: '',
    phoneNumber: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState({ service: false, privacy: false });
  
  const navigate = useNavigate();
  const user = auth.currentUser;

  useEffect(() => {
    if (!user) {
      navigate('/');
      return;
    }
    // Prefill display name if available from Google
    if (user.displayName && !formData.displayName) {
      setFormData(prev => ({ ...prev, displayName: user.displayName || '' }));
    }
  }, [user]);

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!formData.password || !formData.displayName) {
      setError('필수 정보를 모두 입력해주세요.');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setError('비밀번호가 일치하지 않습니다.');
      return;
    }
    if (!termsAccepted.service || !termsAccepted.privacy) {
      setError('약관에 동의해주세요.');
      return;
    }
    
    setLoading(true);
    setError('');
    try {
      // 1. Update Profile (Display Name)
      await updateProfile(user, {
        displayName: formData.displayName
      });

      // 2. Set Password
      // For Google users, we can link an email/password credential to allow them to login with password later
      const credential = EmailAuthProvider.credential(user.email!, formData.password);
      try {
        await linkWithCredential(user, credential);
      } catch (linkErr: any) {
        // If already linked or other error, try updatePassword
        console.warn('Linking failed, attempting updatePassword instead:', linkErr);
        await updatePassword(user, formData.password);
      }

      // 3. Update Firestore
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);
      const friendCode = Math.random().toString(36).substring(2, 10).toUpperCase();
      
      const userData = {
        uid: user.uid,
        email: user.email,
        displayName: formData.displayName,
        phoneNumber: formData.phoneNumber,
        friendCode: snap.data()?.friendCode || friendCode,
        onboardingComplete: true,
        updatedAt: serverTimestamp()
      };

      if (snap.exists()) {
        await updateDoc(userRef, userData);
      } else {
        await setDoc(userRef, {
          ...userData,
          friends: [],
          createdAt: serverTimestamp()
        });
      }

      navigate('/dashboard');
    } catch (err: any) {
      console.error(err);
      setError('정보 저장 중 오류가 발생했습니다: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-white overflow-auto scrollbar-hide relative">
      {/* Decorative Bubbles */}
      <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute top-40 -left-20 w-80 h-80 bg-pink-100 rounded-full blur-3xl opacity-50" />
        <div className="absolute bottom-20 -right-20 w-64 h-64 bg-indigo-100 rounded-full blur-3xl opacity-40" />
      </div>

      <header className="p-8 pb-4">
        <div className="w-12 h-12 bg-pink-500 rounded-2xl flex items-center justify-center shadow-lg shadow-pink-100 mb-6">
          <User className="text-white" size={24} />
        </div>
        <h1 className="text-2xl font-display font-black italic text-stone-900 tracking-tight">프로필 완성하기</h1>
        <p className="text-xs font-bold text-stone-400 mt-2">A:WAY를 시작하기 위해 몇 가지 정보가 더 필요해요.</p>
      </header>

      <div className="p-8 pt-4 space-y-8 flex-1">
        <form onSubmit={handleComplete} className="space-y-6">
          <div className="space-y-4">
            <div className="space-y-1">
              <label className="text-[9px] font-black text-stone-400 uppercase tracking-widest px-2">이름 *</label>
              <div className="relative group">
                <User size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-300 group-focus-within:text-pink-500 transition-colors" />
                <input 
                  type="text"
                  placeholder="실명을 입력해주세요"
                  value={formData.displayName}
                  onChange={(e) => setFormData({...formData, displayName: e.target.value})}
                  className="w-full bg-stone-50 border border-stone-100 rounded-2xl py-4 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-pink-500 transition-all outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[9px] font-black text-stone-400 uppercase tracking-widest px-2">로그인 비밀번호 설정 *</label>
              <p className="text-[8px] text-stone-300 px-2 mb-1">구글 로그인 외에 비밀번호로도 로그인할 수 있게 설정합니다.</p>
              <div className="grid grid-cols-1 gap-4">
                <div className="relative group">
                  <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-300 group-focus-within:text-pink-500 transition-colors" />
                  <input 
                    type="password"
                    placeholder="8자 이상 입력"
                    value={formData.password}
                    onChange={(e) => setFormData({...formData, password: e.target.value})}
                    className="w-full bg-stone-50 border border-stone-100 rounded-2xl py-4 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-pink-500 transition-all outline-none"
                  />
                </div>
                <div className="relative group">
                  <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-300 group-focus-within:text-pink-500 transition-colors" />
                  <input 
                    type="password"
                    placeholder="비밀번호 확인"
                    value={formData.confirmPassword}
                    onChange={(e) => setFormData({...formData, confirmPassword: e.target.value})}
                    className="w-full bg-stone-50 border border-stone-100 rounded-2xl py-4 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-pink-500 transition-all outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[9px] font-black text-stone-400 uppercase tracking-widest px-2">휴대폰 번호</label>
              <div className="relative group">
                <Phone size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-300 group-focus-within:text-pink-500 transition-colors" />
                <input 
                  type="tel"
                  placeholder="010-1234-5678"
                  value={formData.phoneNumber}
                  onChange={(e) => setFormData({...formData, phoneNumber: e.target.value})}
                  className="w-full bg-stone-50 border border-stone-100 rounded-2xl py-4 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-pink-500 transition-all outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 bg-stone-50 p-6 rounded-3xl border border-stone-100">
            <label className="flex items-center gap-3 cursor-pointer group">
              <input 
                type="checkbox" 
                className="hidden" 
                checked={termsAccepted.service}
                onChange={() => setTermsAccepted({...termsAccepted, service: !termsAccepted.service})}
              />
              <div className={cn(
                "w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all",
                termsAccepted.service ? "bg-pink-500 border-pink-500 text-white" : "border-stone-200"
              )}>
                <CheckCircle2 size={12} />
              </div>
              <span className="text-[11px] font-bold text-stone-500">서비스 이용약관 동의 (필수)</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer group">
              <input 
                type="checkbox" 
                className="hidden" 
                checked={termsAccepted.privacy}
                onChange={() => setTermsAccepted({...termsAccepted, privacy: !termsAccepted.privacy})}
              />
              <div className={cn(
                "w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all",
                termsAccepted.privacy ? "bg-pink-500 border-pink-500 text-white" : "border-stone-200"
              )}>
                <CheckCircle2 size={12} />
              </div>
              <span className="text-[11px] font-bold text-stone-500">개인정보 취급방침 동의 (필수)</span>
            </label>
          </div>

          {error && (
            <motion.p 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center text-[10px] font-black text-red-500 uppercase tracking-widest bg-red-50 py-3 rounded-xl border border-red-100"
            >
              {error}
            </motion.p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-5 bg-stone-900 text-white rounded-[2rem] font-black uppercase tracking-widest text-xs shadow-2xl shadow-stone-200 active:scale-95 transition-all flex items-center justify-center gap-2"
          >
            {loading ? <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" /> : "가입 완료하고 시작하기"}
          </button>
        </form>
      </div>
    </div>
  );
}
