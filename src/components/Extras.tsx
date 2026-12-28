import { getHonorsLabel } from '../utils/grading';
import { SpecSelect } from './SpecControls';
import { termName } from '../utils/terms';
import { formatLearnerFullName } from '../utils/grading';
import { parseFacultyList } from '../utils/facultyList';
import { createFacultyLogins } from './FacultyLoginControls';
import React, { useState, useEffect } from 'react';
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

/** Lines of a pasted list, without blank ones. */
const pastedLines = (value: string) => value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

/** MM/DD/YYYY, YYYY-MM-DD or "March 15, 2009" → YYYY-MM-DD; null when it is not a real date. */
const parseBirthDate = (value: string): string | null => {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  const us = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value);
  let parts = iso ? [+iso[1], +iso[2], +iso[3]] : us ? [+us[3], +us[1], +us[2]] : null;
  if (!parts && /[a-z]{3}/i.test(value)) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) parts = [d.getFullYear(), d.getMonth() + 1, d.getDate()];
  }
  if (!parts) return null;
  const [y, m, d] = parts;
  const check = new Date(y, m - 1, d);
  if (y < 1950 || check.getMonth() !== m - 1 || check.getDate() !== d) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

export const BulkLearners: React.FC<{ sectionIds: string[] }> = ({ sectionIds }) => {
  const { state, addLearnersBulk } = useSchool();
  const [lrnText, setLrnText] = useState('');
  const [nameText, setNameText] = useState('');
  const [birthText, setBirthText] = useState('');
  const [pick, setPick] = useState('');
  const [result, setResult] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female'>('Male');
  const sectionId = pick || sectionIds[0] || '';
  const [spec, setSpec] = useState('');

  const lrns = pastedLines(lrnText).map((x) => x.replace(/\D/g, ''));
  const names = pastedLines(nameText);
  const births = pastedLines(birthText);
  const taken = new Set(state.learners.map((l) => l.lrn));

  const rows = Array.from({ length: Math.max(lrns.length, names.length) }, (_, i) => {
    const [lastName = '', firstName = '', middle = ''] = (names[i] ?? '')
      .replace(/^\d+[.)]?\s+/, '')
      .split(/[,\t]/)
      .map((x) => x.trim());
    const middleInitial = middle === '-' ? '' : middle;
    const lrn = lrns[i] ?? '';
    const typedBirth = births[i] && births[i] !== '-' ? births[i] : '';
    const birthDate = typedBirth ? parseBirthDate(typedBirth) : '';
    const error = lrn && !/^\d{6,14}$/.test(lrn) ? 'LRN must be 6 to 14 digits'
      : lrn && (taken.has(lrn) || lrns.indexOf(lrn) !== i) ? 'LRN already used'
        : !lastName || !firstName ? 'Write the name as Last, First, Middle'
          : birthDate === null ? 'Birthdate not understood'
            : '';
    return { error, data: { lrn, lastName, firstName, middleInitial, gender, birthDate: birthDate || undefined } };
  });
  const mismatch = lrns.length && lrns.length !== names.length
    ? `LRN has ${lrns.length} line(s) but Names has ${names.length}. They must be equal.`
    : births.length && births.length !== names.length
      ? `Birthdate has ${births.length} line(s) but Names has ${names.length}. Put - where there is none.`
      : '';
  const good = rows.filter((r) => !r.error);

  const box = (label: string, hint: string, value: string, set: (v: string) => void, placeholder: string) => (
    <label className="mb-2 block text-xs font-bold text-[#0f2748]">
      {label} <span className="font-normal text-[#506581]">{hint}</span>
      <textarea
        rows={4}
        value={value}
        onChange={(e) => { set(e.target.value); setResult(''); }}
        placeholder={placeholder}
        autoCapitalize="off"
        spellCheck={false}
        className="mt-1 w-full rounded-lg border border-[#cfdceb] p-3 font-mono text-sm font-normal"
      />
    </label>
  );

  return (
    <details className="gp-card p-4">
      <summary className="cursor-pointer text-sm font-extrabold text-[#0f2748]">Add many learners (paste, one per line)</summary>
      <p className="my-2 text-xs text-[#506581]">Line 1 of every box is the same learner. Do all the males first, then switch to Female and do the females.</p>
      <div className="mb-2 flex flex-wrap gap-2">
        <select aria-label="Section" value={sectionId} onChange={(e) => { setPick(e.target.value); setSpec(''); }} className="rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm">
          {state.sections.filter((s) => sectionIds.includes(s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select aria-label="Sex" value={gender} onChange={(e) => setGender(e.target.value as 'Male' | 'Female')} className="rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm">
          <option>Male</option>
          <option>Female</option>
        </select>
        <SpecSelect section={state.sections.find((s) => s.id === sectionId)} value={spec} onChange={setSpec}
          className="rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm" />
      </div>
      {box('LRN', '(optional; one per line, - if none)', lrnText, setLrnText, '127943100001\n127943100002')}
      {box('Names', '(Last, First, Middle)', nameText, setNameText, 'Dela Cruz, Juan, Santos\nReyes, Pedro, -')}
      {box('Birthdate', '(optional, MM/DD/YYYY)', birthText, setBirthText, '03/15/2009\n-')}
      {mismatch && <p role="alert" className="mb-2 text-xs font-bold text-red-700">{mismatch}</p>}
      {rows.length > 0 && (
        <ol className="mb-2 max-h-56 list-decimal overflow-y-auto rounded-lg border border-[#d9e3f0] py-2 pl-8 pr-2 text-xs">
          {rows.map((r, i) => (
            <li key={i} className={r.error ? 'text-red-700' : 'text-[#0f2748]'}>
              <strong>{r.data.lastName || '?'}, {r.data.firstName || '?'} {r.data.middleInitial}</strong> · {r.data.lrn || 'no LRN'}
              {r.data.birthDate ? ` · ${r.data.birthDate}` : ''}
              {r.error ? ` (${r.error})` : ''}
            </li>
          ))}
        </ol>
      )}
      <button
        type="button"
        disabled={!good.length || !!mismatch || good.length !== rows.length || !sectionId}
        onClick={() => {
          const r = addLearnersBulk(good.map((x) => ({ ...x.data, specialization: spec || undefined })), sectionId);
          setResult(`${r.added} ${gender.toLowerCase()} account(s) created.`);
          setLrnText('');
          setNameText('');
          setBirthText('');
        }}
        className="gp-btn-navy rounded-lg px-4 py-2 text-xs font-bold disabled:opacity-40"
      >
        Create {good.length} {gender.toLowerCase()} account(s)
      </button>
      {result && <p role="status" className="mt-2 text-sm font-bold text-[#0f2748]">{result}</p>}
    </details>
  );
};

const MEDALS = [
  { icon: '1', label: '1st place', row: 'bg-[#fff4cc]' },
  { icon: '2', label: '2nd place', row: 'bg-[#eceff4]' },
  { icon: '3', label: '3rd place', row: 'bg-[#f9e6d6]' },
];

/** Equal scores share a rank, so tied learners get the same medal. */
const rankOf = (score: number, all: number[]) => [...new Set(all.map((n) => n.toFixed(2)))].indexOf(score.toFixed(2));

const RankMark: React.FC<{ rank: number }> = ({ rank }) =>
  MEDALS[rank]
    ? <span role="img" aria-label={MEDALS[rank].label} className="w-8 text-center font-extrabold text-[#0f2748]">{MEDALS[rank].icon}</span>
    : <span className="w-8 text-center font-bold text-[#506581]">{rank + 1}</span>;

export const TopPerformers: React.FC<{ sectionIds?: string[] }> = ({ sectionIds }) => {
  const { state, getSectionName, getSubjectById, notify, updateSchoolMeta } = useSchool();
  const [cutText, setCutText] = useState(String(state.meta.topCutoff ?? 89));
  const [limit, setLimit] = useState(state.meta.topLimit ?? 0);
  const [grade_, setGradeLevel] = useState('');
  const [sex, setSex] = useState('');
  const cutoff = Math.min(100, Math.max(75, Number(cutText) || 89));
  const included = (l: { sectionId: string; gender: string }) => (!sex || l.gender === sex)
    && (!grade_ || state.sections.find((s) => s.id === l.sectionId)?.gradeLevel === grade_);
  const isAdmin = !sectionIds;
  const [term, setTerm] = useState('');
  const [sec, setSec] = useState('');
  const [sub, setSub] = useState('');
  const sections = state.sections.filter((s) => !sectionIds || sectionIds.includes(s.id));
  const allRows = state.postedGrades.flatMap((g) => {
    const l = state.learners.find((x) => x.id === g.learnerId);
    const a = state.assignments.find((x) => x.id === g.assignmentId);
    const grade = g.finalGrade;
    if (!l || !a || grade == null || grade < cutoff || !included(l)) return [];
    if (!sections.some((s) => s.id === l.sectionId) || (term && g.termId !== term) || (sec && l.sectionId !== sec) || (sub && a.subjectId !== sub)) return [];
    return [{ key: `${g.assignmentId}${g.termId}${l.id}`, id: l.id, fullName: formatLearnerFullName(l), name: `${l.lastName}, ${l.firstName}`, section: getSectionName(l.sectionId), subject: getSubjectById(a.subjectId)?.title ?? '', term: g.termId, grade }];
  }).sort((a, b) => b.grade - a.grade || a.name.localeCompare(b.name));
  const [view, setView] = useState<'subject' | 'overall'>('subject');
  // Overall: general average of each learner's posted grades (all subjects) for the chosen term.
  const sums = new Map<string, number[]>();
  state.postedGrades.forEach((g) => {
    if (g.finalGrade == null || (term && g.termId !== term)) return;
    sums.set(g.learnerId, [...(sums.get(g.learnerId) ?? []), g.finalGrade]);
  });
  const allOverall = state.learners
    .filter((l) => sums.has(l.id) && included(l) && sections.some((s) => s.id === l.sectionId) && (!sec || l.sectionId === sec))
    .map((l) => ({ id: l.id, fullName: formatLearnerFullName(l), name: `${l.lastName}, ${l.firstName}`, section: getSectionName(l.sectionId), count: sums.get(l.id)!.length, avg: sums.get(l.id)!.reduce((a, b) => a + b, 0) / sums.get(l.id)!.length }))
    .filter((x) => x.avg >= cutoff)
    .sort((a, b) => b.avg - a.avg || a.name.localeCompare(b.name));
  // "Top N" keeps everyone tied at the last place.
  const overall = allOverall.filter((x) => !limit || rankOf(x.avg, allOverall.map((o) => o.avg)) < limit);
  const rows = allRows.filter((r) => !limit || rankOf(r.grade, allRows.filter((x) => x.subject === r.subject).map((x) => x.grade)) < limit);
  const subjects = [...new Set(rows.map((r) => r.subject))].sort();
  // A short greeting followed by the full names of the learners shown on screen
  const copyNames = async () => {
    const shown = view === 'subject' ? rows : overall;
    const names = [...new Map(shown.map((r) => [r.id, r.fullName])).values()].sort((a, b) => a.localeCompare(b));
    if (!names.length) return notify('There are no names to copy for this filter.', 'warning');
    const terms = term
      ? [term]
      : [...new Set(view === 'subject' ? rows.map((r) => r.term) : state.postedGrades.filter((g) => g.finalGrade != null && sums.has(g.learnerId)).map((g) => g.termId))];
    const period = terms.length === 1 ? termName(terms[0]) : `S.Y. ${state.meta.schoolYear}`;
    const scope = [
      view === 'subject' && sub ? getSubjectById(sub)?.title : '',
      sec ? `Section ${getSectionName(sec)}` : '',
    ].filter(Boolean).join(', ');
    const text = [
      `Congratulations to our Top Performing Students for ${period}${scope ? ` (${scope})` : ''}!`,
      'Your hard work and dedication are truly commendable. Keep up the excellent performance.',
      '',
      ...names.map((n, i) => `${i + 1}. ${n}`),
    ].join('\n');
    try { await navigator.clipboard.writeText(text); notify('Announcement copied. Ready to paste.', 'success'); } catch { notify('Could not copy.', 'warning'); }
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
      <h2 className="text-lg font-extrabold text-[#0f2748]">Top Performing Students</h2>
      <p className="text-sm text-[#506581]">Posted term grades of {cutoff} to 100.</p>
      <div className="mt-3 flex flex-wrap items-end gap-3 rounded-xl bg-[#f7faff] p-3 text-xs font-bold text-[#334b6b]">
        <label>Cut-off grade
          <input type="number" min={75} max={100} value={cutText} onChange={(e) => setCutText(e.target.value)} className="mt-1 block w-24 rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm" />
        </label>
        <label>Show
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="mt-1 block rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm">
            <option value={0}>Everyone who made the cut-off</option>
            {[3, 5, 10, 20].map((n) => <option key={n} value={n}>Top {n} ranks</option>)}
          </select>
        </label>
        {isAdmin && <button type="button" onClick={() => { setCutText(String(cutoff)); updateSchoolMeta({ topCutoff: cutoff, topLimit: limit }); }} className="gp-btn-navy rounded-full px-4 py-2 text-xs font-bold">Save as school default</button>}
        <span className="font-normal">Overall view shows: 90–94 With Honors · 95–97 With High Honors · 98–100 With Highest Honors</span>
      </div>
      <div className="my-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => void copyNames()} className="gp-btn-gold rounded-full px-4 py-2 text-xs font-bold">Copy names</button>
        <button type="button" onClick={csv} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">Export CSV</button>
        <select aria-label="Term" className={sel} value={term} onChange={(e) => setTerm(e.target.value)}><option value="">All terms</option>{state.terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
        <select aria-label="Section" className={sel} value={sec} onChange={(e) => setSec(e.target.value)}><option value="">All sections</option>{sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <select aria-label="Grade level" className={sel} value={grade_} onChange={(e) => setGradeLevel(e.target.value)}><option value="">All grade levels</option><option>Grade 11</option><option>Grade 12</option></select>
        <select aria-label="Sex" className={sel} value={sex} onChange={(e) => setSex(e.target.value)}><option value="">Male and Female</option><option>Male</option><option>Female</option></select>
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
                <li key={x.id} className={`flex items-center gap-3 border-t border-[#eef2f8] px-3 py-2 text-sm ${MEDALS[rank]?.row ?? ''}`}><RankMark rank={rank} /><span className="flex-1 font-bold">{x.name}<span className="font-normal text-[#506581]"> ({x.section}, {x.count} posted){getHonorsLabel(Math.round(x.avg)) && <span className="ml-2 rounded-full bg-[#fff3cd] px-2 py-0.5 text-[10px] font-extrabold text-[#7a4a05]">{getHonorsLabel(Math.round(x.avg))}</span>}</span></span><strong className="text-base">{x.avg.toFixed(2)}</strong></li>
              );
            })}
          </ol>
        </>
      )}
      {(view === 'subject' ? !rows.length : !overall.length) && <p className="p-4 text-center text-sm text-[#506581]">No learner with {cutoff} or higher for this filter.</p>}
    </section>
  );
};

export const BulkFaculty: React.FC = () => {
  const { state, addTeachersBulk } = useSchool();
  const [text, setText] = useState('');
  const [birthdays, setBirthdays] = useState('');
  const [result, setResult] = useState('');
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState<string[]>([]);
  const rows = parseFacultyList(text, birthdays);
  const counts = [text, birthdays].map((v) => (v.trim() ? v.replace(/\s+$/, '').split('\n').length : 0));
  // Unequal boxes would give teachers each other's birthdays.
  const mismatch = counts[1] > 0 && counts[0] !== counts[1];
  const good = mismatch ? [] : rows.filter((r) => !r.error);

  // Logins are made once the new teachers are in the list.
  useEffect(() => {
    if (!pending.length) return;
    const added = state.teachers.filter((t) => pending.includes(t.name));
    if (!added.length) return;
    setPending([]);
    void createFacultyLogins(added, setStatus);
  }, [pending, state.teachers]);

  return (
    <details className="border-b border-[#e5ecf5] p-4">
      <summary className="cursor-pointer text-sm font-extrabold text-[#0f2748]">Add faculty in bulk (copy and paste)</summary>
      <p className="my-2 text-xs text-[#506581]">One teacher per line. The first birthday goes with the first name, and so on. A username and password are made for each and saved as a CSV file.</p>
      <div className="grid grid-cols-[3fr_2fr] gap-2">
        <label className="text-xs font-bold text-[#334b6b]">Names (Lastname, Firstname)
          <textarea rows={8} wrap="off" value={text} onChange={(e) => setText(e.target.value)} placeholder={'Dela Cruz, Juan\nSantos, Maria'} className="w-full rounded-lg border border-[#cfdceb] p-3 font-mono text-xs leading-5" />
        </label>
        <label className="text-xs font-bold text-[#334b6b]">Birthdays (MM/DD/YYYY)
          <textarea rows={8} wrap="off" value={birthdays} onChange={(e) => setBirthdays(e.target.value)} placeholder={'05/12/1990\n11/03/1988'} className="w-full rounded-lg border border-[#cfdceb] p-3 font-mono text-xs leading-5" />
        </label>
      </div>
      {mismatch && <p role="alert" className="text-xs font-bold text-rose-700">{counts[0]} name line(s) but {counts[1]} birthday line(s). Make them equal (a blank line is fine for no birthday).</p>}
      {rows.length > 0 && (
        <ul className="mt-2 max-h-48 overflow-y-auto text-xs">
          {rows.map((r) => (
            <li key={r.line} className={r.error ? 'font-bold text-rose-700' : 'text-[#0f2748]'}>
              {r.error ? `Line ${r.line + 1} ${r.raw}: ${r.error}` : `✓ ${r.name} · ${r.birthDate || 'no birthday'}`}
            </li>
          ))}
        </ul>
      )}
      <button type="button" disabled={!good.length} onClick={() => {
        const skipped = addTeachersBulk(good);
        setPending(good.filter((r) => !skipped.includes(r.line)).map((r) => r.name));
        const left = rows.filter((r) => r.error || skipped.includes(r.line));
        setResult(`${good.length - skipped.length} teacher(s) added.${left.length ? ' Lines left in the box were skipped (already listed or not understood).' : ''}`);
        setText(left.map((r) => r.raw).join('\n'));
        setBirthdays(left.map((r) => r.birthday).join('\n'));
      }} className="gp-btn-navy mt-2 rounded-lg px-4 py-2 text-xs font-bold disabled:opacity-40">Add {good.length} teacher(s) + create logins</button>
      {result && <p role="status" className="mt-2 text-sm font-bold text-[#0f2748]">{result}</p>}
      {status && <p role="status" className="text-xs font-bold text-[#14308f]">{status}</p>}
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
