import React, { useState, useEffect, useRef } from 'react';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { Message } from '../types';
import { Send, User, Sparkles } from 'lucide-react';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

interface ScheduleChatProps {
  scheduleId: string;
  onClose?: () => void;
}

export default function ScheduleChat({ scheduleId, onClose }: ScheduleChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'schedules', scheduleId, 'messages'),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      setMessages(snap.docs.map(d => ({ id: d.id, ...d.data() } as Message)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `schedules/${scheduleId}/messages`);
    });

    return () => unsubscribe();
  }, [scheduleId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !auth.currentUser) return;

    const msgContent = newMessage.trim();
    setNewMessage('');

    try {
      await addDoc(collection(db, 'schedules', scheduleId, 'messages'), {
        scheduleId,
        senderId: auth.currentUser.uid,
        senderName: auth.currentUser.displayName || '익명의 동료',
        senderPhoto: auth.currentUser.photoURL || '',
        content: msgContent,
        timestamp: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `schedules/${scheduleId}/messages`);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-[2rem] overflow-hidden border border-stone-100 shadow-xl">
      {/* Header */}
      <div className="p-4 bg-stone-900 text-white flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-white/10 rounded-xl">
            <Sparkles size={16} className="text-pink-400" />
          </div>
          <div>
            <h3 className="text-xs font-black uppercase tracking-widest italic">나들이 채팅</h3>
            <p className="text-[8px] font-bold text-stone-400 uppercase tracking-widest">일정 동료와 대화하세요</p>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-6 space-y-4 bg-stone-50/50"
      >
        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "flex flex-col max-w-[80%] space-y-1",
                msg.senderId === auth.currentUser?.uid ? "ml-auto items-end" : "mr-auto items-start"
              )}
            >
              <div className="flex items-center gap-1.5 px-1">
                <span className="text-[9px] font-black uppercase text-stone-300 tracking-widest">{msg.senderName}</span>
              </div>
              <div
                className={cn(
                  "px-4 py-2.5 rounded-2xl text-xs font-medium shadow-sm",
                  msg.senderId === auth.currentUser?.uid
                    ? "bg-stone-900 text-white rounded-tr-none"
                    : "bg-white text-stone-900 border border-stone-100 rounded-tl-none"
                )}
              >
                {msg.content}
              </div>
              {msg.timestamp && (
                <span className="text-[8px] font-black text-stone-300 uppercase tracking-widest px-1">
                  {format(msg.timestamp.toDate(), 'HH:mm')}
                </span>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        {messages.length === 0 && !loading && (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-30">
            <Sparkles size={32} />
            <p className="text-[10px] font-black uppercase tracking-widest">채팅을 시작해보세요!</p>
          </div>
        )}
      </div>

      {/* Input */}
      <form onSubmit={sendMessage} className="p-4 bg-white border-t border-stone-100">
        <div className="relative">
          <input
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="동료에게 메시지 보내기..."
            className="w-full bg-stone-50 border border-stone-100 rounded-[1.5rem] py-3 pl-4 pr-12 text-xs font-medium focus:ring-0 focus:border-stone-200 outline-none placeholder:text-stone-300"
          />
          <button
            type="submit"
            className="absolute right-2 top-1.5 p-2 bg-stone-900 text-white rounded-full hover:bg-stone-800 transition-all active:scale-90"
          >
            <Send size={14} />
          </button>
        </div>
      </form>
    </div>
  );
}
