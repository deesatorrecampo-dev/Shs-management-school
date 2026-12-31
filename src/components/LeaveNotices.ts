import { useSchool } from '../context/SchoolContext';
import type { HeaderNotification } from './AppShell';

const UPDATE = { noted: 'was noted by the Grade Leader', recommended: 'was recommended for approval', approved: 'was approved', disapproved: 'was disapproved' };

/** Bell updates on the teacher's own leave, kept until the last leave date has passed. */
export function useLeaveUpdates(teacherId: string, targetTab: string): HeaderNotification[] {
  const { state } = useSchool();
  const today = new Date().toLocaleDateString('en-CA');
  return (state.leaveRequests ?? []).flatMap((r) => {
    if (r.teacherId !== teacherId || r.status === 'pending' || r.status === 'cancelled') return [];
    const last = r.dates[r.dates.length - 1] ?? '';
    if (last < today) return [];
    return [{
      id: `myleave-${r.id}-${r.status}`,
      title: `Your leave ${UPDATE[r.status]}`,
      detail: r.dates.join(', '),
      tone: r.status === 'disapproved' ? 'alert' as const : 'info' as const,
      targetTab,
    }];
  });
}
