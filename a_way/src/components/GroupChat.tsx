import React, { useState, useEffect, useRef } from 'react';
import { collection, addDoc, query, orderBy, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Message, UserProfile } from '../types';
import { Send, User as UserIcon } from 'lucide-react';
import { User } from 'firebase/auth';

export default function GroupChat({ groupId, user }: { groupId: string, user: User }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = query(
      collection(db, `groups/${groupId}/messages`),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      setMessages(snap.docs.map(d => ({ id: d.id, ...d.data() } as Message)));
    });

    return () => unsubscribe();
  }, [groupId]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    const content = newMessage.trim();
    setNewMessage('');

    await addDoc(collection(db, `groups/${groupId}/messages`), {
      groupId,
      senderId: user.uid,
      senderName: user.displayName || 'Traveler',
      senderPhoto: user.photoURL || '',
      content,
      timestamp: serverTimestamp()
    });
  };

  return (
    <div className="flex flex-col h-full bg-white border border-stone-200 rounded-3xl overflow-hidden shadow-xl">
      <div className="p-4 border-b border-stone-100 flex items-center justify-between bg-stone-50/50">
        <h3 className="text-xs font-bold uppercase tracking-widest text-stone-400">Group Chat</h3>
        <span className="text-[10px] font-mono text-stone-300">{messages.length} messages</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg, idx) => {
          const isMe = msg.senderId === user.uid;
          return (
            <div key={msg.id || idx} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
              <div className={`flex gap-2 max-w-[85%] ${isMe ? 'flex-row-reverse' : ''}`}>
                <div className="flex-shrink-0">
                  {msg.senderPhoto ? (
                    <img src={msg.senderPhoto} alt="" className="w-8 h-8 rounded-full border border-stone-100" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-stone-400">
                      <UserIcon size={12} />
                    </div>
                  )}
                </div>
                <div>
                  {!isMe && <p className="text-[10px] text-stone-400 ml-1 mb-1 font-bold">{msg.senderName}</p>}
                  <div className={`px-4 py-2 rounded-2xl text-sm shadow-sm ${
                    isMe 
                      ? 'bg-stone-900 text-stone-50 rounded-tr-none' 
                      : 'bg-stone-50 text-stone-900 border border-stone-100 rounded-tl-none'
                  }`}>
                    {msg.content}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={scrollRef} />
      </div>

      <form onSubmit={sendMessage} className="p-4 border-t border-stone-100 bg-stone-50/50">
        <div className="relative">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="메시지를 입력하세요..."
            className="w-full h-12 bg-white border border-stone-200 rounded-full pl-4 pr-12 text-sm focus:outline-none focus:ring-2 focus:ring-stone-900 transition-all shadow-sm"
          />
          <button
            type="submit"
            className="absolute right-1 top-1 bottom-1 w-10 bg-stone-900 text-stone-50 rounded-full flex items-center justify-center hover:bg-stone-800 transition-colors"
          >
            <Send size={16} />
          </button>
        </div>
      </form>
    </div>
  );
}
