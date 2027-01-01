import { useSyncExternalStore } from 'react';
import { useSchool } from '../context/SchoolContext';
import type { Section } from '../types/school';

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const memory: Record<string, string> = {};
const read = (teacherId: string) => {
  try { return memory[teacherId] ?? localStorage.getItem(`advisory:${teacherId}`) ?? ''; } catch { return memory[teacherId] ?? ''; }
};

/** A teacher may advise several sections. `section` is the one currently being viewed. */
export function useAdvisory(teacherId: string) {
  const { state } = useSchool();
  const picked = useSyncExternalStore(subscribe, () => read(teacherId));
  const sections = state.advisers
    .filter((a) => a.teacherId === teacherId)
    .map((a) => state.sections.find((s) => s.id === a.sectionId))
    .filter((s): s is Section => Boolean(s));
  const section = sections.find((s) => s.id === picked) ?? sections[0];
  const select = (sectionId: string) => {
    memory[teacherId] = sectionId;
    try { localStorage.setItem(`advisory:${teacherId}`, sectionId); } catch { /* storage blocked */ }
    listeners.forEach((fn) => fn());
  };
  return { sections, section, select };
}
