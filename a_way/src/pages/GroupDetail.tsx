import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  collection, doc, onSnapshot, query, where, 
  updateDoc, arrayUnion, addDoc, serverTimestamp, setDoc, getDocs
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Group, Schedule, UserProfile, Availability, ScheduleStatus, TravelMode } from '../types';
import { 
  Users, Calendar, Clock, MapPin, 
  Plus, ArrowRight, Loader2, 
  ChevronRight, Brain, Sparkles, 
  CheckCircle2, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { User } from 'firebase/auth';

import GroupChat from '../components/GroupChat';

export default function GroupDetail({ user }: { user: User }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [availability, setAvailability] = useState<Availability[]>([]);
  const [userAvailability, setUserAvailability] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [showScheduleCreate, setShowScheduleCreate] = useState(false);
  const [newScheduleDate, setNewScheduleDate] = useState('');
  const [activeTab, setActiveTab] = useState<'plans' | 'chat'>('plans');

  const timeBlocks = Array.from({ length: 18 }, (_, i) => `${i + 7}:00`); // 7:00 to 24:00

  useEffect(() => {
    if (!id) return;

    const unsubGroup = onSnapshot(doc(db, 'groups', id), async (snap) => {
      const data = snap.data() as Group;
      if (data) {
        setGroup({ id: snap.id, ...data });
        
        // Fetch members detailed info
        const qMembers = query(collection(db, 'users'), where('uid', 'in', data.members));
        const membersSnap = await getDocs(qMembers);
        setMembers(membersSnap.docs.map(d => d.data() as UserProfile));
      }
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `groups/${id}`);
    });

    const qSchedules = query(collection(db, 'schedules'), where('groupId', '==', id));
    const unsubSchedules = onSnapshot(qSchedules, (snap) => {
      setSchedules(snap.docs.map(d => ({ id: d.id, ...d.data() } as Schedule)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'schedules');
    });

    const unsubAvailability = onSnapshot(collection(db, `groups/${id}/availability`), (snap) => {
      const avList = snap.docs.map(d => d.data() as Availability);
      setAvailability(avList);
      
      const mine = avList.find(a => a.userId === user.uid);
      if (mine) setUserAvailability(mine.timeBlocks);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `groups/${id}/availability`);
    });

    return () => {
      unsubGroup();
      unsubSchedules();
      unsubAvailability();
    };
  }, [id, user.uid]);

  const toggleAvailability = async (time: string) => {
    if (!id) return;
    const newBlocks = userAvailability.includes(time) 
      ? userAvailability.filter(t => t !== time)
      : [...userAvailability, time];
    
    setUserAvailability(newBlocks);
    
    // Save to Firestore
    const avRef = doc(db, `groups/${id}/availability`, user.uid);
    await setDoc(avRef, {
      groupId: id,
      userId: user.uid,
      date: new Date().toISOString().split('T')[0], // Simplified: focusing on today/general
      timeBlocks: newBlocks
    });
  };

  const createSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !newScheduleDate) return;

    try {
      const scheduleData = {
        groupId: id,
        ownerId: user.uid,
        date: newScheduleDate,
        places: [],
        optimizedOrder: [],
        travelMode: TravelMode.TRANSIT,
        status: ScheduleStatus.PLANNING,
        createdAt: serverTimestamp()
      };
      const docRef = await addDoc(collection(db, 'schedules'), scheduleData);
      setShowScheduleCreate(false);
      navigate(`/schedule/${docRef.id}`);
    } catch (error) {
      console.error("Create schedule error:", error);
    }
  };

  if (loading || !group) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="animate-spin text-stone-200" size={48} />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-6 py-12 space-y-12">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-stone-400 font-bold text-[10px] uppercase tracking-widest">
            <Users size={12} />
            Group Space
          </div>
          <div className="flex items-center gap-3 group/name">
            {group.createdBy === user.uid ? (
              <div className="relative flex-1">
                <input
                  className="text-4xl sm:text-5xl font-display font-black tracking-tightest bg-transparent border-none p-0 focus:ring-0 w-full text-stone-900 placeholder:text-stone-200 transition-all cursor-text focus:placeholder:opacity-0 italic"
                  value={group.name}
                  placeholder="GROUP NAME"
                  onChange={(e) => {
                    setGroup({ ...group, name: e.target.value });
                  }}
                  onBlur={async () => {
                    if (id && group.name.trim()) {
                      await updateDoc(doc(db, 'groups', id), {
                        name: group.name
                      });
                    }
                  }}
                />
                <div className="absolute -bottom-2 left-0 w-12 h-1 bg-indigo-500 transition-all group-focus-within/name:w-full opacity-30" />
              </div>
            ) : (
              <h1 className="text-4xl sm:text-5xl font-display font-black tracking-tightest text-stone-900 italic uppercase">{group.name}</h1>
            )}
          </div>
          {group.createdBy === user.uid ? (
            <div className="group/edit relative mt-2">
              <textarea
                className="text-stone-500 text-sm max-w-sm w-full bg-transparent border-none focus:ring-0 p-0 resize-none overflow-hidden leading-relaxed font-bold placeholder:text-stone-300"
                value={group.description || ''}
                placeholder="어떤 모임인가요? 이곳에 설명을 적어주세요."
                onChange={(e) => {
                  const val = e.target.value;
                  setGroup({ ...group, description: val });
                }}
                onBlur={async () => {
                  if (id) {
                    await updateDoc(doc(db, 'groups', id), {
                      description: group.description
                    });
                  }
                }}
                rows={2}
              />
            </div>
          ) : (
            <p className="text-stone-500 text-sm font-medium max-w-sm leading-relaxed">{group.description || '함께 가고 싶은 장소를 공유하고 일정을 조율해보세요.'}</p>
          )}
        </div>

        <div className="flex flex-col gap-3 md:items-end">
          <div className="flex -space-x-2">
            {members.map(member => (
              <div 
                key={member.uid} 
                className="relative group cursor-pointer"
                onClick={() => navigate(`/profile/${member.uid}`)}
              >
                <img 
                  src={member.photoURL || undefined} 
                  alt={member.displayName} 
                  className="w-12 h-12 rounded-full border-4 border-white bg-stone-100 shadow-xl transition-transform hover:scale-110 hover:z-10" 
                />
              </div>
            ))}
          </div>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-indigo-500 bg-indigo-50 px-3 py-1 rounded-full">
            {members.length} Voyagers Online
          </p>
        </div>
      </header>

      <div className="space-y-16">
        {/* Availability Section - More compact */}
        <section className="space-y-6">
          <div className="flex items-center justify-between border-l-4 border-indigo-600 pl-4">
            <div className="space-y-0.5">
              <h3 className="text-xs font-black uppercase tracking-[0.3em] text-stone-900">Sync Frequency</h3>
              <p className="text-[10px] font-bold text-stone-400 uppercase tracking-widest leading-none">언제 만날 수 있나요?</p>
            </div>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-6 scrollbar-hide -mx-6 px-6">
            {timeBlocks.map(time => (
              <button
                key={time}
                onClick={() => toggleAvailability(time)}
                className={cn(
                  "flex-shrink-0 w-24 h-14 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all border flex items-center justify-center",
                  userAvailability.includes(time)
                    ? "bg-stone-900 border-stone-900 text-stone-50 shadow-2xl shadow-stone-200"
                    : "bg-white border-stone-100 text-stone-300 hover:border-stone-900 hover:text-stone-900"
                )}
              >
                {time}
              </button>
            ))}
          </div>
        </section>

        {/* Content Tabs */}
        <section className="space-y-8">
          <div className="flex items-center justify-between border-b-2 border-stone-100">
            <div className="flex gap-12">
              <button 
                onClick={() => setActiveTab('plans')}
                className={cn(
                  "relative py-4 text-[11px] font-black uppercase tracking-[0.4em] transition-all",
                  activeTab === 'plans' ? "text-stone-900" : "text-stone-300"
                )}
              >
                Plans
                {activeTab === 'plans' && <motion.div layoutId="activeTab" className="absolute bottom-[-2px] left-0 right-0 h-0.5 bg-indigo-600" />}
              </button>
              <button 
                onClick={() => setActiveTab('chat')}
                className={cn(
                  "relative py-4 text-[11px] font-black uppercase tracking-[0.4em] transition-all",
                  activeTab === 'chat' ? "text-stone-900" : "text-stone-300"
                )}
              >
                Chat
                {activeTab === 'chat' && <motion.div layoutId="activeTab" className="absolute bottom-[-2px] left-0 right-0 h-0.5 bg-indigo-600" />}
              </button>
            </div>
          </div>
          
          <div className="flex justify-start">
            {activeTab === 'plans' && (
              <button 
                onClick={() => setShowScheduleCreate(true)}
                className="group px-8 py-4 bg-stone-900 text-white rounded-[2rem] font-black uppercase tracking-widest flex items-center gap-3 hover:bg-indigo-600 transition-all shadow-2xl shadow-indigo-100 active:scale-95"
              >
                <Plus size={20} />
                <span className="text-xs">NEW MISSION</span>
              </button>
            )}
          </div>

          <div className="min-h-[400px]">
            {activeTab === 'plans' ? (
              <div className="grid grid-cols-1 gap-4">
                <AnimatePresence>
                  {schedules.map(schedule => (
                    <motion.div
                      layout
                      key={schedule.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={() => navigate(`/schedule/${schedule.id}`)}
                      className="group bg-white p-6 rounded-[2rem] border border-stone-100 hover:border-stone-900 transition-all cursor-pointer shadow-sm active:scale-[0.98] flex items-center gap-4"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 flex-shrink-0">
                        <Calendar size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[10px] font-mono font-bold text-indigo-400 uppercase tracking-widest">{schedule.date.replace(/-/g, '.')}</p>
                        <h4 className="text-xl font-display font-bold text-stone-900">{schedule.date} 나들이</h4>
                        <div className="flex items-center gap-3 mt-1">
                          <span className="text-[9px] font-black uppercase tracking-widest text-stone-400 flex items-center gap-1">
                            <MapPin size={10} /> {schedule.places.length} Places
                          </span>
                        </div>
                      </div>
                      <ArrowRight size={20} className="text-stone-200 group-hover:text-stone-900 transition-all" />
                    </motion.div>
                  ))}
                </AnimatePresence>

                {schedules.length === 0 && (
                  <div className="col-span-2 text-center py-20 bg-stone-50 rounded-[2.5rem] border-2 border-dashed border-stone-200">
                    <div className="max-w-xs mx-auto space-y-4">
                      <Calendar size={32} className="mx-auto text-stone-200" />
                      <p className="text-stone-400 text-xs font-medium">아직 계획된 나들이가 없습니다. <br/> "새로운 장소"를 눌러 시작해보세요!</p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="h-[600px]">
                <GroupChat groupId={id!} user={user} />
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Schedule Create Modal */}
      <AnimatePresence>
        {showScheduleCreate && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm"
              onClick={() => setShowScheduleCreate(false)}
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl p-8"
            >
              <form onSubmit={createSchedule} className="space-y-6">
                <div className="space-y-2">
                  <h2 className="text-2xl font-display italic tracking-tight">New Adventure</h2>
                  <p className="text-xs text-stone-400">언제 떠날까요?</p>
                </div>
                <input
                  type="date"
                  value={newScheduleDate}
                  onChange={(e) => setNewScheduleDate(e.target.value)}
                  className="w-full h-14 bg-stone-50 border border-stone-100 rounded-2xl px-4 focus:outline-none focus:ring-2 focus:ring-stone-900"
                  required
                />
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowScheduleCreate(false)}
                    className="flex-1 py-4 text-sm font-bold text-stone-400 hover:text-stone-900 transition-colors"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    className="flex-[2] py-4 bg-stone-900 text-stone-50 rounded-2xl font-bold hover:bg-stone-800 transition-all shadow-xl shadow-stone-200"
                  >
                    계획 생성
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function cn(...inputs: any[]) {
  return inputs.filter(Boolean).join(' ');
}
