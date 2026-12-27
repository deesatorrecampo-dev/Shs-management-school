import React, { useState } from 'react';
import { Modal } from './Modal';
import { useSchool } from '../context/SchoolContext';
import { Learner, TermId } from '../types/school';

type Draft = Partial<Pick<Learner, 'middleName' | 'birthDate' | 'sf9Comments'>>;
const input = 'rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm font-normal';

export const MiddleNameModal: React.FC<{ learners: Learner[]; onClose: () => void }> = ({ learners, onClose }) => {
  const { updateLearnerDetails } = useSchool();
  const [draft, setDraft] = useState<Record<string, Draft>>({});
  const set = (id: string, patch: Draft) => setDraft((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  return (
    <Modal open title="Learner Details" subtitle="Printed on the SF 5A and SF 9." onClose={onClose}>
      <form
        className="grid gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (Object.keys(draft).length) updateLearnerDetails(draft);
          onClose();
        }}
      >
        {[...learners].sort((a, b) => a.lastName.localeCompare(b.lastName)).map((l) => {
          const comments = draft[l.id]?.sf9Comments ?? l.sf9Comments ?? {};
          return (
            <details key={l.id} className="rounded-lg border border-[#d9e3f0] px-3 py-2 text-xs font-bold text-[#0f2748]">
              <summary className="cursor-pointer">{l.lastName}, {l.firstName}{l.birthDate ? '' : ' (no birthdate)'}</summary>
              <div className="mt-2 grid gap-2">
                <label className="grid gap-1">Middle name
                  <input className={input} value={draft[l.id]?.middleName ?? (l.middleName || l.middleInitial)} onChange={(e) => set(l.id, { middleName: e.target.value })} />
                </label>
                <label className="grid gap-1">Birthdate
                  <input type="date" className={input} value={draft[l.id]?.birthDate ?? l.birthDate ?? ''} onChange={(e) => set(l.id, { birthDate: e.target.value })} />
                </label>
                {(['T1', 'T2', 'T3'] as TermId[]).map((t, i) => (
                  <label key={t} className="grid gap-1">SF 9 comment, Term {i + 1}
                    <textarea rows={2} maxLength={240} className={input} value={comments[t] ?? ''} onChange={(e) => set(l.id, { sf9Comments: { ...comments, [t]: e.target.value } })} />
                  </label>
                ))}
              </div>
            </details>
          );
        })}
        <button type="submit" className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold">Save details</button>
      </form>
    </Modal>
  );
};
