import { User } from 'firebase/auth';
import { signOut, db } from '../lib/firebase';
import { Link } from 'react-router-dom';
import { LogOut, Map as MapIcon, Users, Calendar, Bell } from 'lucide-react';
import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, updateDoc, doc, arrayUnion } from 'firebase/firestore';
import NotificationPanel from './NotificationPanel';

export default function Navbar({ user, onSignOut }: { user: User, onSignOut?: () => Promise<void> }) {
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'notifications'),
      where('toUserId', '==', user.uid),
      where('status', '==', 'pending')
    );
    const unsub = onSnapshot(q, (snap) => {
      setUnreadCount(snap.docs.length);
    });

    const qAccepted = query(
      collection(db, 'notifications'),
      where('fromUserId', '==', user.uid),
      where('type', '==', 'friend_request'),
      where('status', '==', 'accepted_by_secret')
    );
    const unsubAccepted = onSnapshot(qAccepted, async (snap) => {
      for (const d of snap.docs) {
        const notif = d.data();
        try {
          const myRef = doc(db, 'users', user.uid);
          await updateDoc(myRef, { friends: arrayUnion(notif.toUserId) });
          await updateDoc(doc(db, 'notifications', d.id), { status: 'accepted' });
        } catch (e) {
          console.error(e);
        }
      }
    });

    return () => {
      unsub();
      unsubAccepted();
    };
  }, [user]);

  const navLinks = [
    { to: '/dashboard', icon: Calendar, label: '홈' },
    { to: '/friends', icon: Users, label: '친구 추가' },
  ];

  return (
    <>
      {/* Mobile Top Header (Always visible in frame) */}
      <nav className="h-16 flex items-center justify-between px-6 sticky top-0 bg-white/70 backdrop-blur-lg z-50 border-b border-stone-100 flex-shrink-0">
        <Link to="/" className="font-display text-2xl font-black tracking-tightest text-stone-900 italic">A:WAY</Link>
        <div className="flex items-center gap-2">
          <button 
            onClick={() => setIsNotifOpen(true)}
            className="p-2.5 bg-stone-50 rounded-xl text-stone-400 hover:text-stone-900 transition-all relative"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-stone-900 text-white text-[8px] font-black flex items-center justify-center rounded-full border-2 border-white">
                {unreadCount}
              </span>
            )}
          </button>
          <button onClick={() => onSignOut ? onSignOut() : signOut()} className="p-2.5 bg-stone-50 rounded-xl text-stone-400 hover:text-stone-900 transition-all">
            <LogOut size={18} />
          </button>
        </div>
      </nav>

      <NotificationPanel isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} />

      {/* Mobile Bottom Navigation (Positioned absolute to stay in frame) */}
      <nav className="absolute bottom-8 left-6 right-6 h-16 bg-stone-900/95 backdrop-blur-xl rounded-[2rem] z-[100] flex items-center justify-around px-2 shadow-2xl">
        {navLinks.map(link => (
          <Link key={link.to} to={link.to} className="flex flex-col items-center gap-1 text-stone-400 px-4 py-2 hover:text-stone-50 transition-colors">
            <link.icon size={20} />
            <span className="text-[9px] font-black uppercase tracking-[0.1em]">{link.label}</span>
          </Link>
        ))}
        <Link to="/profile" className="flex flex-col items-center gap-1 text-stone-400 px-4 py-2 hover:text-stone-50 transition-colors">
          <div className="w-9 h-9 rounded-full overflow-hidden border-2 border-stone-800 shadow-inner">
             {user.photoURL ? (
               <img src={user.photoURL} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
             ) : (
               <div className="w-full h-full bg-stone-800 flex items-center justify-center font-bold text-[10px] text-stone-500 uppercase">ME</div>
             )}
          </div>
          <span className="text-[9px] font-black uppercase tracking-[0.1em]">마이페이지</span>
        </Link>
      </nav>
    </>
  );
}
