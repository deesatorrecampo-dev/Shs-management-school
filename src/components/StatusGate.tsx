import React from 'react';
import { useSchool } from '../context/SchoolContext';

// The month that still needs confirming: last month if missed, else this month during its last 3 days.
export const useDueStatusMonth = (sectionId?: string): string | undefined => {
  const { state } = useSchool();
  if (!sectionId || !state.learners.some((l) => l.sectionId === sectionId)) return undefined;
  const now = new Date();
  const key = (d: Date) => d.toLocaleDateString('en-CA').slice(0, 7);
  const start = (state.meta.schoolYearStart ?? '2026-06-08').slice(0, 7);
  const end = (state.meta.schoolYearEnd ?? '2027-04-08').slice(0, 7);
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const months = [key(new Date(now.getFullYear(), now.getMonth() - 1, 1))];
  if (now.getDate() >= lastDay - 2) months.push(key(now));
  return months.find((m) => m >= start && m <= end && !state.statusConfirmations?.[`${sectionId}|${m}`]);
};

export const statusMonthLabel = (m: string) =>
  new Date(`${m}-15`).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });

export const StatusGate: React.FC<{ sectionId: string; month: string; reviewing: boolean; onReview: () => void }> = ({
  sectionId,
  month,
  reviewing,
  onReview,
}) => {
  const { confirmLearnerStatus } = useSchool();
  const label = statusMonthLabel(month);
  if (reviewing) {
    return (
      <div className="gp-card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="text-sm text-[#0f2748]">
          Check every learner for <strong>{label}</strong>, then confirm.
        </p>
        <button
          type="button"
          onClick={() => confirmLearnerStatus(sectionId, month)}
          className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold"
        >
          Confirm status for {label}
        </button>
      </div>
    );
  }
  return (
    <div role="alertdialog" aria-label="Learner status update required" className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f2748]/70 p-4">
      <div className="gp-card max-w-sm space-y-3 bg-white p-6 text-center">
        <h2 className="font-display text-lg font-extrabold text-[#0f2748]">Update learner status</h2>
        <p className="text-sm text-[#42526b]">
          The {label} learner status of your advisory class is required before you continue.
        </p>
        <button type="button" autoFocus onClick={onReview} className="gp-btn-navy rounded-full px-5 py-2 text-xs font-extrabold">
          Review learner status
        </button>
      </div>
    </div>
  );
};
