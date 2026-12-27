import React, { useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { LearnerMessagesModule } from './modules/CommunityModules';
import { FacultyChatModule } from './modules/CoordinationAndFormsModules';

interface Props { mode: 'admin' | 'teacher' | 'learner'; teacherId?: string; learnerId?: string; unread?: number }

export const ChatBubble: React.FC<Props> = ({ mode, teacherId, learnerId, unread = 0 }) => {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'learners' | 'faculty'>('learners');
  return (
    <div className="no-print">
      {open && (
        <div role="dialog" aria-label="Chat" className="fixed inset-x-2 bottom-20 top-16 z-40 flex flex-col rounded-xl border border-[#cfdceb] bg-[#f6f9fe] shadow-2xl sm:left-auto sm:right-4 sm:w-[420px]">
          {mode !== 'learner' && (
            <div className="flex gap-2 border-b border-[#dde6f3] p-2">
              {(['learners', 'faculty'] as const).map((v) => (
                <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={`flex-1 rounded-lg py-2 text-sm font-bold ${view === v ? 'bg-[#0f2748] text-white' : 'text-[#0f2748]'}`}>
                  {v === 'learners' ? 'Learners' : 'Faculty'}
                </button>
              ))}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-auto p-2">
            {mode !== 'learner' && view === 'faculty'
              ? <FacultyChatModule mode={mode as 'admin' | 'teacher'} teacherId={teacherId} />
              : <LearnerMessagesModule mode={mode} teacherId={teacherId} learnerId={learnerId} />}
          </div>
        </div>
      )}
      <button type="button" onClick={() => setOpen(!open)} aria-label={open ? 'Close chat' : 'Open chat'} className="fixed bottom-4 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#0f2748] text-white shadow-lg">
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        {!open && unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-rose-600 px-1.5 text-xs font-bold">{unread}</span>}
      </button>
    </div>
  );
};
