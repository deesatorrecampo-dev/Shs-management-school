import React, { useState } from 'react';
import { useSchool } from '../../context/SchoolContext';
import type { TermId } from '../../types/school';

const BANDS = [
  { label: '90–100', min: 90 },
  { label: '85–89', min: 85 },
  { label: '80–84', min: 80 },
  { label: '75–79', min: 75 },
  { label: 'Below 75', min: 0 },
];

interface Row { key: string; grade: string; section: string; subject: string; teacher: string; counts: number[][]; total: number; sum: number; enrolled: number; }

/** Curriculum Management Support System summary: how many learners fall in each rating range. Read-only. */
export const CmssReport: React.FC = () => {
  const { state, activeTerm, getSectionName, getSubjectById, getTeacherName } = useSchool();
  const [term, setTerm] = useState<TermId>(activeTerm);
  const [level, setLevel] = useState('All');

  const sex = new Map(state.learners.map((l) => [l.id, String(l.gender).toLowerCase().startsWith('f') ? 1 : 0]));
  const posted = new Map(state.postedGrades.filter((p) => p.termId === term).map((p) => [`${p.assignmentId}::${p.learnerId}`, p]));
  const levels = [...new Set(state.sections.map((s) => s.gradeLevel))].sort();

  const rows: Row[] = state.assignments
    .flatMap((a) => {
      const section = state.sections.find((s) => s.id === a.sectionId);
      if (!section || (level !== 'All' && section.gradeLevel !== level)) return [];
      const grades = [...posted.values()].filter((p) => p.assignmentId === a.id && sex.has(p.learnerId));
      if (!grades.length) return [];
      const counts = BANDS.map(() => [0, 0]);
      grades.forEach((p) => { counts[BANDS.findIndex((b) => p.finalGrade >= b.min)][sex.get(p.learnerId)!]++; });
      return [{
        key: a.id, grade: section.gradeLevel, section: getSectionName(a.sectionId), subject: getSubjectById(a.subjectId)?.title ?? 'Subject',
        teacher: getTeacherName(a.teacherId), counts, total: grades.length, sum: grades.reduce((s, p) => s + p.finalGrade, 0),
        enrolled: state.learners.filter((l) => l.sectionId === a.sectionId).length,
      }];
    })
    .sort((a, b) => a.grade.localeCompare(b.grade) || a.section.localeCompare(b.section) || a.subject.localeCompare(b.subject));

  const totals = BANDS.map((_, i) => [0, 1].map((g) => rows.reduce((s, r) => s + r.counts[i][g], 0)));
  const total = rows.reduce((s, r) => s + r.total, 0);
  const mean = (sum: number, n: number) => (n ? (sum / n).toFixed(2) : '');

  const download = () => {
    const q = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
    const head = ['Grade', 'Section', 'Subject', 'Teacher', ...BANDS.flatMap((b) => [`${b.label} M`, `${b.label} F`]), 'With grade', 'Enrolled', 'Mean'];
    const body = rows.map((r) => [r.grade, r.section, r.subject, r.teacher, ...r.counts.flat(), r.total, r.enrolled, mean(r.sum, r.total)]);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...body].map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' }));
    link.download = `CMSS-${term}-${state.meta.schoolYear}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const first = 'sticky left-0 w-32 min-w-32 break-words sm:w-auto sm:min-w-56';
  const cell = 'border border-[#d9e1ec] px-2 py-1.5 text-center';
  const control = 'rounded-lg border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]';
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#d9e1ec] bg-white p-4">
        <h2 className="text-base font-extrabold text-[#0f2748]">CMSS Summary of Ratings · S.Y. {state.meta.schoolYear} · {term}</h2>
        <p className="mt-1 text-xs text-[#5a6a86]">Counts come from posted final term grades only. “With grade” lower than “Enrolled” means grades are still missing, or the subject is not taken by the whole section.</p>
        <div className="no-print mt-3 flex flex-wrap gap-2">
          <select aria-label="Term" value={term} onChange={(e) => setTerm(e.target.value as TermId)} className={control}>
            {(['T1', 'T2', 'T3'] as TermId[]).map((t) => <option key={t}>{t}</option>)}
          </select>
          <select aria-label="Grade level" value={level} onChange={(e) => setLevel(e.target.value)} className={control}>
            <option value="All">All grade levels</option>
            {levels.map((g) => <option key={g}>{g}</option>)}
          </select>
          <button type="button" onClick={download} disabled={!rows.length} className={`${control} disabled:opacity-50`}>Download CSV</button>
          <button type="button" onClick={() => window.print()} disabled={!rows.length} className={`${control} disabled:opacity-50`}>Print</button>
        </div>
      </div>
      {!rows.length ? (
        <p className="rounded-xl border border-[#d9e1ec] bg-white p-6 text-center text-sm text-[#5a6a86]">No posted grades for this term yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#d9e1ec] bg-white">
          <table className="w-full min-w-[560px] sm:min-w-[900px] border-collapse text-xs text-[#0f2748]">
            <thead className="bg-[#14305a] text-white">
              <tr>
                <th rowSpan={2} className={`${cell} ${first} bg-[#14305a] text-left`}>Section / Subject</th>
                {BANDS.map((b) => <th key={b.label} colSpan={2} className={cell}>{b.label}</th>)}
                <th rowSpan={2} className={cell}>With grade</th>
                <th rowSpan={2} className={cell}>Enrolled</th>
                <th rowSpan={2} className={cell}>Mean</th>
              </tr>
              <tr>{BANDS.map((b) => <React.Fragment key={b.label}><th className={cell}>M</th><th className={cell}>F</th></React.Fragment>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="even:bg-[#f7f9fc]">
                  <td className={`${cell} ${first} bg-white text-left`}><b>{r.grade} · {r.section}</b><br />{r.subject} · {r.teacher}</td>
                  {r.counts.flat().map((n, i) => <td key={i} className={cell}>{n}</td>)}
                  <td className={cell}>{r.total}</td>
                  <td className={cell}>{r.enrolled}</td>
                  <td className={cell}>{mean(r.sum, r.total)}</td>
                </tr>
              ))}
              <tr className="bg-[#eef2f8] font-extrabold">
                <td className={`${cell} ${first} bg-[#eef2f8] text-left`}>Total entries</td>
                {totals.flat().map((n, i) => <td key={i} className={cell}>{n}</td>)}
                <td className={cell}>{total}</td>
                <td className={cell} />
                <td className={cell}>{mean(rows.reduce((s, r) => s + r.sum, 0), total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
