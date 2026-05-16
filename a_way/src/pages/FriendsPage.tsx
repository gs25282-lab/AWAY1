import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, doc, updateDoc, arrayUnion, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile } from '../types';
import { Search, UserPlus, UserCheck, Loader2, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';

export default function FriendsPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [recommendations, setRecommendations] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    if (!auth.currentUser) return;

    const unsubscribe = onSnapshot(doc(db, 'users', auth.currentUser.uid), async (snap) => {
      const data = snap.data();
      let friendIds: string[] = [];
      if (data && data.friends && data.friends.length > 0) {
        friendIds = data.friends;
        try {
          const friendsQuery = query(collection(db, 'users'), where('uid', 'in', data.friends.slice(0, 10)));
          const friendsSnap = await getDocs(friendsQuery);
          const friendsList = friendsSnap.docs.map(d => d.data() as UserProfile);
          setFriends(friendsList);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'users');
        }
      } else {
        setFriends([]);
      }
      
      // Fetch recommendations
      try {
        const recQuery = query(collection(db, 'users'), where('uid', 'not-in', [auth.currentUser.uid, ...friendIds].slice(0, 10)));
        const recSnap = await getDocs(recQuery);
        setRecommendations(recSnap.docs.map(d => d.data() as UserProfile));
      } catch (err) {
        console.warn("Recs suppressed due to query limits or permissions");
      }
      
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${auth.currentUser?.uid}`);
    });

    return () => unsubscribe();
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const term = searchTerm.trim().toUpperCase();
    if (!term) return;
    setSearching(true);

    try {
      // 1. Try search by Friend Code (exact match)
      let q = query(collection(db, 'users'), where('friendCode', '==', term));
      let snap = await getDocs(q);
      
      if (snap.empty) {
        // 2. Try search by Email
        q = query(collection(db, 'users'), where('email', '==', searchTerm.trim().toLowerCase()));
        snap = await getDocs(q);
      }

      const results = snap.docs
        .map(d => d.data() as UserProfile)
        .filter(u => u.uid !== auth.currentUser?.uid);
      setSearchResults(results);
    } catch (error) {
      console.error("Search error:", error);
    } finally {
      setSearching(false);
    }
  };

  const sendFriendRequest = async (friendUid: string) => {
    if (!auth.currentUser) return;
    
    try {
      const myDocSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
      const myDisplayName = myDocSnap.data()?.displayName || auth.currentUser.displayName || '누군가';
      const myPhotoURL = myDocSnap.data()?.photoURL || auth.currentUser.photoURL || '';

      const notifRef = doc(collection(db, 'notifications'));
      await setDoc(notifRef, {
        id: notifRef.id,
        toUserId: friendUid,
        fromUserId: auth.currentUser.uid,
        fromUserName: myDisplayName,
        fromUserPhoto: myPhotoURL,
        type: 'friend_request',
        status: 'pending',
        createdAt: serverTimestamp()
      });
      alert('친구 요청을 보냈습니다.');
      setSearchResults([]);
      setSearchTerm('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'notifications');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-12 space-y-12">
      <header className="space-y-1">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-stone-400">Social</h2>
        <h1 className="text-4xl font-display italic">Friends</h1>
      </header>

      <section className="space-y-4">
        <form onSubmit={handleSearch} className="relative">
          <input
            type="text"
            placeholder="이메일 또는 고유 코드로 친구 찾기..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-14 bg-white border border-stone-200 rounded-2xl px-12 focus:outline-none focus:ring-2 focus:ring-stone-900 transition-all font-bold"
          />
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={20} />
          {searching && <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 text-stone-400 animate-spin" size={20} />}
        </form>

        <AnimatePresence>
          {searchResults.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-stone-900 text-stone-50 p-4 rounded-2xl space-y-4"
            >
              <h3 className="text-xs font-bold uppercase tracking-widest text-stone-500 px-2">검색 결과</h3>
              {searchResults.map(result => (
                <div key={result.uid} className="flex items-center justify-between bg-stone-800 p-3 rounded-xl">
                    <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate(`/profile/${result.uid}`)}>
                      <img src={result.photoURL || undefined} alt="" className="w-10 h-10 rounded-full border border-stone-700" />
                      <div>
                        <p className="font-bold">{result.displayName}</p>
                      </div>
                    </div>
                  <button
                    onClick={() => sendFriendRequest(result.uid)}
                    disabled={friends.some(f => f.uid === result.uid)}
                    className="flex items-center gap-2 bg-stone-50 text-stone-900 px-4 py-2 rounded-full font-bold text-sm hover:bg-stone-200 transition-all disabled:opacity-50"
                  >
                    {friends.some(f => f.uid === result.uid) ? <UserCheck size={16} /> : <UserPlus size={16} />}
                    {friends.some(f => f.uid === result.uid) ? '이미 친구' : '친구 추가'}
                  </button>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <section className="space-y-6">
        <div className="flex items-center gap-2 px-1">
          <Sparkles size={16} className="text-pink-500" />
          <h3 className="text-xs font-bold uppercase tracking-widest text-stone-400">Recommended Voyagers</h3>
        </div>
        <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide -mx-6 px-6">
          {recommendations.map(rec => (
            <div key={rec.uid} className="flex-shrink-0 w-40 bg-white p-5 rounded-[2rem] border border-stone-100 shadow-sm flex flex-col items-center gap-3 text-center">
              <div className="cursor-pointer" onClick={() => navigate(`/profile/${rec.uid}`)}>
                <img src={rec.photoURL || undefined} alt="" className="w-16 h-16 rounded-full border-2 border-stone-50" />
                <div className="space-y-1 mt-3">
                  <p className="font-bold text-stone-900 text-sm truncate w-24">{rec.displayName}</p>
                </div>
              </div>
              <button 
                onClick={() => sendFriendRequest(rec.uid)}
                className="w-full py-2 bg-pink-500 text-white rounded-full text-[10px] font-black uppercase tracking-widest shadow-lg shadow-pink-100 active:scale-95 transition-all"
              >
                Add Friend
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-6">
        <h3 className="text-xs font-bold uppercase tracking-widest text-stone-400">내 친구 목록 ({friends.length})</h3>
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="animate-spin text-stone-300" size={32} />
          </div>
        ) : friends.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {friends.map(friend => (
              <div 
                key={friend.uid} 
                onClick={() => navigate(`/profile/${friend.uid}`)}
                className="flex items-center gap-4 bg-white p-4 rounded-2xl border border-stone-100 shadow-sm cursor-pointer hover:shadow-md active:scale-[0.98] transition-all"
              >
                <img src={friend.photoURL || undefined} alt="" className="w-12 h-12 rounded-full border border-stone-100" />
                <div className="flex-1">
                  <p className="font-bold text-stone-900">{friend.displayName}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-24 bg-white rounded-3xl border border-dashed border-stone-200">
            <p className="text-stone-400">아직 친구가 없습니다. 이메일로 친구를 찾아보세요!</p>
          </div>
        )}
      </section>
    </div>
  );
}
