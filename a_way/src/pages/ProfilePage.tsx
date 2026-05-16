import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { doc, onSnapshot, collection, query, where, getDocs, updateDoc, arrayRemove, setDoc, deleteDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, 
  Edit,
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Clock, 
  Trash2,
  MoreVertical,
  Plus,
  Sparkles,
  ArrowLeft,
  Copy,
  QrCode,
  Check,
  X
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { 
  format, 
  addMonths, 
  subMonths, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  isSameMonth, 
  isSameDay, 
  addDays, 
  eachDayOfInterval,
  isToday
} from 'date-fns';
import { cn } from '../lib/utils';
import { useNavigate } from 'react-router-dom';

const TIME_BLOCKS = [
  '새벽 (06:00 - 08:00)',
  '아침 (08:00 - 10:00)',
  '오전 (10:00 - 12:00)',
  '정오 (12:00 - 14:00)',
  '오후 (14:00 - 16:00)',
  '늦은 오후 (16:00 - 18:00)',
  '저녁 (18:00 - 20:00)',
  '밤 (20:00 - 22:00)',
  '심야 (22:00 - 00:00)'
];

export default function ProfilePage({ user }: { user: User }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [showFriends, setShowFriends] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [availability, setAvailability] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhoto, setEditPhoto] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [dayStatus, setDayStatus] = useState<'available' | 'unavailable'>('available');
  const [dayMemo, setDayMemo] = useState('');
  const [showQrModal, setShowQrModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [duplicateError, setDuplicateError] = useState('');
  const [isSecretMode, setIsSecretMode] = useState(false);
  const navigate = useNavigate();

  // Migration for older users missing friendCode
  useEffect(() => {
    const checkFriendCode = async () => {
      const snap = await getDoc(doc(db, 'users', user.uid));
      const data = snap.data();
      if (data && !data.friendCode) {
        const code = Math.random().toString(36).substring(2, 10).toUpperCase();
        await updateDoc(doc(db, 'users', user.uid), { friendCode: code });
      }
    };
    checkFriendCode();
  }, [user.uid]);

  useEffect(() => {
    // 1. Listen to Profile & Friend Count
    const unsubProfile = onSnapshot(doc(db, 'users', user.uid), (snap) => {
      const data = snap.data() as UserProfile;
      setProfile(data);
      setEditName(data?.displayName || user.displayName || '');
      setEditPhoto(data?.photoURL || user.photoURL || '');
      setIsSecretMode(data?.isSecretMode || false);
      
      const fetchFriends = async () => {
        if (data?.friends?.length > 0) {
          try {
            const q = query(collection(db, 'users'), where('uid', 'in', data.friends.slice(0, 10)));
            const friendsSnap = await getDocs(q);
            setFriends(friendsSnap.docs.map(d => d.data() as UserProfile));
          } catch (err) {
            handleFirestoreError(err, OperationType.LIST, 'users');
          }
        } else {
          setFriends([]);
        }
      };
      fetchFriends();
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
    });

    // 2. Listen to Availability
    const unsubAvailability = onSnapshot(collection(db, 'users', user.uid, 'availability'), (snap) => {
      const availMap: Record<string, any> = {};
      snap.docs.forEach(d => {
        availMap[d.id] = d.data();
      });
      setAvailability(availMap);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/availability`);
    });

    return () => {
      unsubProfile();
      unsubAvailability();
    };
  }, [user.uid]);

  useEffect(() => {
    if (!selectedDate) return;
    const dateKey = format(selectedDate, 'yyyy-MM-dd');
    const dayData = availability[dateKey] as any;
    if (dayData) {
      setDayStatus(dayData.status || 'available');
      if (dayData.slots?.[0]) {
        setStartTime(dayData.slots[0].start);
        setEndTime(dayData.slots[0].end);
      } else if (dayData.startTime) {
        setStartTime(dayData.startTime);
        setEndTime(dayData.endTime);
      }
    } else {
      setDayStatus('available');
      setStartTime('09:00');
      setEndTime('18:00');
    }
  }, [selectedDate, availability]);

  const toggleMonth = (dir: 'prev' | 'next') => {
    setCurrentMonth(dir === 'prev' ? subMonths(currentMonth, 1) : addMonths(currentMonth, 1));
  };

  const saveProfile = async () => {
    if (!editName.trim()) return;
    
    setDuplicateError('');
    // Nickname duplicate check
    if (editName.trim() !== profile?.displayName) {
      try {
        const q = query(collection(db, 'users'), where('displayName', '==', editName.trim()));
        const snap = await getDocs(q);
        if (!snap.empty) {
          setDuplicateError('이미 사용 중인 닉네임입니다.');
          return;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'users');
      }
    }

    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: editName.trim(),
        photoURL: editPhoto,
        isSecretMode: isSecretMode
      });
      setIsEditing(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const toggleSecretMode = async (val: boolean) => {
    setIsSecretMode(val);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        isSecretMode: val
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      alert('파일 크기가 너무 큽니다 (최대 2MB)');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setEditPhoto(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const setDayAvailability = async () => {
    if (!selectedDate) return;
    const dateKey = format(selectedDate, 'yyyy-MM-dd');
    const userRef = doc(db, 'users', user.uid);
    const availRef = doc(userRef, 'availability', dateKey);

    // Optimistic UI Update
    setAvailability(prev => ({
      ...prev,
      [dateKey]: {
        status: dayStatus,
        startTime: dayStatus === 'available' ? startTime : null,
        endTime: dayStatus === 'available' ? endTime : null,
        memo: dayMemo,
      }
    }));

    try {
      await setDoc(availRef, {
        status: dayStatus,
        startTime: dayStatus === 'available' ? startTime : null,
        endTime: dayStatus === 'available' ? endTime : null,
        memo: dayMemo,
        updatedAt: serverTimestamp()
      });
      setDayMemo('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/availability/${dateKey}`);
    }
  };

  const clearDayAvailability = async () => {
    if (!selectedDate) return;
    const dateKey = format(selectedDate, 'yyyy-MM-dd');
    
    // Optimistic UI Update
    setAvailability(prev => {
      const newAvail = { ...prev };
      delete newAvail[dateKey];
      return newAvail;
    });

    await deleteDoc(doc(db, 'users', user.uid, 'availability', dateKey));
    setDayMemo('');
  };
  const handleTimeToggle = async (time: string) => {
    // Legacy function, no longer used in new range-based tracker
  };

  const removeFriend = async (friendUid: string) => {
    setFriends(prev => prev.filter(f => f.uid !== friendUid));
    const userRef = doc(db, 'users', user.uid);
    await updateDoc(userRef, { friends: arrayRemove(friendUid) });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Calendar Logic
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);
  const calendarDays = eachDayOfInterval({ start: startDate, end: endDate });

  return (
    <div className="min-h-full bg-stone-50">
      {/* Header */}
      <header className="px-6 pt-16 pb-8 space-y-6">
        <div className="flex items-center gap-6">
          <div className="w-24 h-24 rounded-[2rem] overflow-hidden border-4 border-white shadow-xl relative group">
            <img src={profile?.photoURL && profile?.photoURL !== "" ? profile.photoURL : (user.photoURL || undefined)} alt="" className="w-full h-full object-cover" />
          </div>
          <div className="space-y-2 flex-1">
            {isEditing ? (
              <div className="flex flex-col gap-3">
                <div className="space-y-1">
                  <input 
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="닉네임"
                    className={cn(
                      "bg-white border rounded-xl px-4 py-2 text-sm font-bold w-full focus:ring-0",
                      duplicateError ? "border-red-500" : "border-stone-100"
                    )}
                  />
                  {duplicateError && <p className="text-[10px] text-red-500 font-bold px-1">{duplicateError}</p>}
                </div>
                
                <div className="flex gap-2">
                  <label className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-stone-50 border border-stone-100 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer hover:bg-stone-100 transition-all">
                    <Plus size={14} />
                    사진 업로드
                    <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                  </label>
                </div>

                <div className="flex gap-2">
                  <button onClick={saveProfile} className="flex-1 py-2 bg-stone-900 text-white rounded-xl text-xs font-black uppercase shadow-lg shadow-stone-200">
                    저장
                  </button>
                  <button onClick={() => { setIsEditing(false); setDuplicateError(''); setEditPhoto(profile?.photoURL || ''); }} className="px-4 py-2 bg-white border border-stone-100 rounded-xl text-xs font-black uppercase">
                    취소
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <h1 className="text-3xl font-display font-black tracking-tightest text-stone-900 uppercase italic">
                    {profile?.displayName || user.displayName || '여행자'}
                  </h1>
                  <button onClick={() => setIsEditing(true)} className="p-2 hover:bg-stone-50 rounded-full transition-colors text-stone-400">
                    <Edit size={16} />
                  </button>
                </div>
                {profile?.friendCode && (
                  <div className="flex items-center gap-2 text-stone-500">
                    <div className="flex items-center gap-1.5 bg-stone-100 px-2 py-0.5 rounded-md">
                      <span className="text-[10px] font-black uppercase tracking-widest opacity-60">코드:</span>
                      <span className="text-[10px] font-mono font-bold tracking-widest">{profile.friendCode}</span>
                    </div>
                    <button onClick={() => copyToClipboard(profile.friendCode!)} className="hover:text-stone-700 transition-colors">
                      {copied ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                    <button onClick={() => setShowQrModal(true)} className="hover:text-stone-700 transition-colors">
                      <QrCode size={12} />
                    </button>
                  </div>
                )}
              </div>
            )}
            
            <div className="flex flex-wrap items-center gap-2 mt-4">
              <button 
                onClick={() => setShowFriends(!showFriends)}
                className="flex items-center gap-2 px-4 py-1.5 bg-indigo-50 text-indigo-600 rounded-full text-[10px] font-black uppercase tracking-widest hover:bg-indigo-100 transition-all font-sans"
              >
                <Users size={12} />
                친구 {profile?.friends?.length || 0}명
              </button>
              
              <div className="flex items-center gap-2 ml-auto">
                <span className="text-[10px] font-black text-stone-400 uppercase tracking-widest">Secret</span>
                <button 
                  onClick={() => toggleSecretMode(!isSecretMode)}
                  className={cn(
                    "w-10 h-5 rounded-full relative transition-all bg-stone-200",
                    isSecretMode && "bg-stone-900"
                  )}
                >
                  <div className={cn(
                    "absolute top-1 left-1 w-3 h-3 bg-white rounded-full transition-all",
                    isSecretMode && "translate-x-5"
                  )} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Friends Modal/Overlay */}
      <AnimatePresence>
        {showQrModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-stone-900/60 backdrop-blur-md z-[200] flex items-center justify-center p-6"
            onClick={() => setShowQrModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white rounded-[3rem] p-10 flex flex-col items-center gap-8 shadow-2xl text-center max-w-sm w-full"
              onClick={e => e.stopPropagation()}
            >
              <div className="space-y-2">
                <h2 className="text-xl font-display font-black italic">나의 QR 코드</h2>
                <p className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">친구들이 이 코드를 스캔하면 바로 추가할 수 있어요.</p>
              </div>
              
              <div className="p-6 bg-white border border-stone-100 rounded-3xl shadow-inner">
                <QRCodeCanvas 
                  value={`${window.location.origin}/profile/${user.uid}`}
                  size={200}
                  level="H"
                  includeMargin
                />
              </div>

              <div className="w-full p-4 bg-stone-50 rounded-2xl flex items-center justify-between">
                <div className="flex flex-col items-start px-2">
                   <span className="text-[8px] font-black text-stone-300 uppercase tracking-widest">Friend Code</span>
                   <span className="text-sm font-mono font-bold text-stone-900">{profile?.friendCode}</span>
                </div>
                <button 
                  onClick={() => copyToClipboard(profile?.friendCode || '')}
                  className="p-3 bg-white border border-stone-200 rounded-xl hover:border-stone-500 hover:text-stone-500 transition-all"
                >
                  {copied ? <Check size={18} /> : <Copy size={18} />}
                </button>
              </div>

              <button 
                onClick={() => setShowQrModal(false)}
                className="w-full py-4 bg-stone-900 text-white rounded-2xl font-black uppercase tracking-widest text-xs"
              >
                닫기
              </button>
            </motion.div>
          </motion.div>
        )}

        {showFriends && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed inset-0 z-[110] p-6 flex flex-col pointer-events-none"
          >
            <div className="mt-20 h-[500px] w-full bg-white rounded-[3rem] shadow-2xl border border-stone-100 p-8 flex flex-col gap-6 pointer-events-auto">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-display font-black italic">친구 네트워크</h2>
                <button onClick={() => setShowFriends(false)} className="p-2 hover:bg-stone-50 rounded-full transition-colors text-stone-400">
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 pr-2">
                <button 
                  onClick={() => { setShowFriends(false); navigate('/friends'); }}
                  className="w-full py-4 bg-stone-900 text-stone-50 rounded-2xl flex items-center justify-center gap-2 text-xs font-black uppercase tracking-widest shadow-xl shadow-stone-200 mb-6"
                >
                  <Plus size={16} />
                  새로운 친구 찾기
                </button>
                
                {friends.length > 0 ? (
                  friends.map(friend => (
                    <div key={friend.uid} onClick={() => { setShowFriends(false); navigate(`/profile/${friend.uid}`); }} className="flex items-center justify-between p-4 bg-stone-50 rounded-2xl border border-transparent hover:border-stone-100 transition-all cursor-pointer">
                      <div className="flex items-center gap-3">
                        <img src={friend.photoURL && friend.photoURL !== "" ? friend.photoURL : undefined} alt="" className="w-10 h-10 rounded-full border border-white" />
                        <div>
                          <p className="font-bold text-stone-900 leading-none">{friend.displayName}</p>
                        </div>
                      </div>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          removeFriend(friend.uid);
                        }}
                        className="p-2 text-stone-300 hover:text-red-500 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-40">
                    <Users size={48} className="text-stone-300" />
                    <p className="text-xs font-bold uppercase tracking-widest text-stone-400">아직 친구가 없습니다.</p>
                  </div>
                )}
              </div>
            </div>
            {/* Click outside to close */}
            <div className="fixed inset-0 -z-10 bg-stone-900/20 backdrop-blur-sm pointer-events-auto" onClick={() => setShowFriends(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Calendar Section */}
      <section className="px-6 space-y-6">
        <div className="flex items-center justify-between border-l-4 border-indigo-500 pl-4">
          <div className="space-y-0.5">
            <h3 className="text-xs font-black uppercase tracking-[0.3em] text-stone-900">개인 일정 관리</h3>
          </div>
        </div>

        <div className="bg-white rounded-[3rem] border border-stone-100 p-8 shadow-sm space-y-8">
          {/* Calendar Header */}
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <h4 className="text-xl font-display font-black italic tracking-widest text-stone-900 leading-none">
                {format(currentMonth, 'M월').toUpperCase()}
              </h4>
              <p className="text-[10px] font-black text-stone-300 uppercase tracking-[0.2em]">
                {format(currentMonth, 'yyyy')}년 여행 계획
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => toggleMonth('prev')} className="p-2 bg-stone-50 rounded-xl hover:bg-stone-100 transition-all">
                <ChevronLeft size={18} />
              </button>
              <button onClick={() => toggleMonth('next')} className="p-2 bg-stone-50 rounded-xl hover:bg-stone-100 transition-all">
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          {/* Calendar Grid */}
          <div>
            <div className="grid grid-cols-7 mb-4">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, idx) => (
                <div key={idx} className="text-center text-[10px] font-black text-stone-300 uppercase tracking-widest">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day, idx) => {
                const dateKey = format(day, 'yyyy-MM-dd');
                const isSelected = selectedDate && isSameDay(day, selectedDate);
                const dayData = availability[dateKey] as any;
                const hasAvail = dayData && dayData.status === 'available';
                const isUnavailable = dayData?.status === 'unavailable';
                
                return (
                  <button
                    key={idx}
                    onClick={() => setSelectedDate(day)}
                    className={cn(
                      "h-12 relative flex flex-col items-center justify-center rounded-2xl transition-all border",
                      !isSameMonth(day, monthStart) ? "opacity-20 pointer-events-none" : "hover:border-stone-900",
                      isSelected ? "bg-stone-900 border-stone-900 text-stone-50 shadow-xl" : "bg-transparent border-transparent text-stone-900",
                      !isSelected && hasAvail && !isUnavailable && "bg-green-100 text-green-700",
                      isToday(day) && !isSelected && !hasAvail && "bg-stone-100 text-stone-900"
                    )}
                  >
                    <span className="text-xs font-black">{format(day, 'd')}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            {selectedDate && (() => {
              const dateKey = format(selectedDate, 'yyyy-MM-dd');
              const dayData = availability[dateKey] as any;
              return (
                <motion.div
                  key={dateKey}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="pt-8 border-t border-stone-50 space-y-6"
                >
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <p className="text-[10px] font-black text-stone-500 uppercase tracking-[0.2em]">{format(selectedDate, 'M월 d일 (EEE)')}</p>
                      <h5 className="text-lg font-display font-bold italic">스케줄 상태</h5>
                    </div>
                    {dayStatus === 'available' ? (
                      <span className="px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest bg-green-50 text-green-600">
                        가능
                      </span>
                    ) : (
                      <span className="text-[9px] font-bold text-stone-300 uppercase tracking-widest">일정 정보 없음</span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    <button 
                      onClick={() => setDayStatus('available')}
                      className={cn(
                        "py-4 rounded-2xl border flex flex-col items-center gap-2 transition-all",
                        dayStatus === 'available' ? "bg-green-50 border-green-200 text-green-700" : "bg-stone-50 border-stone-100 text-stone-400"
                      )}
                    >
                      <Sparkles size={16} />
                      <span className="text-[10px] font-black uppercase tracking-widest">일정 가능함 추가</span>
                    </button>
                  </div>

                  {dayStatus === 'available' && (
                    <div className="space-y-4 pt-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <label className="text-[9px] font-black text-stone-400 uppercase tracking-[0.2em] px-1">시작 시간</label>
                          <input 
                            type="time" 
                            value={startTime}
                            onChange={(e) => setStartTime(e.target.value)}
                            className="w-full bg-stone-50 border border-stone-100 rounded-xl px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-stone-500"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[9px] font-black text-stone-400 uppercase tracking-[0.2em] px-1">종료 시간</label>
                          <input 
                            type="time" 
                            value={endTime}
                            onChange={(e) => setEndTime(e.target.value)}
                            className="w-full bg-stone-50 border border-stone-100 rounded-xl px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-stone-500"
                          />
                        </div>
                      </div>

                      <div className="space-y-2 pt-2">
                        <label className="text-[9px] font-black text-stone-500 uppercase tracking-[0.2em] px-1">상태 메모 (선택)</label>
                        <input 
                          type="text" 
                          placeholder="예: 오늘은 5시까지만 가능해요"
                          value={dayMemo}
                          onChange={(e) => setDayMemo(e.target.value)}
                          className="w-full bg-stone-50 border border-stone-100 rounded-2xl py-3 px-4 text-xs font-bold focus:ring-2 focus:ring-stone-500 transition-all outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2 pt-6">
                    {dayData?.status === 'available' ? (
                      <>
                        <button 
                          onClick={setDayAvailability}
                          className="flex-1 py-4 bg-stone-900 text-white rounded-3xl text-sm font-black uppercase tracking-widest shadow-xl shadow-stone-200 active:scale-95 transition-all"
                        >
                          저장하기
                        </button>
                        <button 
                          onClick={clearDayAvailability}
                          className="p-4 bg-white border border-stone-100 text-stone-400 rounded-3xl hover:text-red-500 transition-colors"
                        >
                          <Trash2 size={20} />
                        </button>
                      </>
                    ) : (
                      <button 
                        onClick={setDayAvailability}
                        className="flex-1 py-4 bg-stone-900 text-white rounded-3xl text-sm font-black uppercase tracking-widest shadow-xl shadow-stone-200 active:scale-95 transition-all"
                      >
                        저장하기
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })()}
          </AnimatePresence>
        </div>
      </section>
    </div>
  );
}
