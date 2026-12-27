import React, { useState } from 'react';
import { Modal } from './Modal';
import { useSchool } from '../context/SchoolContext';
import { Learner } from '../types/school';

export const MiddleNameModal: React.FC<{ learners: Learner[]; onClose: () => void }> = ({ learners, onClose }) => {
  const { updateLearnerMiddleNames } = useSchool();
  const [draft, setDraft] = useState<Record<string, string>>({});

  return (
    <Modal open title="Learner Middle Names" subtitle="Printed in full on the SF 5A." onClose={onClose}>
      <form
        className="grid gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (Object.keys(draft).length) updateLearnerMiddleNames(draft);
          onClose();
        }}
      >
        {[...learners].sort((a, b) => a.lastName.localeCompare(b.lastName)).map((l) => (
          <label key={l.id} className="grid gap-1 text-xs font-bold text-[#0f2748]">
            {l.lastName}, {l.firstName}
            <input
              value={draft[l.id] ?? (l.middleName || l.middleInitial)}
              onChange={(e) => setDraft({ ...draft, [l.id]: e.target.value })}
              className="rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm"
            />
          </label>
        ))}
        <button type="submit" className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold">Save middle names</button>
      </form>
    </Modal>
  );
};
