import React, { useState } from 'react';
import { useSchool, LearnerProfile } from '../context/SchoolContext';
import { Learner, Section } from '../types/school';
import { specChoices } from '../utils/tracks';

type Key = keyof LearnerProfile;
type Draft = Record<string, Partial<Record<Key, string>>>;
const DEFAULTS = ['Parent / Guardian', 'Guardian', 'Not provided'];
const COLUMNS: [Key, string][] = [
  ['lrn', 'LRN'], ['lastName', 'Last name'], ['firstName', 'First name'], ['middleName', 'Middle name'], ['gender', 'Sex (M/F)'],
  ['birthDate', 'Birthdate (MM/DD/YYYY)'], ['specialization', 'Specialization'], ['guardianName', 'Guardian'], ['guardianRelation', 'Relation'], ['guardianContact', 'Contact'],
];

const usDate = (iso: string) => (iso ? `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}` : '');
const isoDate = (v: string) => {
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  const iso = us ? `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}` : v;
  const date = new Date(`${iso}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) && date <= new Date() ? iso : null;
};
const stored = (l: Learner, k: Key) => {
  if (k === 'middleName') return l.middleName || l.middleInitial || '';
  const v = String((l as unknown as Record<string, unknown>)[k] ?? '');
  if (k === 'birthDate') return usDate(v);
  return k.startsWith('guardian') && DEFAULTS.includes(v) ? '' : v;
};

/** One table to type or paste the profiles of the whole section. Blank cells never erase saved data. */
export const BulkProfileEdit: React.FC<{ learners: Learner[]; section: Section }> = ({ learners, section }) => {
  const { state, updateLearnerProfiles } = useSchool();
  const [order, setOrder] = useState<string[] | null>(null); // rows stay put while names are edited
  const [draft, setDraft] = useState<Draft>({});
  const [preview, setPreview] = useState(false);
  const choices = specChoices(state.trackConfigs, section);
  const columns = COLUMNS.filter(([k]) => k !== 'specialization' || choices.length > 0);
  const rows = (order ?? []).map((id) => learners.find((l) => l.id === id)).filter((l): l is Learner => !!l);

  const patches: Record<string, Partial<LearnerProfile>> = {};
  const changes: string[] = [];
  const errors: string[] = [];
  const lrns = new Map(state.learners.map((l) => [l.id, l.lrn]));
  rows.forEach((l) => {
    columns.forEach(([k, title]) => {
      const typed = draft[l.id]?.[k]?.trim();
      if (!typed || typed === stored(l, k)) return;
      let value: string | null = typed;
      if (k === 'lrn') value = /^\d{6,14}$/.test(typed.replace(/\s+/g, '')) ? typed.replace(/\s+/g, '') : null;
      if (k === 'gender') value = /^m(ale)?$/i.test(typed) ? 'Male' : /^f(emale)?$/i.test(typed) ? 'Female' : null;
      if (k === 'birthDate') value = isoDate(typed);
      if (k === 'specialization') value = choices.find((c) => c.toLowerCase() === typed.toLowerCase()) ?? null;
      const who = `${l.lastName}, ${l.firstName}`;
      if (value === null) return void errors.push(`${who}: check ${title} "${typed}".`);
      const shown = k === 'birthDate' ? usDate(value) : value;
      if (shown === stored(l, k)) return;
      patches[l.id] = { ...patches[l.id], [k]: value };
      changes.push(`${who} · ${title}: ${stored(l, k) || '(blank)'} → ${shown}`);
      if (k === 'lrn') lrns.set(l.id, value);
    });
  });
  Object.entries(patches).forEach(([id, p]) => {
    if (p.lrn && [...lrns].some(([other, lrn]) => other !== id && lrn === p.lrn)) errors.push(`LRN ${p.lrn} is already used by another learner.`);
  });

  const edit = (next: Draft) => { setDraft(next); setPreview(false); };
  const paste = (e: React.ClipboardEvent, row: number, col: number) => {
    const text = e.clipboardData.getData('text').replace(/\r/g, '').replace(/\n+$/, '');
    if (!/[\t\n]/.test(text)) return;
    e.preventDefault();
    const next: Draft = { ...draft };
    text.split('\n').forEach((line, i) => line.split('\t').forEach((v, j) => {
      const l = rows[row + i];
      const c = columns[col + j];
      if (l && c && v.trim()) next[l.id] = { ...next[l.id], [c[0]]: v.trim() };
    }));
    edit(next);
  };
  const close = () => { setOrder(null); edit({}); };

  if (!order) {
    return (
      <button type="button" disabled={!learners.length} onClick={() => setOrder(learners.map((l) => l.id))}
        className="no-print gp-btn-gold rounded-full px-4 py-2 text-xs font-extrabold disabled:opacity-40">
        Edit all profiles
      </button>
    );
  }
  return (
    <section className="no-print gp-card space-y-3 p-4">
      <p className="text-xs text-[#5a6a86]">Type in the cells, or paste a block from Excel into the first cell. Blank cells keep the saved data.</p>
      <div className="max-h-[65dvh] overflow-auto">
        <table className="text-xs">
          <thead>
            <tr className="sticky top-0 z-10 bg-[#f1f5fb] text-left text-[#1b2f52]">
              <th className="sticky left-0 bg-[#f1f5fb] px-2 py-2">Learner</th>
              {columns.map(([k, title]) => <th key={k} className="whitespace-nowrap px-1 py-2">{title}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((l, r) => (
              <tr key={l.id}>
                <th className="sticky left-0 max-w-[9rem] truncate bg-white px-2 text-left text-[#0f2748]">{r + 1}. {l.lastName}, {l.firstName}</th>
                {columns.map(([k, title], c) => (
                  <td key={k} className="p-0.5">
                    <input aria-label={`${title} of ${l.lastName}`} value={draft[l.id]?.[k] ?? stored(l, k)}
                      onPaste={(e) => paste(e, r, c)} onChange={(e) => edit({ ...draft, [l.id]: { ...draft[l.id], [k]: e.target.value } })}
                      className={`w-32 rounded border px-2 py-1 ${draft[l.id]?.[k] !== undefined && draft[l.id]?.[k] !== stored(l, k) ? 'border-[#d9a21b] bg-[#fdf6df]' : 'border-[#cfdceb] bg-white'}`} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {errors.length > 0 && <ul className="text-xs font-bold text-rose-700">{errors.map((x, i) => <li key={i}>{x}</li>)}</ul>}
      {preview && <ul className="max-h-48 overflow-auto rounded-lg bg-[#f7faff] p-3 text-xs text-[#0f2748]">{changes.map((x, i) => <li key={i}>{x}</li>)}</ul>}
      <div className="flex gap-2">
        <button type="button" disabled={!changes.length || errors.length > 0}
          onClick={() => { if (!preview) return setPreview(true); updateLearnerProfiles(patches, section.id); close(); }}
          className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold disabled:opacity-40">
          {preview ? `Confirm and save ${changes.length} change(s)` : `Preview changes (${changes.length})`}
        </button>
        <button type="button" onClick={close} className="gp-btn-line rounded-full px-4 py-2 text-xs font-extrabold">Cancel</button>
      </div>
    </section>
  );
};
