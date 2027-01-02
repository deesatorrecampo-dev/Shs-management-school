import React, { useState } from 'react';
import type { LeaveRequest } from '../types/school';
import { Modal } from './Modal';

const field = 'w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm font-semibold text-[#0f2748]';

/** The filer asks for new dates or another change. `check` returns what is wrong with the dates, if anything. */
export const LeaveCorrectionModal: React.FC<{
  request: LeaveRequest;
  check: (dates: string[]) => string;
  onSend: (correction: NonNullable<LeaveRequest['correction']>) => void;
  onClose: () => void;
}> = ({ request, check, onSend, onClose }) => {
  const [dates, setDates] = useState(request.correction?.dates ?? request.dates);
  const [note, setNote] = useState(request.correction?.note ?? '');
  const [error, setError] = useState('');
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = [...new Set(dates.filter(Boolean))].sort();
    const problem = !clean.length ? 'Add at least one date.' : !note.trim() ? 'Say what needs to be corrected.' : check(clean);
    if (problem) return setError(problem);
    onSend({ dates: clean, note: note.trim(), at: new Date().toISOString() });
  };
  return (
    <Modal open title="Request correction" subtitle="Your Grade Leader or SHS Coordinator will apply it." onClose={onClose}>
      <form onSubmit={send} className="space-y-3">
        {dates.map((d, i) => (
          <div key={i} className="flex items-center gap-2">
            <input type="date" aria-label={`Date ${i + 1}`} value={d} onChange={(e) => setDates(dates.map((x, n) => (n === i ? e.target.value : x)))} className={field} />
            <button type="button" onClick={() => setDates(dates.filter((_, n) => n !== i))} className="rounded-full border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">Remove</button>
          </div>
        ))}
        <button type="button" onClick={() => setDates([...dates, ''])} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">+ Add date</button>
        <label className="block text-xs font-bold text-[#334b6b]">What needs to be corrected?
          <textarea value={note} maxLength={200} rows={2} onChange={(e) => setNote(e.target.value)} className={field} />
        </label>
        {error && <p role="alert" className="text-xs font-bold text-rose-700">{error}</p>}
        <button type="submit" className="gp-btn-navy w-full rounded-xl py-3 text-sm font-extrabold">Send correction request</button>
      </form>
    </Modal>
  );
};
