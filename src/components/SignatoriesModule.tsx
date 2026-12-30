import React, { useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import {
  CLASS_PROGRAM_SIGNERS, classProgramSignatories, DEFAULT_PRINCIPAL, formSignatories, leaveSigners, lisPreparedBy, principalName,
} from '../utils/signatories';

type Line = [label: string, name: string, position: string];
const input = 'w-full rounded-lg border border-[#cfdceb] bg-white px-3 py-2 text-sm text-[#0f2748]';

export const SignatoriesModule: React.FC = () => {
  const { state, updateSchoolMeta } = useSchool();
  const saved = () => ({
    principal: principalName(state),
    ...leaveSigners(state),
    reviewers: formSignatories(state, 'SF5').reviewers,
    coChair: formSignatories(state, 'SF5').coChair,
    lis: lisPreparedBy(state),
    // The principal's row is filled from the principal field above.
    program: CLASS_PROGRAM_SIGNERS.map((d, i) => [...(classProgramSignatories(state)[i] ?? d)]),
  });
  const [d, setD] = useState(saved);
  const head = d.principal.trim() || DEFAULT_PRINCIPAL;
  const isHead = (position: string) => /principal/i.test(position);
  const program: Line[] = d.program.map(([label, name, position]) => [label, isHead(position) ? head : name, position]);

  const field = (label: string, value: string, set: (v: string) => void) => (
    <label key={label} className="grid gap-1 text-xs font-bold text-[#334b6b]">
      {label}
      <input value={value} onChange={(e) => set(e.target.value)} className={input} />
    </label>
  );
  const group = (title: string, children: React.ReactNode) => (
    <fieldset className="gp-card space-y-3 p-4">
      <legend className="sr-only">{title}</legend>
      <h2 className="text-sm font-extrabold text-[#0f2748]">{title}</h2>
      {children}
    </fieldset>
  );

  const adviser: Line = ['Prepared by', '(Class Adviser)', 'Class Adviser'];
  const schoolHead: Line = ['Certified correct', head, 'School Head'];
  const previews: [string, Line[]][] = [
    ['SF2 · Daily Attendance', [adviser, schoolHead]],
    ['SF4 · Monthly Movement', [schoolHead]],
    ['SF5A · Promotion', [adviser, ['Certified & submitted by', head, 'School Head & SCC Chair'],
      ...d.reviewers.map((n, i): Line => ['Reviewed by', n, `SCC Member ${i + 1}`]), ['Reviewed by', d.coChair, 'SCC Co-Chair']]],
    ['SF9 · Report Card', [adviser, ['Noted', head, 'School Head']]],
    ['Class Program', program],
    ['Teacher ITL', [['Prepared by', '(Teacher)', 'Teacher'], ['Attested by', head, 'Secondary School Principal']]],
    ['Leave Form 6', [['Certification', d.hrmo, 'Administrative Officer IV - HRMO II'], ['Recommendation', head, 'School Principal I'], ['Approved', d.asds, 'Asst. Schools Division Superintendent']]],
    ['LIS Enrollment Report', [['Prepared by', d.lis[0], d.lis[1]]]],
  ];

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const previous = formSignatories(state, 'SF5');
        updateSchoolMeta({
          principalName: head,
          signers: { principal: head, hrmo: d.hrmo.trim(), asds: d.asds.trim() },
          formSignatories: { ...state.meta.formSignatories, SF5: { ...previous, reviewers: d.reviewers, coChair: d.coChair } },
          lisPreparedBy: d.lis,
          classProgramSignatories: program,
        });
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">Signatories</h1>
          <p className="text-sm text-[#5a6a86]">Set once, used on all forms.</p>
        </div>
        <button type="submit" className="gp-btn-gold rounded-full px-5 py-2 text-xs font-extrabold">Save signatories</button>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          {group('School Principal', field('Full name', d.principal, (principal) => setD({ ...d, principal })))}
          {group('SF5A · School Checking Committee', <>
            {d.reviewers.map((n, i) => field(`SCC Member ${i + 1}`, n, (v) => setD({ ...d, reviewers: d.reviewers.map((r, k) => (k === i ? v : r)) })))}
            {field('SCC Co-Chair', d.coChair, (coChair) => setD({ ...d, coChair }))}
          </>)}
          {group('Class Program', <>
            {d.program.map(([label, name, position], i) => isHead(position) ? null : (
              <div key={i} className="grid gap-2 sm:grid-cols-2">
                {[[`${label}: name`, name, 1], [`${label}: position`, position, 2]].map(([l, v, col]) =>
                  field(l as string, v as string, (next) => setD({ ...d, program: d.program.map((row, k) => (k === i ? row.map((c, j) => (j === col ? next : c)) : row)) })))}
              </div>
            ))}
          </>)}
          {group('Leave Form 6', <>
            {field('HRMO (Administrative Officer IV)', d.hrmo, (hrmo) => setD({ ...d, hrmo }))}
            {field('Asst. Schools Division Superintendent', d.asds, (asds) => setD({ ...d, asds }))}
          </>)}
          {group('LIS Enrollment Report', <>
            {field('Prepared by', d.lis[0], (v) => setD({ ...d, lis: [v, d.lis[1]] }))}
            {field('Position', d.lis[1], (v) => setD({ ...d, lis: [d.lis[0], v] }))}
          </>)}
        </div>

        <section aria-label="Preview" className="gp-card space-y-3 p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          <h2 className="text-sm font-extrabold text-[#0f2748]">Preview</h2>
          {previews.map(([form, lines]) => (
            <article key={form} className="rounded-lg border border-[#dde3ee] bg-white p-3">
              <h3 className="text-xs font-extrabold text-[#14308f]">{form}</h3>
              <div className="mt-2 grid grid-cols-2 gap-3 text-center text-[11px] text-black">
                {lines.map(([label, name, position], i) => (
                  <div key={i}>
                    <div className="text-left text-[#5a6a86]">{label}:</div>
                    <div className="mt-3 min-h-[1.5em] border-b border-black font-bold uppercase">{name}</div>
                    <div>{position}</div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </section>
      </div>
    </form>
  );
};
