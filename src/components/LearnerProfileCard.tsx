import React, { useState } from 'react';
import { useSchool, type MyInformation } from '../context/SchoolContext';
import type { Learner } from '../types/school';
import { Modal } from './Modal';

const FIELDS: [keyof MyInformation, string, number][] = [
  ['lrn', 'LRN (12 digits)', 12],
  ['birthDate', 'Birthday', 10],
  ['middleName', 'Middle name (full)', 40],
  ['guardianName', 'Parent / Guardian name', 80],
  ['guardianRelation', 'Relationship', 30],
  ['guardianContact', 'Parent / Guardian contact number', 30],
];

const PLACEHOLDERS = ['Parent / Guardian', 'Guardian', 'Not provided'];
const valueOf = (l: Learner, k: keyof MyInformation) => (PLACEHOLDERS.includes(l[k] ?? '') ? '' : l[k] ?? '');
/** How many required details are still empty. Middle name is optional: some learners have none. */
export const missingDetails = (l: Learner) => FIELDS.filter(([k]) => k !== 'middleName' && !valueOf(l, k)).length;

/** Learners fill in their own details so the adviser does not need to type them. */
export const LearnerProfileCard: React.FC<{ learner: Learner }> = ({ learner }) => {
  const { saveMyInformation, getSectionName } = useSchool();
  const [form, setForm] = useState<MyInformation | null>(null);
  const [saving, setSaving] = useState(false);
  const current = (k: keyof MyInformation) => valueOf(learner, k);
  const values = () => Object.fromEntries(FIELDS.map(([k]) => [k, current(k)])) as MyInformation;
  const missing = missingDetails(learner);

  return (
    <section className="gp-card flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <h3 className="text-sm font-extrabold text-[#0f2748]">My Information</h3>
        <p className="text-xs text-[#5a6a86]">{missing ? `${missing} detail${missing > 1 ? 's' : ''} still missing` : 'Complete. Update it when something changes.'}</p>
      </div>
      <button type="button" onClick={() => setForm(values())} className="gp-btn-gold rounded-full px-4 py-2 text-xs font-extrabold">
        {missing ? 'Fill in' : 'Edit'}
      </button>
      <dl className="order-last w-full divide-y divide-[#eef2f8] text-sm">
        {[
          ['Name', `${learner.lastName}, ${learner.firstName}`],
          ['Section', getSectionName(learner.sectionId)],
          ['Gender', learner.gender],
          ...FIELDS.map(([key, label]) => [label.replace(' (12 digits)', ''), current(key)]),
        ].map(([label, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-3 py-1.5">
            <dt className="text-[#5a6a86]">{label}</dt>
            <dd className={`min-w-0 break-words text-right font-bold ${value ? 'text-[#0f2748]' : label.startsWith('Middle') ? 'text-[#5a6a86]' : 'text-rose-700'}`}>
              {value || (label.startsWith('Middle') ? 'None entered' : 'Missing')}
            </dd>
          </div>
        ))}
      </dl>
      <Modal open={!!form} title="My Information" subtitle="Your adviser sees what you save here." onClose={() => setForm(null)}>
        {form && (
          <form
            className="space-y-3 text-xs font-bold text-[#334b6b]"
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              const ok = await saveMyInformation(form);
              setSaving(false);
              if (ok) setForm(null);
            }}
          >
            {FIELDS.map(([key, label, max]) => (
              <label key={key} className="block">{label}
                <input
                  type={key === 'birthDate' ? 'date' : key === 'guardianContact' ? 'tel' : 'text'}
                  inputMode={key === 'lrn' ? 'numeric' : undefined}
                  pattern={key === 'lrn' ? '\\d{12}' : undefined}
                  maxLength={max}
                  disabled={key === 'lrn' && !!learner.lrn}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  className="w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-base font-semibold text-[#0f2748] disabled:bg-[#eef2f8]"
                />
              </label>
            ))}
            {learner.lrn && <p>To correct your LRN, ask your adviser.</p>}
            <button type="submit" disabled={saving} className="gp-btn-navy w-full rounded-xl py-2.5 text-sm font-extrabold disabled:opacity-50">
              {saving ? 'Saving…' : 'Save'}
            </button>
          </form>
        )}
      </Modal>
    </section>
  );
};
