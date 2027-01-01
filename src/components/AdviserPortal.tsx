import { Desc } from './Extras';
import { useStoredTab } from '../utils/useStoredTab';
import { LearnerProfileModal, missingDetails } from './LearnerProfileModal';
import { ClassSummarySheet } from './ClassSummarySheet';
import { G12SummarySheet } from './G12SummarySheet';
import { hasSf9Layout, isSf9Grade12 } from '../utils/sf9';
import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Pencil,
  Eye,
  EyeOff,
  KeyRound,
  MessageSquare,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  Table2,
  CalendarDays,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { AppShell, NavItem } from './AppShell';
import { LeaveModule } from './modules/LeaveModule';
import { Sf4ManualInput } from './modules/Sf4Module';
import { BulkProfileEdit } from './BulkProfileEdit';
import { LisRequestsModule } from './modules/LisRequestsModule';
import { LisNotices, useLisNotes } from './LisNotices';
import { Sf4StatusCard } from './SubmissionSync';
import {
  formatDateTime,
  formatLearnerFullName,
  getHonorsLabel,
} from '../utils/grading';

type AdviserTab = 'summary' | 'lis' | 'pins' | 'leave' | 'sf4';

interface AdviserSectionViewProps {
  teacherId: string;
  mode: AdviserTab;
}

export const AdviserSectionView: React.FC<AdviserSectionViewProps> = ({ teacherId, mode }) => {
  const {
    state,
    activeTerm,
    getSectionName,
    getSubjectById,
    getTeacherName,
    regenerateLearnerCredentials,
    generateSectionCredentials,
    reviewGradeSubmission,
    addGradeApprovalComment,
    recordGeneratedForm,
    notify,
  } = useSchool();

  const [showAllPasswords, setShowAllPasswords] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const teacher = state.teachers.find((t) => t.id === teacherId);
  const adviserTag = state.advisers.find((a) => a.teacherId === teacherId);

  const section = adviserTag
    ? state.sections.find((s) => s.id === adviserTag.sectionId)
    : undefined;

  const sectionAssignments = useMemo(() => {
    if (!section) return [];
    return state.assignments.filter((a) => a.sectionId === section.id && a.active);
  }, [state.assignments, section]);

  const sectionLearners = useMemo(() => {
    if (!section) return [];
    return state.learners
      .filter((l) => l.sectionId === section.id)
      .sort((a, b) => a.lastName.localeCompare(b.lastName));
  }, [state.learners, section]);

  const handleCopyCredentials = async (username: string, password: string, name: string) => {
    try {
      await navigator.clipboard.writeText(
        `GradePoint Portal Access — ${name}\nUsername: ${username}\nPassword: ${password}`
      );
      notify(`Copied portal credentials for ${name}.`);
    } catch {
      notify(`Username: ${username} / Password: ${password}`, 'info');
    }
  };

  if (!section) {
    return (
      <div className="gp-card p-10 text-center">
        <p className="font-display text-base font-extrabold text-[#0f2748]">
          No advisory section tagged yet
        </p>
        <p className="mt-1 text-sm text-[#5a6a86]">
          Ask the School Admin to tag your account as an Adviser for one section.
        </p>
      </div>
    );
  }

  const termSubmissions = state.gradeApprovals.filter(
    (g) => g.sectionId === section.id && g.termId === activeTerm
  );

  if (mode === 'summary') {
    return (
      <div className="space-y-5">
        <div className="no-print gp-card flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm text-[#334b6b]">
          <div className="flex items-start gap-2.5">
            <Eye className="mt-0.5 h-4 w-4 shrink-0 text-[#14308f]" />
            <div>
              <strong>Adviser review &amp; grade approval for {section.name}.</strong> Approve or return {activeTerm} term grades submitted by subject teachers below.
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Summary
          </button>
        </div>

        {/* Adviser Approval Queue */}
        <section className="no-print gp-card overflow-hidden">
          <div className="border-b border-[#e5ecf5] bg-[#fff9e8] px-5 py-3 text-xs font-extrabold uppercase tracking-wide text-[#7a4a05]">
            {activeTerm} Subject Teacher Grade Submissions ({termSubmissions.length})
          </div>
          <div className="divide-y divide-[#eef2f8]">
            {sectionAssignments.map((asgn) => {
              const sub = getSubjectById(asgn.subjectId);
              const submission = termSubmissions.find((s) => s.assignmentId === asgn.id);
              const status = submission?.status ?? 'draft';
              // Approved: only a one-line remark stays; comments fold into a dropdown.
              if (submission && status === 'approved') {
                const comments = submission.comments ?? [];
                return (
                  <div key={asgn.id} className="px-5 py-2.5 text-xs">
                    <div className="flex items-start gap-2 text-[#334b6b]">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <div>
                        <strong className="text-[#0f2748]">
                          {sub?.code} — {sub?.title}
                        </strong>{' '}
                        · {getTeacherName(asgn.teacherId)} ·{' '}
                        <span className="font-extrabold text-emerald-700">Grades submitted &amp; approved</span>
                        {submission.adviserNotes && <> · Remark: &ldquo;{submission.adviserNotes}&rdquo;</>}{' '}
                        <button
                          type="button"
                          className="font-bold text-[#14308f] underline"
                          onClick={() => {
                            if (window.confirm(`Undo approval of ${sub?.title}? The teacher will be able to edit again.`))
                              reviewGradeSubmission(submission.id, 'submitted');
                          }}
                        >
                          Undo approval
                        </button>
                      </div>
                    </div>
                    {comments.length > 0 && (
                      <details className="mt-1 pl-5">
                        <summary className="cursor-pointer text-[11px] font-bold text-[#14308f]">
                          Comments ({comments.length})
                        </summary>
                        <div className="mt-1 max-h-40 space-y-1 overflow-y-auto">
                          {comments.map((c) => (
                            <div key={c.id} className="rounded-lg border border-[#e3eaf4] bg-[#f8fbff] px-2.5 py-1.5 text-[11px]">
                              <strong className="text-[#0f2748]">{c.authorName}</strong>{' '}
                              <span className="text-[#7888a0]">{formatDateTime(c.createdAt)}</span>
                              <div className="text-[#334b6b]">{c.text}</div>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                );
              }
              return (
                <div key={asgn.id} className="space-y-2.5 px-5 py-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-[#0f2748]">
                          {sub?.code} — {sub?.title}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold capitalize ${
                            status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : status === 'submitted'
                              ? 'bg-amber-100 text-amber-900'
                              : status === 'returned'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {status === 'submitted' ? 'Pending Approval' : status}
                        </span>
                        {submission && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              submission.visibleToLearners
                                ? 'bg-blue-50 text-[#14308f]'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {submission.visibleToLearners ? 'Visible to Learners' : 'Hidden from Learners'}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#5a6a86]">
                        Teacher: <strong>{getTeacherName(asgn.teacherId)}</strong>
                        {submission?.submittedAt && ` · Sent ${formatDateTime(submission.submittedAt)}`}
                        {submission?.adviserNotes && (
                          <>
                            {' '}· Remark: <strong className="text-[#0f2748]">&ldquo;{submission.adviserNotes}&rdquo;</strong>
                          </>
                        )}
                      </div>
                    </div>
                    {submission && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={reviewNotes[submission.id] ?? ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [submission.id]: e.target.value }))
                          }
                          placeholder="Approval / return remarks..."
                          className="w-52 rounded-lg border border-[#cfdceb] px-2.5 py-1.5 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            reviewGradeSubmission(
                              submission.id,
                              'approved',
                              reviewNotes[submission.id]
                            );
                            setReviewNotes((prev) => ({ ...prev, [submission.id]: '' }));
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            reviewGradeSubmission(
                              submission.id,
                              'returned',
                              reviewNotes[submission.id]
                            );
                            setReviewNotes((prev) => ({ ...prev, [submission.id]: '' }));
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Return
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Clarification Comments Thread */}
                  {submission && (
                    <div className="rounded-xl border border-[#e3eaf4] bg-[#f8fbff] p-3 space-y-2">
                      <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-[#4d6282]">
                        <MessageSquare className="h-3.5 w-3.5 text-[#14308f]" />
                        Grade Remarks &amp; Clarification Thread ({submission.comments?.length ?? 0})
                      </div>
                      {(submission.comments ?? []).length > 0 && (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                          {(submission.comments ?? []).map((c) => (
                            <div
                              key={c.id}
                              className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                                c.authorRole === 'adviser'
                                  ? 'border-blue-200 bg-white'
                                  : 'border-amber-200 bg-[#fffdf5]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-extrabold text-[#0f2748]">
                                  {c.authorName}{' '}
                                  <span className="font-semibold capitalize text-[#5a6a86]">
                                    ({c.authorRole})
                                  </span>
                                </span>
                                <span className="text-[10px] text-[#7888a0]">
                                  {formatDateTime(c.createdAt)}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[#334b6b]">{c.text}</div>
                            </div>
                          ))}
                        </div>
                      )}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const text = (commentDrafts[submission.id] ?? '').trim();
                          if (!text) return;
                          addGradeApprovalComment(submission.id, text);
                          setCommentDrafts((prev) => ({ ...prev, [submission.id]: '' }));
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={commentDrafts[submission.id] ?? ''}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [submission.id]: e.target.value,
                            }))
                          }
                          placeholder="Add a clarification comment on these grades..."
                          className="flex-1 rounded-lg border border-[#cfdceb] bg-white px-2.5 py-1.5 text-[11px] text-[#0f2748]"
                        />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0f2748] px-3 py-1.5 text-[11px] font-extrabold text-[#fae28c] hover:bg-[#193b6b]"
                        >
                          <Send className="h-3 w-3" />
                          Comment
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {hasSf9Layout(section) && isSf9Grade12(section) ? (
          <G12SummarySheet section={section} />
        ) : hasSf9Layout(section) ? (
          <ClassSummarySheet section={section} />
        ) : (
          <section className="print-surface gp-card overflow-hidden">
            <div className="border-b border-[#e5ecf5] bg-gradient-to-r from-[#f8fbff] to-white px-6 py-4">
              <h1 className="font-display text-lg font-extrabold text-[#0f2748]">
                {section.name} — {activeTerm} Consolidated Grade Summary
              </h1>
              <p className="mt-0.5 text-xs text-[#5a6a86]">
                {state.meta.name} · S.Y. {state.meta.schoolYear} · Adviser: {teacher?.name} · {sectionLearners.length} learners
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#d9e3f0] bg-[#f1f5fb] text-xs font-extrabold text-[#1b2f52]">
                    <th className="px-5 py-3">Learner</th>
                    {sectionAssignments.map((asgn) => {
                      const sub = getSubjectById(asgn.subjectId);
                      return (
                        <th key={asgn.id} className="px-3 py-3 text-right">
                          <div className="font-mono text-[#14308f]">{sub?.code}</div>
                          <div className="text-[10px] font-semibold text-[#5a6a86]">
                            {getTeacherName(asgn.teacherId).split(' ').slice(-1)[0]}
                          </div>
                        </th>
                      );
                    })}
                    <th className="gp-cr-init px-4 py-3 text-right">Average</th>
                    <th className="gp-cr-final px-5 py-3 text-right">Standing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2f8]">
                  {sectionLearners.map((learner) => {
                    const postedVals: number[] = [];
                    return (
                      <tr key={learner.id} className="hover:bg-[#f7faff]">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2.5">
                            {learner.avatarDataUrl ? (
                              <img
                                src={learner.avatarDataUrl}
                                alt={formatLearnerFullName(learner)}
                                className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[#d5deee]"
                              />
                            ) : (
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#234a82] to-[#0f2748] text-[10px] font-extrabold text-[#fae28c]">
                                {`${learner.firstName?.[0] ?? ''}${learner.lastName?.[0] ?? ''}`.toUpperCase() || '?'}
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-[#0f2748]">
                                {formatLearnerFullName(learner)}
                              </div>
                              <div className="font-mono text-[11px] text-[#5a6a86] tabular-nums">
                                {learner.lrn}
                              </div>
                            </div>
                          </div>
                        </td>
                        {sectionAssignments.map((asgn) => {
                          const posted = state.postedGrades.find(
                            (pg) =>
                              pg.assignmentId === asgn.id &&
                              pg.termId === activeTerm &&
                              pg.learnerId === learner.id
                          );
                          if (posted) postedVals.push(posted.finalGrade);
                          return (
                            <td
                              key={asgn.id}
                              className="px-3 py-3 text-right font-mono text-sm tabular-nums"
                            >
                              {posted ? (
                                <span
                                  className={
                                    posted.finalGrade < 75
                                      ? 'font-bold text-rose-700'
                                      : 'font-semibold text-[#0f2748]'
                                  }
                                >
                                  {posted.finalGrade}
                                  <Desc grade={posted.finalGrade} />
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400">Draft</span>
                              )}
                            </td>
                          );
                        })}
                        {(() => {
                          const avg =
                            postedVals.length > 0
                              ? Math.round(
                                  (postedVals.reduce((a, b) => a + b, 0) / postedVals.length) * 100
                                ) / 100
                              : null;
                          const honors = getHonorsLabel(avg);
                          return (
                            <>
                              <td className="bg-[#fff8e6] px-4 py-3 text-right font-mono text-sm font-extrabold text-[#7a4a05] tabular-nums">
                                {avg !== null ? avg.toFixed(2) : '—'}
                              </td>
                              <td className="bg-[#f0faf2] px-5 py-3 text-right text-xs font-extrabold">
                                {honors ? (
                                  <span className="text-[#14308f]">{honors}</span>
                                ) : avg !== null && avg < 75 ? (
                                  <span className="text-rose-700">Needs Support</span>
                                ) : avg !== null ? (
                                  <span className="text-emerald-800">Satisfactory</span>
                                ) : (
                                  <span className="text-slate-400">Pending</span>
                                )}
                              </td>
                            </>
                          );
                        })()}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            Learner Portal Accounts (Auto-Generated)
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            Only <strong>Admin</strong> and your advisory section&apos;s <strong>Adviser</strong> can view, copy, or regenerate these usernames and passwords. Non-adviser subject teachers cannot access them.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAllPasswords((v) => !v)}
            className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold whitespace-nowrap"
          >
            {showAllPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showAllPasswords ? 'Hide Passwords' : 'Show Passwords'}
          </button>
          <button
            type="button"
            onClick={() => {
              recordGeneratedForm({
                formType: 'Learner Credentials',
                title: `${section.name} Portal Login Slips`,
                sectionId: section.id,
              });
              window.print();
            }}
            className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Login Slips
          </button>
          <button
            type="button"
            onClick={() => generateSectionCredentials(section.id)}
            className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate All Section
          </button>
        </div>
      </div>

      <BulkProfileEdit learners={sectionLearners} section={section} />

      {sectionLearners.some((l) => missingDetails(l).length) && (
        <div className="no-print rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900">
          {sectionLearners.filter((l) => missingDetails(l).length).length} learner(s) have missing details. Use Edit profile to complete them.
        </div>
      )}

      <section className="no-print gp-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#e5ecf5] bg-[#f1f5fb] text-xs font-extrabold text-[#1b2f52]">
                <th className="px-5 py-3">Learner</th>
                <th className="px-4 py-3">Auto Username</th>
                <th className="px-4 py-3">Password</th>
                <th className="px-4 py-3">Parent / Guardian</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f8]">
              {sectionLearners.map((learner) => {
                const visible = showAllPasswords || Boolean(revealedIds[learner.id]);
                return (
                  <tr key={learner.id} className="hover:bg-[#f7faff]">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        {learner.avatarDataUrl ? (
                          <img
                            src={learner.avatarDataUrl}
                            alt={formatLearnerFullName(learner)}
                            className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[#d5deee]"
                          />
                        ) : (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#234a82] to-[#0f2748] text-[10px] font-extrabold text-[#fae28c]">
                            {`${learner.firstName?.[0] ?? ''}${learner.lastName?.[0] ?? ''}`.toUpperCase() || '?'}
                          </div>
                        )}
                        <div>
                          <div className="font-bold text-[#0f2748]">
                            {formatLearnerFullName(learner)}
                          </div>
                          <div className="font-mono text-[10.5px] text-[#5a6a86] tabular-nums">
                            LRN (ID only): {learner.lrn}
                          </div>
                          {missingDetails(learner).length > 0 && (
                            <div className="text-[10.5px] font-bold text-amber-700">Missing: {missingDetails(learner).join(', ')}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-extrabold text-[#14308f]">
                      {learner.portalUsername}
                    </td>
                    <td className="px-4 py-3">
                      <div className="inline-flex items-center gap-2">
                        <span className="font-mono text-sm font-extrabold tracking-widest text-[#0f2748] tabular-nums">
                          {visible ? learner.portalPin : '••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedIds((prev) => ({ ...prev, [learner.id]: !prev[learner.id] }))
                          }
                          aria-label={visible ? 'Hide password' : 'Show password'}
                          className="rounded p-1 text-[#5a6a86] hover:bg-[#eef3fa]"
                        >
                          {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5a6a86]">
                      {learner.guardianName}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#5a6a86] tabular-nums">
                      {formatDateTime(learner.pinUpdatedAt)}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditingId(learner.id)}
                        className="mr-2 inline-flex items-center gap-1 rounded-full bg-[#fff4cc] px-3 py-1 text-xs font-bold text-[#7a4a05] hover:bg-[#ffe89a]"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit profile
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyCredentials(
                            learner.portalUsername,
                            learner.portalPin,
                            formatLearnerFullName(learner)
                          )
                        }
                        className="mr-2 inline-flex items-center gap-1 rounded-full bg-[#eef4ff] px-3 py-1 text-xs font-bold text-[#14308f] hover:bg-[#dbe8fb]"
                      >
                        <Copy className="h-3 w-3" />
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => regenerateLearnerCredentials(learner.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#d5deee] bg-white px-3 py-1 text-xs font-bold text-[#4d6282] hover:text-[#0f2748]"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Regenerate
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {sectionLearners.filter((l) => l.id === editingId).map((l) => (
        <LearnerProfileModal key={l.id} learner={l} onClose={() => setEditingId('')} />
      ))}

      {/* Printable Distribution Slips */}
      <div className="print-only">
        <h2 className="mb-4 text-center font-display text-lg font-bold text-[#0f2748]">
          {state.meta.name} — {section.name} Portal Access Slips
        </h2>
        <div className="grid grid-cols-2 gap-4">
          {sectionLearners.map((learner) => (
            <div
              key={learner.id}
              className="print-break-inside-avoid border border-dashed border-slate-400 p-4 text-xs"
            >
              <div className="font-display text-sm font-bold text-[#0f2748]">
                GRADE POINT Learner &amp; Parent Portal
              </div>
              <div className="text-slate-600">
                {getSectionName(learner.sectionId)} · S.Y. {state.meta.schoolYear}
              </div>
              <div className="mt-2 font-semibold text-[#0f2748]">
                {formatLearnerFullName(learner)}
              </div>
              <div className="mt-1 font-mono font-bold">Username: {learner.portalUsername}</div>
              <div className="font-mono text-sm font-bold tracking-widest">
                Password: {learner.portalPin}
              </div>
              <div className="mt-2 text-[10px] text-slate-500">
                Keep this login slip confidential. Contact your adviser to regenerate if misplaced.
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

interface AdviserPortalProps {
  teacherId: string;
}

export const AdviserPortal: React.FC<AdviserPortalProps> = ({ teacherId }) => {
  const { state } = useSchool();
  const [tab, setTab] = useStoredTab<AdviserTab>(`adviser:${teacherId}`, 'summary');
  const lisNotes = useLisNotes(teacherId, 'lis', 'sf4');
  const teacher = state.teachers.find((t) => t.id === teacherId);
  const adviserTag = state.advisers.find((a) => a.teacherId === teacherId);
  const section = adviserTag
    ? state.sections.find((s) => s.id === adviserTag.sectionId)
    : undefined;
  const learnerCount = section
    ? state.learners.filter((l) => l.sectionId === section.id).length
    : 0;

  const navItems: NavItem[] = [
    { id: 'summary', label: 'Grade Summary', icon: Table2, group: 'Advisory Section' },
    { id: 'sf4', label: 'SF4 Input', icon: Table2, group: 'Advisory Section' },
    { id: 'lis', label: 'LIS Requests', icon: Table2, group: 'Advisory Section' },
    {
      id: 'pins',
      label: 'Learner Accounts',
      icon: KeyRound,
      badge: learnerCount,
      group: 'Advisory Section',
    },
    { id: 'leave', label: 'Leave Scheduler', icon: CalendarDays, group: 'Advisory Section' },
  ];

  return (
    <AppShell
      notifications={lisNotes}
      variant="teacher"
      roleLabel="Section Adviser"
      userName={teacher?.name ?? 'Adviser'}
      userSubtext={section ? `Advisory: ${section.name}` : 'No section assigned'}
      navItems={navItems}
      activeNav={tab}
      onSelectNav={(id) => setTab(id as AdviserTab)}
      breadcrumbSection={section?.name ?? 'Adviser'}
      breadcrumbPage={tab === 'lis' ? 'LIS Requests' : tab === 'summary' ? 'Grade Summary' : tab === 'leave' ? 'Leave Scheduler' : tab === 'sf4' ? 'SF4 Input' : 'Learner Accounts'}
    >
      {tab === 'summary' && <div className="mb-4 grid gap-2">{section && <Sf4StatusCard sectionId={section.id} onOpen={() => setTab('sf4')} />}<LisNotices notes={lisNotes.filter((n) => !n.id.startsWith('sf4-'))} onOpen={(t) => setTab(t as Parameters<typeof setTab>[0])} /></div>}
      {tab === 'sf4' ? (section ? <Sf4ManualInput sectionId={section.id} /> : <p className="text-sm">No section assigned.</p>) : tab === 'leave' ? <LeaveModule teacherId={teacherId} /> : tab === 'lis' ? <LisRequestsModule teacherId={teacherId} /> : <AdviserSectionView teacherId={teacherId} mode={tab} />}
    </AppShell>
  );
};
