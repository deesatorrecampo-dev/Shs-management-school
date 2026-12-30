import { ShieldAlert, CalendarDays, ClipboardCheck, FolderOpen, MessagesSquare, Users } from 'lucide-react';
import type { NavItem } from '../components/AppShell';

// Folds related modules into one expandable item so the sidebar stays short.
const FOLDERS = [
  { id: 'f-class', label: 'My Class', icon: Users, ids: ['adv-setup', 'adv-pins', 'status', 'parent-confirm'] },
  { id: 'f-record', label: 'Grading', icon: ClipboardCheck, ids: ['record', 'feedback', 'post', 'adv-summary', 'top'] },
  { id: 'f-monitor', label: 'Learner Monitoring', icon: ShieldAlert, ids: ['adv-anecdotal', 'adv-behavior', 'adv-guidance', 'adv-medical'] },
  { id: 'f-sched', label: 'Schedule & Program', icon: CalendarDays, ids: ['schedule', 'adv-program'] },
  { id: 'f-chat', label: 'Messages', icon: MessagesSquare, ids: ['messages', 'faculty-chat'] },
  { id: 'f-more', label: 'Records and tools', icon: FolderOpen, ids: ['dll', 'medical', 'calendar', 'notebook'] },
];

export function groupNav(items: NavItem[]): NavItem[] {
  const out = [...items];
  for (const f of FOLDERS) {
    const found = out.filter((i) => f.ids.includes(i.id)).sort((a, b) => f.ids.indexOf(a.id) - f.ids.indexOf(b.id));
    if (found.length < 2) continue;
    const alerts = found.reduce((n, i) => n + (i.badgeTone === 'alert' ? Number(i.badge) || 0 : 0), 0);
    const host = found.find((i) => i.group?.startsWith('My advisory')) ?? found[0];
    out.splice(Math.min(...found.map((i) => out.indexOf(i))), 0, {
      id: f.id, label: f.label, icon: f.icon, group: host.group,
      badge: alerts || undefined, badgeTone: alerts ? 'alert' : 'default',
      children: found.map((i) => ({ id: i.id, label: i.label, badge: i.badge, badgeTone: i.badgeTone })),
    });
    found.forEach((i) => out.splice(out.indexOf(i), 1));
  }
  // LIS Requests sits directly below Grading.
  const lis = out.findIndex((i) => i.id === 'adv-lis');
  if (lis >= 0 && out.some((i) => i.id === 'f-record')) {
    const [item] = out.splice(lis, 1);
    const grading = out.findIndex((i) => i.id === 'f-record');
    out.splice(grading + 1, 0, { ...item, group: out[grading].group });
  }
  return out;
}
