import React, { useState } from 'react';
import { Modal } from './Modal';
import { useSchool } from '../context/SchoolContext';
import { Learner, TermId } from '../types/school';
import { specChoices } from '../utils/tracks';

const input = 'rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm font-normal';
const label = 'grid gap-1 text-xs font-bold text-[#0f2748]';
// Stand-ins saved for learners added without guardian details.
const placeholder = (v: string) => (v === 'Parent / Guardian' || v === 'Guardian' || v === 'Not provided' ? '' : v);

/** What the school forms still need from this learner. */
export const missingDetails = (l: Learner) => [
  !l.lrn && 'LRN',
  !l.birthDate && 'Birthdate',
  !placeholder(l.guardianName) && 'Guardian',
  !placeholder(l.guardianContact) && 'Contact',
].filter(Boolean) as string[];

export const LearnerProfileModal: React.FC<{ learner: Learner; onClose: () => void }> = ({ learner, onClose }) => {
  const { state, updateLearnerProfile } = useSchool();
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    lrn: learner.lrn,
    lastName: learner.lastName,
    firstName: learner.firstName,
    middleName: learner.middleName || learner.middleInitial || '',
    gender: learner.gender,
    birthDate: learner.birthDate ?? '',
    specialization: learner.specialization ?? '',
    guardianName: placeholder(learner.guardianName),
    guardianRelation: placeholder(learner.guardianRelation),
    guardianContact: placeholder(learner.guardianContact),
    sf9Comments: learner.sf9Comments ?? {},
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const choices = specChoices(state.trackConfigs, state.sections.find((s) => s.id === learner.sectionId));

  const field = (title: string, key: 'lrn' | 'lastName' | 'firstName' | 'middleName' | 'guardianName' | 'guardianRelation' | 'guardianContact', extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className={label}>{title}
      <input className={input} value={form[key]} onChange={(e) => set({ [key]: e.target.value })} {...extra} />
    </label>
  );

  return (
    <Modal open title="Learner Profile" subtitle="Saved here, used on all school forms." onClose={onClose}>
      <form
        className="grid gap-2 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const res = updateLearnerProfile(learner.id, form);
          if (res.ok) onClose();
          else setError(res.error ?? 'Could not save.');
        }}
      >
        {field('LRN', 'lrn', { inputMode: 'numeric' })}
        {field('Last name', 'lastName', { required: true })}
        {field('First name', 'firstName', { required: true })}
        {field('Middle name', 'middleName')}
        <label className={label}>Sex
          <select className={input} value={form.gender} onChange={(e) => set({ gender: e.target.value as Learner['gender'] })}>
            <option>Male</option><option>Female</option>
          </select>
        </label>
        <label className={label}>Birthdate
          <input type="date" className={input} value={form.birthDate} onChange={(e) => set({ birthDate: e.target.value })} />
        </label>
        {choices.length > 0 && (
          <label className={label}>Specialization
            <select className={input} value={form.specialization} onChange={(e) => set({ specialization: e.target.value })}>
              <option value="">None</option>
              {[...new Set([...choices, ...(learner.specialization ? [learner.specialization] : [])])].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        )}
        {field('Parent / Guardian', 'guardianName')}
        {field('Relationship', 'guardianRelation')}
        {field('Contact number', 'guardianContact', { inputMode: 'tel' })}
        {(['T1', 'T2', 'T3'] as TermId[]).map((t, i) => (
          <label key={t} className={`${label} sm:col-span-2`}>SF 9 comment, Term {i + 1}
            <textarea rows={2} maxLength={240} className={input} value={form.sf9Comments[t] ?? ''} onChange={(e) => set({ sf9Comments: { ...form.sf9Comments, [t]: e.target.value } })} />
          </label>
        ))}
        {error && <p className="text-xs font-bold text-rose-700 sm:col-span-2">{error}</p>}
        <button type="submit" className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold sm:col-span-2">Save profile</button>
      </form>
    </Modal>
  );
};
