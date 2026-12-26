import React, { useMemo, useRef, useState } from 'react';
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
import { MedicalRequestStatus, MedicalUrgency, TermId } from '../../types/school';
import { formatDateTime, formatLearnerFullName } from '../../utils/grading';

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
    submitDll,
    reviewDllSubmission,
    notifyMissingDllTeachers,
    notify,
  } = useSchool();

  const defaultWeek = state.meta.currentWeekNumber ?? 6;
  const [term, setTerm] = useState<TermId>(activeTerm);
  const [weekNumber, setWeekNumber] = useState<number>(defaultWeek);
  const [subjectCode, setSubjectCode] = useState('');
  const [topic, setTopic] = useState('');
  const [fileLink, setFileLink] = useState('');
  const [copied, setCopied] = useState(false);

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

  const submittedRows = trackerRows.filter((r) => Boolean(r.submission));
  const missingRows = trackerRows.filter((r) => !r.submission);

  const reportText = useMemo(() => {
    const lines: string[] = [
      `${state.meta.name.toUpperCase()} — DAILY LESSON LOG (DLL) REPORT`,
      `Term: ${term} | Week #${weekNumber} | S.Y. ${state.meta.schoolYear}`,
      `Status: ${submittedRows.length}/${trackerRows.length} Submitted`,
      '',
      `✅ SUBMITTED (${submittedRows.length}):`,
      ...(submittedRows.length > 0
        ? submittedRows.map(
            (r, i) =>
              `${i + 1}. ${r.teacher.name} — ${r.submission?.subjectCode ? `[${r.submission.subjectCode}] ` : ''}${r.submission?.topic ?? ''} (${r.submission?.status === 'reviewed' ? 'Reviewed' : 'Submitted'})`
          )
        : ['(None yet)']),
      '',
      `⏳ NOT YET SUBMITTED (${missingRows.length}):`,
      ...(missingRows.length > 0
        ? missingRows.map((r, i) => `${i + 1}. ${r.teacher.name}`)
        : ['(All teachers have submitted!)']),
    ];
    return lines.join('\n');
  }, [state.meta.name, state.meta.schoolYear, term, weekNumber, submittedRows, missingRows, trackerRows.length]);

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

  const handleSubmitOwn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeacherId || !topic.trim()) return;
    submitDll({
      teacherId: activeTeacherId,
      termId: term,
      weekNumber,
      subjectCode,
      topic,
      fileLink,
    });
    setTopic('');
    setFileLink('');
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
            {isMonitorView
              ? 'Monitor weekly DLL compliance per Term & Week #, notify missing teachers, and copy ready-to-paste status reports.'
              : 'Submit your weekly DLL once — synced automatically to the SHS Coordinator & School Admin.'}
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
            {Array.from({ length: 12 }, (_, idx) => idx + 1).map((w) => (
              <option key={w} value={w}>
                Week #{w}
              </option>
            ))}
          </select>
        </div>
      </div>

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
                  Submit Now
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Teacher Own Submission Form */}
      {!isMonitorView && (
        <section className="gp-card p-5">
          <h2 className="font-display text-base font-extrabold text-[#0f2748]">
            Submit DLL — {term} · Week #{weekNumber}
          </h2>
          <form onSubmit={handleSubmitOwn} className="mt-3 grid gap-3 sm:grid-cols-12">
            <input
              type="text"
              placeholder="Subject code (e.g. EAPP)"
              value={subjectCode}
              onChange={(e) => setSubjectCode(e.target.value)}
              className="rounded-xl border border-[#cfdceb] px-3 py-2 text-sm sm:col-span-3"
            />
            <input
              type="text"
              required
              placeholder="Lesson topic / learning competency"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="rounded-xl border border-[#cfdceb] px-3 py-2 text-sm sm:col-span-5"
            />
            <input
              type="text"
              placeholder="Google Drive / File link (optional)"
              value={fileLink}
              onChange={(e) => setFileLink(e.target.value)}
              className="rounded-xl border border-[#cfdceb] px-3 py-2 text-sm sm:col-span-4"
            />
            <div className="flex justify-end sm:col-span-12">
              <button
                type="submit"
                className="gp-btn-gold inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold"
              >
                <Send className="h-3.5 w-3.5" />
                Submit DLL for {term} Week #{weekNumber}
              </button>
            </div>
          </form>

          {mySubmissions.length > 0 && (
            <div className="mt-5 divide-y divide-[#eef2f8] rounded-xl border border-[#e5ecf5]">
              {mySubmissions.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-mono font-extrabold text-[#14308f]">
                      {d.termId} · W{d.weekNumber}
                    </span>{' '}
                    <span className="font-bold text-[#0f2748]">{d.topic}</span>
                    {d.subjectCode && (
                      <span className="ml-1.5 text-[#5a6a86]">({d.subjectCode})</span>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                      d.status === 'reviewed'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-blue-100 text-[#14308f]'
                    }`}
                  >
                    {d.status === 'reviewed' ? 'Reviewed' : 'Submitted'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SHS Coordinator / Admin Synced Tracker */}
      {isMonitorView && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="gp-card p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#5a6a86]">
                Total Teachers
              </div>
              <div className="mt-1 font-display text-3xl font-extrabold text-[#0f2748]">
                {trackerRows.length}
              </div>
              <div className="text-xs text-[#5a6a86]">
                {term} · Week #{weekNumber}
              </div>
            </div>
            <div className="gp-card border-l-4 border-l-emerald-500 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Submitted
              </div>
              <div className="mt-1 font-display text-3xl font-extrabold text-emerald-700">
                {submittedRows.length}
              </div>
              <div className="text-xs text-[#5a6a86]">Synced directly from faculty portals</div>
            </div>
            <div className="gp-card border-l-4 border-l-rose-500 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                Not Yet Submitted
              </div>
              <div className="mt-1 font-display text-3xl font-extrabold text-rose-700">
                {missingRows.length}
              </div>
              <button
                type="button"
                disabled={missingRows.length === 0}
                onClick={() =>
                  notifyMissingDllTeachers(
                    term,
                    weekNumber,
                    missingRows.map((r) => r.teacher.id)
                  )
                }
                className="mt-2 inline-flex items-center gap-1 rounded-full bg-rose-600 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-rose-700 disabled:opacity-40"
              >
                <BellRing className="h-3 w-3" />
                Notify Missing ({missingRows.length})
              </button>
            </div>
          </div>

          <section className="gp-card overflow-hidden">
            <div className="border-b border-[#e5ecf5] bg-[#f4f7fc] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-[#0f2748]">
              Teacher Compliance List — {term} · Week #{weekNumber}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e5ecf5] text-xs font-extrabold text-[#334b6b]">
                    <th className="px-5 py-3">Teacher</th>
                    <th className="px-4 py-3">Topic / Subject</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2f8]">
                  {trackerRows.map(({ teacher: t, submission, reminded }) => (
                    <tr key={t.id} className="hover:bg-[#f8fbff]">
                      <td className="px-5 py-3">
                        <div className="font-bold text-[#0f2748]">{t.name}</div>
                        <div className="text-[11px] text-[#5a6a86]">{t.department}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#334b6b]">
                        {submission ? (
                          <div>
                            <div className="font-bold text-[#0f2748]">{submission.topic}</div>
                            <div className="text-[11px] text-[#5a6a86]">
                              {submission.subjectCode ? `${submission.subjectCode} · ` : ''}
                              {formatDateTime(submission.submittedAt)}
                            </div>
                          </div>
                        ) : (
                          <span className="italic text-[#94a3b8]">No submission yet</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {submission ? (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                              submission.status === 'reviewed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-100 text-[#14308f]'
                            }`}
                          >
                            {submission.status === 'reviewed' ? 'Reviewed' : 'Submitted'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10.5px] font-extrabold text-rose-800">
                            Not Yet Submitted
                            {reminded && ' · Notified'}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {submission ? (
                          submission.status === 'reviewed' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                              <CheckCircle2 className="h-4 w-4" /> Done
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => reviewDllSubmission(submission.id)}
                              className="rounded-full bg-[#0f2748] px-3 py-1 text-[11px] font-extrabold text-[#fae28c] hover:bg-[#193b6b]"
                            >
                              Mark Reviewed
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => notifyMissingDllTeachers(term, weekNumber, [t.id])}
                            className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100"
                          >
                            Send Reminder
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Copy & Paste Report Card */}
          <section className="gp-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-extrabold text-[#0f2748]">
                  Copy &amp; Paste DLL Report ({term} · Week #{weekNumber})
                </h2>
                <p className="text-xs text-[#5a6a86]">
                  Formatted summary of Submitted and Not Yet Submitted teachers ready for GC / email.
                </p>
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
              rows={8}
              value={reportText}
              aria-label="DLL copyable report"
              className="mt-3 w-full rounded-xl border border-[#cfdceb] bg-[#f8fbff] p-3.5 font-mono text-xs text-[#0f2748]"
            />
          </section>
        </>
      )}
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

  const requests = useMemo(() => state.medicalRequests ?? [], [state.medicalRequests]);

  const scopedLearners = useMemo(() => {
    if (mode === 'teacher' && teacherId) {
      const adv = state.advisers.find((a) => a.teacherId === teacherId);
      if (adv) return state.learners.filter((l) => l.sectionId === adv.sectionId);
      const secIds = new Set(
        state.assignments.filter((a) => a.teacherId === teacherId).map((a) => a.sectionId)
      );
      const own = state.learners.filter((l) => secIds.has(l.sectionId));
      return own.length > 0 ? own : state.learners;
    }
    return state.learners;
  }, [mode, teacherId, state.advisers, state.assignments, state.learners]);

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
                      ✅ Request completed. Feedback: {r.actionTaken ?? 'Attended'}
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
}

export const FacultyChatModule: React.FC<FacultyChatProps> = ({ mode, teacherId }) => {
  const { state, sendFacultyChatMessage } = useSchool();
  const selfId = mode === 'admin' ? 'admin' : teacherId ?? '';
  const [activePeerKey, setActivePeerKey] = useState<string>('faculty-all');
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

  const activePeer = peers.find((p) => p.peerKey === activePeerKey) ?? peers[0];

  const threadMessages = useMemo(
    () => messages.filter((m) => m.peerKey === activePeer?.peerKey),
    [messages, activePeer]
  );

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !activePeer) return;
    sendFacultyChatMessage({
      channelType: activePeer.isGroup ? 'group' : 'dm',
      peerKey: activePeer.peerKey,
      text: draft,
    });
    setDraft('');
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">Faculty Chat Box</h1>
        <p className="mt-0.5 text-sm text-[#5a6a86]">
          Coordinate with fellow teachers, advisers, SHS Coordinator, and School Admin in real time.
        </p>
      </div>

      <div className="gp-card grid min-h-[480px] overflow-hidden md:grid-cols-12">
        {/* Conversation list */}
        <aside className="border-b border-[#e5ecf5] bg-[#f8fafd] md:col-span-4 md:border-r md:border-b-0">
          <div className="border-b border-[#e5ecf5] px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-[#334b6b]">
            Channels &amp; Colleagues
          </div>
          <div className="divide-y divide-[#eef2f8]">
            {peers.map((p) => {
              const count = messages.filter((m) => m.peerKey === p.peerKey).length;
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
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        active ? 'bg-white/20 text-[#fae28c]' : 'bg-white text-[#14308f]'
                      }`}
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
        <div className="flex flex-col md:col-span-8">
          <div className="border-b border-[#e5ecf5] bg-white px-5 py-3">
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
                      {mine ? 'You' : m.senderName} · {formatDateTime(m.timestamp)}
                    </div>
                    <div
                      className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                        mine
                          ? 'rounded-tr-sm bg-[#0f2748] text-white'
                          : 'rounded-tl-sm border border-[#d5deee] bg-white text-[#0f2748]'
                      }`}
                    >
                      {m.text}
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
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message ${activePeer?.label ?? 'faculty'}...`}
              className="flex-1 rounded-full border border-[#cfdceb] bg-[#f8fbff] px-4 py-2 text-sm text-[#0f2748] focus:border-[#14308f] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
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
    description: 'Monthly male/female daily attendance synced from Class Attendance records.',
  },
  {
    key: 'SF5',
    formType: 'SF5 Promotion Report' as const,
    title: 'SF 5',
    subtitle: 'Report on Promotion & Level of Proficiency',
    description: 'End-of-term promotion summary, retained, and general average proficiency table.',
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

export const AdviserSchoolFormsModule: React.FC<{ teacherId: string }> = ({ teacherId }) => {
  const { state, activeTerm, recordGeneratedForm, notify } = useSchool();
  const adviserTag = state.advisers.find((a) => a.teacherId === teacherId);
  const section = adviserTag ? state.sections.find((s) => s.id === adviserTag.sectionId) : undefined;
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
          Templates Ready for Upload
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SCHOOL_FORM_DEFS.map((f) => {
          const attachedName = templates[f.key];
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

      <section className="gp-card flex flex-wrap items-center justify-between gap-3 bg-[#f8fbff] px-5 py-4 text-xs text-[#475569]">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-[#14308f]" />
          <span>
            Once you provide the official Excel/PDF layouts for SF2, SF5, SF9, SF10, Mastersheet,
            and Grade Sheet, each button will auto-populate your section’s live data.
          </span>
        </div>
      </section>
    </div>
  );
};
