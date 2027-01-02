import React, { useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import { gradeLevelOf, GRADES, PROGRAMS, Grade } from '../utils/prospectus';
import type { Subject, TermId } from '../types/school';

const CATEGORIES: Subject['category'][] = ['Core', 'Applied', 'Specialized'];

/** Set grade, strands, terms and hours of many subjects at once, grouped by category. */
export const BulkSubjects: React.FC = () => {
  const { state, organizeSubjects } = useSchool();
  const [picked, setPicked] = useState<string[]>([]);
  const [only, setOnly] = useState(false); // show only subjects with no grade level
  const [grade, setGrade] = useState<Grade | ''>('');
  const [programs, setPrograms] = useState<string[]>([]);
  const [terms, setTerms] = useState<TermId[]>([]);
  const [hours, setHours] = useState('');
  const [pre, setPre] = useState('');

  const noGrade = state.subjects.filter((s) => !gradeLevelOf(state, s));
  const list = only ? noGrade : state.subjects;
  const flip = <T,>(all: T[], x: T) => (all.includes(x) ? all.filter((y) => y !== x) : [...all, x]);
  const apply = () => {
    // Only the boxes that were filled in are changed.
    const patch: Partial<Subject> = {
      ...(grade && { gradeLevel: grade, offeredTo: programs }),
      ...(terms.length && { terms: [...terms].sort() }),
      ...(hours && { hours: Math.max(0, Number(hours)) }),
      ...(pre.trim() && { prerequisite: pre.trim() }),
    };
    if (!picked.length || !Object.keys(patch).length) return window.alert('Tick at least one subject and fill in at least one box.');
    if (!window.confirm(`Apply to ${picked.length} subject(s)?`)) return;
    organizeSubjects(picked, patch);
    setPicked([]);
  };

  const field = 'w-full rounded-lg border border-[#cfdceb] bg-white px-3 py-2 text-sm';
  const check = 'flex items-center gap-1.5 text-xs font-bold text-[#334b6b]';
  return (
    <details className="w-full rounded-xl border border-[#d9e1ec] bg-white p-4">
      <summary className="cursor-pointer text-sm font-extrabold text-[#0f2748]">
        Organize subjects in bulk{noGrade.length > 0 && <span className="ml-2 rounded-full bg-amber-100 px-2 text-xs text-amber-900">{noGrade.length} not in the prospectus</span>}
      </summary>
      <div className="mt-3 space-y-3">
        <label className={check}><input type="checkbox" checked={only} onChange={(e) => { setOnly(e.target.checked); setPicked([]); }} />Show only subjects with no grade level</label>
        <div className="grid gap-3 lg:grid-cols-3">
          {CATEGORIES.map((c) => {
            const group = list.filter((s) => s.category === c).sort((a, b) => a.title.localeCompare(b.title));
            const all = group.length > 0 && group.every((s) => picked.includes(s.id));
            return (
              <div key={c} className="rounded-lg border border-[#e5ecf5] p-2">
                <label className={`${check} border-b pb-1`}>
                  <input type="checkbox" checked={all} onChange={() => setPicked((p) => (all ? p.filter((id) => !group.some((s) => s.id === id)) : [...new Set([...p, ...group.map((s) => s.id)])]))} />
                  {c} ({group.length})
                </label>
                <div className="max-h-56 overflow-y-auto">
                  {group.map((s) => (
                    <label key={s.id} className="flex items-start gap-1.5 py-1 text-xs">
                      <input type="checkbox" checked={picked.includes(s.id)} onChange={() => setPicked((p) => flip(p, s.id))} />
                      <span><b>{s.title}</b><br /><span className="text-[#5a6a86]">{[gradeLevelOf(state, s) ?? 'No grade', s.offeredTo?.join(', '), s.terms?.join(', '), s.hours && `${s.hours} hrs`].filter(Boolean).join(' · ')}</span></span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <select aria-label="Grade level" className={field} value={grade} onChange={(e) => { setGrade(e.target.value as Grade | ''); setPrograms([]); }}>
            <option value="">Grade: no change</option>
            {GRADES.map((g) => <option key={g}>{g}</option>)}
          </select>
          <input type="number" min={0} inputMode="numeric" className={field} placeholder="Required hours" value={hours} onChange={(e) => setHours(e.target.value)} />
          <input className={field} placeholder="Pre-requisite" value={pre} onChange={(e) => setPre(e.target.value)} />
        </div>
        {grade && (
          <div className="flex flex-wrap gap-3"><span className={check}>Strands (none ticked = all):</span>
            {PROGRAMS[grade].map((p) => <label key={p} className={check}><input type="checkbox" checked={programs.includes(p)} onChange={() => setPrograms((v) => flip(v, p))} />{p}</label>)}
          </div>
        )}
        <div className="flex flex-wrap gap-3"><span className={check}>Terms:</span>
          {(['T1', 'T2', 'T3'] as TermId[]).map((t) => <label key={t} className={check}><input type="checkbox" checked={terms.includes(t)} onChange={() => setTerms((v) => flip(v, t))} />{t}</label>)}
        </div>
        <button type="button" onClick={apply} className="gp-btn-navy rounded-lg px-5 py-2.5 text-xs font-extrabold">Apply to {picked.length} ticked</button>
      </div>
    </details>
  );
};
