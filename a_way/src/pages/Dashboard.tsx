import { useState, useEffect } from 'react';
import { collection, query, where, getDocs, addDoc, serverTimestamp, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { Schedule, TravelMode, ScheduleStatus, Group, UserProfile } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, MapPin, Calendar, Users, ArrowRight, Loader2, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

export default function Dashboard() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [memberProfiles, setMemberProfiles] = useState<Record<string, UserProfile>>({});
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newScheduleName, setNewScheduleName] = useState('');
  const [newScheduleMemo, setNewScheduleMemo] = useState('');
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    if (!auth.currentUser) return;
    const uid = auth.currentUser.uid;

    const fetchFriends = async () => {
      const userSnap = await getDoc(doc(db, 'users', uid));
      const userData = userSnap.data();
      if (userData?.friends?.length > 0) {
        const q = query(collection(db, 'users'), where('uid', 'in', userData.friends.slice(0, 10)));
        const snap = await getDocs(q);
        setFriends(snap.docs.map(d => d.data() as UserProfile));
      }
    };
    fetchFriends();

    const qGroups = query(collection(db, 'groups'), where('members', 'array-contains', uid));
    const unsubGroups = onSnapshot(qGroups, async (snap) => {
      const groupsList = snap.docs.map(d => ({ id: d.id, ...d.data() } as Group));
      setGroups(groupsList);

      // Collect all unique member UIDs
      const allMemberIds = Array.from(new Set(groupsList.flatMap(g => g.members)));
      if (allMemberIds.length > 0) {
        // Fetch profiles for all members
        const qMembers = query(collection(db, 'users'), where('uid', 'in', allMemberIds.slice(0, 10)));
        const membersSnap = await getDocs(qMembers);
        const profiles: Record<string, UserProfile> = {};
        membersSnap.docs.forEach(d => {
          const profile = d.data() as UserProfile;
          profiles[profile.uid] = profile;
        });
        setMemberProfiles(profiles);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'groups');
    });

    const qSchedules = query(collection(db, 'schedules'), where('members', 'array-contains', uid));
    const unsubSchedules = onSnapshot(qSchedules, (snap) => {
      const scheduleList = snap.docs.map(d => ({ id: d.id, ...d.data() } as Schedule));
      setSchedules(scheduleList);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'schedules');
    });

    return () => {
      unsubGroups();
      unsubSchedules();
    };
  }, []);

  const createPersonalSchedule = async () => {
    if (!auth.currentUser || !newScheduleName.trim()) return;
    
    try {
      setLoading(true);
      const newSchedule = {
        ownerId: auth.currentUser.uid,
        groupId: 'personal',
        title: newScheduleName,
        members: [auth.currentUser.uid, ...selectedFriends],
        date: new Date().toISOString().split('T')[0],
        memo: newScheduleMemo,
        places: [],
        optimizedOrder: [],
        travelMode: TravelMode.WALKING,
        status: ScheduleStatus.PLANNING,
        createdAt: serverTimestamp(),
      };
      const docRef = await addDoc(collection(db, 'schedules'), newSchedule);
      setShowCreateModal(false);
      setNewScheduleName('');
      setNewScheduleMemo('');
      setSelectedFriends([]);
      navigate(`/schedule/${docRef.id}`);
    } catch (error) {
      console.error("Error creating schedule:", error);
      alert("일정 생성 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="animate-spin text-stone-200" size={48} />
      </div>
    );
  }

  return (
    <div className="px-6 py-10 space-y-12">
      <header className="space-y-6">
        <button 
          onClick={() => setShowCreateModal(true)}
          className="w-full py-5 bg-stone-900 text-stone-50 rounded-[2.5rem] flex items-center justify-center gap-2 text-sm font-black uppercase tracking-[0.2em] active:scale-95 transition-all shadow-2xl shadow-stone-200"
        >
          <Plus size={24} />
          새 일정 추가하기
        </button>
      </header>

      {/* Creation Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-stone-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-6"
            onClick={() => setShowCreateModal(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white w-full max-w-sm rounded-[3rem] overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-8 space-y-8 flex-1 overflow-y-auto scrollbar-hide">
                <div className="flex items-center justify-between">
                  <h1 className="text-xl font-display font-black italic text-stone-900">일정 추가하기</h1>
                  <button onClick={() => setShowCreateModal(false)} className="p-2 hover:bg-stone-50 rounded-full transition-colors text-stone-400">
                    <ArrowRight size={20} className="rotate-180" />
                  </button>
                </div>

                <div className="space-y-6">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-stone-400 uppercase tracking-widest px-1">이름</label>
                    <input 
                      type="text"
                      placeholder="일정 이름."
                      value={newScheduleName}
                      onChange={(e) => setNewScheduleName(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-100 rounded-2xl py-4 px-5 text-sm font-bold focus:ring-2 focus:ring-stone-500 transition-all outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-stone-400 uppercase tracking-widest px-1">메모 (선택사항)</label>
                    <textarea 
                      placeholder="일정에 대한 간단한 설명을 적어주세요."
                      value={newScheduleMemo}
                      onChange={(e) => setNewScheduleMemo(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-100 rounded-2xl py-4 px-5 text-sm font-bold focus:ring-2 focus:ring-stone-500 transition-all outline-none min-h-[100px] resize-none"
                    />
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center justify-between px-1">
                      <label className="text-[10px] font-black text-stone-400 uppercase tracking-widest">친구 초대</label>
                      <span className="text-[10px] font-bold text-stone-500 uppercase tracking-widest">{selectedFriends.length}명 선택됨</span>
                    </div>

                    <div className="space-y-3">
                      {friends.map(friend => {
                        const isSelected = selectedFriends.includes(friend.uid);
                        return (
                          <div key={friend.uid} className="flex items-center justify-between p-4 bg-stone-50 rounded-2xl border border-stone-100">
                            <div className="flex items-center gap-3 cursor-pointer" onClick={() => { setShowCreateModal(false); navigate(`/profile/${friend.uid}`); }}>
                              <img src={friend.photoURL || undefined} alt="" className="w-10 h-10 rounded-full border border-stone-200" />
                              <div>
                                <p className="text-sm font-bold text-stone-900">{friend.displayName}</p>
                              </div>
                            </div>
                            <button 
                              onClick={() => {
                                if (isSelected) {
                                  setSelectedFriends(selectedFriends.filter(id => id !== friend.uid));
                                } else {
                                  setSelectedFriends([...selectedFriends, friend.uid]);
                                }
                              }}
                              className={cn(
                                "px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all",
                                isSelected ? "bg-stone-900 text-white" : "bg-white border border-stone-200 text-stone-400 hover:border-stone-900"
                              )}
                            >
                              {isSelected ? '선택됨' : '추가하기'}
                            </button>
                          </div>
                        );
                      })}
                      {friends.length === 0 && (
                        <div className="text-center py-10 opacity-30">
                          <Users size={24} className="mx-auto mb-2" />
                          <p className="text-[10px] font-black uppercase tracking-widest">친구가 없습니다.</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-8 bg-stone-50 border-t border-stone-100">
                <button
                  onClick={createPersonalSchedule}
                  disabled={!newScheduleName.trim()}
                  className="w-full py-5 bg-stone-900 text-white rounded-[2rem] font-black uppercase tracking-widest text-xs shadow-xl active:scale-95 transition-all disabled:opacity-50 disabled:active:scale-100"
                >
                  만들기
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Outings/Schedules Section */}
      <section className="space-y-8">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[11px] font-black uppercase tracking-[0.3em] text-stone-900 border-l-4 border-stone-900 pl-4">일정 목록</h3>
        </div>
        
        <div className="grid grid-cols-1 gap-6">
          {schedules.length > 0 ? (
            schedules.map((schedule) => (
              <Link 
                key={schedule.id} 
                to={`/schedule/${schedule.id}`}
                className="group relative bg-white border border-stone-100 rounded-[2.5rem] p-7 flex flex-col gap-6 shadow-sm hover:shadow-xl active:scale-[0.98] transition-all overflow-hidden"
              >
                <div className="absolute top-0 right-0 p-8 text-stone-200 opacity-20">
                   <Calendar size={80} />
                </div>
                
                <div className="space-y-4 relative">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 bg-stone-100 text-stone-600 text-[10px] font-black uppercase tracking-widest rounded-full">일정</span>
                    <span className="text-[10px] font-bold text-stone-400">{schedule.date}</span>
                  </div>
                  
                  <h4 className="font-display font-black text-2xl leading-tight tracking-tight text-stone-900 group-hover:text-stone-500 transition-colors uppercase italic">
                    {schedule.title || '새로운 일정'}
                  </h4>
                  
                  <div className="flex items-center gap-4 text-stone-400">
                    <div className="flex items-center gap-1">
                      <MapPin size={14} />
                      <span className="text-xs font-bold">{schedule.places.length}개의 장소</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between mt-2 pt-4 border-t border-stone-50">
                   <div className="flex items-center gap-1.5 text-stone-500">
                     <Sparkles size={14} />
                     <span className="text-[9px] font-black uppercase tracking-[0.1em]">출발 준비 완료</span>
                   </div>
                   <ArrowRight size={16} className="text-stone-300 group-hover:text-stone-900 transition-all group-hover:translate-x-1" />
                </div>
              </Link>
            ))
          ) : (
            <div className="w-full py-20 text-center bg-stone-50 rounded-[3rem] border-2 border-dashed border-stone-200">
              <div className="max-w-xs mx-auto space-y-4">
                <Calendar size={32} className="mx-auto text-stone-200" />
                <p className="text-xs text-stone-400 font-medium">참여 중인 일정이 없습니다.<br/>새 일정을 만들어보세요!</p>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function cn(...inputs: any[]) {
  return inputs.filter(Boolean).join(' ');
}
