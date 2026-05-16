import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Mail, Lock, User, Phone, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { cn } from '../lib/utils';

export default function SignUpPage() {
  const [formData, setFormData] = useState({
    emailId: '',
    emailDomain: 'gmail.com',
    customDomain: '',
    password: '',
    confirmPassword: '',
    displayName: '',
    phoneNumber: ''
  });
  const [useCustomDomain, setUseCustomDomain] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState({ service: false, privacy: false });
  
  const navigate = useNavigate();

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalEmail = `${formData.emailId}@${useCustomDomain ? formData.customDomain : formData.emailDomain}`;
    
    if (!formData.emailId || (useCustomDomain ? !formData.customDomain : !formData.emailDomain) || !formData.password || !formData.displayName) {
      setError('필수 정보를 모두 입력해주세요.');
      return;
    }
    if (formData.password.length < 8) {
      setError('비밀번호는 8자리 이상이어야 합니다.');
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
      const userCredential = await createUserWithEmailAndPassword(auth, finalEmail, formData.password);
      const user = userCredential.user;
      
      await updateProfile(user, {
        displayName: formData.displayName
      });

      const friendCode = Math.random().toString(36).substring(2, 10).toUpperCase();

      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        email: finalEmail,
        displayName: formData.displayName,
        phoneNumber: formData.phoneNumber,
        friendCode: friendCode,
        onboardingComplete: true,
        friends: [],
        createdAt: serverTimestamp()
      });

      navigate('/');
    } catch (err: any) {
      console.error(err);
      const errorCode = err.code || '';
      if (errorCode === 'auth/email-already-in-use') {
        setError('이미 사용 중인 이메일입니다.');
      } else if (errorCode === 'auth/weak-password') {
        setError('비밀번호가 너무 취약합니다.');
      } else {
        setError('회원가입 중 오류가 발생했습니다.');
      }
    } finally {
      setLoading(false);
    }
  };

  const domainOptions = ['naver.com', 'hanmail.net', 'gmail.com', 'nate.com', '직접입력'];

  const handleDomainChange = (val: string) => {
    if (val === '직접입력') {
      setUseCustomDomain(true);
      setFormData({ ...formData, emailDomain: '' });
    } else {
      setUseCustomDomain(false);
      setFormData({ ...formData, emailDomain: val });
    }
  };

  return (
    <div className="h-full flex flex-col bg-white overflow-auto scrollbar-hide relative">
      {/* Decorative Elements */}
      <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute top-20 -right-20 w-64 h-64 bg-stone-50 rounded-full blur-3xl opacity-50" />
        <div className="absolute bottom-40 -left-20 w-80 h-80 bg-stone-50 rounded-full blur-3xl opacity-40" />
      </div>

      <header className="p-6 sticky top-0 bg-white/80 backdrop-blur-md z-10 flex items-center justify-between">
        <Link to="/" className="p-3 bg-stone-50 rounded-2xl text-stone-900 active:scale-95 transition-all">
          <ArrowLeft size={20} />
        </Link>
        <h1 className="text-xl font-display font-black italic text-stone-900">회원가입</h1>
        <div className="w-11"></div>
      </header>

      <div className="p-8 space-y-8 flex-1">
        <form onSubmit={handleSignUp} className="space-y-6">
          <div className="space-y-4">
            {/* Email Section */}
            <div className="space-y-1">
              <label className="text-[11px] font-black text-stone-900 uppercase tracking-widest px-1">아이디*</label>
              <div className="flex items-center gap-2">
                <input 
                  type="text"
                  placeholder="아이디"
                  value={formData.emailId}
                  onChange={(e) => setFormData({...formData, emailId: e.target.value})}
                  className="flex-1 bg-white border border-stone-200 rounded-lg py-3 px-4 text-sm font-bold focus:ring-1 focus:ring-stone-900 transition-all outline-none"
                />
                <span className="text-stone-400 font-bold">@</span>
                {useCustomDomain ? (
                  <input 
                    type="text"
                    placeholder="도메인 입력"
                    value={formData.customDomain}
                    onChange={(e) => setFormData({...formData, customDomain: e.target.value})}
                    className="flex-1 bg-white border border-stone-200 rounded-lg py-3 px-4 text-sm font-bold focus:ring-1 focus:ring-stone-900 transition-all outline-none"
                  />
                ) : (
                  <div className="flex-1 bg-white border border-stone-200 rounded-lg py-3 px-4 text-sm font-bold text-stone-900">
                    {formData.emailDomain || '선택'}
                  </div>
                )}
                <select 
                  onChange={(e) => handleDomainChange(e.target.value)}
                  className="w-20 bg-stone-50 border border-stone-200 rounded-lg py-3 px-1 text-[10px] font-bold outline-none"
                >
                  <option value="">선택</option>
                  {domainOptions.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <p className="text-[10px] text-green-600 font-bold px-1 py-1">사용 가능한 이메일입니다.</p>
            </div>

            {/* Password Section */}
            <div className="space-y-1">
              <label className="text-[11px] font-black text-stone-900 uppercase tracking-widest px-1">비밀번호*</label>
              <input 
                type="password"
                placeholder="영문/숫자/특수문자 조합 8자리 이상"
                value={formData.password}
                onChange={(e) => setFormData({...formData, password: e.target.value})}
                className="w-full bg-white border border-stone-200 rounded-lg py-3 px-4 text-sm font-bold focus:ring-1 focus:ring-stone-900 transition-all outline-none"
              />
              <p className="text-[10px] text-stone-400 font-bold px-1 py-1">사용가능한 비밀번호입니다.</p>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-black text-stone-900 uppercase tracking-widest px-1">비밀번호 확인</label>
              <input 
                type="password"
                placeholder="비밀번호 재입력"
                value={formData.confirmPassword}
                onChange={(e) => setFormData({...formData, confirmPassword: e.target.value})}
                className="w-full bg-white border border-stone-200 rounded-lg py-3 px-4 text-sm font-bold focus:ring-1 focus:ring-stone-900 transition-all outline-none"
              />
              {formData.confirmPassword && formData.password === formData.confirmPassword && (
                <p className="text-[10px] text-stone-400 font-bold px-1 py-1">비밀번호가 일치합니다.</p>
              )}
            </div>

            {/* Name Section */}
            <div className="space-y-1">
              <label className="text-[11px] font-black text-stone-900 uppercase tracking-widest px-1">이름*</label>
              <input 
                type="text"
                placeholder="이름을 입력하세요.."
                value={formData.displayName}
                onChange={(e) => setFormData({...formData, displayName: e.target.value})}
                className="w-full bg-white border border-stone-200 rounded-lg py-3 px-4 text-sm font-bold focus:ring-1 focus:ring-stone-900 transition-all outline-none"
              />
            </div>

            {/* Phone Section */}
            <div className="space-y-1">
              <label className="text-[11px] font-black text-stone-900 uppercase tracking-widest px-1">휴대폰번호</label>
              <input 
                type="tel"
                placeholder="숫자만 입력하세요."
                value={formData.phoneNumber}
                onChange={(e) => setFormData({...formData, phoneNumber: e.target.value})}
                className="w-full bg-white border border-stone-200 rounded-lg py-3 px-4 text-sm font-bold focus:ring-1 focus:ring-stone-900 transition-all outline-none"
              />
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-stone-100">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-3 cursor-pointer group">
                <input 
                  type="checkbox" 
                  className="hidden" 
                  checked={termsAccepted.service}
                  onChange={() => setTermsAccepted({...termsAccepted, service: !termsAccepted.service})}
                />
                <div className={cn(
                  "w-5 h-5 border border-stone-200 flex items-center justify-center transition-all",
                  termsAccepted.service ? "bg-stone-900 border-stone-900 text-white" : "bg-white"
                )}>
                  {termsAccepted.service && <CheckCircle2 size={12} />}
                </div>
                <span className="text-[11px] font-bold text-stone-600">서비스 이용약관 동의</span>
              </label>
              <button type="button" className="px-3 py-1 border border-stone-200 text-[10px] font-bold text-stone-500 rounded">보기</button>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-3 cursor-pointer group">
                <input 
                  type="checkbox" 
                  className="hidden" 
                  checked={termsAccepted.privacy}
                  onChange={() => setTermsAccepted({...termsAccepted, privacy: !termsAccepted.privacy})}
                />
                <div className={cn(
                  "w-5 h-5 border border-stone-200 flex items-center justify-center transition-all",
                  termsAccepted.privacy ? "bg-stone-900 border-stone-900 text-white" : "bg-white"
                )}>
                  {termsAccepted.privacy && <CheckCircle2 size={12} />}
                </div>
                <span className="text-[11px] font-bold text-stone-600">개인정보처리방침 동의</span>
              </label>
              <button type="button" className="px-3 py-1 border border-stone-200 text-[10px] font-bold text-stone-500 rounded">보기</button>
            </div>
          </div>

          {error && (
            <motion.p 
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className="text-center text-[10px] font-black text-red-500 uppercase tracking-widest bg-red-50 py-3 rounded-lg border border-red-100"
            >
              {error}
            </motion.p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-white border border-stone-900 text-stone-900 font-bold text-sm tracking-widest active:scale-[0.98] transition-all flex items-center justify-center gap-2 mb-10"
          >
            {loading ? <div className="w-4 h-4 border-2 border-stone-900/20 border-t-stone-900 rounded-full animate-spin" /> : "회원가입"}
          </button>
        </form>
      </div>
    </div>
  );
}
