import React, { useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import { getDepEdDescriptor412 } from '../utils/grading';

export const Desc: React.FC<{ grade: number | null }> = ({ grade }) => {
  const d = getDepEdDescriptor412(grade);
  return d ? <div className={`mx-auto mt-0.5 w-fit rounded-full border px-2 text-[10px] font-bold ${d.badgeClass}`}>{d.en}</div> : null;
};

export const SubjectOptions: React.FC<{ subjects: { id: string; code: string; title: string; category: string }[] }> = ({ subjects }) => (
  <>
    {['Core', 'Applied', 'Specialized'].map((c) => (
      <optgroup key={c} label={`${c} subjects`}>
        {subjects.filter((s) => s.category === c).map((s) => <option key={s.id} value={s.id}>{s.code} — {s.title}</option>)}
      </optgroup>
    ))}
  </>
);

export const BulkLearners: React.FC<{ sectionIds: string[] }> = ({ sectionIds }) => {
  const { state, addLearnersBulk } = useSchool();
  const [text, setText] = useState('');
  const [pick, setPick] = useState('');
  const [result, setResult] = useState('');
  const sectionId = pick || sectionIds[0] || '';
  const rows = text.split('\n').filter((l) => l.trim()).map((l) => {
    const [lrn = '', lastName = '', firstName = '', middleInitial = '', sex = ''] = l.split(l.includes('\t') ? '\t' : ',').map((x) => x.trim());
    return { lrn: lrn.replace(/\s/g, ''), lastName, firstName, middleInitial, gender: (/^f/i.test(sex) ? 'Female' : 'Male') as 'Female' | 'Male' };
  });
  return (
    <details className="gp-card p-4">
      <summary className="cursor-pointer text-sm font-extrabold text-[#0f2748]">Add learners in bulk (copy and paste)</summary>
      <p className="my-2 text-xs text-[#506581]">One learner per line, copied from Excel: LRN, Last name, First name, Middle initial, Sex (M/F).</p>
      <select aria-label="Section" value={sectionId} onChange={(e) => setPick(e.target.value)} className="mb-2 rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm">
        {state.sections.filter((s) => sectionIds.includes(s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} aria-label="Learner list" className="w-full rounded-lg border border-[#cfdceb] p-3 font-mono text-xs" />
      <button type="button" disabled={!rows.length || !sectionId} onClick={() => {
        const r = addLearnersBulk(rows, sectionId);
        setResult(`${r.added} account(s) created. ${r.skipped.length ? `Skipped lines: ${r.skipped.join(', ')}` : ''}`);
        setText(text.split('\n').filter((l) => l.trim()).filter((_, i) => r.skipped.includes(i + 1)).join('\n'));
      }} className="gp-btn-navy mt-2 rounded-lg px-4 py-2 text-xs font-bold disabled:opacity-40">Create {rows.length} account(s)</button>
      {result && <p role="status" className="mt-2 text-sm font-bold text-[#0f2748]">{result}</p>}
    </details>
  );
};

export const TopPerformers: React.FC<{ sectionIds?: string[] }> = ({ sectionIds }) => {
  const { state, getSectionName, getSubjectById, notify } = useSchool();
  const [term, setTerm] = useState('');
  const [sec, setSec] = useState('');
  const [sub, setSub] = useState('');
  const sections = state.sections.filter((s) => !sectionIds || sectionIds.includes(s.id));
  const rows = state.postedGrades.flatMap((g) => {
    const l = state.learners.find((x) => x.id === g.learnerId);
    const a = state.assignments.find((x) => x.id === g.assignmentId);
    const grade = g.finalGrade;
    if (!l || !a || grade == null || grade < 89) return [];
    if (!sections.some((s) => s.id === l.sectionId) || (term && g.termId !== term) || (sec && l.sectionId !== sec) || (sub && a.subjectId !== sub)) return [];
    return [{ key: `${g.assignmentId}${g.termId}${l.id}`, last: l.lastName, name: `${l.lastName}, ${l.firstName}`, section: getSectionName(l.sectionId), subject: getSubjectById(a.subjectId)?.title ?? '', term: g.termId, grade }];
  }).sort((a, b) => b.grade - a.grade || a.name.localeCompare(b.name));
  const copy = async (v: string[]) => {
    try { await navigator.clipboard.writeText([...new Set(v)].join('\n')); notify('Copied.'); } catch { notify('Could not copy.', 'warning'); }
  };
  const csv = () => {
    const q = (v: unknown) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + [['Learner', 'Section', 'Subject', 'Term', 'Grade'], ...rows.map((r) => [r.name, r.section, r.subject, r.term, r.grade])].map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = 'top-performers.csv';
    a.click();
  };
  const sel = 'rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm';
  return (
    <section className="gp-card p-5">
      <h2 className="text-lg font-extrabold text-[#0f2748]">Top Performers</h2>
      <p className="text-sm text-[#506581]">Posted term grades of 89 to 100.</p>
      <div className="my-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => void copy(rows.map((r) => r.name))} className="gp-btn-gold rounded-full px-4 py-2 text-xs font-bold">Copy names</button>
        <button type="button" onClick={() => void copy(rows.map((r) => r.last))} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">Copy surnames only</button>
        <button type="button" onClick={csv} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">Export CSV</button>
        <select aria-label="Term" className={sel} value={term} onChange={(e) => setTerm(e.target.value)}><option value="">All terms</option>{state.terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
        <select aria-label="Section" className={sel} value={sec} onChange={(e) => setSec(e.target.value)}><option value="">All sections</option>{sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <select aria-label="Subject" className={sel} value={sub} onChange={(e) => setSub(e.target.value)}><option value="">All subjects</option><SubjectOptions subjects={state.subjects} /></select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead><tr className="bg-[#f1f5fb]">{['Learner', 'Section', 'Subject', 'Term', 'Grade'].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => <tr key={r.key} className="border-t border-[#eef2f8]"><td className="px-3 py-2 font-bold">{r.name}</td><td className="px-3">{r.section}</td><td className="px-3">{r.subject}</td><td className="px-3">{r.term}</td><td className="px-3 font-extrabold">{r.grade}<Desc grade={r.grade} /></td></tr>)}
          </tbody>
        </table>
        {!rows.length && <p className="p-4 text-center text-sm text-[#506581]">No posted grades of 89 or higher for this filter.</p>}
      </div>
    </section>
  );
};
