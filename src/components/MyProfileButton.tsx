import React, { useState } from 'react';
import { useSchool } from '../context/SchoolContext';
import { Modal } from './Modal';
import { LearnerProfileCard } from './LearnerProfileCard';

// Teachers complete their own details after the Admin creates the account.
export const MyProfileButton: React.FC = () => {
  const { session, state, updateMyProfile } = useSchool();
  const teacher = state.teachers.find((t) => t.id === session?.userId);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', birthDate: '', department: '' });
  const learner = session?.role === 'learner' ? state.learners.find((l) => l.id === session.userId) : undefined;
  if (learner) {
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} className="gp-btn-line rounded-full px-3.5 py-2 text-xs font-bold whitespace-nowrap">
          My profile
        </button>
        <Modal open={open} title="My profile" subtitle="Check that your information is complete." onClose={() => setOpen(false)}>
          <LearnerProfileCard learner={learner} />
        </Modal>
      </>
    );
  }
  if (!teacher || (session?.role !== 'teacher' && session?.role !== 'adviser')) return null;
  const input = 'w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm font-semibold text-[#0f2748]';
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setForm({ name: teacher.name, birthDate: teacher.birthDate ?? '', department: teacher.department });
          setOpen(true);
        }}
        className="gp-btn-line rounded-full px-3.5 py-2 text-xs font-bold whitespace-nowrap"
      >
        My profile
      </button>
      <Modal open={open} title="My profile" subtitle="Keep your details up to date." onClose={() => setOpen(false)}>
        <form
          className="space-y-3 text-xs font-bold text-[#334b6b]"
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.name.trim()) return;
            updateMyProfile(form);
            setOpen(false);
          }}
        >
          <label className="block">Name (Last name, First name M.I.)
            <input required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={input} />
          </label>
          <label className="block">Birthday
            <input type="date" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} className={input} />
          </label>
          <label className="block">Department
            <input maxLength={60} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className={input} />
          </label>
          <button type="submit" className="gp-btn-navy w-full rounded-xl py-2.5 text-sm font-extrabold">Save</button>
        </form>
      </Modal>
    </>
  );
};
