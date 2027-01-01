import React, { useState } from 'react';
import { useSchool } from '../../context/SchoolContext';
import { officialTitles } from '../../utils/ecrWeights';
import { sectionSpecs, sectionSpecLabel } from '../../utils/tracks';
import { cmssSubjectsOf, subjectKey, uniqueSubjects } from '../../utils/cmssList';

const unique = (list: string[]) => [...new Map(list.map((t) => t.trim()).filter(Boolean).map((t) => [t.toLowerCase(), t])).values()];

/** Bulk CMSS subjects: filter sections, tick subjects once, apply to all. Admin and Grade Leaders only. */
export const CmssSubjects: React.FC<{ gradeLevel?: string }> = ({ gradeLevel }) => {
  const { state, saveCmssSubjects } = useSchool();
  const [grade, setGrade] = useState('All');
  const [track, setTrack] = useState('All');
  const [spec, setSpec] = useState('All');
  const [off, setOff] = useState<Set<string>>(new Set()); // sections unticked
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [extra, setExtra] = useState('');
  const [message, setMessage] = useState('');

  const mine = state.sections.filter((s) => !gradeLevel || s.gradeLevel === gradeLevel);
  const grades = unique(mine.map((s) => s.gradeLevel)).sort();
  const byGrade = mine.filter((s) => grade === 'All' || s.gradeLevel === grade);
  const tracks = unique(byGrade.map((s) => s.track)).sort();
  const byTrack = byGrade.filter((s) => track === 'All' || s.track === track);
  const specs = unique(byTrack.flatMap(sectionSpecs)).sort();
  const shown = byTrack
    .filter((s) => spec === 'All' || sectionSpecs(s).includes(spec))
    .sort((a, b) => a.gradeLevel.localeCompare(b.gradeLevel) || a.name.localeCompare(b.name));
  const targets = shown.filter((s) => !off.has(s.id));
  const listOf = (id: string) => (state.cmssSubjects ?? []).find((x) => x.id === id)?.subjects ?? [];
  const catalog = uniqueSubjects(state, [...officialTitles(), ...state.subjects.map((s) => s.title)]);
  const visible = catalog.filter((t) => t.toLowerCase().includes(search.toLowerCase()));
  const chosen = unique([...picked, ...extra.split('\n')]);

  const flip = (set: Set<string>, value: string) => { const next = new Set(set); if (!next.delete(value)) next.add(value); return next; };
  const entryOf = (id: string) => (state.cmssSubjects ?? []).find((x) => x.id === id);
  // What the advisers of the ticked sections see right now, with the number of sections for each.
  const current = uniqueSubjects(state, targets.flatMap((s) => cmssSubjectsOf(state, s)))
    .map((name) => ({ name, count: targets.filter((s) => cmssSubjectsOf(state, s).some((n) => subjectKey(state, n) === subjectKey(state, name))).length }));
  const deleted = uniqueSubjects(state, targets.flatMap((s) => entryOf(s.id)?.removed ?? []));

  /** Deletes (or brings back) subjects in every ticked section. */
  const change = (names: string[], remove: boolean) => {
    const keys = new Set(names.map((n) => subjectKey(state, n)));
    const other = (list: string[]) => list.filter((n) => !keys.has(subjectKey(state, n)));
    saveCmssSubjects(targets.map((s) => ({
      id: s.id,
      subjects: remove ? other(listOf(s.id)) : listOf(s.id),
      removed: remove ? [...other(entryOf(s.id)?.removed ?? []), ...names] : other(entryOf(s.id)?.removed ?? []),
    })));
  };

  const deleteOne = (name: string) => {
    if (!window.confirm(`Delete "${name}" from the CMSS of ${targets.length} ticked section(s)?`)) return;
    change([name], true);
    setMessage(`Deleted: ${name}. You can bring it back below.`);
  };

  const apply = (remove: boolean) => {
    if (!targets.length) return setMessage('Tick at least one section.');
    if (!chosen.length) return setMessage('Tick at least one subject.');
    if (!window.confirm(`${remove ? 'Remove' : 'Add'} ${chosen.length} subject(s) ${remove ? 'from' : 'to'} ${targets.length} section(s)?`)) return;
    if (remove) change(chosen, true);
    else {
      const keys = new Set(chosen.map((t) => subjectKey(state, t)));
      saveCmssSubjects(targets.map((s) => ({
        id: s.id,
        subjects: unique([...listOf(s.id), ...chosen]),
        removed: (entryOf(s.id)?.removed ?? []).filter((t) => !keys.has(subjectKey(state, t))),
      })));
    }
    setPicked(new Set());
    setExtra('');
    setMessage(`Done: ${targets.length} section(s) updated.`);
  };

  const control = 'w-full rounded-lg border border-[#cfdceb] bg-white px-3 py-2 text-sm text-[#0f2748]';
  const box = 'max-h-56 overflow-y-auto rounded-lg border border-[#e5ecf5] p-2';
  const select = (label: string, value: string, set: (v: string) => void, options: string[]) => (
    <label className="text-xs font-bold text-[#5a6a86]">{label}
      <select value={value} onChange={(e) => { set(e.target.value); setOff(new Set()); setMessage(''); }} className={`${control} mt-1 font-bold`}>
        <option value="All">All</option>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );
  return (
    <details className="no-print rounded-xl border border-[#d9e1ec] bg-white p-4">
      <summary className="cursor-pointer text-sm font-extrabold text-[#0f2748]">CMSS subjects (add or delete)</summary>
      <div className="mt-3 space-y-4">
        <div className="grid gap-2 sm:grid-cols-3">
          {select('Grade level', grade, (v) => { setGrade(v); setTrack('All'); setSpec('All'); }, grades)}
          {select('Track', track, (v) => { setTrack(v); setSpec('All'); }, tracks)}
          {select('Specialization', spec, setSpec, specs)}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#0f2748]">1. Sections ({targets.length} of {shown.length} ticked)</div>
            <div className={box}>
              {shown.map((s) => (
                <label key={s.id} className="flex items-start gap-2 py-1 text-xs text-[#0f2748]">
                  <input type="checkbox" checked={!off.has(s.id)} onChange={() => setOff(flip(off, s.id))} />
                  <span><b>{s.gradeLevel} · {s.name}</b> {sectionSpecLabel(s)}<br /><span className="text-[#5a6a86]">{listOf(s.id).join(', ') || 'No subjects yet'}</span></span>
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#0f2748]">2. Subjects ({chosen.length} chosen)</div>
            <input aria-label="Search subjects" placeholder="Search subject" value={search} onChange={(e) => setSearch(e.target.value)} className={control} />
            <div className={box}>
              {visible.map((t) => (
                <label key={t} className="flex items-center gap-2 py-1 text-xs text-[#0f2748]">
                  <input type="checkbox" checked={picked.has(t)} onChange={() => setPicked(flip(picked, t))} />{t}
                </label>
              ))}
            </div>
            <textarea aria-label="Other subjects" rows={3} placeholder="Not on the list? Type or paste here, one per line" value={extra} onChange={(e) => setExtra(e.target.value)} className={control} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => apply(false)} className="gp-btn-navy rounded-lg px-5 py-2.5 text-xs font-extrabold">Add to ticked sections</button>
          <button type="button" onClick={() => apply(true)} className="gp-btn-line rounded-lg px-4 py-2.5 text-xs font-extrabold">Remove from ticked sections</button>
        </div>
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-[#0f2748]">3. Subjects now in the ticked sections ({current.length}) · tap Delete to remove a double</div>
          <ul className="max-h-72 divide-y divide-[#eef2f8] overflow-y-auto rounded-lg border border-[#e5ecf5]">
            {current.map(({ name, count }) => (
              <li key={name} className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="min-w-0 break-words text-xs font-bold text-[#0f2748]">{name} <span className="font-semibold text-[#5a6a86]">· {count} section(s)</span></span>
                <button type="button" aria-label={`Delete ${name}`} onClick={() => deleteOne(name)} className="shrink-0 rounded-full bg-rose-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-rose-700">Delete</button>
              </li>
            ))}
            {!current.length && <li className="px-3 py-3 text-xs text-[#5a6a86]">No subjects yet.</li>}
          </ul>
          {deleted.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-[#5a6a86]">Deleted:</span>
              {deleted.map((name) => (
                <button key={name} type="button" onClick={() => { change([name], false); setMessage(`Restored: ${name}.`); }} className="gp-btn-line rounded-full px-3 py-1 text-[11px] font-bold">↺ {name}</button>
              ))}
            </div>
          )}
        </div>
        {message && <p role="status" className="text-sm font-bold text-[#14305a]">{message}</p>}
      </div>
    </details>
  );
};
