import React, { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import type { LeaveRequest } from '../types/school';
import type { HeaderNotification } from './AppShell';
import { leaveLabel } from '../utils/leaveForm';

const nice = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const ackKey = (viewer: string | null, r: LeaveRequest) => `${viewer ?? 'admin'}|${r.id}|${r.status}|${r.correction?.at ?? ''}`;

export const isOpenLeave = (r: LeaveRequest) => r.status !== 'cancelled' && r.status !== 'disapproved';

/** Upcoming leaves this person oversees: all for the Admin and SHS Coordinator, own level for a Grade Leader. */
export function useOverseenLeaves(viewerId: string | null) {
  const { state } = useSchool();
  const me = state.teachers.find((t) => t.id === viewerId);
  const all = viewerId === null || me?.isShsCoordinator;
  const today = new Date().toLocaleDateString('en-CA');
  return (state.leaveRequests ?? [])
    .filter((r) => isOpenLeave(r) && r.teacherId !== viewerId && (all || me?.gradeLeaderLevel === r.gradeLevel))
    .filter((r) => r.correction || r.dates.some((d) => d >= today))
    .sort((a, b) => a.dates[0].localeCompare(b.dates[0]));
}

/** Leaves not yet acknowledged, or waiting for a correction to be answered. */
function useNewLeaves(viewerId: string | null) {
  return useOverseenLeaves(viewerId).filter((r) => r.correction || !r.acknowledged?.includes(ackKey(viewerId, r)));
}

const titleOf = (r: LeaveRequest, name: string) => (r.correction ? `${name} asks to correct a leave` : `${name} filed a leave`);
const detailOf = (r: LeaveRequest) =>
  `${leaveLabel(r.type, r.otherType)} · ${r.dates.map(nice).join(', ')}${r.correction ? ` · ${r.correction.note}` : ''}`;

/** Bell entries: leaves to acknowledge, plus news on the viewer's own leaves. */
export function useLeaveNotes(viewerId: string | null): HeaderNotification[] {
  const { state, getTeacherName } = useSchool();
  const today = new Date().toLocaleDateString('en-CA');
  const news: HeaderNotification[] = useNewLeaves(viewerId).map((r) => ({
    id: `leave-${ackKey(viewerId, r)}`, title: titleOf(r, getTeacherName(r.teacherId)), detail: detailOf(r), tone: 'alert', targetTab: 'leave',
  }));
  const own: HeaderNotification[] = (state.leaveRequests ?? [])
    .filter((r) => viewerId && r.teacherId === viewerId && r.status !== 'pending' && r.status !== 'cancelled' && r.dates.some((d) => d >= today))
    .map((r) => ({
      id: `leave-own-${r.id}-${r.status}`, title: `Your leave is ${r.status}`, detail: detailOf(r),
      tone: r.status === 'disapproved' ? 'alert' : 'info', targetTab: 'leave',
    }));
  return [...news, ...own];
}

/** Dashboard card with an Acknowledge button for each new leave. */
export const LeaveAlerts: React.FC<{ viewerId: string | null; onOpen: () => void }> = ({ viewerId, onOpen }) => {
  const { saveLeaveRequest, getTeacherName } = useSchool();
  const list = useNewLeaves(viewerId);
  const [showAll, setShowAll] = useState(false);
  if (!list.length) return null;
  return (
    <section aria-label="Leave requests" className="gp-card overflow-hidden border-2 border-amber-400">
      <h2 className="flex items-center gap-2 bg-amber-100 px-4 py-3 text-sm font-extrabold uppercase text-amber-900">
        <CalendarDays className="h-4 w-4" /> Leave requests · {list.length}
      </h2>
      <ul className="divide-y divide-[#eef2f8]">
        {(showAll ? list : list.slice(0, 5)).map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0 flex-1 text-xs text-[#334b6b]">
              <b className="block text-sm text-[#0f2748]">{titleOf(r, getTeacherName(r.teacherId))}</b>
              {r.gradeLevel} · {detailOf(r)}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onOpen} className="gp-btn-navy rounded-full px-3.5 py-1.5 text-xs font-extrabold">View &amp; substitute</button>
              {!r.correction && (
                <button type="button" onClick={() => saveLeaveRequest({ ...r, acknowledged: [...(r.acknowledged ?? []), ackKey(viewerId, r)] })}
                  className="gp-btn-line rounded-full px-3.5 py-1.5 text-xs font-bold">Acknowledge</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {list.length > 5 && <button type="button" onClick={() => setShowAll(!showAll)} className="w-full border-t border-[#eef2f8] py-2 text-xs font-bold text-[#14308f]">{showAll ? 'Show fewer' : `Show all ${list.length}`}</button>}
    </section>
  );
};
