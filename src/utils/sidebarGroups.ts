import type { NavItem } from '../components/AppShell';

// Sidebar categories by purpose, most used first. An id that is not listed keeps its original heading.
const ADMIN: [string, string[]][] = [
  ['Home', ['overview']],
  ['Needs Action', ['lis-requests', 'proofs', 'medical']],
  ['Learners & Classes', ['users', 'learner-status', 'cs-sections', 'cs-subjects', 'cs-tagging', 'cs-advisers']],
  ['Academics', ['class-record', 'assessment-record', 'attendance', 'section-records', 'cmss', 'top']],
  ['Reports & Forms', ['lead-sf4', 'lead-enrollment', 'reports', 'id-generator']],
  ['Faculty', ['faculty-accounts', 'cs-leaders', 'lead-itl', 'lead-dll', 'lead-jdvp', 'leave']],
  ['Learner Support', ['anecdotal', 'behavior', 'guidance']],
  ['Communication', ['messages', 'faculty-chat', 'calendar', 'holidays', 'notebook']],
  ['System', ['signatories', 'settings', 'activity-logs', 'archives', 'com-lab']],
];

const TEACHER: [string, string[]][] = [
  ['Home', ['dashboard']],
  ['Daily Work', ['attendance', 'f-record', 'record', 'feedback', 'post', 'f-sched', 'schedule', 'adv-program', 'leave']],
  ['My Advisory', ['f-class', 'adv-setup', 'adv-pins', 'status', 'parent-confirm', 'adv-forms', 'adv-lis', 'adv-sf4', 'adv-summary', 'adv-cmss', 'f-monitor', 'adv-anecdotal', 'adv-behavior', 'adv-guidance', 'adv-medical', 'adv-jdvp']],
  ['Coordination', []], // every lead-* module
  ['Communication', ['f-chat', 'messages', 'faculty-chat']],
  ['Records & Tools', ['f-more', 'dll', 'medical', 'calendar', 'notebook', 'top']],
];

// Admin folders that carried a count: which module the count belongs to once unfolded.
const COUNT_GOES_TO: Record<string, string> = { monitoring: 'anecdotal', coordination: 'lead-dll', communication: 'faculty-chat' };

export function sidebarGroups(items: NavItem[]): { group: string; items: NavItem[] }[] {
  const admin = items.some((i) => i.id === 'overview');
  const map = admin ? ADMIN : TEACHER;
  // Tabbed folders stay as one button; other folders are unfolded into their modules.
  const flat: NavItem[] = items.flatMap((i) =>
    i.tabs || !i.children?.length
      ? [i]
      : i.children.map((c) => ({
          ...c,
          icon: i.icon,
          group: i.group,
          badge: c.badge ?? (COUNT_GOES_TO[i.id] === c.id ? i.badge : undefined),
          badgeTone: c.badgeTone ?? (COUNT_GOES_TO[i.id] === c.id ? i.badgeTone : undefined),
        }))
  );
  const nameOf = (i: NavItem) =>
    map.find(([, ids]) => ids.includes(i.id))?.[0] ?? (!admin && (i.id.startsWith('lead-') || i.id === 'ltop') ? 'Coordination' : i.group ?? 'More');
  const order = (i: NavItem) => {
    const at = map.flatMap(([, ids]) => ids).indexOf(i.id);
    return at < 0 ? 999 : at;
  };
  const names = [...new Set([...map.map(([n]) => n), ...flat.map(nameOf)])];
  return names
    .map((group) => ({ group, items: flat.filter((i) => nameOf(i) === group).sort((a, b) => order(a) - order(b)) }))
    .filter((g) => g.items.length);
}
