import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, addDoc, serverTimestamp, onSnapshot, doc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Group, UserProfile } from '../types';
import { Plus, Users, ArrowRight, Loader2, X, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { User } from 'firebase/auth';

export default function GroupsPage({ user }: { user: User }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;

    // Fetch User's groups
    const q = query(collection(db, 'groups'), where('members', 'array-contains', user.uid));
    const unsubscribeGroups = onSnapshot(q, (snap) => {
      setGroups(snap.docs.map(d => ({ id: d.id, ...d.data() } as Group)));
      setLoading(false);
    });

    // Fetch user's friends for group creation
    const unsubscribeFriends = onSnapshot(doc(db, 'users', user.uid), async (snap) => {
      const data = snap.data();
      if (data && data.friends && data.friends.length > 0) {
        const friendsQuery = query(collection(db, 'users'), where('uid', 'in', data.friends));
        const friendsSnap = await getDocs(friendsQuery);
        setFriends(friendsSnap.docs.map(d => d.data() as UserProfile));
      }
    });

    return () => {
      unsubscribeGroups();
      unsubscribeFriends();
    };
  }, [user]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;

    try {
      const groupData = {
        name: newGroupName.trim(),
        members: [user.uid, ...selectedFriends],
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      };
      const docRef = await addDoc(collection(db, 'groups'), groupData);
      setShowCreateModal(false);
      setNewGroupName('');
      setSelectedFriends([]);
      navigate(`/groups/${docRef.id}`);
    } catch (error) {
      console.error("Group creation error:", error);
    }
  };

  const toggleFriendSelection = (uid: string) => {
    setSelectedFriends(prev => 
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-12 space-y-12 pb-40">
      <header className="flex flex-col gap-4">
        <div className="space-y-1">
          <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-indigo-400">Collaboration</h2>
          <h1 className="text-4xl font-display font-black italic tracking-tightest">Your Universe</h1>
        </div>
        <button 
          onClick={() => setShowCreateModal(true)}
          className="w-full py-4 bg-stone-900 text-stone-50 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-stone-800 transition-all shadow-xl shadow-stone-200"
        >
          <Plus size={18} />
          새 그룹 만들기
        </button>
      </header>

      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="animate-spin text-stone-200" size={48} />
        </div>
      ) : groups.length > 0 ? (
        <div className="grid grid-cols-1 gap-6">
          {groups.map(group => (
            <div 
              key={group.id}
              onClick={() => navigate(`/groups/${group.id}`)}
              className="group relative bg-white border border-stone-100 rounded-[2.5rem] p-8 flex flex-col gap-6 shadow-sm hover:shadow-xl active:scale-[0.98] transition-all overflow-hidden"
            >
              <div className="absolute top-0 right-0 p-8 text-stone-50 opacity-10">
                 <Users size={80} />
              </div>

              <div className="space-y-1 relative">
                <p className="text-[10px] font-black text-indigo-500 uppercase tracking-widest leading-none">Group</p>
                <h3 className="text-3xl font-display font-extrabold italic tracking-tight text-stone-900 group-hover:text-indigo-600 transition-colors">{group.name}</h3>
              </div>

              <div className="flex items-center justify-between mt-auto">
                 <span className="text-[10px] font-black uppercase tracking-widest text-indigo-500 bg-indigo-50 px-3 py-1 rounded-full">
                   {group.members.length} Members
                 </span>
                 <ArrowRight size={20} className="text-stone-300 group-hover:text-stone-900 transition-all group-hover:translate-x-1" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-24 bg-stone-50 rounded-[3rem] border-2 border-dashed border-stone-200">
          <Users size={40} className="mx-auto text-stone-200 mb-4" />
          <p className="text-stone-400 text-sm font-medium mb-8">참여 중인 그룹이 없습니다.</p>
          <button 
            onClick={() => setShowCreateModal(true)}
            className="px-8 py-4 bg-stone-900 text-stone-50 rounded-2xl font-bold text-sm hover:bg-stone-800 transition-all shadow-xl"
          >
            첫 그룹 만들기
          </button>
        </div>
      )}

      {/* Create Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm"
              onClick={() => setShowCreateModal(false)}
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl p-8 overflow-hidden"
            >
              <button 
                onClick={() => setShowCreateModal(false)}
                className="absolute top-4 right-4 p-2 hover:bg-stone-100 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
              
              <form onSubmit={handleCreateGroup} className="space-y-6">
                <div className="space-y-2">
                  <h2 className="text-2xl font-display italic">Create New Group</h2>
                  <p className="text-sm text-stone-500">함께 계획을 세울 친구들을 선택하세요.</p>
                </div>

                <div className="space-y-4">
                  <input
                    type="text"
                    placeholder="그룹 이름 (예: 동네 친구들)"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    required
                    className="w-full h-12 bg-stone-50 border border-stone-100 rounded-xl px-4 focus:outline-none focus:border-stone-900 transition-colors"
                  />

                  <div className="space-y-2">
                    <label className="text-[10px] uppercase font-bold tracking-widest text-stone-400 px-1">친구 초대 ({selectedFriends.length})</label>
                    <div className="max-h-48 overflow-y-auto space-y-2 pr-2">
                      {friends.length > 0 ? friends.map(friend => (
                        <button
                          key={friend.uid}
                          type="button"
                          onClick={() => toggleFriendSelection(friend.uid)}
                          className={cn(
                            "w-full flex items-center justify-between p-3 rounded-xl border transition-all",
                            selectedFriends.includes(friend.uid) 
                              ? "bg-stone-900 border-stone-900 text-stone-50" 
                              : "bg-white border-stone-100 text-stone-900 hover:border-stone-300"
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <img src={friend.photoURL || undefined} alt="" className="w-8 h-8 rounded-full border border-stone-200" />
                            <span className="text-sm font-medium">{friend.displayName}</span>
                          </div>
                          {selectedFriends.includes(friend.uid) && <Check size={16} />}
                        </button>
                      )) : (
                        <div className="text-center py-8 text-stone-400 text-xs">
                          초대할 친구가 없습니다. <br/> 먼저 친구를 추가해주세요!
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!newGroupName.trim()}
                  className="w-full py-4 bg-stone-900 text-stone-50 rounded-xl font-bold hover:bg-stone-800 transition-all disabled:opacity-50"
                >
                  그룹 생성하기
                </button>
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
