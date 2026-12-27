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
  const [sexDefault, setSexDefault] = useState<'Male' | 'Female'>('Male');
  const sectionId = pick || sectionIds[0] || '';
  // A line reading MALE or FEMALE sets the sex for the lines under it.
  let group: 'Male' | 'Female' | null = null;
  const lineNo: number[] = [];
  const rows = text.split('\n').filter((l) => l.trim()).flatMap((l, i) => {
    const head = /^\s*(fe)?male\s*:?\s*$/i.exec(l);
    if (head) { group = head[1] ? 'Female' : 'Male'; return []; }
    const p = l.split(l.includes('\t') ? '\t' : ',').map((x) => x.trim());
    const [lrn = '', lastName = '', firstName = '', middleInitial = ''] = p;
    const sex = /^(m|f|male|female)$/i.test(p[p.length - 1]) && p.length > 3 ? p[p.length - 1] : '';
    lineNo.push(i);
    const gender: 'Male' | 'Female' = sex ? (/^f/i.test(sex) ? 'Female' : 'Male') : group ?? sexDefault;
    return [{ lrn: lrn.replace(/\s/g, ''), lastName, firstName, middleInitial: middleInitial === sex ? '' : middleInitial, gender }];
  });
  return (
    <details className="gp-card p-4">
      <summary className="cursor-pointer text-sm font-extrabold text-[#0f2748]">Add learners in bulk (copy and paste)</summary>
      <p className="my-2 text-xs text-[#506581]">One learner per line, copied from Excel: LRN, Last name, First name, then optional Middle initial and Sex (M/F). For bulk sex, type MALE or FEMALE on its own line above each group.</p>
      <select aria-label="Section" value={sectionId} onChange={(e) => setPick(e.target.value)} className="mb-2 rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm">
        {state.sections.filter((s) => sectionIds.includes(s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <label className="mb-2 ml-2 text-xs font-bold">If no sex is given:{' '}
        <select value={sexDefault} onChange={(e) => setSexDefault(e.target.value as 'Male' | 'Female')} className="rounded-lg border border-[#a9b8cf] bg-white px-2 py-1.5"><option>Male</option><option>Female</option></select>
      </label>
      <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} aria-label="Learner list" className="w-full rounded-lg border border-[#cfdceb] p-3 font-mono text-xs" />
      <button type="button" disabled={!rows.length || !sectionId} onClick={() => {
        const r = addLearnersBulk(rows, sectionId);
        setResult(`${r.added} account(s) created. ${r.skipped.length ? `Skipped lines: ${r.skipped.join(', ')}` : ''}`);
        setText(text.split('\n').filter((l) => l.trim()).filter((_, i) => r.skipped.includes(lineNo.indexOf(i) + 1)).join('\n'));
      }} className="gp-btn-navy mt-2 rounded-lg px-4 py-2 text-xs font-bold disabled:opacity-40">Create {rows.length} account(s)</button>
      {result && <p role="status" className="mt-2 text-sm font-bold text-[#0f2748]">{result}</p>}
    </details>
  );
};

const MEDALS = [
  { icon: '🥇', label: '1st place', row: 'bg-[#fff4cc]' },
  { icon: '🥈', label: '2nd place', row: 'bg-[#eceff4]' },
  { icon: '🥉', label: '3rd place', row: 'bg-[#f9e6d6]' },
];

/** Equal scores share a rank, so tied learners get the same medal. */
const rankOf = (score: number, all: number[]) => [...new Set(all.map((n) => n.toFixed(2)))].indexOf(score.toFixed(2));

const RankMark: React.FC<{ rank: number }> = ({ rank }) =>
  MEDALS[rank]
    ? <span role="img" aria-label={MEDALS[rank].label} className="w-8 text-xl leading-none">{MEDALS[rank].icon}</span>
    : <span className="w-8 text-center font-bold text-[#506581]">{rank + 1}</span>;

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
  const [view, setView] = useState<'subject' | 'overall'>('subject');
  // Overall: general average of each learner's posted grades (all subjects) for the chosen term.
  const sums = new Map<string, number[]>();
  state.postedGrades.forEach((g) => {
    if (g.finalGrade == null || (term && g.termId !== term)) return;
    sums.set(g.learnerId, [...(sums.get(g.learnerId) ?? []), g.finalGrade]);
  });
  const overall = state.learners
    .filter((l) => sums.has(l.id) && sections.some((s) => s.id === l.sectionId) && (!sec || l.sectionId === sec))
    .map((l) => ({ id: l.id, name: `${l.lastName}, ${l.firstName}`, section: getSectionName(l.sectionId), count: sums.get(l.id)!.length, avg: sums.get(l.id)!.reduce((a, b) => a + b, 0) / sums.get(l.id)!.length }))
    .filter((x) => x.avg >= 89)
    .sort((a, b) => b.avg - a.avg || a.name.localeCompare(b.name));
  const subjects = [...new Set(rows.map((r) => r.subject))].sort();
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
      <h2 className="text-lg font-extrabold text-[#0f2748]"><span aria-hidden="true">🏆 </span>Top Performing Students</h2>
      <p className="text-sm text-[#506581]">Posted term grades of 89 to 100.</p>
      <div className="my-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => void copy(rows.map((r) => r.name))} className="gp-btn-gold rounded-full px-4 py-2 text-xs font-bold">Copy names</button>
        <button type="button" onClick={() => void copy(rows.map((r) => r.last))} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">Copy surnames only</button>
        <button type="button" onClick={csv} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">Export CSV</button>
        <select aria-label="Term" className={sel} value={term} onChange={(e) => setTerm(e.target.value)}><option value="">All terms</option>{state.terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
        <select aria-label="Section" className={sel} value={sec} onChange={(e) => setSec(e.target.value)}><option value="">All sections</option>{sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <select aria-label="Subject" className={sel} value={sub} onChange={(e) => setSub(e.target.value)}><option value="">All subjects</option><SubjectOptions subjects={state.subjects} /></select>
      </div>
      <div className="mb-3 flex gap-2">
        {(['subject', 'overall'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`rounded-full px-4 py-2 text-sm font-bold ${view === v ? 'bg-[#0f2748] text-white' : 'bg-[#eef3fa] text-[#0f2748]'}`}>{v === 'subject' ? 'By subject' : 'Overall ranking'}</button>
        ))}
      </div>
      {view === 'subject' ? subjects.map((name) => (
        <div key={name} className="mb-4">
          <h3 className="rounded-lg bg-[#f1f5fb] px-3 py-2 text-sm font-extrabold text-[#0f2748]">{name}</h3>
          <ol>
            {rows.filter((r) => r.subject === name).map((r, _, list) => {
              const rank = rankOf(r.grade, list.map((x) => x.grade));
              return (
                <li key={r.key} className={`flex items-center gap-3 border-t border-[#eef2f8] px-3 py-2 text-sm ${MEDALS[rank]?.row ?? ''}`}><RankMark rank={rank} /><span className="flex-1 font-bold">{r.name}<span className="font-normal text-[#506581]"> ({r.section}, {r.term})</span></span><strong className="text-base">{r.grade}</strong></li>
              );
            })}
          </ol>
        </div>
      )) : (
        <>
          <p className="mb-2 text-xs text-[#506581]">General average of posted grades. The subject filter does not apply here.</p>
          <ol>
            {overall.map((x) => {
              const rank = rankOf(x.avg, overall.map((o) => o.avg));
              return (
                <li key={x.id} className={`flex items-center gap-3 border-t border-[#eef2f8] px-3 py-2 text-sm ${MEDALS[rank]?.row ?? ''}`}><RankMark rank={rank} /><span className="flex-1 font-bold">{x.name}<span className="font-normal text-[#506581]"> ({x.section}, {x.count} posted)</span></span><strong className="text-base">{x.avg.toFixed(2)}</strong></li>
              );
            })}
          </ol>
        </>
      )}
      {(view === 'subject' ? !rows.length : !overall.length) && <p className="p-4 text-center text-sm text-[#506581]">No learner with 89 or higher for this filter.</p>}
    </section>
  );
};

const toIsoDate = (v: string) => {
  const us = v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const iso = us ? `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}` : v;
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso)) ? iso : '';
};

export const BulkFaculty: React.FC = () => {
  const { addTeachersBulk } = useSchool();
  const [text, setText] = useState('');
  const [result, setResult] = useState('');
  const lines = text.split('\n').filter((l) => l.trim());
  return (
    <details className="border-b border-[#e5ecf5] p-4">
      <summary className="cursor-pointer text-sm font-extrabold text-[#0f2748]">Add faculty in bulk (copy and paste)</summary>
      <p className="my-2 text-xs text-[#506581]">One teacher per line, copied from Excel: Name, Birthday (MM/DD/YYYY), Department, Email. Department and email may be blank. If typing, separate with ;</p>
      <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} aria-label="Faculty list" className="w-full rounded-lg border border-[#cfdceb] p-3 font-mono text-xs" />
      <button type="button" disabled={!lines.length} onClick={() => {
        const bad: number[] = [];
        const rows = lines.flatMap((l, i) => {
          const [name = '', birthday = '', department = '', email = ''] = l.split(l.includes('\t') ? '\t' : ';').map((x) => x.trim());
          const birthDate = toIsoDate(birthday);
          if (!name || (birthday && !birthDate)) { bad.push(i); return []; }
          return [{ line: i, name, birthDate, department, email }];
        });
        const skipped = [...bad, ...addTeachersBulk(rows)].sort((a, b) => a - b);
        setResult(`${lines.length - skipped.length} teacher(s) added.${skipped.length ? ' The lines left in the box were skipped (duplicate, no name, or wrong birthday).' : ''}`);
        setText(lines.filter((_, i) => skipped.includes(i)).join('\n'));
      }} className="gp-btn-navy mt-2 rounded-lg px-4 py-2 text-xs font-bold disabled:opacity-40">Add {lines.length} teacher(s)</button>
      {result && <p role="status" className="mt-2 text-sm font-bold text-[#0f2748]">{result}</p>}
    </details>
  );
};

const ANCILLARY = ['ICT Coordinator', 'LIS Coordinator', 'DRRM Coordinator', 'Guidance Designate', 'Property Custodian', 'Club Adviser', 'SSLG Adviser', 'Sports Coordinator'];

export const AncillaryInput: React.FC<{ teacherId: string; load?: { id: string; designation: string; syHours: number } }> = ({ teacherId, load }) => {
  const { addAdminLoad, updateAdminLoad, deleteAdminLoad } = useSchool();
  return (
    <div className="flex items-center gap-2">
      <input
        key={`${teacherId}-${load?.id ?? 'new'}`}
        list="gp-ancillary"
        defaultValue={load?.designation ?? ''}
        aria-label="Ancillary task"
        placeholder="+ Add ancillary task"
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (!load && v && teacherId) { addAdminLoad({ teacherId, designation: v, syHours: 60 }); e.target.value = ''; }
          else if (load && !v) deleteAdminLoad(load.id);
          else if (load && v !== load.designation) updateAdminLoad(load.id, { designation: v });
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="min-w-0 flex-1 rounded border border-transparent px-1 py-0.5 hover:border-[#cfdceb] focus:border-[#14308f]"
      />
      {load && (
        <label className="flex items-center gap-1 text-[10px]">
          <input type="number" min={0} aria-label="Hours per school year" value={load.syHours} onChange={(e) => updateAdminLoad(load.id, { syHours: Number(e.target.value) })} className="w-14 rounded border border-[#cfdceb] px-1" />
          hrs/SY
        </label>
      )}
      <datalist id="gp-ancillary">{ANCILLARY.map((a) => <option key={a} value={a} />)}</datalist>
    </div>
  );
};
