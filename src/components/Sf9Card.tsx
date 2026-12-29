import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { Learner, Section } from '../types/school';
import { buildSf9, downloadSf9, hasSf9Layout, isSf9Academic, isSf9Grade12, SF9_SLOTS, sf9Mapping } from '../utils/sf9';
import { formSignatories } from '../utils/signatories';

const select = 'rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm font-normal';

export const Sf9Card: React.FC<{ section?: Section; onDetails: () => void; onSignatories: () => void }> = ({ section, onDetails, onSignatories }) => {
  const { state, activeTerm, updateSchoolMeta, recordGeneratedForm, notify } = useSchool();
  const [pick, setPick] = useState('');
  const supported = Boolean(section && hasSf9Layout(section));
  const learners = section
    ? state.learners
        .filter((l) => {
          const s = state.learnerStatuses?.[l.id];
          return l.sectionId === section.id && (!s || s.status === 'active');
        })
        .sort((a, b) => b.gender.localeCompare(a.gender) || a.lastName.localeCompare(b.lastName))
    : [];
  const assignments = section ? state.assignments.filter((a) => a.sectionId === section.id && a.active) : [];
  const map = section ? sf9Mapping(state, section.id) : undefined;

  const slots = SF9_SLOTS.filter((s) => isSf9Academic(section) || !/elective[23]/.test(s.key));

  const generate = async (list: Learner[], fileName: string) => {
    if (!section || !list.length) {
      notify('No learners in this section yet.', 'warning');
      return;
    }
    const incomplete = list.filter((l) => buildSf9(state, l).average === null).length;
    const noBirth = list.filter((l) => !l.birthDate).length;
    const crowded = list.filter((l) => buildSf9(state, l).g12?.leftOut).length;
    const problems = [
      crowded ? `${crowded} learner(s) have more subjects in a term than the card has rows; the extra ones are left out.` : '',
      incomplete ? `${incomplete} learner(s) do not have all grades yet; finals and general average stay blank.` : '',
      noBirth ? `${noBirth} learner(s) have no birthdate; age stays blank.` : '',
    ].filter(Boolean);
    if (problems.length && !window.confirm(`${problems.join('\n')}\nGenerate anyway?`)) return;
    try {
      await downloadSf9(state, list, formSignatories(state, 'SF9'), fileName);
      recordGeneratedForm({ formType: 'SF9 Report Card', title: `SF 9 — ${fileName}`, termId: activeTerm, sectionId: section.id });
    } catch {
      notify('Could not generate the SF9. Check your connection and try again.', 'warning');
    }
  };

  return (
    <div className="gp-card flex flex-col justify-between gap-3 p-5">
      <div>
        <h2 className="font-display text-lg font-extrabold text-[#0f2748]">SF 9</h2>
        <div className="text-xs font-bold text-[#14308f]">Learner's Performance Report</div>
        <p className="mt-1.5 text-xs text-[#5a6a86]">
          {!supported ? 'Only the Grade 11 and 12 TechPro and Academic layouts are available. This section needs its own template.'
            : isSf9Grade12(section) ? 'Grade 12 layout. Electives are placed by the term they have grades in.' : 'Grade 11 layout, filled from posted grades and attendance.'}
        </p>
      </div>
      {supported && map && section && (
        <>
          {!isSf9Grade12(section) && <details className="text-xs font-bold text-[#0f2748]">
            <summary className="cursor-pointer">Subjects on the card ({slots.filter((s) => map[s.key]).length}/{slots.length} matched)</summary>
            <div className="mt-2 grid gap-2">
              {slots.map((slot) => (
                <label key={slot.key} className="grid gap-1">
                  {slot.label}
                  <select
                    className={select}
                    value={map[slot.key]}
                    onChange={(e) => updateSchoolMeta({ sf9Map: { ...state.meta.sf9Map, [section.id]: { ...state.meta.sf9Map?.[section.id], [slot.key]: e.target.value } } })}
                  >
                    <option value="">None</option>
                    {assignments.map((a) => <option key={a.id} value={a.id}>{state.subjects.find((s) => s.id === a.subjectId)?.title ?? a.subjectId}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </details>}
          <label className="grid gap-1 text-xs font-bold text-[#0f2748]">
            Learner
            <select className={select} value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">All learners ({learners.length})</option>
              {learners.map((l) => <option key={l.id} value={l.id}>{l.lastName}, {l.firstName}</option>)}
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              const one = learners.find((l) => l.id === pick);
              void generate(one ? [one] : learners, one ? `${one.lastName}_${one.firstName}` : section.name);
            }}
            className="gp-btn-gold inline-flex items-center justify-center gap-1 rounded-full px-3 py-2 text-xs font-extrabold"
          >
            <Printer className="h-3.5 w-3.5" />
            Export SF9 (PDF)
          </button>
          <button type="button" onClick={onDetails} className="gp-btn-line rounded-full px-3 py-2 text-[11.5px] font-extrabold">Learner details and comments</button>
          <button type="button" onClick={onSignatories} className="gp-btn-line rounded-full px-3 py-2 text-[11.5px] font-extrabold">Signatories</button>
        </>
      )}
    </div>
  );
};
