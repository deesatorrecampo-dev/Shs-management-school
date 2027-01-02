import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useSchool } from '../context/SchoolContext';
import { principalName } from '../utils/signatories';
import { gradeLevelOf } from '../utils/prospectus';
import { SchoolSeals } from './SchoolSeals';
import type { Subject, TermId } from '../types/school';

const PROGRAMS = [
  { key: 'ABM', track: 'ACADEMIC', strand: 'ACCOUNTANCY, BUSINESS, AND MANAGEMENT (ABM)', match: /\bABM\b/i },
  { key: 'GAS', track: 'ACADEMIC', strand: 'GENERAL ACADEMIC STRAND (GAS)', match: /\bGAS\b/i },
  { key: 'EIM', track: 'TECHNICAL-VOCATIONAL-LIVELIHOOD (TVL)', strand: 'Industrial Arts: Electrical Installation and Maintenance', match: /\bEIM\b/i },
  { key: 'SMAW', track: 'TECHNICAL-VOCATIONAL-LIVELIHOOD (TVL)', strand: 'Industrial Arts: Shielded Metal Arc Welding', match: /SMAW/i },
  { key: 'AUTOMOTIVE', track: 'TECHNICAL-VOCATIONAL-LIVELIHOOD (TVL)', strand: 'Industrial Arts: Automotive', match: /AUTO/i },
  { key: 'FP', track: 'TECHNICAL-VOCATIONAL-LIVELIHOOD (TVL)', strand: 'Home Economics: Food Processing', match: /\bFP\b|Food/i },
  { key: 'HK', track: 'TECHNICAL-VOCATIONAL-LIVELIHOOD (TVL)', strand: 'Home Economics: Housekeeping', match: /\bHK\b|Housekeep/i },
];
const G11_PROGRAMS: typeof PROGRAMS = [
  { key: 'ASSH', track: 'ACADEMIC', strand: 'Arts, Social Sciences and Humanities (ASSH)', match: /\bASSH\b/i },
  { key: 'BE', track: 'ACADEMIC', strand: 'Business and Entrepreneurship (BE)', match: /\bBE\b/i },
  ...PROGRAMS.filter((p) => !['ABM', 'GAS'].includes(p.key)).map((p) => ({ ...p, track: 'TECHNICAL-PROFESSIONAL (TechPro)' })),
];
const termLabels = (grade: string): [TermId | '', string][] => [['T1', `${grade} First Term`], ['T2', `${grade} Second Term`], ['T3', `${grade} Third Term`], ['', `${grade} (term not yet set)`]];

/** Printable Grade 11 or 12 prospectus. Lists only subjects created in the system. */
export const G12Prospectus: React.FC<{ grade?: 'Grade 11' | 'Grade 12' }> = ({ grade = 'Grade 12' }) => {
  const programs = grade === 'Grade 11' ? G11_PROGRAMS : PROGRAMS;
  const { state } = useSchool();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(programs[0].key);
  const program = programs.find((p) => p.key === key)!;
  const g12Sections = state.sections.filter((s) => s.gradeLevel === grade);
  const textOf = (s: (typeof g12Sections)[number]) => [s.name, s.specialization, ...(s.specializations ?? [])].join(' ');
  const mySections = new Set(g12Sections.filter((s) => program.match.test(textOf(s))).map((s) => s.id));

  const taggedSections = (subject: Subject) =>
    state.assignments.filter((a) => a.subjectId === subject.id && a.active !== false && g12Sections.some((s) => s.id === a.sectionId)).map((a) => a.sectionId);
  // A subject of this grade belongs to this program when a section of the program takes it, or when it is not limited to any section.
  const subjects = state.subjects.filter((s) => {
    const chosen = s.offeredTo?.length ? s.offeredTo : undefined;
    if (s.gradeLevel && s.gradeLevel !== grade) return false;
    if (s.gradeLevel && chosen) return chosen.some((o) => program.match.test(o));
    const tags = taggedSections(s);
    if (tags.length) return tags.some((id) => mySections.has(id));
    if (gradeLevelOf(state, s) !== grade) return false;
    return !s.offeredTo?.length || s.offeredTo.some((o) => program.match.test(o));
  });
  const termsOf = (subject: Subject): (TermId | '')[] => {
    if (subject.terms?.length) return subject.terms;
    const plotted = [...new Set(state.schedules.filter((e) => e.subjectId === subject.id && mySections.has(e.sectionId) && e.termId).map((e) => e.termId!))];
    if (plotted.length) return plotted;
    // Grade 11 core subjects run the whole year.
    return grade === 'Grade 11' && subject.category === 'Core' ? ['T1', 'T2', 'T3'] : [''];
  };
  const coordinator = state.teachers.find((t) => t.isShsCoordinator)?.name ?? '';
  const cell = 'border border-black px-1.5 py-0.5';
  const sign = (label: string, name: string, title: string) => (
    <div className="text-center">
      <div className="text-left">{label}</div>
      <div contentEditable suppressContentEditableWarning className="mt-8 font-bold uppercase">{name || '________________'}</div>
      <div className="italic">{title}</div>
    </div>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="gp-btn-navy rounded-full px-5 py-2.5 text-xs font-extrabold">Preview {grade} prospectus</button>
      {open && createPortal(
        <div className="gp-prospectus fixed inset-0 z-[80] overflow-auto bg-slate-200">
          <style>{'@media print { body > *:not(.gp-prospectus) { display: none !important; } .gp-prospectus { position: static !important; overflow: visible !important; background: #fff !important; } @page { size: A4 portrait; margin: 10mm; } }'}</style>
          <div className="no-print sticky top-0 flex flex-wrap items-center gap-2 bg-white p-3 shadow">
            <select aria-label="Strand" value={key} onChange={(e) => setKey(e.target.value)} className="rounded-lg border border-[#cfdceb] px-3 py-2 text-sm font-bold">
              {programs.map((p) => <option key={p.key} value={p.key}>{p.key}</option>)}
            </select>
            <button type="button" onClick={() => window.print()} className="gp-btn-navy rounded-lg px-4 py-2 text-xs font-extrabold">Print / Save PDF</button>
            <button type="button" onClick={() => setOpen(false)} className="gp-btn-line rounded-lg px-4 py-2 text-xs font-extrabold">Close</button>
            <span className="text-[11px] text-slate-600">To change a subject, its hours or pre-requisite, use Edit in the Subjects list. Names below can be typed over before printing.</span>
          </div>
          <div key={key} className="mx-auto my-4 w-[760px] bg-white p-8 text-[12px] leading-tight text-black print:my-0 print:w-full print:p-0">
            <div className="flex justify-center"><SchoolSeals size="sm" /></div>
            <div className="mt-2 text-center">
              <div>Department of Education</div>
              <div>Region X – Northern Mindanao</div>
              <div>Division of Cagayan de Oro City</div>
              <div className="font-bold">LAPASAN NATIONAL HIGH SCHOOL</div>
              <div>Cagayan de Oro City</div>
              <div className="mt-2 border-t border-black pt-1 font-serif text-sm font-bold">SENIOR HIGH SCHOOL UNIT</div>
            </div>
            <div className="mt-3 grid grid-cols-[90px_1fr] gap-y-0.5 font-bold">
              <span>Grade:</span><span>{grade.replace('Grade ', '')} · S.Y. {state.meta.schoolYear}</span>
              <span>Track:</span><span className="underline">{program.track}</span>
              <span>Strand:</span><span className="underline">{program.strand}</span>
            </div>
            <table className="mt-2 w-full border-collapse">
              <thead>
                <tr>{['Subject Code', 'Subject Name', 'Pre-requisite/s', 'Subject Group', 'Required No. of Hours'].map((h) => <th key={h} className={cell}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {termLabels(grade).map(([term, label]) => {
                  const list = subjects.filter((s) => termsOf(s).includes(term)).sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
                  if (!list.length) return null;
                  return (
                    <React.Fragment key={label}>
                      <tr><td colSpan={5} className={`${cell} bg-gray-300 font-bold italic`} style={{ printColorAdjust: 'exact' }}>{label}</td></tr>
                      {list.map((s) => (
                        <tr key={s.id}>
                          <td className={cell}>{s.code}</td>
                          <td className={cell}>{s.title}</td>
                          <td className={`${cell} text-center`}>{s.prerequisite}</td>
                          <td className={`${cell} text-center`}>{s.category}</td>
                          <td className={`${cell} text-center`}>{s.hours}</td>
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })}
                {!subjects.length && <tr><td colSpan={5} className={`${cell} text-center`}>No {grade} subjects found for this strand.</td></tr>}
              </tbody>
            </table>
            <div className="mt-6 grid grid-cols-2 gap-8">
              {sign('Prepared by:', coordinator, 'School SHS Coordinator')}
              {sign('Recommending Approval:', principalName(state), 'School Head')}
            </div>
            <div className="mx-auto mt-6 w-1/2">{sign('Approved:', '', 'Schools Division Superintendent')}</div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
