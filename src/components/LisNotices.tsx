import { CheckCircle2, AlertTriangle } from 'lucide-react';
import React, { useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import type { HeaderNotification } from './AppShell';

const NOTIFY = ['Submitted', 'Approved by Division Planning Officer', 'Completed', 'Returned for Correction'];

/** The adviser's LIS requests that were approved, completed or returned in the last 30 days. */
export function useLisNotes(teacherId: string, targetTab: string): HeaderNotification[] {
  const { state } = useSchool();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  return (state.lisRequests ?? [])
    .filter((r) => r.teacherId === teacherId && NOTIFY.includes(r.status) && (r.history[r.history.length - 1]?.at ?? '') >= since)
    .sort((a, b) => b.history[b.history.length - 1].at.localeCompare(a.history[a.history.length - 1].at))
    .map((r) => ({
      id: `lis-${r.id}-${r.history.length}`,
      title: r.status === 'Submitted' ? `Thank you! LIS request ${r.code} was submitted` : `LIS request ${r.code}: ${r.status}`,
      detail: [r.learners.map((l) => l.lastName ?? l.name).join(', '), r.remarks].filter(Boolean).join(' · '),
      tone: r.status === 'Returned for Correction' ? 'alert' : 'info',
      targetTab,
    }));
}

const KEY = 'gp-lis-notices-opened';
const readOpened = (): string[] => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; }
};

/** Dashboard cards. An opened card stays hidden on this device until the request gets a new update. */
export const LisNotices: React.FC<{ notes: HeaderNotification[]; onOpen: () => void }> = ({ notes, onOpen }) => {
  const [opened, setOpened] = useState(readOpened);
  const open = (id: string) => {
    const next = [...opened, id].slice(-200);
    setOpened(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
    onOpen();
  };
  return (
  <>
    {notes.filter((n) => !opened.includes(n.id)).map((n) => (
      <button key={n.id} type="button" onClick={() => open(n.id)}
        className={`flex w-full items-start gap-2 rounded-2xl border p-3 text-left ${n.tone === 'alert' ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-emerald-300 bg-emerald-50 text-emerald-900'}`}>
        {n.tone === 'alert' ? <AlertTriangle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
        <span className="min-w-0 break-words text-xs">
          <b className="block">{n.title}</b>
          {n.detail}
        </span>
      </button>
    ))}
  </>
  );
};
