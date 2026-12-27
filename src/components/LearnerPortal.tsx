import { ParentConfirm } from './ParentConfirm';
import { scheduleLabel } from '../utils/scheduleLabel';
import { ChatBubble } from './ChatBubble';
import { AnnouncementSpotlight } from './DashboardCards';
import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Home,
  MessageSquare,
  Printer,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { AppShell, HeaderNotification, NavItem } from './AppShell';
import { WelcomeBanner } from './WelcomeBanner';
import { SchoolSeals } from './SchoolSeals';
import { AnnouncementsFeed, LearnerMessagesModule } from './modules/CommunityModules';
import { SchoolCalendarModule } from './modules/MonitoringAndTools';
import { TermId } from '../types/school';
import {
  calculateLearnerGrade,
  COMPONENT_LABELS,
  DEPED_DESCRIPTORS_412,
  formatDateTime,
  formatLearnerFullName,
  getDepEdDescriptor412,
  getGradeRemarks,
  getHonorsLabel,
} from '../utils/grading';

type LearnerTab = 'home' | 'grades' | 'scores' | 'calendar' | 'messages' | 'report-card';

interface LearnerPortalProps {
  learnerId: string;
  audience: 'student' | 'parent';
}

export const LearnerPortal: React.FC<LearnerPortalProps> = ({ learnerId, audience }) => {
  const {
    state,
    activeTerm,
    getTeacherName,
    getSectionName,
    getSubjectById,
    setPortalAudience,
    acknowledgeReportCard,
    getLearnerLogin,
    recordGeneratedForm,
    updateLearnerAvatar,
    notify,
  } = useSchool();

  const [tab, setTab] = useState<LearnerTab>('home');
  const [expandedAsgnId, setExpandedAsgnId] = useState<string | null>(null);
  const [chatAssignmentId, setChatAssignmentId] = useState<string | undefined>(undefined);
  const [chatChannel, setChatChannel] = useState<'private' | 'group'>('private');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const learner = state.learners.find((l) => l.id === learnerId);

  const section = learner ? state.sections.find((s) => s.id === learner.sectionId) : undefined;
  const adviserTag = section ? state.advisers.find((a) => a.sectionId === section.id) : undefined;
  const adviserName = adviserTag ? getTeacherName(adviserTag.teacherId) : 'Not Assigned';

  const sectionAssignments = useMemo(() => {
    if (!learner) return [];
    return state.assignments.filter((a) => a.sectionId === learner.sectionId && a.active);
  }, [state.assignments, learner]);

  const releasedLacking = useMemo(() => {
    if (!learner) return [];
    return state.lackingItems.filter(
      (i) => i.learnerId === learner.id && (i.status === 'released' || i.status === 'cleared')
    );
  }, [state.lackingItems, learner]);

  const termLacking = releasedLacking.filter((i) => i.termId === activeTerm);
  const openLackingCount = termLacking.filter((i) => i.status === 'released').length;

  const myFeedbacks = useMemo(() => {
    if (!learner) return [];
    return state.feedbacks.filter(
      (f) => f.learnerId === learner.id && f.termId === activeTerm && f.comment.trim().length > 0
    );
  }, [state.feedbacks, learner, activeTerm]);

  const acknowledgement = useMemo(() => {
    if (!learner) return undefined;
    return state.parentAcknowledgements.find(
      (a) => a.learnerId === learner.id && a.termId === activeTerm
    );
  }, [state.parentAcknowledgements, learner, activeTerm]);

  const reportCardRows = useMemo(() => {
    if (!learner) return [];
    return sectionAssignments.map((asgn) => {
      const sub = getSubjectById(asgn.subjectId);
      const teacherName = getTeacherName(asgn.teacherId);
      const gradesByTerm: Record<TermId, number | null> = {
        T1: null,
        T2: null,
        T3: null,
      };
      for (const term of ['T1', 'T2', 'T3'] as TermId[]) {
        const approval = state.gradeApprovals.find(
          (g) => g.assignmentId === asgn.id && g.termId === term
        );
        const hiddenByTeacher = approval && approval.visibleToLearners === false;
        const posted = !hiddenByTeacher
          ? state.postedGrades.find(
              (pg) =>
                pg.assignmentId === asgn.id &&
                pg.termId === term &&
                pg.learnerId === learner.id
            )
          : undefined;
        gradesByTerm[term] = posted ? posted.finalGrade : null;
      }
      const available = Object.values(gradesByTerm).filter((v): v is number => v !== null);
      const finalRating =
        available.length > 0
          ? Math.round(available.reduce((a, b) => a + b, 0) / available.length)
          : null;

      return {
        assignment: asgn,
        subjectCode: sub?.code ?? 'SUBJ',
        subjectTitle: sub?.title ?? 'Subject',
        teacherName,
        gradesByTerm,
        finalRating,
      };
    });
  }, [learner, sectionAssignments, state.postedGrades, state.gradeApprovals, getSubjectById, getTeacherName]);

  const activeTermAverage = useMemo(() => {
    const vals = reportCardRows
      .map((r) => r.gradesByTerm[activeTerm])
      .filter((v): v is number => v !== null);
    if (vals.length === 0) return null;
    return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
  }, [reportCardRows, activeTerm]);

  const generalAverage = useMemo(() => {
    const vals = reportCardRows
      .map((r) => r.finalRating)
      .filter((v): v is number => v !== null);
    if (vals.length === 0) return null;
    return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
  }, [reportCardRows]);

  const honors = getHonorsLabel(activeTermAverage);
  const avgDescriptor = getDepEdDescriptor412(activeTermAverage);

  const learnerAnnCount = useMemo(
    () =>
      learner
        ? (state.announcements ?? []).filter(
            (a) =>
              a.audience === 'all_learners' ||
              a.audience === 'everyone' ||
              (a.audience === 'section' && a.sectionId === learner.sectionId)
          ).length
        : 0,
    [state.announcements, learner]
  );

  const learnerMsgCount = useMemo(() => {
    const asgnIds = new Set(sectionAssignments.map((a) => a.id));
    return (state.chatMessages ?? []).filter(
      (m) => asgnIds.has(m.assignmentId) && m.senderRole !== 'learner'
    ).length;
  }, [sectionAssignments, state.chatMessages]);

  const learnerNotifications = useMemo<HeaderNotification[]>(() => {
    const list: HeaderNotification[] = [];
    if (openLackingCount > 0) {
      list.push({
        id: 'l-lack',
        title: `${openLackingCount} lacking requirement(s)`,
        detail: `Check Grades & Feedback for ${activeTerm}.`,
        tone: 'alert',
        targetTab: 'grades',
      });
    }
    if (learnerMsgCount > 0) {
      list.push({
        id: 'l-msg',
        title: `${learnerMsgCount} message(s) from teacher(s)`,
        detail: 'Open Messages to read and reply.',
        tone: 'info',
        targetTab: 'messages',
      });
    }
    if (learnerAnnCount > 0) {
      list.push({
        id: 'l-ann',
        title: `${learnerAnnCount} announcement(s)`,
        detail: 'View latest updates on your Home feed.',
        tone: 'info',
        targetTab: 'home',
      });
    }
    return list;
  }, [openLackingCount, learnerMsgCount, learnerAnnCount, activeTerm]);

  const navItems: NavItem[] = [
    {
      id: 'home',
      label: 'Home',
      icon: Home,
      badge: learnerAnnCount > 0 ? learnerAnnCount : undefined,
      badgeTone: learnerAnnCount > 0 ? 'alert' : 'default',
    },
    {
      id: 'grades',
      label: 'Grades & Feedback',
      icon: TrendingUp,
      badge: openLackingCount > 0 ? openLackingCount : undefined,
      badgeTone: openLackingCount > 0 ? 'alert' : 'default',
    },
    { id: 'scores', label: 'Scores Breakdown', icon: BookOpen, badge: sectionAssignments.length },
    { id: 'calendar', label: 'Calendar', icon: Calendar },
    {
      id: 'messages',
      label: 'Messages',
      icon: MessageSquare,
      badge: learnerMsgCount > 0 ? learnerMsgCount : undefined,
      badgeTone: learnerMsgCount > 0 ? 'alert' : 'default',
    },
    { id: 'report-card', label: 'Report Card (SF9)', icon: FileText },
  ];

  if (!learner) return null;

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Please select a valid image file (PNG, JPG, or WebP).', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) return;
      const img = new Image();
      img.onload = () => {
        const maxSize = 200;
        const size = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - size) / 2);
        const sy = Math.max(0, (img.height - size) / 2);
        const target = Math.min(maxSize, size);
        const canvas = document.createElement('canvas');
        canvas.width = target;
        canvas.height = target;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, sx, sy, size, size, 0, 0, target, target);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        updateLearnerAvatar(learner.id, dataUrl);
      };
      img.onerror = () => {
        notify('Could not load that image. Please try another file.', 'warning');
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  const learnerInitials =
    `${learner.firstName?.[0] ?? ''}${learner.lastName?.[0] ?? ''}`.toUpperCase() || 'GP';

  const audienceSwitcher = (
    <div className="flex items-center gap-2">
      <div className="hidden items-center gap-0.5 rounded-full border border-[#d9e3f0] bg-white p-0.5 sm:flex">
        <button
          type="button"
          onClick={() => setPortalAudience('student')}
          className={`rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap transition-colors ${
            audience === 'student'
              ? 'bg-[#0f2748] text-white'
              : 'text-[#5a6a86] hover:text-[#0f2748]'
          }`}
        >
          Student
        </button>
        <button
          type="button"
          onClick={() => setPortalAudience('parent')}
          className={`rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap transition-colors ${
            audience === 'parent'
              ? 'bg-[#0f2748] text-white'
              : 'text-[#5a6a86] hover:text-[#0f2748]'
          }`}
        >
          Parent
        </button>
      </div>
      {tab === 'report-card' && (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center overflow-hidden print:z-[9999]">
          <div className="-rotate-[30deg] text-center text-2xl font-extrabold uppercase text-rose-700/20 sm:text-4xl" style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
            Not a certified true copy<br />Not valid for official use<br />Do not reproduce
          </div>
        </div>
      )}
      {tab === 'report-card' && (
        <button
          type="button"
          onClick={() => {
            recordGeneratedForm({
              formType: 'SF9 Report Card',
              title: `SF9 Report Card — ${formatLearnerFullName(learner)} (${activeTerm})`,
              termId: activeTerm,
              sectionId: learner.sectionId,
            });
            window.print();
          }}
          className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
        >
          <Printer className="h-3.5 w-3.5" />
          Print SF9
        </button>
      )}
    </div>
  );

  return (
    <AppShell
      variant="learner"
      roleLabel={audience === 'parent' ? 'Parent / Guardian Portal' : 'Learner Portal'}
      userName={formatLearnerFullName(learner)}
      userSubtext={`${getSectionName(learner.sectionId)} · @${learner.portalUsername}`}
      userAvatarUrl={learner.avatarDataUrl}
      onAvatarChange={audience === 'parent' ? undefined : (url) => updateLearnerAvatar(learner.id, url)}
      navItems={navItems}
      activeNav={tab}
      onSelectNav={(id) => setTab(id as LearnerTab)}
      notifications={learnerNotifications}
      breadcrumbSection={audience === 'parent' ? 'Parent Portal' : 'Learner Portal'}
      breadcrumbPage={
        tab === 'home'
          ? 'Dashboard'
          : tab === 'grades'
          ? 'Grades & Feedback'
          : tab === 'scores'
          ? 'Scores Breakdown'
          : tab === 'calendar'
          ? 'Calendar'
          : tab === 'messages'
          ? 'Messages & Group Chats'
          : 'Official Report Card (SF9)'
      }
      headerAction={audienceSwitcher}
    >
      {/* HOME DASHBOARD TAB (matches .lp Home with royal navy greeting + lacking accent card) */}
      {tab === 'home' && (
        <div className="space-y-6">
          <AnnouncementSpotlight audience="learner" sectionIds={[learner.sectionId]} />
          <WelcomeBanner
            name={learner.firstName}
            eyebrow={
              audience === 'parent'
                ? `Parent View · ${getSectionName(learner.sectionId)}`
                : `${getSectionName(learner.sectionId)} · LRN ${learner.lrn}`
            }
            subtitle={`Adviser: ${adviserName} · S.Y. ${state.meta.schoolYear}`}
            actions={
              <button
                type="button"
                onClick={() => setTab('report-card')}
                className="gp-btn-gold inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold whitespace-nowrap"
              >
                <FileText className="h-4 w-4" />
                View SF9 Report Card
              </button>
            }
          />

          {/* Compact Profile Photo Card (syncs live across Class Record & Adviser views) */}
          <div className="gp-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {learner.avatarDataUrl ? (
                <img
                  src={learner.avatarDataUrl}
                  alt={formatLearnerFullName(learner)}
                  className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-[#e8b93a]/70 shadow-sm"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#234a82] to-[#0f2748] text-base font-extrabold text-[#fae28c] shadow-sm">
                  {learnerInitials}
                </div>
              )}
              <div className="min-w-0">
                <div className="font-display text-sm font-extrabold text-[#0f2748]">
                  Profile Photo
                </div>
                <p className="text-xs text-[#5a6a86]">
                  Updates automatically in your header, teacher Class Record, and adviser summary.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoFileChange}
                className="hidden"
                aria-label="Upload learner profile photo"
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap"
              >
                <Camera className="h-3.5 w-3.5" />
                {learner.avatarDataUrl ? 'Change Photo' : 'Upload Photo'}
              </button>
              {learner.avatarDataUrl && (
                <button
                  type="button"
                  onClick={() => updateLearnerAvatar(learner.id, null)}
                  className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
            </div>
          </div>

          {/* Compact highlight cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="gp-card p-5">
              <div className="text-[11px] font-bold tracking-wide uppercase text-[#5a6a86]">
                {activeTerm} Average
              </div>
              <div className="mt-1.5 font-mono text-3xl font-extrabold text-[#0f2748] tabular-nums">
                {activeTermAverage !== null ? activeTermAverage.toFixed(2) : '—'}
              </div>
              <div className="mt-1 text-xs font-semibold text-[#14308f]">
                {honors ?? avgDescriptor?.en ?? 'Awaiting posted grades'}
              </div>
            </div>

            <div className="gp-card p-5">
              <div className="text-[11px] font-bold tracking-wide uppercase text-[#5a6a86]">
                Subjects Enrolled
              </div>
              <div className="mt-1.5 font-mono text-3xl font-extrabold text-[#0f2748] tabular-nums">
                {sectionAssignments.length}
              </div>
              <div className="mt-1 text-xs text-[#5a6a86]">Unified single account</div>
            </div>

            <div
              className={`gp-card border-l-4 p-5 ${
                openLackingCount > 0 ? 'border-l-[#c2570c]' : 'border-l-emerald-600'
              }`}
            >
              <div className="text-[11px] font-bold tracking-wide uppercase text-[#5a6a86]">
                Lacking Activities ({activeTerm})
              </div>
              <div
                className={`mt-1.5 font-mono text-3xl font-extrabold tabular-nums ${
                  openLackingCount > 0 ? 'text-[#c2570c]' : 'text-emerald-700'
                }`}
              >
                {openLackingCount}
              </div>
              <div className="mt-1 text-xs text-[#5a6a86]">
                {openLackingCount > 0 ? 'Action needed soon' : 'All requirements cleared'}
              </div>
            </div>

            <div className="gp-card p-5">
              <div className="text-[11px] font-bold tracking-wide uppercase text-[#5a6a86]">
                Parent Confirmation
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm font-extrabold">
                {acknowledgement ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    <span className="text-emerald-800">Confirmed ({activeTerm})</span>
                  </>
                ) : (
                  <span className="text-amber-700">Pending Review</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setTab('grades')}
                className="mt-1.5 text-xs font-bold text-[#14308f] hover:underline"
              >
                {acknowledgement ? 'View confirmation →' : 'Confirm grades →'}
              </button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Lacking Activities Orange Accent Card */}
            <section className="gp-card overflow-hidden border-l-4 border-l-[#c2570c] lg:col-span-5">
              <div className="flex items-center justify-between border-b border-[#eef2f8] px-5 py-4">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-[#c2570c]" />
                  <h2 className="font-display text-base font-extrabold text-[#0f2748]">
                    Lacking Activities
                  </h2>
                </div>
                <span className="rounded-full bg-[#fff2e8] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#c2570c] tabular-nums">
                  {openLackingCount} open
                </span>
              </div>
              {termLacking.length === 0 ? (
                <div className="px-5 py-8 text-center text-sm text-[#5a6a86]">
                  <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-emerald-600" />
                  No lacking requirements released for {activeTerm}. Great job!
                </div>
              ) : (
                <ul className="divide-y divide-[#eef2f8]">
                  {termLacking.map((item) => {
                    const asgn = state.assignments.find((a) => a.id === item.assignmentId);
                    const sub = asgn ? getSubjectById(asgn.subjectId) : undefined;
                    return (
                      <li key={item.id} className="flex items-start justify-between gap-3 px-5 py-3.5">
                        <div className="min-w-0">
                          <div
                            className={`text-sm font-bold ${
                              item.status === 'cleared'
                                ? 'line-through text-slate-400'
                                : 'text-[#0f2748]'
                            }`}
                          >
                            {item.title}
                          </div>
                          <div className="mt-0.5 text-xs text-[#5a6a86]">
                            <span className="font-mono font-bold text-[#14308f]">{sub?.code}</span> ·{' '}
                            Due {item.dueDate}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                            item.status === 'cleared'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-[#fff2e8] text-[#c2570c]'
                          }`}
                        >
                          {item.status === 'cleared' ? 'Cleared' : 'Missing'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Enrolled Subjects Snapshot */}
            <section className="gp-card overflow-hidden lg:col-span-7">
              <div className="flex items-center justify-between border-b border-[#eef2f8] px-5 py-4">
                <h2 className="font-display text-base font-extrabold text-[#0f2748]">
                  My Classes &amp; {activeTerm} Standing
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('grades')}
                  className="text-xs font-bold text-[#14308f] hover:underline"
                >
                  Open full grades →
                </button>
              </div>
              <div className="divide-y divide-[#eef2f8]">
                {reportCardRows.map((row) => {
                  const grade = row.gradesByTerm[activeTerm];
                  const desc = getDepEdDescriptor412(grade);
                  return (
                    <div
                      key={row.assignment.id}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#f8fafd]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono text-xs font-extrabold text-[#14308f]">
                            {row.subjectCode}
                          </span>
                          <span className="truncate text-sm font-bold text-[#0f2748]">
                            {row.subjectTitle}
                          </span>
                        </div>
                        <div className="text-xs text-[#5a6a86]">
                          {row.teacherName} · {scheduleLabel(state.schedules, row.assignment)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setChatAssignmentId(row.assignment.id);
                            setChatChannel('private');
                            setTab('messages');
                          }}
                          className="hidden items-center gap-1 rounded-full border border-[#cfdceb] bg-white px-2.5 py-1 text-[10.5px] font-bold text-[#14308f] hover:bg-[#eef4ff] sm:inline-flex"
                        >
                          <MessageSquare className="h-3 w-3" />
                          Chat Subject Teacher
                        </button>
                        {desc && (
                          <span
                            className={`hidden rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold md:inline-block ${desc.badgeClass}`}
                          >
                            {desc.en}
                          </span>
                        )}
                        <span className="w-10 text-right font-mono text-lg font-extrabold text-[#0f2748] tabular-nums">
                          {grade ?? '—'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Announcements Feed visible to learners with live comments */}
          <AnnouncementsFeed mode="learner" learnerId={learnerId} allowCompose={false} />
        </div>
      )}

      {/* MESSAGES & SUBJECT GROUP CHATS TAB */}
      {tab === 'calendar' && <SchoolCalendarModule role="learner" learnerId={learnerId} />}
      {tab !== 'messages' && <ChatBubble mode="learner" learnerId={learnerId} />}

      {tab === 'messages' && (
        <LearnerMessagesModule
          mode="learner"
          learnerId={learnerId}
          initialAssignmentId={chatAssignmentId}
          initialChannel={chatChannel}
        />
      )}

      {/* GRADES & FEEDBACK TAB (Two-column desktop layout matching .lp Grades tab) */}
      {tab === 'grades' && (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          {/* LEFT COLUMN: Term Grades + Parent Confirmation */}
          <div className="space-y-5">
            <section className="gp-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5ecf5] bg-gradient-to-r from-[#f8fbff] to-white px-6 py-4">
                <div>
                  <h1 className="font-display text-lg font-extrabold text-[#0f2748]">
                    {activeTerm} Official Grades
                  </h1>
                  <p className="text-xs text-[#5a6a86]">
                    {getSectionName(learner.sectionId)} · Only teacher-posted grades appear here.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('report-card')}
                  className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Open SF9 Card
                </button>
              </div>

              {activeTermAverage !== null && activeTermAverage >= 90 && (
                <div className="flex items-center gap-3 border-b border-[#e5ecf5] bg-gradient-to-r from-[#fff8dc] to-[#fffef8] px-6 py-3 text-xs font-bold text-[#7a4a05]">
                  <Award className="h-4 w-4 text-[#d9a21b]" />
                  <span>
                    Top Performing! {activeTerm} average of{' '}
                    <span className="font-mono">{activeTermAverage.toFixed(2)}</span>
                    {honors ? ` — ${honors}` : ''}.
                  </span>
                </div>
              )}

              <div className="divide-y divide-[#eef2f8]">
                {reportCardRows.map((row) => {
                  const grade = row.gradesByTerm[activeTerm];
                  const desc = getDepEdDescriptor412(grade);
                  return (
                    <div
                      key={row.assignment.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 hover:bg-[#f8fbff]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="font-mono text-xs font-extrabold text-[#14308f]">
                            {row.subjectCode}
                          </span>
                          <span className="font-display text-sm font-extrabold text-[#0f2748]">
                            {row.subjectTitle}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-[#5a6a86]">
                          Teacher: {row.teacherName}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        {desc ? (
                          <div className="text-right">
                            <span
                              className={`inline-block rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold ${desc.badgeClass}`}
                            >
                              {desc.en}
                            </span>
                            <div className="mt-0.5 text-[10px] font-medium text-[#5a6a86]">
                              {desc.fil}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-slate-400">Pending</span>
                        )}
                        <div
                          className={`w-12 rounded-xl px-2 py-1.5 text-center font-mono text-lg font-extrabold tabular-nums ${
                            grade === null
                              ? 'bg-[#f4f6fa] text-slate-400'
                              : grade < 75
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-[#e8f6ec] text-[#14532d]'
                          }`}
                        >
                          {grade ?? '—'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Parent / Guardian Confirmation Card */}
            <section className="gp-card p-6">
              {acknowledgement ? (
                <div className="flex items-start gap-3 text-sm text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <strong>{activeTerm} grades confirmed</strong> by{' '}
                    {acknowledgement.guardianName} on{' '}
                    {formatDateTime(acknowledgement.acknowledgedAt)}.
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <h2 className="font-display text-sm font-extrabold text-[#0f2748]">
                      Parent / Guardian Confirmation ({activeTerm})
                    </h2>
                    <p className="mt-0.5 text-xs text-[#5a6a86]">
                      Confirm that you have reviewed {learner.firstName}&apos;s posted grades and teacher feedback for {activeTerm}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ParentConfirm
                      key={activeTerm}
                      termId={activeTerm}
                      guardianName={learner.guardianName}
                      getLogin={getLearnerLogin}
                      onDone={(n) => acknowledgeReportCard(learner.id, activeTerm, n)}
                    />
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* RIGHT COLUMN: Teacher Feedback + DepEd Grade Descriptors */}
          <div className="space-y-5">
            <section className="gp-card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-[#e5ecf5] px-5 py-4">
                <MessageSquare className="h-4 w-4 text-[#14308f]" />
                <h2 className="font-display text-base font-extrabold text-[#0f2748]">
                  Teacher Feedback ({activeTerm})
                </h2>
              </div>
              {myFeedbacks.length === 0 ? (
                <div className="px-5 py-7 text-center text-xs text-[#5a6a86]">
                  No teacher feedback posted for {activeTerm} yet.
                </div>
              ) : (
                <ul className="divide-y divide-[#eef2f8]">
                  {myFeedbacks.map((fb) => {
                    const asgn = state.assignments.find((a) => a.id === fb.assignmentId);
                    const sub = asgn ? getSubjectById(asgn.subjectId) : undefined;
                    return (
                      <li key={fb.id} className="px-5 py-4">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-xs font-extrabold text-[#14308f]">
                            {sub?.code}
                          </span>
                          <span className="text-[10.5px] text-[#5a6a86]">{fb.updatedBy}</span>
                        </div>
                        <p className="mt-1.5 text-sm leading-relaxed text-[#2c3f5e]">
                          {fb.comment}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* DepEd 4-level descriptors (from index_755ade79.html) */}
            <section className="gp-card p-5">
              <h2 className="font-display text-sm font-extrabold text-[#0f2748]">
                DepEd Grade Descriptors
              </h2>
              <p className="mt-0.5 text-[11px] text-[#5a6a86]">
                Official numerical proficiency guide for Senior High School learners.
              </p>
              <div className="mt-3.5 space-y-2.5">
                {DEPED_DESCRIPTORS_412.map((d) => (
                  <div
                    key={d.key}
                    className="rounded-xl border border-[#e5ecf5] bg-[#f8fafd] px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold ${d.badgeClass}`}
                      >
                        {d.en} · {d.fil}
                      </span>
                      <span className="font-mono text-xs font-bold text-[#0f2748] tabular-nums">
                        {d.range}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#5a6a86]">{d.note}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* SCORES BREAKDOWN TAB (color-coded WW/PT/QA blocks + score chips) */}
      {tab === 'scores' && (
        <div className="space-y-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
              {activeTerm} Subjects &amp; Score Breakdown
            </h1>
            <p className="mt-1 text-sm text-[#5a6a86]">
              One unified account showing every subject in {getSectionName(learner.sectionId)} and its assigned teacher.
            </p>
          </div>

          <div className="space-y-4">
            {sectionAssignments.map((asgn) => {
              const sub = getSubjectById(asgn.subjectId);
              const teacherName = getTeacherName(asgn.teacherId);
              const posted = state.postedGrades.find(
                (pg) =>
                  pg.assignmentId === asgn.id &&
                  pg.termId === activeTerm &&
                  pg.learnerId === learner.id
              );
              const termAssessments = state.assessments.filter(
                (a) => a.assignmentId === asgn.id && a.termId === activeTerm
              );
              const calc = calculateLearnerGrade(
                learner.id,
                termAssessments,
                state.scores,
                asgn.weights,
                state.gradingMode
              );
              const isOpen = expandedAsgnId === asgn.id || expandedAsgnId === null;

              const compStyle = {
                WW: { box: 'bg-[#f4f8ff] border-[#cfe0fa]', bar: 'bg-[#1d4f91]', text: 'text-[#1d4f91]' },
                PT: { box: 'bg-[#f2fbf4] border-[#c8ead0]', bar: 'bg-[#1b6b3a]', text: 'text-[#1b6b3a]' },
                QA: { box: 'bg-[#f8f4ff] border-[#dfd2f5]', bar: 'bg-[#5b3a9a]', text: 'text-[#5b3a9a]' },
              };

              return (
                <div key={asgn.id} className="gp-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedAsgnId(expandedAsgnId === asgn.id ? '' : asgn.id)
                    }
                    className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left hover:bg-[#f8fbff]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#14308f]">
                          {sub?.code}
                        </span>
                        <span className="font-display text-base font-extrabold text-[#0f2748]">
                          {sub?.title}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-[#5a6a86]">
                        Teacher: <strong className="text-[#334b6b]">{teacherName}</strong> ·{' '}
                        {scheduleLabel(state.schedules, asgn)}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <div className="font-mono text-2xl font-extrabold text-[#0f2748] tabular-nums">
                          {posted ? posted.finalGrade : '—'}
                        </div>
                        <div
                          className={`text-[10.5px] font-bold ${
                            posted ? 'text-emerald-700' : 'text-[#5a6a86]'
                          }`}
                        >
                          {posted ? 'Official Grade' : 'Pending'}
                        </div>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#e5ecf5] bg-[#fafcff] px-6 py-5">
                      {termAssessments.length === 0 ? (
                        <p className="text-xs text-[#5a6a86]">
                          No graded assignments have been recorded for {activeTerm} yet.
                        </p>
                      ) : (
                        <div className="grid gap-3 md:grid-cols-3">
                          {(['WW', 'PT', 'QA'] as const).map((cat) => {
                            const comp = calc.components[cat];
                            const style = compStyle[cat];
                            const items = termAssessments.filter((a) => a.category === cat);
                            const pct =
                              comp.possible > 0
                                ? Math.min(100, Math.max(0, comp.percentageScore))
                                : 0;
                            return (
                              <div
                                key={cat}
                                className={`rounded-2xl border p-4 ${style.box}`}
                              >
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className={`text-xs font-extrabold ${style.text}`}>
                                    {COMPONENT_LABELS[cat]} ({comp.weight}%)
                                  </span>
                                  <span className="font-mono text-xs font-extrabold text-[#0f2748] tabular-nums">
                                    {comp.possible > 0 ? `${comp.percentageScore.toFixed(0)}%` : '—'}
                                  </span>
                                </div>
                                <div className="my-2.5 h-2 overflow-hidden rounded-full bg-white/80">
                                  <div
                                    className={`h-full rounded-full ${style.bar}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {items.length === 0 ? (
                                    <span className="text-[11px] text-[#5a6a86]">No items</span>
                                  ) : (
                                    items.map((asmt) => {
                                      const entry = state.scores.find(
                                        (s) =>
                                          s.assessmentId === asmt.id && s.learnerId === learner.id
                                      );
                                      return (
                                        <span
                                          key={asmt.id}
                                          title={asmt.title}
                                          className="rounded-lg border border-white/90 bg-white px-2 py-1 font-mono text-[11px] font-bold text-[#0f2748] shadow-sm tabular-nums"
                                        >
                                          {entry && entry.score !== null ? entry.score : '—'}/
                                          {asmt.maxScore}
                                        </span>
                                      );
                                    })
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* OFFICIAL PRINTABLE REPORT CARD (SF9) */}
      {tab === 'report-card' && (
        <div className="space-y-5">
          <article className="print-surface gp-card p-6 sm:p-8">
            <div className="flex flex-col items-center border-b-2 border-[#0f2748] pb-5 text-center sm:flex-row sm:justify-between sm:text-left">
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <SchoolSeals order="welcome" size="md" />
                <div>
                  <div className="text-[11px] font-semibold tracking-wide text-[#5a6a86]">
                    Department of Education · {state.meta.region} · Division of{' '}
                    {state.meta.division}
                  </div>
                  <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
                    {state.meta.name}
                  </h1>
                  <div className="text-xs text-[#5a6a86]">
                    Learner&apos;s Progress Report Card (SF9 Format) · S.Y. {state.meta.schoolYear}{' '}
                    · School ID {state.meta.schoolId}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 grid gap-x-8 gap-y-2.5 border-b border-[#e5ecf5] pb-5 text-sm sm:grid-cols-2">
              <div className="flex justify-between gap-4 border-b border-dotted border-slate-300 pb-1">
                <span className="text-[#5a6a86]">Learner Name</span>
                <span className="font-bold text-[#0f2748]">{formatLearnerFullName(learner)}</span>
              </div>
              <div className="flex justify-between gap-4 border-b border-dotted border-slate-300 pb-1">
                <span className="text-[#5a6a86]">LRN</span>
                <span className="font-mono font-bold text-[#0f2748] tabular-nums">
                  {learner.lrn}
                </span>
              </div>
              <div className="flex justify-between gap-4 border-b border-dotted border-slate-300 pb-1">
                <span className="text-[#5a6a86]">Grade &amp; Section</span>
                <span className="font-bold text-[#0f2748]">
                  {getSectionName(learner.sectionId)}
                </span>
              </div>
              <div className="flex justify-between gap-4 border-b border-dotted border-slate-300 pb-1">
                <span className="text-[#5a6a86]">Section Adviser</span>
                <span className="font-bold text-[#0f2748]">{adviserName}</span>
              </div>
            </div>

            <div className="mt-6 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-[#0f2748] text-xs font-extrabold text-white">
                    <th className="border border-[#0f2748] px-4 py-2.5">Learning Area / Subject</th>
                    <th className="border border-[#0f2748] px-3 py-2.5">Subject Teacher</th>
                    <th className="w-20 border border-[#0f2748] px-2 py-2.5 text-center">Term 1</th>
                    <th className="w-20 border border-[#0f2748] px-2 py-2.5 text-center">Term 2</th>
                    <th className="w-20 border border-[#0f2748] px-2 py-2.5 text-center">Term 3</th>
                    <th className="w-20 border border-[#0f2748] px-2 py-2.5 text-center">Final</th>
                    <th className="w-32 border border-[#0f2748] px-3 py-2.5 text-center">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {reportCardRows.map((row) => (
                    <tr key={row.assignment.id}>
                      <td className="border border-[#d9e3f0] px-4 py-2.5">
                        <div className="font-bold text-[#0f2748]">{row.subjectTitle}</div>
                        <div className="font-mono text-[11px] text-[#5a6a86]">
                          {row.subjectCode}
                        </div>
                      </td>
                      <td className="border border-[#d9e3f0] px-3 py-2.5 text-xs text-[#334b6b]">
                        {row.teacherName}
                      </td>
                      {(['T1', 'T2', 'T3'] as TermId[]).map((q) => {
                        const g = row.gradesByTerm[q];
                        return (
                          <td
                            key={q}
                            className={`border border-[#d9e3f0] px-2 py-2.5 text-center font-mono text-sm tabular-nums ${
                              q === activeTerm ? 'bg-[#f4f8fe] font-bold' : ''
                            }`}
                          >
                            {g !== null ? (
                              <span
                                className={
                                  g < 75 ? 'font-bold text-rose-700' : 'text-[#0f2748]'
                                }
                              >
                                {g}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="border border-[#d9e3f0] bg-[#eaf8ee] px-2 py-2.5 text-center font-mono text-sm font-extrabold text-[#14532d] tabular-nums">
                        {row.finalRating !== null ? row.finalRating : '—'}
                      </td>
                      <td className="border border-[#d9e3f0] px-3 py-2.5 text-center text-xs font-bold">
                        <span
                          className={
                            row.finalRating !== null && row.finalRating < 75
                              ? 'text-rose-700'
                              : 'text-[#334b6b]'
                          }
                        >
                          {row.finalRating !== null ? getGradeRemarks(row.finalRating) : 'Pending'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#f4f6fa] font-bold">
                    <td
                      colSpan={5}
                      className="border border-[#d9e3f0] px-4 py-2.5 text-right text-xs tracking-wide text-[#0f2748]"
                    >
                      General Average (Posted Subjects)
                    </td>
                    <td className="border border-[#d9e3f0] px-2 py-2.5 text-center font-mono text-base font-extrabold text-[#0f2748] tabular-nums">
                      {generalAverage !== null ? generalAverage.toFixed(2) : '—'}
                    </td>
                    <td className="border border-[#d9e3f0] px-3 py-2.5 text-center text-xs font-extrabold text-[#14308f]">
                      {getHonorsLabel(generalAverage) ??
                        (generalAverage !== null ? getGradeRemarks(generalAverage) : '—')}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="mt-10 grid gap-8 pt-2 text-center text-xs sm:grid-cols-3">
              <div>
                <div className="border-b border-[#0f2748] pb-1 font-bold text-[#0f2748]">
                  {adviserName}
                </div>
                <div className="mt-1 text-[#5a6a86]">Class Adviser</div>
              </div>
              <div>
                <div className="border-b border-[#0f2748] pb-1 font-bold text-[#0f2748]">
                  {state.meta.principalName}
                </div>
                <div className="mt-1 text-[#5a6a86]">School Principal</div>
              </div>
              <div>
                <div className="border-b border-[#0f2748] pb-1 font-bold text-[#0f2748]">
                  {acknowledgement ? acknowledgement.guardianName : learner.guardianName}
                </div>
                <div className="mt-1 text-[#5a6a86]">
                  Parent / Guardian
                  {acknowledgement
                    ? ` · Signed ${formatDateTime(acknowledgement.acknowledgedAt)}`
                    : ''}
                </div>
              </div>
            </div>
          </article>
        </div>
      )}
    </AppShell>
  );
};
