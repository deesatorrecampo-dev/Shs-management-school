import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { dailyId, sectionSubmission } from '../utils/monthAttendance';

/** Monthly attendance submission of one advisory section, shown on the Dashboard. */
export const AttendanceSubmitCard: React.FC<{ sectionId: string }> = ({ sectionId }) => {
  const { state, activeTerm, getSectionName, isLearnerExcludedInTerm, submitAttendanceToLis } = useSchool();
  const today = new Date().toLocaleDateString('en-CA');
  const [month, setMonth] = useState(today.slice(0, 7));
  const sub = sectionSubmission(state, sectionId, month);
  const day = state.meta.attendanceDeadlineDay ?? 30;
  const label = new Date(`${month}-01T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const roster = state.learners.filter((l) => l.sectionId === sectionId);
  const records = state.attendance.filter((r) => r.assignmentId === dailyId(sectionId) && r.date.startsWith(month) && r.date <= today);
  // Counts come from the latest day with attendance in the chosen month.
  const lastDay = records.map((r) => r.date).sort().pop();

  const submit = () => {
    const marks = new Map(records.filter((r) => r.date === lastDay).map((r) => [r.learnerId, r.status]));
    const n = { present: 0, late: 0, excused: 0, absent: 0, droppedOrTransferred: 0, totalLearners: roster.length };
    roster.forEach((l) => {
      if (isLearnerExcludedInTerm(l.id, activeTerm)) { n.droppedOrTransferred += 1; return; }
      const st = marks.get(l.id);
      if (st === 'P') n.present += 1;
      else if (st === 'L') n.late += 1;
      else if (st === 'E') n.excused += 1;
      else if (st === 'A') n.absent += 1;
    });
    submitAttendanceToLis({ sectionId, assignmentId: dailyId(sectionId), monthKey: month, termId: activeTerm, summary: n });
  };

  return (
    <div className="rounded-2xl border border-l-4 border-[#dce6f5] border-l-[#14308f] bg-[#f7faff] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 text-sm font-extrabold text-[#0f2748]">
          Monthly Attendance — {getSectionName(sectionId)} · {label}
        </span>
        <input type="month" aria-label="Attendance month" value={month} max={today.slice(0, 7)}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="rounded-lg border border-[#cfdceb] bg-white px-2 py-1 text-xs" />
      </div>
      <p className="mt-1 text-xs text-[#5a6a86]">
        Deadline: day {day} of the month{state.meta.attendanceAutoSubmit !== false ? ' · Auto-submit ON' : ''}
      </p>
      <p className="mt-1 text-xs font-bold text-[#0f2748]">
        {!sub ? 'Not yet submitted'
          : sub.status === 'verified' ? `Verified by ${sub.verifiedBy ?? 'Admin'}`
          : sub.autoSubmitted ? 'Auto-submitted (deadline)' : 'Submitted to LIS / Admin'}
      </p>
      {sub && (
        <p className="text-xs text-[#5a6a86]">
          Last sent by {sub.submittedByName} · {sub.summary.present} Present, {sub.summary.absent} Absent, {sub.summary.droppedOrTransferred} Drop/Trans
        </p>
      )}
      <button type="button" onClick={submit} disabled={!lastDay}
        className="gp-btn-gold mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold disabled:opacity-45">
        <Send className="h-3.5 w-3.5" /> {sub ? 'Re-Submit to LIS / Admin' : 'Submit to LIS / Admin'}
      </button>
      {!lastDay && <p className="mt-1 text-xs text-rose-700">No attendance marked for this month yet.</p>}
    </div>
  );
};
