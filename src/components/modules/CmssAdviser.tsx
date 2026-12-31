import React, { useState } from 'react';
import { useSchool } from '../../context/SchoolContext';
import { Modal } from '../Modal';
import type { CmssEntry, Section, TermId } from '../../types/school';

export const CMSS_BANDS = ['90–100', '85–89', '80–84', '75–79', 'Below 75'];
// Descriptor for each band, matching the descriptors used elsewhere in the app.
const DESCRIPTORS = ['Advancing', 'Benchmarking', 'Benchmarking', 'Connecting', 'Developing / Emerging'];
type Line = CmssEntry['rows'][number];

const encoded = (r: Line) => Boolean(r.skipped) || r.counts.some((n) => n > 0);

/** End-of-term CMSS entry by the class adviser. Subjects come from the section's class records. */
export const CmssAdviser: React.FC<{ teacherId: string; section: Section }> = ({ teacherId, section }) => {
  const { state, activeTerm, saveCmss, getSubjectById, notify } = useSchool();
  const [term, setTerm] = useState<TermId>(activeTerm);
  const [drafts, setDrafts] = useState<Record<string, Line[]>>({});
  const [message, setMessage] = useState('');
  const [thanks, setThanks] = useState(false);

  const id = `${section.id}|${term}|${state.meta.schoolYear}`;
  const saved = (state.cmssEntries ?? []).find((e) => e.id === id);
  // Only the Admin and Grade Leaders manage this list, through class setup.
  const tagged = state.assignments.filter((a) => a.sectionId === section.id && a.active !== false).map((a) => getSubjectById(a.subjectId)?.title ?? '');
  const typed = (state.cmssSubjects ?? []).find((x) => x.id === section.id)?.subjects ?? [];
  // Same name typed and tagged counts once; the tagged spelling wins.
  const subjects = [...new Map([...typed, ...tagged].filter(Boolean).map((t) => [t.trim().toLowerCase(), t])).values()].sort();
  const source = drafts[id] ?? saved?.rows ?? [];
  const rows: Line[] = subjects.map((subject) => source.find((r) => r.subject === subject) ?? { subject, counts: Array(10).fill(0) });
  const done = rows.filter(encoded).length;
  const percent = rows.length ? Math.round((done / rows.length) * 100) : 0;
  const enrolled = state.learners.filter((l) => l.sectionId === section.id).length;
  const submitted = saved?.status === 'Submitted';

  const edit = (i: number, patch: Partial<Line>) => {
    setDrafts((d) => ({ ...d, [id]: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
    setMessage('');
  };

  // Every offered, encoded subject should have the same number of male and female learners.
  const sum = (counts: number[], g?: 0 | 1) => counts.reduce((s, n, k) => (g === undefined || k % 2 === g ? s + n : s), 0);
  const tally = (r: Line) => `M ${sum(r.counts, 0)} · F ${sum(r.counts, 1)} · Total ${sum(r.counts)}`;
  const offered = rows.filter((r) => !r.skipped && encoded(r));
  const groups = offered.map(tally);
  // The figures that most subjects agree on. On a tie, the total that matches the enrolment wins.
  const score = (t: string) => groups.filter((x) => x === t).length + (t.endsWith(`Total ${enrolled}`) ? 0.5 : 0);
  const usual = [...groups].sort((x, y) => score(y) - score(x))[0] ?? '';
  const odd = new Set(offered.filter((r) => tally(r) !== usual).map((r) => r.subject));
  const offEnrolled = enrolled > 0 && offered.some((r) => sum(r.counts) !== enrolled);
  const mismatch = [
    ...(odd.size ? [`Most subjects: ${usual}`, ...offered.filter((r) => odd.has(r.subject)).map((r) => `${r.subject}: ${tally(r)}`)] : []),
    ...(offEnrolled ? [`Enrolled is ${enrolled}, but these totals differ: ${offered.filter((r) => sum(r.counts) !== enrolled).map((r) => `${r.subject} (${sum(r.counts)})`).join(', ')}`] : []),
  ].join('\n');

  const save = (status: CmssEntry['status']) => {
    if (status === 'Submitted') {
      const missing = rows.filter((r) => !encoded(r));
      if (missing.length) return setMessage(`Still to encode: ${missing.map((r) => r.subject).join(', ')}.`);
      if (rows.every((r) => r.skipped)) return setMessage('Encode at least one subject.');
      if (!window.confirm(`${mismatch ? `The learner numbers do not match:\n${mismatch}\n\n` : ''}Submit the ${term} CMSS of ${section.name}?`)) return;
    }
    saveCmss({
      id, sectionId: section.id, sectionName: section.name, gradeLevel: section.gradeLevel,
      termId: term, schoolYear: state.meta.schoolYear, adviserId: teacherId,
      rows, status, updatedAt: new Date().toISOString(),
    });
    setDrafts((d) => { const { [id]: _, ...rest } = d; return rest; });
    if (mismatch) notify('CMSS check: the number of learners is not consistent. Please review the highlighted figures.', 'warning');
    if (status === 'Submitted') setThanks(true);
    else setMessage('Draft saved. It is not yet submitted.');
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
      <aside className="space-y-3 lg:sticky lg:top-24 lg:order-2">
        {mismatch && (
          <div role="alert" className="whitespace-pre-line break-words rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-xs text-amber-900">
            <b className="block">⚠ Number of learners is not consistent</b>
            {mismatch}
          </div>
        )}
        <div className="rounded-xl border border-[#d9e1ec] bg-white p-4">
          <div className="flex items-baseline justify-between text-[#0f2748]">
            <span className="text-xs font-extrabold uppercase tracking-wide">Encoding progress</span>
            <span className="text-lg font-extrabold">{percent}%</span>
          </div>
          <div role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-2 overflow-hidden rounded-full bg-[#e5ecf5]">
            <div className={`h-full ${percent === 100 ? 'bg-emerald-600' : 'bg-[#14305a]'}`} style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 text-xs font-bold text-[#5a6a86]">{done} of {rows.length} subjects encoded</p>
          <ul className="mt-2 hidden space-y-1 lg:block">
            {rows.map((r) => (
              <li key={r.subject} className={`text-xs font-semibold ${encoded(r) ? 'text-emerald-700' : 'text-[#5a6a86]'}`}>{encoded(r) ? '✓' : '○'} {r.subject}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-[#d9e1ec] bg-white p-4 text-xs text-[#0f2748]">
          <div className="font-extrabold uppercase tracking-wide">Grade descriptors</div>
          <ul className="mt-2 space-y-1">
            <li><b>90–100</b> Advancing</li>
            <li><b>80–89</b> Benchmarking</li>
            <li><b>75–79</b> Connecting</li>
            <li><b>65–74</b> Developing</li>
            <li><b>0–64</b> Emerging</li>
          </ul>
        </div>
      </aside>

      <div className="min-w-0 space-y-4 lg:order-1">
        <div className="rounded-xl border border-[#d9e1ec] bg-white p-4">
          <h2 className="text-base font-extrabold text-[#0f2748]">CMSS · {section.gradeLevel} {section.name} · S.Y. {state.meta.schoolYear}</h2>
          <p className="mt-1 text-xs text-[#5a6a86]">Encode the number of male (M) and female (F) learners per rating range. Enrolled: {enrolled}. Subjects are set by the Admin or Grade Leader.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select aria-label="Term" value={term} onChange={(e) => { setTerm(e.target.value as TermId); setMessage(''); }} className="rounded-lg border border-[#cfdceb] bg-white px-3 py-2 text-sm font-bold text-[#0f2748]">
              {(['T1', 'T2', 'T3'] as TermId[]).map((t) => <option key={t}>{t}</option>)}
            </select>
            <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${submitted ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
              {submitted ? 'Submitted' : saved ? 'Draft' : 'Not yet submitted'}
            </span>
          </div>
        </div>

        {!rows.length && <p className="rounded-xl border border-[#d9e1ec] bg-white p-6 text-center text-sm text-[#5a6a86]">No subjects for this section yet. Please ask the Admin or your Grade Leader.</p>}

        {rows.map((r, i) => {
          const total = sum(r.counts);
          const flagged = odd.has(r.subject);
          return (
            <div key={`${id}-${r.subject}`} className={`rounded-xl border bg-white p-3 ${flagged ? 'border-2 border-amber-400' : 'border-[#d9e1ec]'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#0f2748]">{encoded(r) ? '✓ ' : ''}{r.subject}</h3>
                <label className="flex items-center gap-1.5 text-xs font-bold text-[#5a6a86]">
                  <input type="checkbox" checked={Boolean(r.skipped)} onChange={(e) => edit(i, { skipped: e.target.checked, counts: Array(10).fill(0) })} />
                  Not offered this term
                </label>
              </div>
              {!r.skipped && (
                <>
                  <div className="mt-3 grid gap-2 sm:grid-cols-5 sm:gap-1.5">
                    {CMSS_BANDS.map((band, b) => (
                      <div key={band} className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-end gap-2 border-b border-[#e5ecf5] pb-2 sm:flex sm:min-w-0 sm:flex-col sm:items-stretch sm:gap-1 sm:border-0 sm:pb-0 sm:text-center">
                        <div className="min-w-0 self-center">
                        <div className="text-[11px] font-extrabold text-[#14305a] sm:text-xs">{band}</div>
                        <div className="break-words text-[11px] font-semibold leading-tight text-[#5a6a86] sm:min-h-[26px]">{DESCRIPTORS[b]}</div>
                        </div>
                        {[0, 1].map((g) => (
                          <label key={g} className="block text-[10px] font-bold text-[#5a6a86]">
                            {g ? 'F' : 'M'}
                            <input type="number" inputMode="numeric" min={0} value={r.counts[b * 2 + g] || ''} placeholder="0" aria-label={`${r.subject} ${band} ${g ? 'female' : 'male'}`}
                              onChange={(e) => edit(i, { counts: r.counts.map((n, k) => (k === b * 2 + g ? Math.max(0, Math.floor(Number(e.target.value) || 0)) : n)) })}
                              className="w-full rounded-lg border border-[#cfdceb] px-1 py-1.5 text-center text-base text-[#0f2748]" />
                          </label>
                        ))}
                      </div>
                    ))}
                  </div>
                  <div className={`mt-2 break-words text-right text-xs font-extrabold ${flagged || (total > enrolled && enrolled) ? 'text-rose-700' : 'text-[#0f2748]'}`}>
                    {tally(r)}
                    {encoded(r) && flagged ? ' (not the same as the other subjects, please check)' : encoded(r) && enrolled > 0 && total !== enrolled ? ` (enrolled is ${enrolled})` : ''}
                  </div>
                </>
              )}
            </div>
          );
        })}

        {rows.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => save('Draft')} disabled={submitted} className="gp-btn-line rounded-lg px-4 py-2.5 text-xs font-extrabold disabled:opacity-50">Save draft</button>
            <button type="button" onClick={() => save('Submitted')} className="gp-btn-navy rounded-lg px-5 py-2.5 text-xs font-extrabold">{submitted ? 'Resubmit' : 'Submit to LIS Coordinator'}</button>
          </div>
        )}
        {message && <p role="status" className="text-sm font-bold text-[#14305a]">{message}</p>}
      </div>

      <Modal open={thanks} onClose={() => setThanks(false)} title="CMSS submitted">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-3xl font-extrabold text-white">✓</div>
          <p className="text-base font-extrabold text-[#0f2748]">Submitted to LIS Coordinator</p>
          <p className="text-sm text-[#5a6a86]">Thank you, Adviser! The {term} CMSS of {section.gradeLevel} {section.name} is complete. We appreciate your hard work.</p>
          <button type="button" onClick={() => setThanks(false)} className="gp-btn-navy rounded-lg px-6 py-2.5 text-xs font-extrabold">Done</button>
        </div>
      </Modal>
    </div>
  );
};
