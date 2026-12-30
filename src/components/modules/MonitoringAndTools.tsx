import { onePerSection } from '../../utils/tracks';
import { todayIso } from '../../utils/today';
import { dailyId } from '../../utils/monthAttendance';
import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  HeartHandshake,
  NotebookPen,
  Pin,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { TermCalendar } from './TermCalendar';
import { useSchool } from '../../context/SchoolContext';
import { Modal } from '../Modal';
import {
  ConductRating,
  DepEdBlockKind,
  DepEdCalendarEntry,
  DepEdCoreValue,
  GuidanceReport,
  HolidayEntry,
} from '../../types/school';
import { formatDateTime, formatLearnerFullName } from '../../utils/grading';

/** Limits learners and their records to one section (an adviser's advisory class). */
function useSectionState(full: ReturnType<typeof useSchool>['state'], sectionId?: string) {
  return useMemo(() => {
    if (!sectionId) return full;
    const learners = full.learners.filter((l) => l.sectionId === sectionId);
    const ids = new Set(learners.map((l) => l.id));
    const own = <T extends { learnerId: string }>(rows: T[]) => rows.filter((r) => ids.has(r.learnerId));
    return {
      ...full,
      learners,
      anecdotalRecords: own(full.anecdotalRecords),
      behaviorRecords: own(full.behaviorRecords),
      guidanceReports: own(full.guidanceReports),
    };
  }, [full, sectionId]);
}

/* ============================================================
   1. ANECDOTAL RECORDS
   ============================================================ */
export const AnecdotalRecordsModule: React.FC<{ sectionId?: string }> = ({ sectionId }) => {
  const {
    state: fullState,
    activeTerm,
    getSectionName,
    addAnecdotalRecord,
    toggleAnecdotalStatus,
    deleteAnecdotalRecord,
  } = useSchool();
  const state = useSectionState(fullState, sectionId);
  const [showAdd, setShowAdd] = useState(false);
  const [learnerId, setLearnerId] = useState(state.learners[0]?.id ?? '');
  const [type, setType] = useState<'positive' | 'concern' | 'intervention'>('concern');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [date, setDate] = useState(todayIso);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const learner = state.learners.find((l) => l.id === learnerId);
    if (!learner || !title.trim()) return;
    addAnecdotalRecord({
      learnerId,
      sectionId: learner.sectionId,
      termId: activeTerm,
      date,
      type,
      title: title.trim(),
      details: details.trim(),
      actionTaken: actionTaken.trim(),
      status: type === 'positive' ? 'resolved' : 'open',
    });
    setTitle('');
    setDetails('');
    setActionTaken('');
    setShowAdd(false);
  };

  const badgeCls = (t: string) =>
    t === 'positive'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : t === 'intervention'
      ? 'bg-blue-50 text-[#14308f] border-blue-200'
      : 'bg-amber-50 text-amber-800 border-amber-200';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Anecdotal Records
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            Document notable learner milestones, concerns, and teacher interventions ({activeTerm}).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
        >
          <Plus className="h-3.5 w-3.5" />
          New Record
        </button>
      </div>

      <div className="space-y-3">
        {state.anecdotalRecords.map((rec) => {
          const learner = state.learners.find((l) => l.id === rec.learnerId);
          return (
            <article key={rec.id} className="gp-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold capitalize ${badgeCls(
                        rec.type
                      )}`}
                    >
                      {rec.type}
                    </span>
                    <span className="font-display text-base font-extrabold text-[#0f2748]">
                      {rec.title}
                    </span>
                    <span className="font-mono text-[11px] text-[#5a6a86]">
                      · {rec.date} ({rec.termId})
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-bold text-[#14308f]">
                    {learner ? formatLearnerFullName(learner) : 'Learner'} —{' '}
                    {getSectionName(rec.sectionId)}
                  </div>
                  <p className="mt-2 text-sm text-[#334b6b]">{rec.details}</p>
                  {rec.actionTaken && (
                    <p className="mt-1.5 text-xs text-[#5a6a86]">
                      <strong className="text-[#0f2748]">Action taken:</strong> {rec.actionTaken}
                    </p>
                  )}
                  <div className="mt-2 text-[11px] text-[#5a6a86]">
                    Recorded by {rec.recordedBy}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleAnecdotalStatus(rec.id)}
                    className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                      rec.status === 'resolved'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-[#fff2e8] text-[#c2570c]'
                    }`}
                  >
                    {rec.status === 'resolved' ? 'Resolved' : 'Mark Resolved'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteAnecdotalRecord(rec.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
        {state.anecdotalRecords.length === 0 && (
          <div className="gp-card p-10 text-center text-sm text-[#5a6a86]">
            No anecdotal records logged yet.
          </div>
        )}
      </div>

      <Modal open={showAdd} title="Add Anecdotal Record" onClose={() => setShowAdd(false)}>
        <form onSubmit={handleAdd} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Learner</label>
              <select
                value={learnerId}
                onChange={(e) => setLearnerId(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              >
                {state.learners.map((l) => (
                  <option key={l.id} value={l.id}>
                    {formatLearnerFullName(l)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as 'positive' | 'concern' | 'intervention')}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              >
                <option value="positive">Positive Milestone</option>
                <option value="concern">Concern</option>
                <option value="intervention">Intervention</option>
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Brief summary..."
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#334b6b]">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">Details</label>
            <textarea
              rows={3}
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">Action Taken</label>
            <input
              type="text"
              value={actionTaken}
              onChange={(e) => setActionTaken(e.target.value)}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button type="submit" className="gp-btn-navy rounded-full px-5 py-2 text-xs font-bold">
              Save Record
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

/* ============================================================
   2. BEHAVIOR MONITORING (DepEd Core Values)
   ============================================================ */
export const BehaviorMonitoringModule: React.FC<{ sectionId?: string }> = ({ sectionId }) => {
  const { state: fullState, activeTerm, getSectionName, addBehaviorRecord, deleteBehaviorRecord } =
    useSchool();
  const state = useSectionState(fullState, sectionId);
  const [showAdd, setShowAdd] = useState(false);
  const [learnerId, setLearnerId] = useState(state.learners[0]?.id ?? '');
  const [coreValue, setCoreValue] = useState<DepEdCoreValue>('Makatao');
  const [rating, setRating] = useState<ConductRating>('AO');
  const [remarks, setRemarks] = useState('');

  const ratingLabel: Record<ConductRating, { text: string; cls: string }> = {
    AO: { text: 'Always Observed', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    SO: { text: 'Sometimes Observed', cls: 'bg-blue-50 text-[#14308f] border-blue-200' },
    RO: { text: 'Rarely Observed', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    NO: { text: 'Not Observed', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Behavior Monitoring
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            Track DepEd Core Values observed behaviors (AO / SO / RO / NO) for {activeTerm}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
        >
          <Plus className="h-3.5 w-3.5" />
          Log Observation
        </button>
      </div>

      <section className="gp-card overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] text-xs font-extrabold text-[#1b2f52]">
              <th className="px-5 py-3">Date</th>
              <th className="px-4 py-3">Learner</th>
              <th className="px-4 py-3">Core Value</th>
              <th className="px-4 py-3">Rating</th>
              <th className="px-4 py-3">Remarks</th>
              <th className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef2f8]">
            {state.behaviorRecords.map((b) => {
              const learner = state.learners.find((l) => l.id === b.learnerId);
              const meta = ratingLabel[b.rating];
              return (
                <tr key={b.id} className="hover:bg-[#f7faff]">
                  <td className="px-5 py-3 font-mono text-xs text-[#5a6a86] whitespace-nowrap">
                    {b.date}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0f2748]">
                      {learner ? formatLearnerFullName(learner) : 'Learner'}
                    </div>
                    <div className="text-[11px] text-[#5a6a86]">{getSectionName(b.sectionId)}</div>
                  </td>
                  <td className="px-4 py-3 text-xs font-extrabold text-[#14308f]">{b.coreValue}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold ${meta.cls}`}>
                      {b.rating} · {meta.text}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#334b6b]">{b.remarks}</td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => deleteBehaviorRecord(b.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <Modal open={showAdd} title="Log Behavior Observation" onClose={() => setShowAdd(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const learner = state.learners.find((l) => l.id === learnerId);
            if (!learner) return;
            addBehaviorRecord({
              learnerId,
              sectionId: learner.sectionId,
              termId: activeTerm,
              date: new Date().toISOString().slice(0, 10),
              coreValue,
              rating,
              remarks: remarks.trim() || 'Observed in class.',
            });
            setRemarks('');
            setShowAdd(false);
          }}
          className="space-y-3.5"
        >
          <select
            value={learnerId}
            onChange={(e) => setLearnerId(e.target.value)}
            className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
          >
            {state.learners.map((l) => (
              <option key={l.id} value={l.id}>
                {formatLearnerFullName(l)}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={coreValue}
              onChange={(e) => setCoreValue(e.target.value as DepEdCoreValue)}
              className="rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            >
              {(['Maka-Diyos', 'Makatao', 'Makakalikasan', 'Makabansa'] as DepEdCoreValue[]).map(
                (v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                )
              )}
            </select>
            <select
              value={rating}
              onChange={(e) => setRating(e.target.value as ConductRating)}
              className="rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            >
              <option value="AO">AO — Always Observed</option>
              <option value="SO">SO — Sometimes Observed</option>
              <option value="RO">RO — Rarely Observed</option>
              <option value="NO">NO — Not Observed</option>
            </select>
          </div>
          <textarea
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Remarks or observed incident..."
            className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">
              Cancel
            </button>
            <button type="submit" className="gp-btn-navy rounded-full px-5 py-2 text-xs font-bold">
              Save
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

/* ============================================================
   3. GUIDANCE REPORTS
   ============================================================ */
export const GuidanceReportsModule: React.FC<{ sectionId?: string }> = ({ sectionId }) => {
  const {
    state: fullState,
    activeTerm,
    getSectionName,
    addGuidanceReport,
    updateGuidanceStatus,
    deleteGuidanceReport,
    recordGeneratedForm,
  } = useSchool();
  const state = useSectionState(fullState, sectionId);
  const [showAdd, setShowAdd] = useState(false);
  const [learnerId, setLearnerId] = useState(state.learners[0]?.id ?? '');
  const [concern, setConcern] = useState('');
  const [referredBy, setReferredBy] = useState('School Admin');
  const [notes, setNotes] = useState('');
  const [parentNotified, setParentNotified] = useState(true);
  const [followUp, setFollowUp] = useState('');

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Guidance Reports
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            Track referrals, counseling follow-ups, and parent conferences across all sections.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              recordGeneratedForm({
                formType: 'Guidance Report',
                title: `Guidance Summary Report (${activeTerm})`,
                termId: activeTerm,
              });
              window.print();
            }}
            className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Report
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
          >
            <Plus className="h-3.5 w-3.5" />
            New Referral
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {state.guidanceReports.map((rep) => {
          const learner = state.learners.find((l) => l.id === rep.learnerId);
          return (
            <article key={rep.id} className="print-surface gp-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <HeartHandshake className="h-4 w-4 text-[#14308f]" />
                    <span className="font-display text-base font-extrabold text-[#0f2748]">
                      {learner ? formatLearnerFullName(learner) : 'Learner'}
                    </span>
                    <span className="text-xs font-semibold text-[#5a6a86]">
                      · {getSectionName(rep.sectionId)} · {rep.date}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#0f2748]">{rep.concern}</p>
                  <p className="mt-1 text-xs text-[#334b6b]">{rep.counselorNotes}</p>
                  <div className="mt-2 flex flex-wrap gap-3 text-[11px] font-semibold text-[#5a6a86]">
                    <span>Referred by: {rep.referredBy}</span>
                    <span>Parent notified: {rep.parentNotified ? 'Yes' : 'Not yet'}</span>
                    {rep.nextFollowUp && (
                      <span className="text-[#c2570c]">Follow-up: {rep.nextFollowUp}</span>
                    )}
                  </div>
                </div>
                <div className="no-print flex items-center gap-2">
                  <select
                    value={rep.status}
                    onChange={(e) =>
                      updateGuidanceStatus(rep.id, e.target.value as GuidanceReport['status'])
                    }
                    className="rounded-full border border-[#cfdceb] bg-white px-3 py-1 text-xs font-bold text-[#0f2748]"
                  >
                    <option value="scheduled">Scheduled</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => deleteGuidanceReport(rep.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <Modal open={showAdd} title="New Guidance Referral" onClose={() => setShowAdd(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const learner = state.learners.find((l) => l.id === learnerId);
            if (!learner || !concern.trim()) return;
            addGuidanceReport({
              learnerId,
              sectionId: learner.sectionId,
              termId: activeTerm,
              date: new Date().toISOString().slice(0, 10),
              concern: concern.trim(),
              referredBy,
              counselorNotes: notes.trim(),
              parentNotified,
              status: 'scheduled',
              nextFollowUp: followUp || undefined,
            });
            setConcern('');
            setNotes('');
            setFollowUp('');
            setShowAdd(false);
          }}
          className="space-y-3.5"
        >
          <select
            value={learnerId}
            onChange={(e) => setLearnerId(e.target.value)}
            className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
          >
            {state.learners.map((l) => (
              <option key={l.id} value={l.id}>
                {formatLearnerFullName(l)}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Concern / reason for referral"
            value={concern}
            onChange={(e) => setConcern(e.target.value)}
            className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Counselor notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Referred by"
              value={referredBy}
              onChange={(e) => setReferredBy(e.target.value)}
              className="rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
            <input
              type="date"
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              className="rounded-xl border border-[#cfdceb] px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#334b6b]">
            <input
              type="checkbox"
              checked={parentNotified}
              onChange={(e) => setParentNotified(e.target.checked)}
            />
            Parent / guardian notified
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold">
              Cancel
            </button>
            <button type="submit" className="gp-btn-navy rounded-full px-5 py-2 text-xs font-bold">
              File Referral
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

/* ============================================================
   4. SCHOOL CALENDAR (Shared by Admin, Teachers, Advisers, Learners)
   ============================================================ */
export interface SchoolCalendarProps {
  role?: 'admin' | 'teacher' | 'learner';
  teacherId?: string;
  learnerId?: string;
  onOpenSettings?: () => void;
}

const WEEKDAY_ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const doesScheduleMatchWeekday = (sched: { day: string; days?: string[] }, dow: number): boolean => {
  if (dow === 0 || dow === 6) return false;
  const label = WEEKDAY_ABBR[dow];
  if (sched.days && sched.days.length > 0) {
    return sched.days.some((d) => d.trim().toLowerCase().startsWith(label.toLowerCase()));
  }
  const d = (sched.day ?? '').trim().toLowerCase();
  if (d === 'mon–fri' || d === 'mon-fri' || d === 'daily' || d.includes('monday–friday')) {
    return dow >= 1 && dow <= 5;
  }
  if (d === 'mon–thu' || d === 'mon-thu') return dow >= 1 && dow <= 4;
  if (d === 'tue–fri' || d === 'tue-fri') return dow >= 2 && dow <= 5;
  if (d === 'mwf') return dow === 1 || dow === 3 || dow === 5;
  if (d === 'tth') return dow === 2 || dow === 4;
  return d.includes(label.toLowerCase());
};

const isDateInRange = (iso: string, start: string, end?: string): boolean => {
  const effectiveEnd = end && end >= start ? end : start;
  return iso >= start && iso <= effectiveEnd;
};

const formatRangeLong = (startIso: string, endIso: string): string => {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = (endIso || startIso).split('-').map(Number);
  const startDate = new Date(sy, (sm || 1) - 1, sd || 1);
  const endDate = new Date(ey, (em || 1) - 1, ed || 1);
  const sMonth = startDate.toLocaleString('en-US', { month: 'long' });
  const eMonth = endDate.toLocaleString('en-US', { month: 'long' });
  if (startIso === endIso || !endIso) {
    return `${sMonth} ${sd}, ${sy}`;
  }
  if (sy === ey && sm === em) {
    return `${sMonth} ${sd}–${ed}, ${sy}`;
  }
  if (sy === ey) {
    return `${sMonth} ${sd} – ${eMonth} ${ed}, ${sy}`;
  }
  return `${sMonth} ${sd}, ${sy} – ${eMonth} ${ed}, ${ey}`;
};

const formatHolidayRowDate = (startIso: string, endIso?: string): string => {
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  };
  if (endIso && endIso > startIso) {
    return `${fmt(startIso)} – ${fmt(endIso)}`;
  }
  return fmt(startIso);
};

const depEdChipClass = (kind: DepEdBlockKind): string => {
  if (kind === 'instructional') {
    return 'border-[#86efac] bg-[#dcfce7] text-[#166534]';
  }
  if (kind === 'break') {
    return 'border-[#fca5a5] bg-[#fee2e2] text-[#991b1b]';
  }
  return 'border-[#fcd34d] bg-[#fef3c7] text-[#92400e]';
};

export const SchoolCalendarModule: React.FC<SchoolCalendarProps> = ({
  role = 'admin',
  teacherId,
  learnerId,
  onOpenSettings,
}) => {
  const { state, getSectionName, getSubjectById } = useSchool();
  const [viewDate, setViewDate] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [sealFailed, setSealFailed] = useState(false);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = viewDate.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const pad = (n: number) => String(n).padStart(2, '0');
  const toIso = (d: number) => `${year}-${pad(month + 1)}-${pad(d)}`;
  const monthStartIso = `${year}-${pad(month + 1)}-01`;
  const monthEndIso = `${year}-${pad(month + 1)}-${pad(daysInMonth)}`;

  const learner = useMemo(
    () => (role === 'learner' && learnerId ? state.learners.find((l) => l.id === learnerId) : undefined),
    [role, learnerId, state.learners]
  );

  // Scope class schedules & subject filter options based on active user role
  const scopedSchedules = useMemo(() => {
    if (role === 'teacher' && teacherId) {
      return state.schedules.filter((s) => s.teacherId === teacherId);
    }
    if (role === 'learner' && learner) {
      return state.schedules.filter((s) => s.sectionId === learner.sectionId);
    }
    return state.schedules;
  }, [role, teacherId, learner, state.schedules]);

  const subjectFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    scopedSchedules.forEach((s) => {
      if (s.subjectId === 'homeroom') {
        map.set('homeroom', 'Homeroom / Advisory');
        return;
      }
      const sub = getSubjectById(s.subjectId);
      if (sub) map.set(sub.id, `${sub.code} — ${sub.title}`);
    });
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [scopedSchedules, getSubjectById]);

  const filteredSchedules = useMemo(() => {
    if (selectedSubjectFilter === 'all') return scopedSchedules;
    return scopedSchedules.filter((s) => s.subjectId === selectedSubjectFilter);
  }, [scopedSchedules, selectedSubjectFilter]);

  const scopedAssignmentIds = useMemo(() => {
    // Whole-day attendance counts when no single subject is picked
    const daily = (list: { sectionId: string }[]) => (selectedSubjectFilter === 'all' ? list.map((a) => dailyId(a.sectionId)) : []);
    if (role === 'teacher' && teacherId) {
      return new Set([
        ...daily(state.advisers.filter((a) => a.teacherId === teacherId)),
        ...state.assignments
          .filter(
            (a) =>
              a.teacherId === teacherId &&
              (selectedSubjectFilter === 'all' || a.subjectId === selectedSubjectFilter)
          )
          .map((a) => a.id),
      ]);
    }
    if (role === 'admin') {
      return new Set([
        ...daily(onePerSection(state.advisers)),
        ...state.assignments
          .filter((a) => selectedSubjectFilter === 'all' || a.subjectId === selectedSubjectFilter)
          .map((a) => a.id),
      ]);
    }
    return new Set<string>();
  }, [role, teacherId, state.assignments, state.advisers, selectedSubjectFilter]);

  const depEdEntries = useMemo(() => state.depEdCalendar ?? [], [state.depEdCalendar]);

  const monthDepEdEntries = useMemo(
    () =>
      depEdEntries
        .filter((e) => e.startDate <= monthEndIso && (e.endDate || e.startDate) >= monthStartIso)
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [depEdEntries, monthStartIso, monthEndIso]
  );

  // Per-day computation for the visible month
  const daySummaries = useMemo(() => {
    const result: Array<{
      dayNum: number;
      iso: string;
      dow: number;
      isWeekend: boolean;
      holidays: HolidayEntry[];
      isNoClassHoliday: boolean;
      depEdBlocks: DepEdCalendarEntry[];
      schedules: typeof filteredSchedules;
      schoolEvents: typeof state.schoolEvents;
      presentCount: number;
      absentCount: number;
      hasAttendance: boolean;
    }> = [];

    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const iso = toIso(dayNum);
      const dow = new Date(year, month, dayNum).getDay();
      const isWeekend = dow === 0 || dow === 6;

      const holidays = state.holidays.filter((h) => isDateInRange(iso, h.date, h.endDate));
      const isNoClassHoliday = holidays.some((h) => h.noClass !== false);

      const depEdBlocks = depEdEntries.filter((e) => isDateInRange(iso, e.startDate, e.endDate));
      const schoolEvents = state.schoolEvents.filter((e) => e.date === iso);

      const dayScheds =
        !isWeekend && !isNoClassHoliday
          ? filteredSchedules.filter((s) => doesScheduleMatchWeekday(s, dow))
          : [];

      let presentCount = 0;
      let absentCount = 0;
      if (role !== 'learner') {
        const dayAtt = state.attendance.filter(
          (a) => a.date === iso && scopedAssignmentIds.has(a.assignmentId)
        );
        dayAtt.forEach((a) => {
          if (a.status === 'P' || a.status === 'L') presentCount += 1;
          else if (a.status === 'A') absentCount += 1;
        });
      }

      result.push({
        dayNum,
        iso,
        dow,
        isWeekend,
        holidays,
        isNoClassHoliday,
        depEdBlocks,
        schedules: dayScheds,
        schoolEvents,
        presentCount,
        absentCount,
        hasAttendance: presentCount + absentCount > 0,
      });
    }
    return result;
  }, [
    year,
    month,
    daysInMonth,
    state.holidays,
    state.schoolEvents,
    state.attendance,
    depEdEntries,
    filteredSchedules,
    role,
    scopedAssignmentIds,
  ]);

  const monthStats = useMemo(() => {
    let schoolDays = 0;
    let noClassWeekdays = 0;
    let weekendDays = 0;
    let attendanceDays = 0;
    let scheduledMeetings = 0;
    daySummaries.forEach((d) => {
      if (d.isWeekend) weekendDays += 1;
      else if (d.isNoClassHoliday) noClassWeekdays += 1;
      else schoolDays += 1;
      if (d.hasAttendance) attendanceDays += 1;
      scheduledMeetings += d.schedules.length;
    });
    return { schoolDays, noClassWeekdays, weekendDays, attendanceDays, scheduledMeetings };
  }, [daySummaries]);

  const selectedDayInfo = useMemo(
    () => (selectedDay ? daySummaries.find((d) => d.iso === selectedDay) ?? null : null),
    [selectedDay, daySummaries]
  );

  const trailingEmpties = (7 - ((firstDay + daysInMonth) % 7)) % 7;

  return (
    <div className="space-y-5">
      <TermCalendar canEdit={role === 'admin'} />

      {/* Top Summary Banner matching Screenshot 1 */}
      <section className="gp-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:gap-6">
        <div className="shrink-0 rounded-2xl border-2 border-[#1d4ed8] bg-white px-6 py-3 text-center shadow-xs sm:min-w-[180px]">
          <div className="font-display text-4xl font-extrabold leading-none text-[#1d4ed8] tabular-nums">
            {monthStats.schoolDays}
          </div>
          <div className="mt-1.5 text-xs font-extrabold text-[#334b6b]">No. of school days</div>
          <div className="text-[11px] font-medium text-[#5a6a86]">{monthLabel}</div>
        </div>
        <div className="min-w-0 text-sm leading-relaxed text-[#475569]">
          <span className="font-semibold text-[#1e293b]">
            {monthStats.noClassWeekdays} no-class weekdays · {monthStats.weekendDays} weekend days.
          </span>{' '}
          Excludes weekends, PH holidays and the no-class days{' '}
          {role === 'admin' ? 'you added' : 'set by the school admin'} (DepEd academic calendar,
          suspensions, etc.). See the list below the calendar.
        </div>
      </section>

      {/* Main Calendar Grid Card with subtle centered LNHS seal watermark */}
      <section className="gp-card relative overflow-hidden p-4 sm:p-5">
        {!sealFailed && (
          <img
            src="/assets/logos/school.png"
            alt=""
            aria-hidden="true"
            onError={() => setSealFailed(true)}
            className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 select-none object-contain opacity-[0.06]"
          />
        )}

        <div className="relative z-10">
          {/* Toolbar */}
          <div className="mb-4 flex flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month - 1, 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#d5deee] bg-white px-3 py-1.5 text-xs font-extrabold text-[#0f2748] shadow-xs hover:bg-[#f4f7fb]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <h2 className="min-w-[145px] text-center font-display text-base font-extrabold text-[#0f2748] sm:text-lg">
              {monthLabel}
            </h2>
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month + 1, 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-[#d5deee] bg-white px-3 py-1.5 text-xs font-extrabold text-[#0f2748] shadow-xs hover:bg-[#f4f7fb]"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>

            <select
              value={selectedSubjectFilter}
              onChange={(e) => setSelectedSubjectFilter(e.target.value)}
              aria-label="Filter calendar by subject"
              className="rounded-lg border border-[#cfdceb] bg-white px-3 py-1.5 text-xs font-semibold text-[#0f2748] shadow-xs focus:border-[#1d4ed8] focus:outline-none"
            >
              <option value="all">All subjects</option>
              {subjectFilterOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* 7-column scrollable grid on narrow screens */}
          <div className="overflow-x-auto">
            <div className="min-w-0 overflow-hidden rounded-xl border border-[#d9e3f0]">
              {/* Day headers */}
              <p className="px-3 py-2 text-xs text-[#5a6a86] sm:hidden">Orange: holiday. Blue: class. Purple: event. Tap a day for details.</p>
              <div className="grid grid-cols-7 border-b border-[#d9e3f0] bg-[#eef2f8]/90 text-center text-xs font-extrabold text-[#334b6b]">
                {WEEKDAY_ABBR.map((d) => (
                  <div key={d} className="border-r border-[#d9e3f0] py-2.5 last:border-r-0">
                    {d}
                  </div>
                ))}
              </div>

              {/* Day cells */}
              <div className="grid grid-cols-7 bg-white/75">
                {Array.from({ length: firstDay }).map((_, idx) => (
                  <div
                    key={`lead-${idx}`}
                    className="min-h-[56px] sm:min-h-[84px] lg:min-h-[112px] border-b border-r border-[#e1e8f2] bg-[#f8fafc]/80"
                  />
                ))}

                {daySummaries.map((cell) => {
                  const bgClass = cell.isNoClassHoliday
                    ? 'bg-[#fef3c7]/55 hover:bg-[#fef3c7]/80'
                    : cell.isWeekend
                    ? 'bg-[#e9eef5]/70 hover:bg-[#e2e8f0]/80'
                    : 'bg-white/75 hover:bg-[#f5f9ff]';

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => setSelectedDay(cell.iso)}
                      className={`flex min-h-[56px] min-w-0 flex-col items-stretch border-b border-r border-[#e1e8f2] p-1 sm:min-h-[84px] lg:min-h-[112px] sm:p-1.5 text-left align-top transition-colors ${bgClass}`}
                    >
                      <span
                        className={`text-xs font-extrabold leading-none ${
                          cell.isWeekend ? 'text-[#8494ac]' : 'text-[#0f2748]'
                        }`}
                      >
                        {cell.dayNum}
                      </span>

                      {role !== 'learner' && cell.hasAttendance && (
                        <div className="mt-1 hidden text-[10.5px] font-semibold text-[#475569] tabular-nums sm:block">
                          P {cell.presentCount} · A {cell.absentCount}
                        </div>
                      )}

                      {/* Phones show dots; tap the day for details. */}
                      <div className="mt-auto flex flex-wrap justify-center gap-0.5 sm:hidden">
                        {cell.holidays.length > 0 && <span className="h-2 w-2 rounded-full bg-amber-500" />}
                        {cell.schedules.length > 0 && <span className="h-2 w-2 rounded-full bg-blue-600" />}
                        {cell.schoolEvents.length + cell.depEdBlocks.length > 0 && <span className="h-2 w-2 rounded-full bg-indigo-500" />}
                      </div>

                      <div className="mt-1 hidden space-y-0.5 overflow-hidden sm:block">
                        {cell.holidays.map((h) => (
                          <div
                            key={h.id}
                            title={h.name}
                            className="line-clamp-2 text-[10.5px] font-bold leading-snug text-[#9a5c00]"
                          >
                            {h.name}
                          </div>
                        ))}

                        {cell.schedules.slice(0, 2).map((sc) => {
                          const secShort = getSectionName(sc.sectionId);
                          const subTitle =
                            sc.subjectId === 'homeroom'
                              ? 'Homeroom'
                              : getSubjectById(sc.subjectId)?.title ?? 'Class';
                          const label =
                            role === 'learner'
                              ? `${subTitle} · ${sc.startTime}`
                              : `${secShort} · ${subTitle}`;
                          return (
                            <div
                              key={sc.id}
                              title={`${label} (${sc.startTime}–${sc.endTime})`}
                              className="truncate rounded bg-[#eaf2ff] px-1.5 py-0.5 text-[10px] font-bold text-[#1d4ed8]"
                            >
                              {label}
                            </div>
                          );
                        })}
                        {cell.schedules.length > 2 && (
                          <div className="px-0.5 text-[9.5px] font-bold text-[#475569]">
                            +{cell.schedules.length - 2} more
                          </div>
                        )}

                        {cell.schoolEvents.slice(0, 1).map((ev) => (
                          <div
                            key={ev.id}
                            title={ev.title}
                            className="truncate rounded border border-[#c7d2fe] bg-[#eef2ff] px-1 py-0.5 text-[9.5px] font-bold text-[#3730a3]"
                          >
                            {ev.title}
                          </div>
                        ))}

                        {cell.depEdBlocks.slice(0, 2).map((blk) => (
                          <div
                            key={blk.id}
                            title={blk.title}
                            className={`line-clamp-2 rounded border px-1 py-0.5 text-[9.5px] font-bold leading-tight ${depEdChipClass(
                              blk.kind
                            )}`}
                          >
                            {blk.title}
                          </div>
                        ))}
                      </div>
                    </button>
                  );
                })}

                {Array.from({ length: trailingEmpties }).map((_, idx) => (
                  <div
                    key={`trail-${idx}`}
                    className="min-h-[56px] sm:min-h-[84px] lg:min-h-[112px] border-b border-r border-[#e1e8f2] bg-[#f1f5f9]/70"
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Summary line below grid matching Screenshot 2 */}
          <div className="mt-4 space-y-1 text-xs leading-relaxed text-[#475569]">
            <div>
              <strong className="font-extrabold text-[#0f2748]">{monthLabel}:</strong>{' '}
              {role !== 'learner' && `${monthStats.attendanceDays} day(s) with attendance · `}
              {monthStats.schoolDays} school day(s) in the month · {monthStats.scheduledMeetings}{' '}
              scheduled class meetings
            </div>
            <p>
              {role !== 'learner'
                ? 'P = present (incl. late), A = absent. Blue tags = scheduled classes (set in Class Schedule). Pick a subject above to see only that subject’s classes and attendance.'
                : 'Blue tags = your scheduled classes for this month. Pick a subject above to filter your calendar view.'}
            </p>
          </div>
        </div>
      </section>

      {/* DepEd academic calendar this month Card matching Screenshot 2 */}
      <section className="gp-card relative overflow-hidden p-5">
        <div className="flex items-center gap-2.5">
          <span className="h-5 w-1 rounded-full bg-[#e8b93a]" aria-hidden="true" />
          <h3 className="font-display text-lg font-extrabold text-[#0f2748]">
            DepEd academic calendar this month
          </h3>
        </div>

        <div className="mt-4 divide-y divide-[#e5ecf5] overflow-hidden rounded-xl border border-[#e5ecf5]">
          {monthDepEdEntries.length === 0 ? (
            <div className="bg-white px-4 py-5 text-sm text-[#5a6a86]">
              No DepEd academic calendar blocks scheduled for {monthLabel}.
            </div>
          ) : (
            monthDepEdEntries.map((entry, idx) => (
              <div
                key={entry.id}
                className={`flex flex-wrap items-center gap-3 px-4 py-3 sm:gap-6 ${
                  idx % 2 === 1 ? 'bg-[#f4f7fb]' : 'bg-white'
                }`}
              >
                <div className="w-44 shrink-0 text-sm font-extrabold text-[#0f2748]">
                  {formatRangeLong(entry.startDate, entry.endDate)}
                </div>
                <span
                  className={`inline-flex rounded border px-2 py-0.5 text-xs font-semibold ${depEdChipClass(
                    entry.kind
                  )}`}
                >
                  {entry.title}
                </span>
              </div>
            ))
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs leading-relaxed text-[#475569]">
          <span className="rounded border border-[#86efac] bg-[#dcfce7] px-2 py-0.5 font-semibold text-[#166534]">
            Instructional block
          </span>
          <span className="rounded border border-[#fcd34d] bg-[#fef3c7] px-2 py-0.5 font-semibold text-[#92400e]">
            End-of-term block
          </span>
          <span className="rounded border border-[#fca5a5] bg-[#fee2e2] px-2 py-0.5 font-semibold text-[#991b1b]">
            Break
          </span>
          <span>
            These are for reference only and are{' '}
            <strong className="font-extrabold text-[#0f2748]">not</strong> tagged as no-class days.
            {role === 'admin' ? (
              <>
                {' '}
                Add real no-class days, or edit this calendar, in{' '}
                {onOpenSettings ? (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="font-bold text-[#1d4ed8] underline hover:text-[#1e3a8a]"
                  >
                    Settings
                  </button>
                ) : (
                  <span className="font-bold text-[#0f2748]">Holidays & Calendar Settings</span>
                )}
                .
              </>
            ) : (
              ' Official holidays and no-class days are managed by the School Admin.'
            )}
          </span>
        </div>
      </section>

      {/* Day Detail Modal */}
      <Modal
        open={Boolean(selectedDayInfo)}
        title={
          selectedDayInfo ? formatRangeLong(selectedDayInfo.iso, selectedDayInfo.iso) : 'Day Details'
        }
        subtitle={
          selectedDayInfo?.isNoClassHoliday
            ? 'No-Class Day / Holiday'
            : selectedDayInfo?.isWeekend
            ? 'Weekend'
            : 'School Day'
        }
        onClose={() => setSelectedDay(null)}
        maxWidthClass="max-w-lg"
      >
        {selectedDayInfo && (
          <div className="space-y-4">
            {role !== 'learner' && selectedDayInfo.hasAttendance && (
              <div className="rounded-xl border border-[#d9e3f0] bg-[#f4f7fb] px-4 py-3 text-sm font-bold text-[#0f2748]">
                Attendance logged: <span className="text-emerald-700">P {selectedDayInfo.presentCount}</span>{' '}
                · <span className="text-rose-700">A {selectedDayInfo.absentCount}</span>
              </div>
            )}

            {selectedDayInfo.holidays.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#9a5c00]">
                  Holidays / No-Class Days
                </div>
                {selectedDayInfo.holidays.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900"
                  >
                    <span>{h.name}</span>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px]">
                      {h.noClass !== false ? 'No class' : 'With class'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {selectedDayInfo.depEdBlocks.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#334b6b]">
                  DepEd Academic Calendar
                </div>
                {selectedDayInfo.depEdBlocks.map((b) => (
                  <div
                    key={b.id}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-bold ${depEdChipClass(
                      b.kind
                    )}`}
                  >
                    {b.title}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8]">
                Scheduled Classes ({selectedDayInfo.schedules.length})
              </div>
              {selectedDayInfo.schedules.length === 0 ? (
                <p className="text-xs text-[#5a6a86]">No scheduled classes on this date.</p>
              ) : (
                selectedDayInfo.schedules.map((sc) => {
                  const sub = getSubjectById(sc.subjectId);
                  return (
                    <div
                      key={sc.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#dbeafe] bg-[#eff6ff] px-3.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-extrabold text-[#1e3a8a]">
                          {getSectionName(sc.sectionId)} ·{' '}
                          {sc.subjectId === 'homeroom' ? 'Homeroom' : sub?.title ?? 'Subject'}
                        </div>
                        <div className="text-[11px] font-medium text-[#3b82f6]">
                          {sc.startTime}–{sc.endTime} · {sc.room || 'TBA'}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {selectedDayInfo.schoolEvents.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#3730a3]">
                  School Events
                </div>
                {selectedDayInfo.schoolEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-900"
                  >
                    {ev.title}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

/* ============================================================
   5. MY NOTEBOOK
   ============================================================ */
export const MyNotebookModule: React.FC = () => {
  const { state, saveNotebookEntry, togglePinNotebook, deleteNotebookEntry } = useSchool();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('Admin Reminders');
  const [editingId, setEditingId] = useState<string | undefined>(undefined);

  const sorted = [...state.notebookEntries].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim()) return;
    saveNotebookEntry({ id: editingId, title: title.trim() || 'Untitled Note', body, category });
    setTitle('');
    setBody('');
    setEditingId(undefined);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">My Notebook</h1>
        <p className="mt-0.5 text-sm text-[#5a6a86]">
          Quick private reminders, checklists, and meeting notes saved right in your workspace.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <form onSubmit={handleSave} className="gp-card space-y-3 p-5 lg:col-span-5">
          <div className="flex items-center gap-2 font-display text-sm font-extrabold text-[#0f2748]">
            <NotebookPen className="h-4 w-4 text-[#14308f]" />
            {editingId ? 'Edit Note' : 'New Quick Note'}
          </div>
          <input
            type="text"
            placeholder="Note title..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-[#cfdceb] px-3.5 py-2 text-sm font-bold text-[#0f2748]"
          />
          <input
            type="text"
            placeholder="Category (e.g. Reminders, Meetings)"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-xl border border-[#cfdceb] px-3.5 py-2 text-xs text-[#0f2748]"
          />
          <textarea
            rows={6}
            placeholder="Write your note here..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full rounded-xl border border-[#cfdceb] px-3.5 py-2.5 text-sm text-[#0f2748]"
          />
          <div className="flex justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(undefined);
                  setTitle('');
                  setBody('');
                }}
                className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
            )}
            <button type="submit" className="gp-btn-gold rounded-full px-5 py-2 text-xs font-extrabold">
              {editingId ? 'Update Note' : 'Save Note'}
            </button>
          </div>
        </form>

        <div className="space-y-3 lg:col-span-7">
          {sorted.map((note) => (
            <article
              key={note.id}
              className={`gp-card p-5 ${note.pinned ? 'border-l-4 border-l-[#d9a21b]' : ''}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-extrabold text-[#0f2748]">
                      {note.title}
                    </span>
                    <span className="rounded-full bg-[#eef3fa] px-2.5 py-0.5 text-[10.5px] font-bold text-[#14308f]">
                      {note.category}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#5a6a86]">
                    Updated {formatDateTime(note.updatedAt)}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => togglePinNotebook(note.id)}
                    className={`rounded-lg p-1.5 ${
                      note.pinned ? 'text-[#d9a21b]' : 'text-slate-400 hover:text-[#0f2748]'
                    }`}
                  >
                    <Pin className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(note.id);
                      setTitle(note.title);
                      setBody(note.body);
                      setCategory(note.category);
                    }}
                    className="rounded-lg px-2 py-1 text-xs font-bold text-[#14308f] hover:bg-[#eef4ff]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteNotebookEntry(note.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="mt-2.5 whitespace-pre-wrap text-sm text-[#334b6b]">{note.body}</p>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================
   6. PH HOLIDAYS & DEPED CALENDAR (Admin Only — matches Screenshot 3)
   ============================================================ */
export const PhHolidaysModule: React.FC = () => {
  const {
    state,
    addHoliday,
    updateHoliday,
    deleteHoliday,
    restoreDefaultPhHolidays,
    addDepEdCalendarEntry,
    deleteDepEdCalendarEntry,
  } = useSchool();

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [holidayName, setHolidayName] = useState('');
  const [classesMode, setClassesMode] = useState<'no-class' | 'with-class'>('no-class');

  const [editingHoliday, setEditingHoliday] = useState<HolidayEntry | null>(null);
  const [editFrom, setEditFrom] = useState('');
  const [editTo, setEditTo] = useState('');
  const [editName, setEditName] = useState('');
  const [editNoClass, setEditNoClass] = useState(true);

  const [editingDepEdId, setEditingDepEdId] = useState('');
  const [depEdTitle, setDepEdTitle] = useState('');
  const [depEdStart, setDepEdStart] = useState('2027-01-04');
  const [depEdEnd, setDepEdEnd] = useState('2027-01-08');
  const [depEdKind, setDepEdKind] = useState<DepEdBlockKind>('instructional');

  const sortedHolidays = useMemo(
    () => [...state.holidays].sort((a, b) => a.date.localeCompare(b.date)),
    [state.holidays]
  );

  const sortedDepEd = useMemo(
    () => [...(state.depEdCalendar ?? [])].sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [state.depEdCalendar]
  );

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromDate || !holidayName.trim()) return;
    addHoliday({
      name: holidayName.trim(),
      date: fromDate,
      endDate: toDate && toDate >= fromDate ? toDate : undefined,
      type: classesMode === 'no-class' ? 'Regular' : 'School Holiday',
      noClass: classesMode === 'no-class',
    });
    setFromDate('');
    setToDate('');
    setHolidayName('');
    setClassesMode('no-class');
  };

  const openEditHoliday = (h: HolidayEntry) => {
    setEditingHoliday(h);
    setEditFrom(h.date);
    setEditTo(h.endDate ?? '');
    setEditName(h.name);
    setEditNoClass(h.noClass !== false);
  };

  const handleSaveEditHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHoliday || !editFrom || !editName.trim()) return;
    updateHoliday(editingHoliday.id, {
      name: editName.trim(),
      date: editFrom,
      endDate: editTo && editTo >= editFrom ? editTo : undefined,
      noClass: editNoClass,
    });
    setEditingHoliday(null);
  };

  const handleAddDepEd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!depEdTitle.trim() || !depEdStart) return;
    addDepEdCalendarEntry({
      title: depEdTitle.trim(),
      startDate: depEdStart,
      endDate: depEdEnd && depEdEnd >= depEdStart ? depEdEnd : depEdStart,
      kind: depEdKind,
    });
    if (editingDepEdId) deleteDepEdCalendarEntry(editingDepEdId);
    setEditingDepEdId('');
    setDepEdTitle('');
  };

  return (
    <div className="space-y-6">
      {/* Holidays Manager Card */}
      <section className="gp-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-5 w-1 rounded-full bg-[#e8b93a]" aria-hidden="true" />
              <h1 className="font-display text-xl font-extrabold text-[#0f2748]">Holidays</h1>
            </div>
            <p className="mt-1 text-sm text-[#5a6a86]">
              Add, edit or remove holidays. Each change is saved and appears in every teacher’s and
              learner’s calendar automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={restoreDefaultPhHolidays}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#d5deee] bg-white px-4 py-2 text-xs font-extrabold text-[#0f2748] hover:bg-[#f4f7fb]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore default PH holidays
          </button>
        </div>

        {/* Inline Form matching Screenshot 3 */}
        <form
          onSubmit={handleAddHoliday}
          className="mt-5 rounded-2xl border border-[#e5ecf5] bg-[#fafcff] p-4 sm:p-5"
        >
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-extrabold text-[#334b6b]">From</label>
              <input
                type="date"
                required
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] bg-white px-3.5 py-2.5 text-sm text-[#0f2748] focus:border-[#14308f] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold text-[#334b6b]">
                To (optional)
              </label>
              <input
                type="date"
                min={fromDate || undefined}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] bg-white px-3.5 py-2.5 text-sm text-[#0f2748] focus:border-[#14308f] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold text-[#334b6b]">
                Holiday name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. National Heroes Day"
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] bg-white px-3.5 py-2.5 text-sm text-[#0f2748] placeholder:text-[#94a3b8] focus:border-[#14308f] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold text-[#334b6b]">Classes</label>
              <select
                value={classesMode}
                onChange={(e) => setClassesMode(e.target.value as 'no-class' | 'with-class')}
                className="w-full rounded-xl border border-[#cfdceb] bg-white px-3.5 py-2.5 text-sm text-[#0f2748] focus:border-[#14308f] focus:outline-none"
              >
                <option value="no-class">No class</option>
                <option value="with-class">With class</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="mt-4 w-full rounded-full bg-[#142c5c] py-2.5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#0f234a]"
          >
            Add holiday
          </button>
        </form>

        {/* Clean List matching Screenshot 3 */}
        <div className="mt-4 divide-y divide-[#e5ecf5]">
          {sortedHolidays.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#5a6a86]">
              No holidays configured yet. Add one above or restore default PH holidays.
            </p>
          ) : (
            sortedHolidays.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5"
              >
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3 sm:gap-8">
                  <div className="w-40 shrink-0 text-sm font-extrabold text-[#0f2748]">
                    {formatHolidayRowDate(h.date, h.endDate)}
                  </div>
                  <div className="min-w-0 text-sm font-medium text-[#1e293b]">{h.name}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                      h.noClass !== false
                        ? 'bg-[#fef3c7] text-[#92400e]'
                        : 'bg-[#e2e8f0] text-[#475569]'
                    }`}
                  >
                    {h.noClass !== false ? 'No class' : 'With class'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditHoliday(h)}
                    className="rounded-full border border-[#d5deee] bg-white px-3.5 py-1 text-xs font-extrabold text-[#0f2748] hover:bg-[#f4f7fb]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteHoliday(h.id)}
                    className="rounded-full border border-rose-200 bg-white px-3.5 py-1 text-xs font-extrabold text-rose-700 hover:bg-rose-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* DepEd Academic Calendar Reference Blocks Manager (Admin Only) */}
      <section className="gp-card p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <span className="h-5 w-1 rounded-full bg-[#e8b93a]" aria-hidden="true" />
          <h2 className="font-display text-lg font-extrabold text-[#0f2748]">
            DepEd Academic Calendar Events
          </h2>
        </div>
        <p className="mt-1 text-sm text-[#5a6a86]">
          Add reference blocks (examinations, end-of-term blocks, INSET, breaks) displayed under
          every user’s Calendar.
        </p>

        <form
          onSubmit={handleAddDepEd}
          className="mt-4 grid gap-3 rounded-2xl border border-[#e5ecf5] bg-[#fafcff] p-4 sm:grid-cols-12"
        >
          <input
            type="text"
            required
            placeholder="Event label (e.g. Term 3 Examination)"
            value={depEdTitle}
            onChange={(e) => setDepEdTitle(e.target.value)}
            className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm text-[#0f2748] sm:col-span-4"
          />
          <input
            type="date"
            required
            value={depEdStart}
            onChange={(e) => setDepEdStart(e.target.value)}
            className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm text-[#0f2748] sm:col-span-2"
          />
          <input
            type="date"
            min={depEdStart}
            value={depEdEnd}
            onChange={(e) => setDepEdEnd(e.target.value)}
            className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm text-[#0f2748] sm:col-span-2"
          />
          <select
            value={depEdKind}
            onChange={(e) => setDepEdKind(e.target.value as DepEdBlockKind)}
            className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm text-[#0f2748] sm:col-span-2"
          >
            <option value="instructional">Instructional block</option>
            <option value="end_of_term">End-of-term block</option>
            <option value="break">Break</option>
          </select>
          <button
            type="submit"
            className="gp-btn-navy inline-flex items-center justify-center gap-1 rounded-full px-4 py-2 text-xs font-extrabold sm:col-span-2"
          >
            <Plus className="h-3.5 w-3.5" />
            {editingDepEdId ? 'Save Block' : 'Add Block'}
          </button>
        </form>

        <div className="mt-4 divide-y divide-[#e5ecf5]">
          {sortedDepEd.length === 0 ? (
            <p className="py-4 text-sm text-[#5a6a86]">No DepEd calendar blocks added yet.</p>
          ) : (
            sortedDepEd.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="w-48 text-sm font-extrabold text-[#0f2748]">
                    {formatRangeLong(b.startDate, b.endDate)}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-xs font-semibold ${depEdChipClass(
                      b.kind
                    )}`}
                  >
                    {b.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingDepEdId(b.id);
                    setDepEdTitle(b.title);
                    setDepEdStart(b.startDate);
                    setDepEdEnd(b.endDate);
                    setDepEdKind(b.kind);
                  }}
                  className="ml-auto rounded-full border border-[#cfdceb] bg-white px-3 py-1 text-xs font-extrabold text-[#0f2748]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => deleteDepEdCalendarEntry(b.id)}
                  className="rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-extrabold text-rose-700 hover:bg-rose-50"
                >
                  Delete
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Edit Holiday Modal */}
      <Modal
        open={Boolean(editingHoliday)}
        title="Edit Holiday"
        onClose={() => setEditingHoliday(null)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveEditHoliday} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-extrabold text-[#334b6b]">Holiday name</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-extrabold text-[#334b6b]">From</label>
              <input
                type="date"
                required
                value={editFrom}
                onChange={(e) => setEditFrom(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold text-[#334b6b]">
                To (optional)
              </label>
              <input
                type="date"
                min={editFrom}
                value={editTo}
                onChange={(e) => setEditTo(e.target.value)}
                className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-extrabold text-[#334b6b]">Classes</label>
            <select
              value={editNoClass ? 'no-class' : 'with-class'}
              onChange={(e) => setEditNoClass(e.target.value === 'no-class')}
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
            >
              <option value="no-class">No class</option>
              <option value="with-class">With class</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingHoliday(null)}
              className="gp-btn-line rounded-full px-4 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button type="submit" className="gp-btn-navy rounded-full px-5 py-2 text-xs font-bold">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
