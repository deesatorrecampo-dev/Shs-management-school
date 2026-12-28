import React, { useRef, useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { LearnerMessagesModule } from './modules/CommunityModules';
import { FacultyChatModule } from './modules/CoordinationAndFormsModules';

// Drag with finger or mouse; stays on screen. A drag does not count as a tap.
const useDrag = () => {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const start = useRef({ px: 0, py: 0, x: 0, y: 0, l: 0, t: 0, w: 0, h: 0 });
  const moved = useRef(false);
  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      start.current = { px: e.clientX, py: e.clientY, ...pos, l: r.left, t: r.top, w: r.width, h: r.height };
      moved.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const s = start.current;
      const dx = e.clientX - s.px, dy = e.clientY - s.py;
      if (Math.hypot(dx, dy) > 6) moved.current = true;
      if (!moved.current) return;
      const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
      setPos({ x: s.x + clamp(dx, -s.l, window.innerWidth - s.l - s.w), y: s.y + clamp(dy, -s.t, window.innerHeight - s.t - s.h) });
    },
  };
  return { style: { transform: `translate(${pos.x}px, ${pos.y}px)` }, handlers, moved };
};

interface Props { mode: 'admin' | 'teacher' | 'learner'; teacherId?: string; learnerId?: string; unread?: number; facultyUnread?: number }

export const ChatBubble: React.FC<Props> = ({ mode, teacherId, learnerId, unread = 0, facultyUnread = 0 }) => {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'learners' | 'faculty'>('learners');
  const button = useDrag();
  const panel = useDrag();
  return (
    <div className="no-print">
      {open && (
        <div role="dialog" aria-label="Chat" style={panel.style} className="gp-chat-panel fixed inset-2 z-[60] flex flex-col rounded-xl border border-[#cfdceb] bg-[#f6f9fe] shadow-2xl sm:left-auto sm:right-4 sm:w-[520px]">
          <div className="flex items-center gap-2 px-3 py-2">
            <div {...panel.handlers} className="flex flex-1 cursor-move touch-none justify-center py-3" aria-label="Drag to move chat">
              <span className="h-1.5 w-12 rounded-full bg-[#9fb1cc]" />
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-full p-2 text-[#0f2748]"><X className="h-5 w-5" /></button>
          </div>
          {mode !== 'learner' && (
            <div className="flex gap-2 border-b border-[#dde6f3] p-2">
              {(['learners', 'faculty'] as const).map((v) => (
                <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={`flex-1 rounded-lg py-2 text-sm font-bold ${view === v ? 'bg-[#0f2748] text-white' : 'text-[#0f2748]'}`}>
                  {v === 'learners' ? 'Learners' : 'Faculty'}
                  {v === 'faculty' && view !== 'faculty' && facultyUnread > 0 && <span className="ml-2 rounded-full bg-rose-600 px-1.5 text-xs text-white">{facultyUnread}</span>}
                </button>
              ))}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-auto p-2">
            {mode !== 'learner' && view === 'faculty'
              ? <FacultyChatModule compact mode={mode as 'admin' | 'teacher'} teacherId={teacherId} />
              : <LearnerMessagesModule compact mode={mode} teacherId={teacherId} learnerId={learnerId} />}
          </div>
        </div>
      )}
      <button type="button" {...button.handlers} style={button.style} onClick={() => { if (!button.moved.current) setOpen(!open); }} aria-label={open ? 'Close chat' : 'Open chat'} className={`${open ? '!hidden' : ''} fixed bottom-24 right-4 z-50 touch-none lg:bottom-4 flex h-14 items-center justify-center gap-2.5 rounded-full ${mode === 'learner' ? 'px-6' : 'w-14'} bg-[#0f2748] text-white shadow-lg`}>
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-5 w-5" />}
        {mode === 'learner' && <span className="text-[15px] font-bold">Chat Subject Teacher</span>}
        {!open && unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-rose-600 px-1.5 text-xs font-bold">{unread}</span>}
      </button>
    </div>
  );
};
