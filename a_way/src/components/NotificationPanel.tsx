import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, doc, updateDoc, arrayUnion, deleteDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { AppNotification, UserProfile } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { X, Check, XCircle, Bell, UserPlus, Calendar } from 'lucide-react';
import { cn } from '../lib/utils';

export default function NotificationPanel({ isOpen, onClose }: { isOpen: boolean, onClose: () => void }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  useEffect(() => {
    if (!auth.currentUser || !isOpen) return;

    const q = query(
      collection(db, 'notifications'),
      where('toUserId', '==', auth.currentUser.uid),
      where('status', '==', 'pending')
    );

    const unsub = onSnapshot(q, (snap) => {
      setNotifications(snap.docs.map(d => ({ id: d.id, ...d.data() } as AppNotification)));
    });

    return () => unsub();
  }, [isOpen]);

  const handleAction = async (notif: AppNotification, action: 'accept' | 'decline') => {
    if (!auth.currentUser) return;

    const notifRef = doc(db, 'notifications', notif.id);

    try {
      if (action === 'accept') {
        if (notif.type === 'friend_request') {
          // B (current user) accepts A's (fromUser) request.
          // Because A couldn't add B directly due to secret mode, 
          // B will add A to B's friends list (so they are friends).
          const myRef = doc(db, 'users', auth.currentUser.uid);
          await updateDoc(myRef, { friends: arrayUnion(notif.fromUserId) });
          // A will need to add B when A logs in, or we just rely on B adding A.
          // To fix the rule issue for A's document, we update the notification to 'accepted_by_secret'.
          // We will let A's dashboard read 'accepted_by_secret' and add B to A's list!
          await updateDoc(notifRef, { status: 'accepted_by_secret' });
          return; // Skip normal status update
        } else if (notif.type === 'friend_added_you') {
          const myRef = doc(db, 'users', auth.currentUser.uid);
          await updateDoc(myRef, { friends: arrayUnion(notif.fromUserId) });
        } else if (notif.type === 'schedule_invite') {
          const scheduleRef = doc(db, 'schedules', notif.data.scheduleId);
          await updateDoc(scheduleRef, { members: arrayUnion(auth.currentUser.uid) });
        }
        await updateDoc(notifRef, { status: 'accepted' });
      } else {
        await updateDoc(notifRef, { status: 'declined' });
      }
    } catch (error: any) {
      console.error('Error handling notification:', error);
      alert('오류가 발생했습니다: ' + error.message);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm z-[110]"
            onClick={onClose}
          />
          <motion.div 
            initial={{ opacity: 0, x: 300 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 300 }}
            className="fixed top-0 right-0 h-full w-80 bg-white shadow-2xl z-[120] border-l border-stone-100 flex flex-col"
          >
            <div className="p-6 border-b border-stone-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell size={18} className="text-stone-500" />
                <h2 className="text-lg font-display font-black italic">알림 센터</h2>
              </div>
              <button onClick={onClose} className="p-2 hover:bg-stone-50 rounded-full transition-colors">
                <X size={20} className="text-stone-400" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {notifications.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center opacity-30 gap-4 text-center">
                  <Bell size={48} className="text-stone-300" />
                  <p className="text-xs font-bold uppercase tracking-widest text-stone-400">새로운 알림이 없습니다.</p>
                </div>
              ) : (
                notifications.map(notif => (
                  <div key={notif.id} className="p-4 bg-stone-50 rounded-2xl border border-stone-100 space-y-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-full border-2 border-white overflow-hidden bg-stone-100 flex-shrink-0">
                         {notif.fromUserPhoto ? (
                           <img src={notif.fromUserPhoto} alt="" className="w-full h-full object-cover" />
                         ) : (
                           <div className="w-full h-full flex items-center justify-center text-[10px] font-black text-stone-400 bg-stone-100">
                             {notif.fromUserName[0]}
                           </div>
                         )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-stone-900 truncate">{notif.fromUserName}</p>
                        <p className="text-[10px] font-bold text-stone-400 uppercase tracking-widest mt-0.5">
                          {notif.type === 'friend_request' ? '친구 추가 요청' : notif.type === 'friend_added_you' ? '친구가 나를 추가함' : '일정 초대'}
                        </p>
                        {notif.type === 'friend_added_you' && (
                          <p className="text-[11px] text-stone-600 font-bold mt-1 bg-stone-100 px-2 py-1 rounded inline-block">
                            당신도 추가하시겠습니까?
                          </p>
                        )}
                        {notif.type === 'schedule_invite' && (
                          <p className="text-[11px] text-indigo-600 font-bold mt-1 bg-indigo-50 px-2 py-1 rounded inline-block">
                            {notif.data.scheduleTitle}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button 
                        onClick={() => handleAction(notif, 'accept')}
                        className="flex-1 py-2.5 bg-stone-900 text-white rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-stone-800 transition-all"
                      >
                        <Check size={14} />
                        {notif.type === 'friend_added_you' ? '나도 추가' : '수락'}
                      </button>
                      <button 
                        onClick={() => handleAction(notif, 'decline')}
                        className="flex-1 py-2.5 bg-stone-100 text-stone-400 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-stone-200 transition-all"
                      >
                        <X size={14} />
                        거절
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
