import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, collection, query, where, getDocs, onSnapshot, arrayUnion, updateDoc, arrayRemove, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile, Schedule } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowLeft, 
  Calendar as CalendarIcon, 
  Clock, 
  MapPin, 
  UserPlus, 
  Check, 
  Users, 
  X,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { 
  format, 
  isSameDay, 
  eachDayOfInterval, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  isSameMonth, 
  isToday,
  subMonths,
  addMonths
} from 'date-fns';
import { cn } from '../lib/utils';

export default function FriendProfilePage() {
  const { id } = useParams();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [showFriends, setShowFriends] = useState(false);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [availability, setAvailability] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [isFriend, setIsFriend] = useState(false);
  const [isMutual, setIsMutual] = useState(false);
  const [pendingRequest, setPendingRequest] = useState(false);
  const [addingFriend, setAddingFriend] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const navigate = useNavigate();

  // 1. Core Profile Data & Availability
  useEffect(() => {
    if (!id) return;
    setLoading(true);

    const unsubProfile = onSnapshot(doc(db, 'users', id), async (snap) => {
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        setProfile(data);
        if (auth.currentUser) {
          try {
            const mySnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
            const myData = mySnap.data();
            const amIFriendWithThem = myData?.friends?.includes(id) || false;
            setIsFriend(amIFriendWithThem);
            const areTheyFriendWithMe = data.friends?.includes(auth.currentUser.uid) || false;
            setIsMutual(amIFriendWithThem && areTheyFriendWithMe);
            
            // Check for pending request if not friends
            if (!amIFriendWithThem) {
              const qNotif = query(
                collection(db, 'notifications'), 
                where('toUserId', '==', id), 
                where('fromUserId', '==', auth.currentUser.uid),
                where('status', '==', 'pending')
              );
              const snapNotif = await getDocs(qNotif);
              setPendingRequest(!snapNotif.empty);
            }
          } catch (e) {
            console.error(e);
          }
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${id}`);
    });

    const unsubAvail = onSnapshot(collection(db, 'users', id, 'availability'), (snap) => {
      const availMap: Record<string, any> = {};
      snap.docs.forEach(d => {
        availMap[d.id] = d.data();
      });
      setAvailability(availMap);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${id}/availability`);
    });

    return () => {
      unsubProfile();
      unsubAvail();
    };
  }, [id]);

  // 2. Dependent Data: Friends Details
  useEffect(() => {
    if (!profile?.friends || profile.friends.length === 0) {
      setFriends([]);
      return;
    }

    const q = query(collection(db, 'users'), where('uid', 'in', profile.friends.slice(0, 10)));
    const unsub = onSnapshot(q, (snap) => {
      setFriends(snap.docs.map(d => d.data() as UserProfile));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });

    return () => unsub();
  }, [profile?.friends?.join(',')]); // Use join to detect deep changes in array

  // 3. Dependent Data: Schedules
  useEffect(() => {
    if (!id) return;

    const fetchSchedules = async () => {
      try {
        const q = query(collection(db, 'schedules'), where('members', 'array-contains', id));
        const snap = await getDocs(q);
        setSchedules(snap.docs.map(d => ({ id: d.id, ...d.data() } as Schedule)));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'schedules');
      }
    };
    fetchSchedules();
  }, [id]);

  const handleAddFriend = async () => {
    if (!auth.currentUser || !id || !profile) return;
    setAddingFriend(true);
    try {
      const myDocSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
      const myDisplayName = myDocSnap.data()?.displayName || auth.currentUser.displayName || '누군가';
      const myPhotoURL = myDocSnap.data()?.photoURL || auth.currentUser.photoURL || '';

      if (profile.isSecretMode) {
        const notifRef = doc(collection(db, 'notifications'));
        await setDoc(notifRef, {
          id: notifRef.id,
          toUserId: id,
          fromUserId: auth.currentUser.uid,
          fromUserName: myDisplayName,
          fromUserPhoto: myPhotoURL,
          type: 'friend_request',
          status: 'pending',
          createdAt: serverTimestamp()
        });
        setPendingRequest(true);
      } else {
        // If not secret mode, instantly add to my friends
        const myRef = doc(db, 'users', auth.currentUser.uid);
        await updateDoc(myRef, { friends: arrayUnion(id) });
        setIsFriend(true);

        // Also notify the other person so they can add back
        const notifRef = doc(collection(db, 'notifications'));
        await setDoc(notifRef, {
          id: notifRef.id,
          toUserId: id,
          fromUserId: auth.currentUser.uid,
          fromUserName: myDisplayName,
          fromUserPhoto: myPhotoURL,
          type: 'friend_added_you',
          status: 'pending',
          createdAt: serverTimestamp()
        });
      }
    } catch (error) {
      console.error(error);
    } finally {
      setAddingFriend(false);
    }
  };

  const removeFriend = async (friendUid: string) => {
    if (!auth.currentUser) return;
    const myRef = doc(db, 'users', auth.currentUser.uid);
    await updateDoc(myRef, { friends: arrayRemove(friendUid) });
    if (friendUid === id) {
      setIsFriend(false);
    }
  };

  const toggleMonth = (dir: 'prev' | 'next') => {
    setCurrentMonth(dir === 'prev' ? subMonths(currentMonth, 1) : addMonths(currentMonth, 1));
  };

  if (loading || !profile) return <div className="h-full flex items-center justify-center">친구 프로필 로딩 중...</div>;

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const calendarDays = eachDayOfInterval({ start: startOfWeek(monthStart), end: endOfWeek(monthEnd) });

  const selectedDateKey = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : null;
  const dayData = selectedDateKey ? availability[selectedDateKey] : null;

  return (
    <div className="min-h-full bg-stone-50">
      {/* Header - Matching Profile Page */}
      <header className="px-6 pt-16 pb-8 space-y-6">
        <button onClick={() => navigate(-1)} className="p-3 bg-white rounded-2xl shadow-sm active:scale-90 transition-all">
          <ArrowLeft size={20} />
        </button>

        <div className="flex items-center gap-6">
          <div className="w-24 h-24 rounded-[2rem] overflow-hidden border-4 border-white shadow-xl relative">
            <img src={profile.photoURL && profile.photoURL !== "" ? profile.photoURL : undefined} alt="" className="w-full h-full object-cover" />
          </div>
          <div className="space-y-2 flex-1">
            <div className="space-y-1">
              <h1 className="text-3xl font-display font-black tracking-tightest text-stone-900 uppercase italic">
                {profile.displayName}
              </h1>
              <p className="text-[10px] font-black uppercase tracking-widest text-stone-500 bg-stone-100 px-3 py-1 rounded-full inline-block">
                여행자 프로필
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-4">
              <button 
                onClick={() => setShowFriends(!showFriends)}
                className="flex items-center gap-2 px-4 py-1.5 bg-indigo-50 text-indigo-600 rounded-full text-[10px] font-black uppercase tracking-widest hover:bg-indigo-100 transition-all"
              >
                <Users size={12} />
                친구 {profile.friends?.length || 0}명
              </button>

              {auth.currentUser?.uid !== id && (
                isFriend ? (
                  isMutual ? (
                    <div className="flex items-center gap-2 px-4 py-1.5 bg-stone-900 text-stone-50 rounded-full text-[10px] font-black uppercase tracking-widest">
                      <Check size={12} />
                      서로 친구
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 px-4 py-1.5 bg-stone-100 text-stone-500 rounded-full text-[10px] font-black uppercase tracking-widest">
                      <Check size={12} />
                      친구 추가됨
                    </div>
                  )
                ) : pendingRequest ? (
                  <div className="flex items-center gap-2 px-4 py-1.5 bg-stone-100 text-stone-500 rounded-full text-[10px] font-black uppercase tracking-widest">
                    <Clock size={12} />
                    수락 대기 중...
                  </div>
                ) : (
                  <button 
                    onClick={handleAddFriend}
                    disabled={addingFriend}
                    className="flex items-center gap-2 px-4 py-1.5 bg-stone-900 text-white rounded-full text-[10px] font-black uppercase tracking-widest hover:bg-stone-800 transition-all disabled:opacity-50"
                  >
                    {addingFriend ? <Clock size={12} className="animate-spin" /> : <UserPlus size={12} />}
                    친구 추가
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Secret Mode Mask */}
      {profile.isSecretMode && !isFriend && auth.currentUser?.uid !== id && (
        <div className="px-6 py-20 flex flex-col items-center justify-center text-center space-y-6">
          <div className="w-20 h-20 bg-stone-100 rounded-full flex items-center justify-center text-stone-500">
            <X size={40} />
          </div>
          <div className="space-y-2">
            <h3 className="text-xl font-display font-black italic">비밀 모드 프로필</h3>
            <p className="text-xs font-bold text-stone-400 leading-relaxed max-w-[200px] mx-auto">
              이 사용자의 프로필은 친구에게만 공개됩니다. 친구 추가 후 수락을 기다려주세요!
            </p>
          </div>
        </div>
      )}

      {/* Friends Modal */}
      <AnimatePresence>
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
                {friends.length > 0 ? (
                  friends.map(friend => (
                    <div key={friend.uid} onClick={() => { if (auth.currentUser?.uid !== friend.uid) { setShowFriends(false); navigate(`/profile/${friend.uid}`); } }} className={cn("flex items-center justify-between p-4 bg-stone-50 rounded-2xl border border-transparent hover:border-stone-100 transition-all", auth.currentUser?.uid !== friend.uid && "cursor-pointer")}>
                      <div className="flex items-center gap-3">
                        <img src={friend.photoURL || undefined} alt="" className="w-10 h-10 rounded-full border border-white" />
                        <div>
                          <p className="font-bold text-stone-900 leading-none">{friend.displayName}</p>
                        </div>
                      </div>
                      {auth.currentUser?.uid === friend.uid && (
                        <span className="text-[9px] font-bold text-stone-300 uppercase">나</span>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-40">
                    <Users size={48} className="text-stone-300" />
                    <p className="text-xs font-bold uppercase tracking-widest text-stone-400">공개된 친구가 없습니다.</p>
                  </div>
                )}
              </div>
            </div>
            <div className="fixed inset-0 -z-10 bg-stone-900/20 backdrop-blur-sm pointer-events-auto" onClick={() => setShowFriends(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      {(!profile.isSecretMode || isFriend || auth.currentUser?.uid === id) && (
        <div className="px-6 space-y-12">
          {/* Calendar Section - Matching Profile Page */}
          <section className="space-y-6">
            <div className="flex items-center justify-between border-l-4 border-indigo-500 pl-4">
              <h3 className="text-xs font-black uppercase tracking-[0.3em] text-stone-900">친구의 나들이 일정</h3>
            </div>

            <div className="bg-white rounded-[3rem] border border-stone-100 p-8 shadow-sm space-y-8">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <h4 className="text-xl font-display font-black italic tracking-widest text-stone-900">
                    {format(currentMonth, 'M월').toUpperCase()}
                  </h4>
                  <p className="text-[10px] font-black text-stone-300 uppercase tracking-[0.2em]">
                    {format(currentMonth, 'yyyy')}년 스케줄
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

              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((day, idx) => {
                  const dateKey = format(day, 'yyyy-MM-dd');
                  const isSelected = selectedDate && isSameDay(day, selectedDate);
                  const dayAvail = availability[dateKey];
                  const isUnavailable = dayAvail?.status === 'unavailable';
                  const hasAvail = dayAvail && dayAvail.status === 'available';

                  return (
                    <button
                      key={idx}
                      onClick={() => setSelectedDate(day)}
                      className={cn(
                        "h-12 relative flex flex-col items-center justify-center rounded-2xl transition-all border",
                        !isSameMonth(day, monthStart) ? "opacity-10 pointer-events-none" : "hover:border-stone-900",
                        isSelected ? "bg-stone-900 border-stone-900 text-stone-50 shadow-xl" : "bg-transparent border-transparent text-stone-900",
                        !isSelected && hasAvail && "bg-green-50 text-green-600",
                        isToday(day) && !isSelected && "bg-indigo-50 text-indigo-600"
                      )}
                    >
                      <span className="text-xs font-black">{format(day, 'd')}</span>
                    </button>
                  );
                })}
              </div>

              {selectedDate && (
                <motion.div
                  key={format(selectedDate, 'yyyy-MM-dd')}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="pt-6 border-t border-stone-50 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-black text-indigo-500 uppercase tracking-widest">{format(selectedDate, 'M월 d일')}</p>
                      <h5 className="text-sm font-bold text-stone-900">상세 스케줄</h5>
                    </div>
                    {dayData?.status === 'available' ? (
                      <span className="px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest bg-green-50 text-green-600">
                        가능
                      </span>
                    ) : (
                      <span className="text-[9px] font-bold text-stone-300 uppercase tracking-widest">일정 정보 없음</span>
                    )}
                  </div>

                  {dayData?.status === 'available' && (
                    <div className="p-4 bg-stone-50 rounded-2xl space-y-2">
                      <div className="flex items-center gap-2 text-stone-600">
                        <Clock size={12} />
                        <span className="text-[11px] font-bold">{dayData.startTime} - {dayData.endTime}</span>
                      </div>
                      {dayData.memo && (
                        <p className="text-[11px] text-stone-400 italic">"{dayData.memo}"</p>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
