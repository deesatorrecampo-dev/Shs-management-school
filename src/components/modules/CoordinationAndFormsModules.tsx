import { AttachPhoto, MessageContent, markSeen, readSeen } from '../ChatExtras';
import { AvatarCircle } from './CommunityModules';
import { schoolWeek, weekInfo } from '../../utils/schoolWeek';
import { DLL_LABEL } from '../DashboardCards';
import { fillSf2 } from '../../utils/sf2';
import { buildSf5a, downloadSf5a, Sf5Options, Sf5Semester } from '../../utils/sf5a';
import { formSignatories } from '../../utils/signatories';
import { SignatoryModal } from '../SignatoryModal';
import { MiddleNameModal } from '../MiddleNameModal';
import { Sf9Card } from '../Sf9Card';
import { monthAttendance } from '../../utils/monthAttendance';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileSpreadsheet,
  FileText,
  HeartPulse,
  MessageSquare,
  Pill,
  Printer,
  Send,
  Upload,
  Users,
} from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { MedicalRequestStatus, MedicalUrgency, SchoolFormKey, TermId } from '../../types/school';
import { formatDateTime, formatLearnerFullName } from '../../utils/grading';
import { useAdvisory } from '../../utils/useAdvisory';

/** "Holiday: Rizal Day; Break: Year-End Break (…)" reads as "Rizal Day and Year-End Break". */
const dllReason = (remarks: string) => {
  const names = remarks.split('; ').filter(Boolean).map((r) => r.replace(/^[^:]+:\s*/, '').replace(/\s*\(.*\)$/, ''));
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
};

/* ============================================================================
   1. DAILY LESSON LOG (DLL) MONITORING & TEACHER SUBMISSION
   ============================================================================ */
interface DllMonitoringProps {
  mode: 'teacher' | 'coordinator' | 'admin';
  teacherId?: string;
}

export const DllMonitoringModule: React.FC<DllMonitoringProps> = ({ mode, teacherId }) => {
  const {
    state,
    activeTerm,
    setDllStatus,
    notifyMissingDllTeachers,
    notify,
  } = useSchool();

  const { week: defaultWeek, total: totalWeeks } = schoolWeek(state.meta.schoolYearStart, state.meta.schoolYearEnd);
  const [term, setTerm] = useState<TermId>(activeTerm);
  const [weekNumber, setWeekNumber] = useState<number>(defaultWeek);
  const [copied, setCopied] = useState(false);
  const [dllFilter, setDllFilter] = useState<'all' | 'missing' | 'done'>('all');
  const infoFor = (w: number) => weekInfo(w, state.meta.schoolYearStart, state.holidays, state.depEdCalendar);
  const selected = infoFor(weekNumber);
  const reason = dllReason(selected.remarks);
  const remarkText = selected.noClasses ? `No DLL this week due to ${reason || 'no classes'}.` : reason ? `Note: ${reason}.` : '';

  const dllSubmissions = useMemo(() => state.dllSubmissions ?? [], [state.dllSubmissions]);
  const dllReminders = useMemo(() => state.dllReminders ?? [], [state.dllReminders]);

  const myReminders = useMemo(
    () => (teacherId ? dllReminders.filter((r) => r.teacherId === teacherId) : []),
    [dllReminders, teacherId]
  );

  const activeTeacherId = teacherId ?? state.teachers[0]?.id ?? '';

  const mySubmissions = useMemo(
    () =>
      dllSubmissions
        .filter((d) => d.teacherId === activeTeacherId)
        .sort((a, b) => b.termId.localeCompare(a.termId) || b.weekNumber - a.weekNumber),
    [dllSubmissions, activeTeacherId]
  );

  // Coordinator / Admin matrix for selected term + week
  const trackerRows = useMemo(() => {
    return state.teachers.map((t) => {
      const sub = dllSubmissions.find(
        (d) => d.teacherId === t.id && d.termId === term && d.weekNumber === weekNumber
      );
      const reminded = dllReminders.some(
        (r) => r.teacherId === t.id && r.termId === term && r.weekNumber === weekNumber
      );
      return { teacher: t, submission: sub, reminded };
    });
  }, [state.teachers, dllSubmissions, dllReminders, term, weekNumber]);

  const isIn = (s?: { status: string }) => Boolean(s) && s?.status !== 'returned';
  const submittedRows = trackerRows.filter((r) => isIn(r.submission));
  // A week with no classes at all needs no DLL, so nobody is marked missing.
  const missingRows = selected.noClasses ? [] : trackerRows.filter((r) => !isIn(r.submission));

  const reportText = useMemo(() => {
    const lines: string[] = [
      `${state.meta.name.toUpperCase()} — DAILY LESSON LOG (DLL) REPORT`,
      `Term: ${term} | Week #${weekNumber} (${selected.range}) | S.Y. ${state.meta.schoolYear}`,
      `Date: ${new Date().toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' })}`,
      ...(remarkText ? [remarkText] : []),
      ...(selected.noClasses ? [] : [`Status: ${submittedRows.length}/${trackerRows.length} Submitted`,
      '',
      `SUBMITTED (${submittedRows.length}):`,
      ...(submittedRows.length > 0
        ? submittedRows.map(
            (r, i) => {
              // Already listed under SUBMITTED, so "Hard copy" and "(Submitted)" are left out.
              const sub = r.submission;
              const what = `${sub?.subjectCode ? `[${sub.subjectCode}] ` : ''}${sub?.topic && sub.topic !== 'Hard copy' ? sub.topic : ''}`.trim();
              const label = sub && sub.status !== 'submitted' ? ` (${DLL_LABEL[sub.status]})` : '';
              return `${i + 1}. ${r.teacher.name}${what ? ` — ${what}` : ''}${label}`;
            }
          )
        : ['(None yet)']),
      '',
      `NOT YET SUBMITTED (${missingRows.length}):`,
      ...(missingRows.length > 0
        ? missingRows.map((r, i) => `${i + 1}. ${r.teacher.name}`)
        : ['(All teachers have submitted!)']),
      ]),
    ];
    return lines.join('\n');
  }, [state.meta.name, state.meta.schoolYear, term, weekNumber, submittedRows, missingRows, trackerRows.length, remarkText, selected.range, selected.noClasses]);

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      notify('DLL report copied to clipboard! Ready to paste.', 'success');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      notify('Select the text box below and press Ctrl+C to copy.', 'info');
    }
  };


  const isMonitorView = mode === 'coordinator' || mode === 'admin';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            {isMonitorView ? 'DLL Submission Monitoring' : 'Daily Lesson Log (DLL) Submissions'}
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            {!isMonitorView && 'Submit your weekly DLL once — synced automatically to the SHS Coordinator & School Admin.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={term}
            onChange={(e) => setTerm(e.target.value as TermId)}
            aria-label="Select Term"
            className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-extrabold text-[#0f2748]"
          >
            {state.terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label} ({t.id})
              </option>
            ))}
          </select>
          <select
            value={weekNumber}
            onChange={(e) => setWeekNumber(Number(e.target.value))}
            aria-label="Select Week Number"
            className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-extrabold text-[#0f2748]"
          >
            {Array.from({ length: totalWeeks }, (_, idx) => idx + 1).map((w) => (
              <option key={w} value={w}>
                Week #{w} ({infoFor(w).range}){infoFor(w).noClasses ? ' · No classes' : infoFor(w).remarks ? ' · With remarks' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {remarkText && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">{remarkText}</p>
      )}

      {/* Lacking DLL Reminders Alert for Teachers */}
      {!isMonitorView && myReminders.length > 0 && (
        <section className="rounded-2xl border-2 border-rose-300 bg-rose-50 px-5 py-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-800">
            <BellRing className="h-4 w-4 text-rose-600" />
            Lacking DLL Submission Alert ({myReminders.length})
          </div>
          <div className="mt-2 space-y-1.5">
            {myReminders.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2 text-xs"
              >
                <span className="font-bold text-rose-900">
                  {r.termId} · Week #{r.weekNumber} — {r.message}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTerm(r.termId);
                    setWeekNumber(r.weekNumber);
                  }}
                  className="rounded-full bg-rose-600 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-rose-700"
                >
                  View
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {!isMonitorView && (
        <section className="gp-card p-5">
          <h2 className="text-base font-extrabold text-[#0f2748]">My DLL hard copy status</h2>
          <p className="text-sm text-[#506581]">Submit the printed DLL to the SHS Coordinator, who updates this list.</p>
          <ul className="mt-3 divide-y divide-[#eef2f8]">
            {Array.from({ length: defaultWeek }, (_, i) => defaultWeek - i).map((w) => {
              const st = mySubmissions.find((d) => d.termId === activeTerm && d.weekNumber === w)?.status ?? 'none';
              return (
                <li key={w} className="flex justify-between gap-2 py-2 text-sm">
                  <span>
                    {activeTerm} Week {w} ({infoFor(w).range})
                    {infoFor(w).remarks && <em className="block text-xs text-amber-800">{dllReason(infoFor(w).remarks)}</em>}
                  </span>
                  {infoFor(w).noClasses && st === 'none' ? (
                    <strong className="text-amber-800">No DLL needed</strong>
                  ) : (
                    <strong className={st === 'reviewed' || st === 'submitted' ? 'text-emerald-700' : 'text-rose-700'}>{DLL_LABEL[st]}</strong>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* SHS Coordinator / Admin Synced Tracker */}
      {isMonitorView && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <section className="gp-card overflow-hidden">
            <div className="space-y-3 border-b border-[#e5ecf5] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#0f2748]">
                  {selected.noClasses ? `Faculty (${trackerRows.length})` : `${submittedRows.length} of ${trackerRows.length} submitted`}
                </h2>
                {!selected.noClasses && (
                  <div className="flex gap-2">
                    <button type="button" disabled={!missingRows.length} onClick={() => { if (window.confirm(`Mark ${missingRows.length} teacher(s) as submitted?`)) missingRows.forEach((r) => setDllStatus(r.teacher.id, term, weekNumber, 'submitted')); }} className="rounded-lg border border-[#0f2748] px-3 py-2 text-xs font-bold text-[#0f2748] disabled:opacity-40">
                      ✓ Check all
                    </button>
                    <button type="button" disabled={!missingRows.length} onClick={() => notifyMissingDllTeachers(term, weekNumber, missingRows.map((r) => r.teacher.id))} className="inline-flex items-center gap-1 rounded-lg bg-[#0f2748] px-3 py-2 text-xs font-bold text-white disabled:opacity-40">
                      <BellRing className="h-3.5 w-3.5" /> Notify missing
                    </button>
                  </div>
                )}
              </div>
              {!selected.noClasses && (
                <>
                  <div className="h-2 rounded-full bg-[#e5ecf5]"><div className="h-2 rounded-full bg-emerald-600" style={{ width: `${trackerRows.length ? (submittedRows.length / trackerRows.length) * 100 : 0}%` }} /></div>
                  <div className="flex gap-2">
                    {([['all', 'All', trackerRows.length], ['missing', 'Missing', missingRows.length], ['done', 'Submitted', submittedRows.length]] as const).map(([k, label, n]) => (
                      <button key={k} type="button" aria-pressed={dllFilter === k} onClick={() => setDllFilter(k)} className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${dllFilter === k ? 'border-[#0f2748] bg-[#0f2748] text-white' : 'border-[#d5deee] text-[#0f2748]'}`}>{label} ({n})</button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <ol className="divide-y divide-[#eef2f8]">
              {trackerRows
                .map((r, i) => ({ ...r, no: i + 1 }))
                .filter((r) => selected.noClasses || dllFilter === 'all' || (dllFilter === 'done') === isIn(r.submission))
                .map(({ teacher: t, submission, reminded, no }) => (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="w-6 shrink-0 text-right text-xs font-bold tabular-nums text-[#5a6a86]">{no}.</span>
                    <span className="min-w-0 flex-1 text-sm font-bold text-[#0f2748]">{t.name}</span>
                    {!selected.noClasses && (
                      <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs font-bold" title={submission && isIn(submission) ? formatDateTime(submission.submittedAt) : reminded ? 'Notified' : undefined}>
                        <span className={isIn(submission) ? 'text-emerald-700' : 'text-rose-700'}>{isIn(submission) ? 'Submitted' : reminded ? 'Notified' : 'Missing'}</span>
                        <input type="checkbox" aria-label={`DLL submitted by ${t.name}`} className="h-5 w-5 accent-emerald-600" checked={isIn(submission)} onChange={(e) => setDllStatus(t.id, term, weekNumber, e.target.checked ? 'submitted' : 'none')} />
                      </label>
                    )}
                  </li>
                ))}
            </ol>
          </section>

          {/* Copy & Paste Report Card */}
          <section className="gp-card p-4 lg:sticky lg:top-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-extrabold text-[#0f2748]">
                  Copy &amp; Paste DLL Report ({term} · Week #{weekNumber})
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCopyReport}
                className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? 'Copied!' : 'Copy Report'}
              </button>
            </div>
            <textarea
              readOnly
              rows={18}
              value={reportText}
              aria-label="DLL copyable report"
              className="mt-3 w-full rounded-xl border border-[#cfdceb] bg-[#f8fbff] p-3.5 font-mono text-xs text-[#0f2748]"
            />
          </section>
        </div>
      )}
      <div className="pt-6 text-sm text-[#0f2748]">
        Checked by:
        <div className="mt-6 font-extrabold uppercase">{state.teachers.find((t) => t.isShsCoordinator)?.name ?? ''}</div>
        <div>SHS Coordinator</div>
      </div>
    </div>
  );
};

/* ============================================================================
   2. MEDICAL / CLINIC REQUEST MODULE ("Request for Tambal / First Aid")
   ============================================================================ */
interface MedicalRequestsProps {
  mode: 'teacher' | 'admin';
  teacherId?: string;
}

const COMPLAINT_PRESETS = [
  'Sakit ang tiyan (Stomach ache)',
  'Sakit sa ulo (Headache)',
  'Hilanat (Fever)',
  'Lipong (Dizziness)',
  'Samad / First Aid (Minor wound)',
  'Ubo / Sip-on (Cough / Cold)',
  'Dysmenorrhea / Cramps',
  'Allergy / Rash',
];

export const MedicalRequestsModule: React.FC<MedicalRequestsProps> = ({ mode, teacherId }) => {
  const { state, submitMedicalRequest, updateMedicalRequestStatus } = useSchool();
  const [learnerId, setLearnerId] = useState(state.learners[0]?.id ?? '');
  const [complaint, setComplaint] = useState(COMPLAINT_PRESETS[0]);
  const [medicineRequested, setMedicineRequested] = useState('Paracetamol / Antacid / Clinic check');
  const [urgency, setUrgency] = useState<MedicalUrgency>('normal');
  const [notes, setNotes] = useState('');


  const scopedLearners = useMemo(() => {
    if (mode === 'teacher' && teacherId) {
      const advised = new Set(state.advisers.filter((a) => a.teacherId === teacherId).map((a) => a.sectionId));
      if (advised.size) return state.learners.filter((l) => advised.has(l.sectionId));
      const secIds = new Set(
        state.assignments.filter((a) => a.teacherId === teacherId).map((a) => a.sectionId)
      );
      const own = state.learners.filter((l) => secIds.has(l.sectionId));
      return own.length > 0 ? own : state.learners;
    }
    return state.learners;
  }, [mode, teacherId, state.advisers, state.assignments, state.learners]);

  // Teachers see only the requests of their own learners.
  const requests = useMemo(() => {
    const all = state.medicalRequests ?? [];
    if (mode !== 'teacher') return all;
    const ids = new Set(scopedLearners.map((l) => l.id));
    return all.filter((r) => ids.has(r.learnerId));
  }, [mode, scopedLearners, state.medicalRequests]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = learnerId || scopedLearners[0]?.id;
    if (!targetId || !complaint.trim()) return;
    submitMedicalRequest({
      learnerId: targetId,
      complaint,
      medicineRequested,
      urgency,
      notes,
    });
    setNotes('');
  };

  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  const statusBadge = (st: MedicalRequestStatus) => {
    if (st === 'attended') return 'bg-emerald-100 text-emerald-800';
    if (st === 'sent_home') return 'bg-amber-100 text-amber-800';
    if (st === 'referred') return 'bg-blue-100 text-[#14308f]';
    return 'bg-rose-100 text-rose-800';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Medical &amp; Clinic Requests
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            Request medicine (tambal), first aid, or clinic rest for learners experiencing discomfort.
          </p>
        </div>
        {pendingCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm">
            <HeartPulse className="h-3.5 w-3.5" />
            {pendingCount} Pending Request{pendingCount > 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* Request Form */}
      <section className="gp-card p-5">
        <div className="flex items-center gap-2 font-display text-base font-extrabold text-[#0f2748]">
          <Pill className="h-4 w-4 text-rose-600" />
          New Medical / Medicine Request
        </div>
        <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">Learner</label>
            <select
              value={learnerId}
              onChange={(e) => setLearnerId(e.target.value)}
              className="w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm text-[#0f2748]"
            >
              {scopedLearners.map((l) => (
                <option key={l.id} value={l.id}>
                  {formatLearnerFullName(l)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">
              Complaint / Symptom
            </label>
            <select
              value={complaint}
              onChange={(e) => setComplaint(e.target.value)}
              className="w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm text-[#0f2748]"
            >
              {COMPLAINT_PRESETS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">
              Medicine / Support Needed
            </label>
            <input
              type="text"
              required
              value={medicineRequested}
              onChange={(e) => setMedicineRequested(e.target.value)}
              placeholder="e.g. Paracetamol, antacid, warm compress, clinic rest"
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">Urgency</label>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as MedicalUrgency)}
              className="w-full rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-sm text-[#0f2748]"
            >
              <option value="low">Low (Monitor)</option>
              <option value="normal">Normal (Clinic Visit)</option>
              <option value="urgent">Urgent (Immediate Assistance)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#334b6b]">
              Notes / Parent Contact Reminder
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Additional details (e.g. started during 2nd period, guardian notified)..."
              className="w-full rounded-xl border border-[#cfdceb] px-3 py-2 text-sm text-[#0f2748]"
            />
          </div>
          <div className="flex justify-end sm:col-span-2">
            <button
              type="submit"
              className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold"
            >
              <Send className="h-3.5 w-3.5" />
              Submit Medical Request
            </button>
          </div>
        </form>
      </section>

      {/* Requests Queue */}
      <section className="gp-card overflow-hidden">
        <div className="border-b border-[#e5ecf5] bg-[#f4f7fc] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-[#0f2748]">
          Medical Request Log ({requests.length})
        </div>
        <div className="divide-y divide-[#eef2f8]">
          {requests.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm text-[#5a6a86]">
              No medical requests logged yet.
            </div>
          ) : (
            requests.map((r) => (
              <div key={r.id} className="flex flex-wrap items-start justify-between gap-3 p-4 sm:px-5">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-extrabold text-[#0f2748]">
                      {r.learnerName}
                    </span>
                    <span className="rounded-full bg-[#eef3fa] px-2.5 py-0.5 text-[10.5px] font-bold text-[#14308f]">
                      {r.sectionName}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold capitalize ${statusBadge(
                        r.status
                      )}`}
                    >
                      {r.status.replace('_', ' ')}
                    </span>
                    {r.urgency === 'urgent' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                        <AlertTriangle className="h-3 w-3" /> URGENT
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-[#334b6b]">
                    {r.complaint} · Requested: <span className="text-[#0f2748]">{r.medicineRequested}</span>
                  </div>
                  {r.notes && <p className="text-xs text-[#5a6a86]">{r.notes}</p>}
                  {r.status !== 'pending' && (
                    <p className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800">
                      Request completed. Feedback: {r.actionTaken ?? 'Attended'}
                    </p>
                  )}
                  <div className="text-[11px] text-[#64748b]">
                    Requested by {r.requestedByName} · {formatDateTime(r.createdAt)}
                    {r.handledByName && ` · Handled by ${r.handledByName}`}
                  </div>
                </div>
                {mode === 'admin' && r.status === 'pending' && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => { const note = window.prompt('Feedback to the adviser', 'Medicine/rest given'); if (note !== null) updateMedicalRequestStatus(r.id, 'attended', note || 'Medicine/rest given'); }}
                      className="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-700"
                    >
                      Mark Attended
                    </button>
                    <button
                      type="button"
                      onClick={() => { const note = window.prompt('Feedback to the adviser', 'Parent fetched learner'); if (note !== null) updateMedicalRequestStatus(r.id, 'sent_home', note || 'Parent fetched learner'); }}
                      className="rounded-full bg-amber-500 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-amber-600"
                    >
                      Sent Home
                    </button>
                    <button
                      type="button"
                      onClick={() => { const note = window.prompt('Feedback to the adviser', 'Referred to barangay/hospital clinic'); if (note !== null) updateMedicalRequestStatus(r.id, 'referred', note || 'Referred to barangay/hospital clinic'); }}
                      className="rounded-full bg-[#0f2748] px-3 py-1 text-[11px] font-extrabold text-white"
                    >
                      Refer
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};

/* ============================================================================
   3. FACULTY & TEACHERS CHAT BOX (Group Chat + Teacher-to-Teacher DMs)
   ============================================================================ */
interface FacultyChatProps {
  mode: 'teacher' | 'admin';
  teacherId?: string;
  compact?: boolean;
}

export const FacultyChatModule: React.FC<FacultyChatProps> = ({ mode, teacherId, compact = false }) => {
  const { state, sendFacultyChatMessage } = useSchool();
  const selfId = mode === 'admin' ? 'admin' : teacherId ?? '';
  const [activePeerKey, setActivePeerKey] = useState<string>(compact ? '' : 'faculty-all');
  const [draft, setDraft] = useState('');

  const messages = useMemo(() => state.facultyChatMessages ?? [], [state.facultyChatMessages]);

  const makeDmKey = (a: string, b: string) => [a, b].sort().join('::');

  const peers = useMemo(() => {
    const list: Array<{ id: string; label: string; sub: string; peerKey: string; isGroup?: boolean }> = [
      {
        id: 'faculty-all',
        label: 'Faculty Group Chat',
        sub: `${state.teachers.length + 1} members · Announcements & Updates`,
        peerKey: 'faculty-all',
        isGroup: true,
      },
    ];
    if (mode !== 'admin') {
      list.push({
        id: 'admin',
        label: 'School Administrator',
        sub: 'Principal / Admin Office',
        peerKey: makeDmKey(selfId, 'admin'),
      });
    }
    state.teachers
      .filter((t) => t.id !== selfId)
      .forEach((t) => {
        list.push({
          id: t.id,
          label: t.name,
          sub: [t.department, t.isShsCoordinator ? 'SHS Coordinator' : '', t.gradeLeaderLevel ? `${t.gradeLeaderLevel} Leader` : '']
            .filter(Boolean)
            .join(' · '),
          peerKey: makeDmKey(selfId, t.id),
        });
      });
    return list;
  }, [state.teachers, mode, selfId]);

  useEffect(() => { markSeen(`f:${selfId}`); }, [selfId, state.facultyChatMessages]);
  const activePeer = peers.find((p) => p.peerKey === activePeerKey) ?? peers[0];

  const threadMessages = useMemo(
    () => messages.filter((m) => m.peerKey === activePeer?.peerKey),
    [messages, activePeer]
  );

  // Unread per conversation: messages from others since this conversation was last opened.
  const [baseSeen] = useState(() => readSeen(`f:${selfId}`));
  const hasOpen = !compact || activePeerKey !== '';
  const openKey = hasOpen ? activePeer?.peerKey ?? '' : '';
  useEffect(() => { if (openKey) markSeen(`${selfId}:f:${openKey}`); }, [selfId, openKey, threadMessages.length]);
  const unreadFor = (peerKey: string) => {
    if (peerKey === openKey) return 0;
    const since = readSeen(`${selfId}:f:${peerKey}`) || baseSeen;
    return messages.filter((m) => m.peerKey === peerKey && m.senderId !== selfId && !m.deleted && m.timestamp > since).length;
  };

  const [image, setImage] = useState('');
  const { unsendMessage } = useSchool();
  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if ((!draft.trim() && !image) || !activePeer) return;
    sendFacultyChatMessage({
      channelType: activePeer.isGroup ? 'group' : 'dm',
      peerKey: activePeer.peerKey,
      text: draft,
        image,
    });
    setDraft('');
    setImage('');
  };

  return (
    <div className="space-y-4">
      <div className={compact ? 'hidden' : ''}>
        <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">Faculty Chat Box</h1>
        <p className="mt-0.5 text-sm text-[#5a6a86]">
          Coordinate with fellow teachers, advisers, SHS Coordinator, and School Admin in real time.
        </p>
      </div>

      <div className="gp-card grid min-h-[480px] overflow-hidden md:grid-cols-12">
        {/* Conversation list */}
        <aside className={`border-b border-[#e5ecf5] bg-[#f8fafd] md:col-span-4 md:border-r md:border-b-0 ${compact && hasOpen ? 'hidden' : ''}`}>
          <div className="border-b border-[#e5ecf5] px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-[#334b6b]">
            Channels &amp; Colleagues
          </div>
          <div className="divide-y divide-[#eef2f8]">
            {peers.map((p) => {
              const count = unreadFor(p.peerKey);
              const active = p.peerKey === activePeer?.peerKey;
              return (
                <button
                  key={p.peerKey}
                  type="button"
                  onClick={() => setActivePeerKey(p.peerKey)}
                  className={`flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors ${
                    active ? 'bg-[#0f2748] text-white' : 'hover:bg-[#eef4ff] text-[#0f2748]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        active ? 'bg-[#fae28c] text-[#0f2748]' : 'bg-[#dbeafe] text-[#14308f]'
                      }`}
                    >
                      {p.isGroup ? <Users className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold">{p.label}</div>
                      <div
                        className={`truncate text-[10.5px] ${
                          active ? 'text-blue-200' : 'text-[#5a6a86]'
                        }`}
                      >
                        {p.sub}
                      </div>
                    </div>
                  </div>
                  {count > 0 && (
                    <span
                      className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white"
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active chat pane */}
        <div className={`flex-col md:col-span-8 ${hasOpen ? 'flex' : 'hidden'}`}>
          <div className="border-b border-[#e5ecf5] bg-white px-5 py-3">
            {compact && (
              <button type="button" onClick={() => setActivePeerKey('')} className="mb-2 rounded-full border border-[#d5deee] px-3 py-1 text-xs font-bold text-[#0f2748]">Back</button>
            )}
            <div className="text-sm font-extrabold text-[#0f2748]">{activePeer?.label}</div>
            <div className="text-xs text-[#5a6a86]">{activePeer?.sub}</div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-[#f4f7fb] p-4">
            {threadMessages.length === 0 ? (
              <div className="py-16 text-center text-xs text-[#5a6a86]">
                No messages yet in this conversation. Say hi below!
              </div>
            ) : (
              threadMessages.map((m) => {
                const mine = m.senderId === selfId;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                  >
                    <div className="mb-0.5 text-[10.5px] font-bold text-[#5a6a86]">
                      <span className="inline-flex items-center gap-1.5 align-middle">
                        <AvatarCircle
                          size="xs"
                          name={m.senderName}
                          src={m.senderId === 'admin' ? state.meta.adminAvatarDataUrl : state.teachers.find((t) => t.id === m.senderId)?.avatarDataUrl}
                        />
                        {mine ? 'You' : m.senderName} · {formatDateTime(m.timestamp)}
                      </span>
                    </div>
                    <div
                      className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                        mine
                          ? 'rounded-tr-sm bg-[#0f2748] text-white'
                          : 'rounded-tl-sm border border-[#d5deee] bg-white text-[#0f2748]'
                      }`}
                    >
                      <MessageContent m={m} mine={mine} onUnsend={() => unsendMessage(m.id)} />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-[#e5ecf5] bg-white p-3"
          >
            <AttachPhoto image={image} onChange={setImage} />
                <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message ${activePeer?.label ?? 'faculty'}...`}
              className="flex-1 rounded-full border border-[#cfdceb] bg-[#f8fbff] px-4 py-2 text-sm text-[#0f2748] focus:border-[#14308f] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim() && !image}
              className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   4. ADVISER — GENERATE SCHOOL FORMS (SF2, SF5, SF9, SF10, Mastersheet, Grade Sheet)
   ============================================================================ */
const SCHOOL_FORM_DEFS = [
  {
    key: 'SF2',
    formType: 'SF2 Daily Attendance' as const,
    title: 'SF 2',
    subtitle: 'Daily Attendance Report of Learners',
    description: 'Official SF2 filled from your daily attendance. No template upload needed.',
  },
  {
    key: 'SF5',
    formType: 'SF5 Promotion Report' as const,
    title: 'SF 5A',
    subtitle: 'End of Semester and School Year Status of Learners',
    description: 'Official SF5A-SHS layout as PDF, filled from posted grades. No template upload needed.',
  },
  {
    key: 'SF9',
    formType: 'SF9 Report Card' as const,
    title: 'SF 9',
    subtitle: "Learner's Progress Report Card",
    description: 'Individual learner report card ready for printing & parent/guardian signature.',
  },
  {
    key: 'SF10',
    formType: 'SF10 Permanent Record' as const,
    title: 'SF 10',
    subtitle: "Learner's Permanent Academic Record",
    description: 'Cumulative Senior High School transcript for transferring and graduating learners.',
  },
  {
    key: 'MASTERSHEET',
    formType: 'Mastersheet' as const,
    title: 'Mastersheet',
    subtitle: 'Consolidated Section Grade Sheet',
    description: 'All-subject consolidated matrix showing Term 1–3 grades and general averages.',
  },
  {
    key: 'GRADESHEET',
    formType: 'Grade Sheet' as const,
    title: 'Grade Sheet',
    subtitle: 'Official Subject & Term Grading Sheet',
    description: 'Ready-to-submit signed grade sheet per subject and term for registrar filing.',
  },
];

export const AdviserSchoolFormsModule: React.FC<{ teacherId: string; sectionId?: string }> = ({ teacherId, sectionId }) => {
  const { state, activeTerm, recordGeneratedForm, notify } = useSchool();
  const [sf2Month, setSf2Month] = useState(() => new Date().toLocaleDateString('en-CA').slice(0, 7));
  const advisory = useAdvisory(teacherId);
  const section = sectionId ? state.sections.find((s) => s.id === sectionId) : advisory.section;
  const [templates, setTemplates] = useState<Record<string, string>>({});
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const sectionLearners = useMemo(
    () => (section ? state.learners.filter((l) => l.sectionId === section.id) : []),
    [section, state.learners]
  );

  const handleAttachTemplate = (key: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setTemplates((prev) => ({ ...prev, [key]: file.name }));
    notify(`Template "${file.name}" attached for ${key}. Ready when final mapping is provided.`);
  };

  const [signing, setSigning] = useState<SchoolFormKey | null>(null);
  const [sf5, setSf5] = useState<Sf5Options>({ semester: 'First Semester', firstTerms: ['T1', 'T2'], secondTerms: ['T3'] });
  const [editingNames, setEditingNames] = useState(false);
  const sf5Data = useMemo(() => (section ? buildSf5a(state, section.id, sf5) : undefined), [state, section, sf5]);
  const sf5Key = sf5.semester === 'First Semester' ? 'firstTerms' : 'secondTerms';

  const generateSf5 = async () => {
    if (!section || !sf5Data) return;
    if (!sf5Data.males.length && !sf5Data.females.length) {
      notify('No learners in this section yet.', 'warning');
      return;
    }
    const problems = [
      sf5Data.ungraded.length ? `No posted grades yet, so not counted: ${sf5Data.ungraded.join(', ')}.` : '',
      sf5Data.pending ? `${sf5Data.pending} learner(s) have incomplete grades; their status will be blank.` : '',
    ].filter(Boolean);
    if (problems.length && !window.confirm(`${problems.join('\n')}\nGenerate anyway?`)) return;
    try {
      await downloadSf5a(state, section.id, sf5, formSignatories(state, 'SF5'));
      recordGeneratedForm({ formType: 'SF5 Promotion Report', title: `SF 5A — ${section.name} (${sf5.semester})`, termId: activeTerm, sectionId: section.id });
    } catch {
      notify('Could not generate the SF5A. Check your connection and try again.', 'warning');
    }
  };

  const sf2 = useMemo(() => (section ? monthAttendance(state, section.id, sf2Month) : undefined), [state, section, sf2Month]);

  const downloadSf2 = async () => {
    if (!section || !sf2) return;
    if (!sf2.days.length) {
      notify('No attendance marked for this month yet.', 'warning');
      return;
    }
    if (sf2.unmarked && !window.confirm(`${sf2.unmarked} attendance box(es) have no mark. SF2 counts them as present. Generate anyway?`)) return;
    try {
      const res = await fetch('/templates/sf2_shs.xlsx');
      if (!res.ok) throw new Error(String(res.status));
      const out = fillSf2(new Uint8Array(await res.arrayBuffer()), state, section.id, sf2Month);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([out as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      a.download = `SF2_${section.name.replace(/[^\w-]+/g, '_')}_${sf2Month}.xlsx`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      recordGeneratedForm({ formType: 'SF2 Daily Attendance', title: `SF 2 — ${section.name} (${sf2Month})`, termId: activeTerm, sectionId: section.id });
    } catch {
      notify('Could not generate the SF2. Check your connection and try again.', 'warning');
    }
  };

  const handleGenerate = (form: (typeof SCHOOL_FORM_DEFS)[number]) => {
    if (!section) return;
    recordGeneratedForm({
      formType: form.formType,
      title: `${form.title} — ${section.name} (${activeTerm})`,
      termId: activeTerm,
      sectionId: section.id,
    });
    notify(`${form.title} queued & logged for ${section.name} (${activeTerm}).`, 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Generate School Forms
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            {section
              ? `Advisory Section: ${section.name} · ${sectionLearners.length} learners · Term ${activeTerm}`
              : 'Prepare official DepEd forms synced from your advisory section.'}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-extrabold text-amber-900">
          <FileSpreadsheet className="h-3.5 w-3.5" />
          SF2, SF5A and SF9 ready to generate
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SCHOOL_FORM_DEFS.map((f) => {
          const attachedName = templates[f.key];
          if (f.key === 'SF2') {
            return (
              <div key={f.key} className="gp-card flex flex-col justify-between gap-3 p-5">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#0f2748]">{f.title}</h2>
                  <div className="text-xs font-bold text-[#14308f]">{f.subtitle}</div>
                  <p className="mt-1.5 text-xs text-[#5a6a86]">{f.description}</p>
                </div>
                <label className="grid gap-1 text-xs font-bold text-[#0f2748]">
                  Month
                  <input type="month" value={sf2Month} onChange={(e) => e.target.value && setSf2Month(e.target.value)} className="rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm" />
                </label>
                {sf2 && (
                  <p className={`text-xs font-bold ${sf2.submitted ? 'text-emerald-700' : 'text-amber-800'}`}>
                    {sf2.days.length} class day(s) marked · {sf2.submitted ? 'submitted, included in SF4' : 'not yet submitted, so SF4 does not include it'}
                  </p>
                )}
                <button type="button" onClick={() => void downloadSf2()} className="gp-btn-gold inline-flex items-center justify-center gap-1 rounded-full px-3 py-2 text-xs font-extrabold">
                  <Printer className="h-3.5 w-3.5" />
                  Generate SF2 (Excel)
                </button>
                <button type="button" onClick={() => setSigning('SF2')} className="gp-btn-line rounded-full px-3 py-2 text-[11.5px] font-extrabold">
                  Signatories
                </button>
              </div>
            );
          }
          if (f.key === 'SF5') {
            return (
              <div key={f.key} className="gp-card flex flex-col justify-between gap-3 p-5">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#0f2748]">{f.title}</h2>
                  <div className="text-xs font-bold text-[#14308f]">{f.subtitle}</div>
                  <p className="mt-1.5 text-xs text-[#5a6a86]">{f.description}</p>
                </div>
                <label className="grid gap-1 text-xs font-bold text-[#0f2748]">
                  Semester
                  <select value={sf5.semester} onChange={(e) => setSf5({ ...sf5, semester: e.target.value as Sf5Semester })} className="rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm">
                    <option>First Semester</option>
                    <option>Second Semester</option>
                  </select>
                </label>
                <fieldset className="flex flex-wrap items-center gap-3 text-xs font-bold text-[#0f2748]">
                  <legend className="mb-1">Terms counted in this semester</legend>
                  {(['T1', 'T2', 'T3'] as TermId[]).map((t) => (
                    <label key={t} className="inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={sf5[sf5Key].includes(t)}
                        onChange={(e) => {
                          const terms = e.target.checked ? [...sf5[sf5Key], t] : sf5[sf5Key].filter((x) => x !== t);
                          if (terms.length) setSf5({ ...sf5, [sf5Key]: terms });
                        }}
                      />
                      {t}
                    </label>
                  ))}
                </fieldset>
                <button type="button" onClick={() => void generateSf5()} className="gp-btn-gold inline-flex items-center justify-center gap-1 rounded-full px-3 py-2 text-xs font-extrabold">
                  <Printer className="h-3.5 w-3.5" />
                  Export SF5A (PDF)
                </button>
                <button type="button" onClick={() => setEditingNames(true)} className="gp-btn-line rounded-full px-3 py-2 text-[11.5px] font-extrabold">
                  Learner details
                </button>
                <button type="button" onClick={() => setSigning('SF5')} className="gp-btn-line rounded-full px-3 py-2 text-[11.5px] font-extrabold">
                  Signatories
                </button>
              </div>
            );
          }
          if (f.key === 'SF9') {
            return <Sf9Card key={f.key} section={section} onDetails={() => setEditingNames(true)} onSignatories={() => setSigning('SF9')} />;
          }
          return (
            <div key={f.key} className="gp-card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f2748] text-[#fae28c] shadow-sm">
                    <FileText className="h-5 w-5" />
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                      attachedName
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {attachedName ? 'Template Attached' : 'Awaiting Template'}
                  </span>
                </div>
                <h2 className="mt-3 font-display text-lg font-extrabold text-[#0f2748]">
                  {f.title}
                </h2>
                <div className="text-xs font-bold text-[#14308f]">{f.subtitle}</div>
                <p className="mt-1.5 text-xs text-[#5a6a86]">{f.description}</p>
                {attachedName && (
                  <div className="mt-2 truncate rounded-lg bg-[#f4f7fb] px-2.5 py-1 font-mono text-[10.5px] font-semibold text-[#334b6b]">
                    {attachedName}
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <input
                  ref={(el) => {
                    fileRefs.current[f.key] = el;
                  }}
                  type="file"
                  accept=".xlsx,.xls,.csv,.pdf,.docx"
                  className="hidden"
                  onChange={(e) => handleAttachTemplate(f.key, e)}
                />
                <button
                  type="button"
                  onClick={() => fileRefs.current[f.key]?.click()}
                  className="gp-btn-line inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-2 text-[11.5px] font-extrabold whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {attachedName ? 'Replace' : 'Upload Template'}
                </button>
                <button
                  type="button"
                  onClick={() => handleGenerate(f)}
                  className="gp-btn-gold inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-2 text-[11.5px] font-extrabold whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Generate
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {editingNames && section && <MiddleNameModal learners={state.learners.filter((l) => l.sectionId === section.id)} onClose={() => setEditingNames(false)} />}
      {signing && <SignatoryModal key={signing} form={signing} onClose={() => setSigning(null)} />}

      <section className="gp-card flex flex-wrap items-center justify-between gap-3 bg-[#f8fbff] px-5 py-4 text-xs text-[#475569]">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-[#14308f]" />
          <span>
            Once you provide the official Excel/PDF layouts for SF10, Mastersheet,
            and Grade Sheet, each button will auto-populate your section’s live data.
          </span>
        </div>
      </section>
    </div>
  );
};
