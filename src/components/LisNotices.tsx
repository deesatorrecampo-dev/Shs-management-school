import { CheckCircle2, AlertTriangle } from 'lucide-react';
import React, { useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import type { HeaderNotification } from './AppShell';
import { sf4ManualMonths } from '../utils/sf4';

const NOTIFY = ['Approved by Division Planning Officer', 'Completed', 'Returned for Correction'];

/** The adviser's LIS requests that were approved, completed or returned in the last 30 days. */
export function useLisNotes(teacherId: string, targetTab: string, sf4Tab: string): HeaderNotification[] {
  const { state } = useSchool();
  // Manual SF4 months up to this month that the adviser has not typed yet.
  const today = new Date().toLocaleDateString('en-CA');
  const sectionId = state.advisers.find((a) => a.teacherId === teacherId)?.sectionId;
  const due = sectionId && state.learners.some((l) => l.sectionId === sectionId)
    ? sf4ManualMonths(state).filter((m) => m <= today.slice(0, 7) && !state.sf4Manual?.[`${sectionId}|${m}`])
    : [];
  const sf4: HeaderNotification[] = due.length ? [{
    id: `sf4-${due.join()}-${today}`, // comes back the next day until the figures are saved
    title: 'SF4 needs your manual input (Term 2)',
    detail: due.map((m) => new Date(`${m}-15`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })).join(', '),
    tone: 'alert',
    targetTab: sf4Tab,
  }] : [];
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  return [...sf4, ...(state.lisRequests ?? [])
    .filter((r) => r.teacherId === teacherId && NOTIFY.includes(r.status) && (r.history[r.history.length - 1]?.at ?? '') >= since)
    .sort((a, b) => b.history[b.history.length - 1].at.localeCompare(a.history[a.history.length - 1].at))
    .map((r) => ({
      id: `lis-${r.id}-${r.history.length}`,
      title: `LIS request ${r.code}: ${r.status}`,
      detail: [r.learners.map((l) => l.lastName ?? l.name).join(', '), r.remarks].filter(Boolean).join(' · '),
      tone: r.status === 'Returned for Correction' ? 'alert' : 'info',
      targetTab,
    } as HeaderNotification))];
}

const KEY = 'gp-lis-notices-opened';
const readOpened = (): string[] => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; }
};

/** Dashboard cards. An opened card stays hidden on this device until the request gets a new update. */
export const LisNotices: React.FC<{ notes: HeaderNotification[]; onOpen: (tab: string) => void }> = ({ notes, onOpen }) => {
  const [opened, setOpened] = useState(readOpened);
  const open = (id: string, tab: string) => {
    const next = [...opened, id].slice(-200);
    setOpened(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
    onOpen(tab);
  };
  return (
  <>
    {notes.filter((n) => !opened.includes(n.id)).map((n) => (
      <button key={n.id} type="button" onClick={() => open(n.id, n.targetTab ?? '')}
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
