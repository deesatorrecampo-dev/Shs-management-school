import React, { useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import { Section } from '../types/school';

const norm = (v: string) =>
  v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

export const BulkLrn: React.FC<{ sections: Section[] }> = ({ sections }) => {
  const { state, updateLearnerLrns } = useSchool();
  const [sectionId, setSectionId] = useState('');
  const [text, setText] = useState('');
  const section = sections.find((s) => s.id === sectionId) ?? sections[0];
  if (!section) return null;

  const learners = state.learners
    .filter((l) => l.sectionId === section.id)
    .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const numbersOnly = lines.every((l) => /^\d[\d\s-]*$/.test(l));
  const used = new Set<string>();

  const rows = lines.map((line, i) => {
    const lrn = (line.match(/\d[\d-]{4,}\d/)?.[0] ?? '').replace(/-/g, '');
    const name = norm(line.replace(/\d[\d-]{4,}\d/, ''));
    const matches = numbersOnly
      ? learners.slice(i, i + 1)
      : learners.filter((l) => {
          const full = [l.lastName + l.firstName, l.firstName + l.lastName].map(norm);
          const withMi = [
            l.lastName + l.firstName + l.middleInitial,
            l.firstName + l.middleInitial + l.lastName,
          ].map(norm);
          return full.includes(name) || withMi.includes(name);
        });
    const learner = matches.length === 1 ? matches[0] : undefined;
    let error = '';
    if (!/^\d{6,14}$/.test(lrn)) error = 'No valid LRN';
    else if (!learner) error = matches.length > 1 ? 'More than one learner has this name' : 'No matching learner';
    else if (used.has(lrn) || used.has(learner.id)) error = 'Repeated in this list';
    else if (state.learners.some((l) => l.lrn === lrn && l.id !== learner.id)) error = 'LRN belongs to another learner';
    if (!error && learner) used.add(lrn).add(learner.id);
    return { line, lrn, learner, error };
  });
  const countMismatch = numbersOnly && lines.length > 0 && lines.length !== learners.length;
  const good = countMismatch ? [] : rows.filter((r) => !r.error);

  return (
    <section className="gp-card space-y-3 p-5">
      <h2 className="font-display text-base font-extrabold text-[#0f2748]">Bulk LRN entry</h2>
      <p className="text-xs text-[#5a6a86]">
        Paste one learner per line from Excel: name (Last, First) and LRN. You can also paste LRNs only, in the same
        alphabetical order as the class list. Check the preview before saving.
      </p>
      {sections.length > 1 && (
        <select
          aria-label="Section"
          value={section.id}
          onChange={(e) => setSectionId(e.target.value)}
          className="rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm font-bold text-[#0f2748]"
        >
          {sections.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      )}
      <textarea
        aria-label="Names and LRNs"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        placeholder={'Dela Cruz, Juan\t123456789012'}
        className="w-full rounded-xl border border-[#cfdceb] bg-white p-3 font-mono text-xs"
      />
      {countMismatch && (
        <p className="text-xs font-bold text-rose-700">
          {lines.length} LRNs but {learners.length} learners. Add names beside the LRNs, or make the counts equal.
        </p>
      )}
      {rows.length > 0 && !countMismatch && (
        <ul className="max-h-56 overflow-y-auto text-xs">
          {rows.map((r, i) => (
            <li key={i} className={r.error ? 'text-rose-700' : 'text-[#0f2748]'}>
              {r.error
                ? `${r.line}: ${r.error}`
                : `${r.learner!.lastName}, ${r.learner!.firstName}: ${r.lrn}`}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        disabled={!good.length}
        onClick={() => {
          updateLearnerLrns(Object.fromEntries(good.map((r) => [r.learner!.id, r.lrn])));
          setText('');
        }}
        className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold disabled:opacity-50"
      >
        Save {good.length} LRN(s)
      </button>
    </section>
  );
};
