import React, { useState } from 'react';
import { Modal } from './Modal';
import { useSchool } from '../context/SchoolContext';
import { FormSignatories, SchoolFormKey } from '../types/school';
import { formSignatories } from '../utils/signatories';

export const SignatoryModal: React.FC<{ form: SchoolFormKey; onClose: () => void }> = ({ form, onClose }) => {
  const { state, updateSchoolMeta, setSf4Settings } = useSchool();
  const [district, setDistrict] = useState(state.sf4Settings?.district ?? '');
  const [draft, setDraft] = useState<FormSignatories>(() => formSignatories(state, form));

  const field = (label: string, value: string, set: (v: string) => void) => (
    <label key={label} className="grid gap-1 text-xs font-bold text-[#0f2748]">
      {label}
      <input value={value} onChange={(e) => set(e.target.value)} className="rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm" />
    </label>
  );

  return (
    <Modal open title={`${form === 'SF5' ? 'SF 5A' : form === 'SF9' ? 'SF 9' : 'SF 2'} Signatories`} subtitle="The class adviser is filled in automatically." onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          updateSchoolMeta({ formSignatories: { ...state.meta.formSignatories, [form]: draft } });
          if (form !== 'SF2') setSf4Settings({ district });
          onClose();
        }}
      >
        <p className="text-xs text-[#5a6a86]">School Head: <strong>{draft.headName}</strong> (change in Admin &gt; Signatories)</p>
        {form === 'SF9' && field('District (form header)', district, setDistrict)}
        {form === 'SF5' && (
          <>
            {field('District (form header)', district, setDistrict)}
            {field('School Head position', draft.headTitle, (headTitle) => setDraft({ ...draft, headTitle }))}
            {draft.reviewers.map((name, i) =>
              field(`SCC Member ${i + 1}`, name, (v) => setDraft({ ...draft, reviewers: draft.reviewers.map((r, n) => (n === i ? v : r)) }))
            )}
            {field('SCC Co-Chair', draft.coChair, (coChair) => setDraft({ ...draft, coChair }))}
          </>
        )}
        <button type="submit" className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold">Save signatories</button>
      </form>
    </Modal>
  );
};
