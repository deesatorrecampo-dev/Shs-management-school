import { SubjectOptions } from '../Extras';
import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  CalendarDays,
  Camera,
  ChevronDown,
  Lock,
  MessageSquare,
  Pin,
  Plus,
  Printer,
  Send,
  Trash2,
  Unlock,
  UserPlus,
  Users,
} from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import {
  Announcement,
  AnnouncementAudience,
  Learner,
  LearnerStatusValue,
  TermId,
} from '../../types/school';
import { formatDateTime, formatLearnerFullName } from '../../utils/grading';

function formatShortAnnDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function AvatarCircle({
  src,
  name,
  size = 'sm',
}: {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md';
}) {
  const dim =
    size === 'xs'
      ? 'h-6 w-6 text-[9px]'
      : size === 'md'
      ? 'h-10 w-10 text-xs'
      : 'h-8 w-8 text-[10px]';
  const initials =
    name
      .replace(/,/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase() || '?';

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`${dim} shrink-0 rounded-full object-cover ring-1 ring-[#d5deee]`}
      />
    );
  }
  return (
    <div
      className={`${dim} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#234a82] to-[#0f2748] font-extrabold text-[#fae28c]`}
    >
      {initials}
    </div>
  );
}

function resizeImageFileToDataUrl(file: File, onDone: (dataUrl: string) => void, onError: () => void) {
  const reader = new FileReader();
  reader.onload = () => {
    const src = typeof reader.result === 'string' ? reader.result : '';
    if (!src) {
      onError();
      return;
    }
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
      if (!ctx) {
        onError();
        return;
      }
      ctx.drawImage(img, sx, sy, size, size, 0, 0, target, target);
      onDone(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = onError;
    img.src = src;
  };
  reader.onerror = onError;
  reader.readAsDataURL(file);
}

/* ============================================================================
   1. ANNOUNCEMENTS FEED (Matches Dashboard Screenshot 2)
============================================================================ */
interface AnnouncementsFeedProps {
  mode: 'admin' | 'teacher' | 'learner';
  teacherId?: string;
  learnerId?: string;
  allowCompose?: boolean;
}

export const AnnouncementsFeed: React.FC<AnnouncementsFeedProps> = ({
  mode,
  teacherId,
  learnerId,
  allowCompose = true,
}) => {
  const {
    state,
    getSectionName,
    createAnnouncement,
    togglePinAnnouncement,
    toggleAnnouncementComments,
    deleteAnnouncement,
    addAnnouncementComment,
  } = useSchool();

  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<AnnouncementAudience>(
    mode === 'admin' ? 'all_learners' : 'section'
  );
  const [sectionId, setSectionId] = useState<string>('');
  const [pinned, setPinned] = useState(false);
  const [untilDate, setUntilDate] = useState('');
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const teacherSectionIds = useMemo(() => {
    if (mode === 'admin') return state.sections.map((s) => s.id);
    if (!teacherId) return [];
    const fromAsgn = state.assignments
      .filter((a) => a.teacherId === teacherId && a.active)
      .map((a) => a.sectionId);
    const fromAdv = state.advisers
      .filter((a) => a.teacherId === teacherId)
      .map((a) => a.sectionId);
    return Array.from(new Set([...fromAdv, ...fromAsgn]));
  }, [mode, teacherId, state.sections, state.assignments, state.advisers]);

  const effectiveSectionId = sectionId || teacherSectionIds[0] || state.sections[0]?.id || '';

  const learner = learnerId ? state.learners.find((l) => l.id === learnerId) : undefined;
  const teacher = teacherId ? state.teachers.find((t) => t.id === teacherId) : undefined;

  const visibleAnnouncements = useMemo(() => {
    const all = state.announcements ?? [];
    const filtered = all.filter((ann) => {
      if (mode === 'admin') return true;
      if (mode === 'teacher') {
        if (ann.audience === 'everyone' || ann.audience === 'all_teachers' || ann.audience === 'all_learners') {
          return true;
        }
        if (ann.audience === 'section') {
          return ann.authorId === teacherId || (ann.sectionId ? teacherSectionIds.includes(ann.sectionId) : false);
        }
        return false;
      }
      // Learner visibility
      if (ann.audience === 'everyone' || ann.audience === 'all_learners') return true;
      if (ann.audience === 'section' && learner && ann.sectionId === learner.sectionId) return true;
      return false;
    });
    return [...filtered].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [state.announcements, mode, teacherId, teacherSectionIds, learner]);

  const getAudienceLabel = (ann: Announcement) => {
    if (ann.audience === 'all_learners') return 'All learners';
    if (ann.audience === 'all_teachers') return 'All teachers';
    if (ann.audience === 'everyone') return 'Everyone';
    return ann.sectionId ? getSectionName(ann.sectionId) : 'Section';
  };

  const getAvatarForActor = (authorId: string, authorRole: string) => {
    if (authorRole === 'learner') {
      return state.learners.find((l) => l.id === authorId)?.avatarDataUrl;
    }
    if (authorRole === 'teacher' || authorRole === 'adviser') {
      return state.teachers.find((t) => t.id === authorId)?.avatarDataUrl;
    }
    return undefined;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    createAnnouncement({
      title,
      body,
      audience,
      sectionId: audience === 'section' ? effectiveSectionId : undefined,
      pinned,
      untilDate: untilDate || undefined,
    });
    setTitle('');
    setBody('');
    setPinned(false);
    setUntilDate('');
    setComposerOpen(false);
  };

  const canManage = (ann: Announcement) => {
    if (mode === 'admin') return true;
    if (mode === 'teacher' && teacherId && ann.authorId === teacherId) return true;
    return false;
  };

  const canCompose = allowCompose && (mode === 'admin' || mode === 'teacher');

  return (
    <section className="space-y-3.5">
      {canCompose && (
        <div className="gp-card overflow-hidden">
          {!composerOpen ? (
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#eef4ff] text-[#14308f]">
                  <Pin className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-sm font-extrabold text-[#0f2748]">
                    Announcements
                  </h2>
                  <p className="text-[11px] text-[#5a6a86]">
                    {mode === 'admin'
                      ? 'Post notices to all learners, specific sections, or all teachers.'
                      : 'Announce to learners in your sections or message fellow teachers.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                New Announcement
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-extrabold text-[#0f2748]">
                  Post Announcement
                </h2>
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="text-xs font-bold text-[#5a6a86] hover:text-[#0f2748]"
                >
                  Cancel
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Announcement title (e.g. Quiz Reminder)"
                  className="rounded-xl border border-[#cfdceb] bg-[#f9fbff] px-3.5 py-2 text-sm font-semibold text-[#0f2748] focus:border-[#14308f] focus:bg-white focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={audience}
                    onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
                    className="flex-1 rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
                  >
                    <option value="section">Specific Section (Learners)</option>
                    {(mode === 'admin' || teacher?.isShsCoordinator || state.advisers.some((a) => a.teacherId === teacherId)) && (
                      <option value="all_learners">All learners</option>
                    )}
                    <option value="all_teachers">All teachers (Faculty)</option>
                    {mode === 'admin' && <option value="everyone">Everyone</option>}
                  </select>
                  {audience === 'section' && (
                    <select
                      value={effectiveSectionId}
                      onChange={(e) => setSectionId(e.target.value)}
                      className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
                    >
                      {teacherSectionIds.map((sid) => (
                        <option key={sid} value={sid}>
                          {getSectionName(sid)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
              <textarea
                rows={3}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write your announcement message..."
                className="w-full rounded-xl border border-[#cfdceb] bg-[#f9fbff] px-3.5 py-2.5 text-sm text-[#0f2748] focus:border-[#14308f] focus:bg-white focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#4d6282]">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={pinned}
                      onChange={(e) => setPinned(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#14308f]"
                    />
                    Pin to top
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <span>Until</span>
                    <input
                      type="date"
                      value={untilDate}
                      onChange={(e) => setUntilDate(e.target.value)}
                      className="rounded-lg border border-[#cfdceb] bg-white px-2 py-1 text-[11px]"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold"
                >
                  <Send className="h-3.5 w-3.5" />
                  Post Announcement
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {visibleAnnouncements.length === 0 ? (
        <div className="gp-card px-6 py-8 text-center text-xs text-[#5a6a86]">
          No announcements posted yet.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleAnnouncements.map((ann) => {
            const manageable = canManage(ann);
            const commentsOpen = Boolean(openComments[ann.id]);
            const draft = commentDrafts[ann.id] ?? '';
            return (
              <article
                key={ann.id}
                className="gp-card px-5 py-4 sm:px-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <h3 className="font-display text-[15px] font-extrabold text-[#0f2748]">
                      {ann.title}
                    </h3>
                    {ann.pinned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#fef3c7] px-2.5 py-0.5 text-[11px] font-extrabold text-[#92400e]">
                        <Pin className="h-3 w-3" />
                        Pinned
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        ann.audience === 'all_teachers'
                          ? 'bg-purple-50 text-purple-800'
                          : 'bg-[#e8f0fe] text-[#1d4ed8]'
                      }`}
                    >
                      {getAudienceLabel(ann)}
                    </span>
                  </div>
                  <div className="text-[11.5px] font-medium text-[#64748b] whitespace-nowrap">
                    {formatShortAnnDate(ann.createdAt)}
                    {ann.untilDate ? ` · until ${formatShortAnnDate(ann.untilDate)}` : ''}
                  </div>
                </div>

                <p className="mt-2 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#22324c]">
                  {ann.body}
                </p>

                {mode !== 'learner' && (
                  <div className="mt-1.5 text-[11px] font-semibold text-[#64748b]">
                    Posted by {ann.authorName}
                  </div>
                )}

                {manageable && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => togglePinAnnouncement(ann.id)}
                      className="gp-btn-line inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-[11.5px] font-bold"
                    >
                      <Pin className="h-3 w-3" />
                      {ann.pinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleAnnouncementComments(ann.id)}
                      className="gp-btn-line inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-[11.5px] font-bold"
                    >
                      {ann.commentsEnabled ? (
                        <>
                          <Lock className="h-3 w-3" />
                          Turn comments off
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3 w-3" />
                          Turn comments on
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAnnouncement(ann.id)}
                      className="gp-btn-line inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-[11.5px] font-bold text-[#0f2748] hover:text-rose-700"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </div>
                )}

                <div className="mt-3 border-t border-dashed border-[#dde5f0] pt-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenComments((prev) => ({ ...prev, [ann.id]: !prev[ann.id] }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#eef4fd] px-3 py-1 text-[11.5px] font-bold text-[#1d4f91] hover:bg-[#dce8fb]"
                  >
                    <MessageSquare className="h-3 w-3" />
                    {ann.comments.length > 0
                      ? `${ann.comments.length} ${ann.comments.length === 1 ? 'comment' : 'comments'}`
                      : 'Comment'}
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${commentsOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {commentsOpen && (
                    <div className="mt-3 space-y-2.5">
                      {ann.comments.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-start gap-2.5 rounded-xl bg-[#f6f9fe] px-3 py-2 text-xs"
                        >
                          <AvatarCircle
                            src={getAvatarForActor(c.authorId, c.authorRole)}
                            name={c.authorName}
                            size="xs"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-extrabold text-[#0f2748]">{c.authorName}</span>
                              <span className="text-[10.5px] text-[#64748b]">
                                {formatDateTime(c.createdAt)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[#334b6b]">{c.text}</p>
                          </div>
                        </div>
                      ))}

                      {ann.commentsEnabled ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!draft.trim()) return;
                            addAnnouncementComment(ann.id, draft);
                            setCommentDrafts((prev) => ({ ...prev, [ann.id]: '' }));
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="text"
                            value={draft}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({ ...prev, [ann.id]: e.target.value }))
                            }
                            placeholder="Write a comment..."
                            className="flex-1 rounded-full border border-[#cfdceb] bg-white px-3.5 py-1.5 text-xs text-[#0f2748] focus:border-[#14308f] focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="gp-btn-navy inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold"
                          >
                            Send
                          </button>
                        </form>
                      ) : (
                        <p className="text-[11px] italic text-[#64748b]">
                          Comments are turned off for this announcement.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

/* ============================================================================
   2. LEARNER MESSAGES (Private + Group Chat per Subject — matches Screenshot 3)
============================================================================ */
interface LearnerMessagesModuleProps {
  mode: 'admin' | 'teacher' | 'learner';
  teacherId?: string;
  learnerId?: string;
  initialAssignmentId?: string;
  initialChannel?: 'private' | 'group';
}

export const LearnerMessagesModule: React.FC<LearnerMessagesModuleProps> = ({
  mode,
  teacherId,
  learnerId,
  initialAssignmentId,
  initialChannel = 'group',
}) => {
  const {
    state,
    getSectionName,
    getSubjectById,
    getTeacherName,
    sendChatMessage,
    updateTeacherAvatar,
    updateLearnerAvatar,
    notify,
  } = useSchool();

  const [channel, setChannel] = useState<'private' | 'group'>(initialChannel);
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string>(() =>
    initialAssignmentId && initialChannel === 'group' ? initialAssignmentId : ''
  );
  const [draft, setDraft] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const currentTeacher = teacherId ? state.teachers.find((t) => t.id === teacherId) : undefined;
  const currentLearner = learnerId ? state.learners.find((l) => l.id === learnerId) : undefined;

  const relevantAssignments = useMemo(() => {
    const active = state.assignments.filter((a) => a.active);
    if (mode === 'admin') return active;
    if (mode === 'teacher') return active.filter((a) => a.teacherId === teacherId);
    if (mode === 'learner' && currentLearner) {
      return active.filter((a) => a.sectionId === currentLearner.sectionId);
    }
    return [];
  }, [state.assignments, mode, teacherId, currentLearner]);

  // Build left-sidebar conversation list
  const groupConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return relevantAssignments
      .map((asgn) => {
        const sub = getSubjectById(asgn.subjectId);
        const sec = getSectionName(asgn.sectionId);
        const count = (state.chatMessages ?? []).filter(
          (m) => m.channelType === 'group' && m.assignmentId === asgn.id
        ).length;
        return {
          key: asgn.id,
          assignmentId: asgn.id,
          title: sub?.title ?? 'Subject',
          subtitle: sec,
          count,
        };
      })
      .filter((c) => !q || `${c.title} ${c.subtitle}`.toLowerCase().includes(q));
  }, [relevantAssignments, getSubjectById, getSectionName, search, state.chatMessages]);

  const privateConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (mode === 'learner' && currentLearner) {
      return relevantAssignments
        .map((asgn) => {
          const teacher = state.teachers.find((t) => t.id === asgn.teacherId);
          const sub = getSubjectById(asgn.subjectId);
          const count = (state.chatMessages ?? []).filter(
            (m) =>
              m.channelType === 'private' &&
              m.assignmentId === asgn.id &&
              m.learnerId === currentLearner.id
          ).length;
          return {
            key: `${asgn.id}::${currentLearner.id}`,
            assignmentId: asgn.id,
            learnerId: currentLearner.id,
            teacherId: asgn.teacherId,
            title: teacher?.name ?? getTeacherName(asgn.teacherId),
            subtitle: sub?.title ?? 'Subject',
            avatarUrl: teacher?.avatarDataUrl,
            count,
          };
        })
        .filter((c) => !q || `${c.title} ${c.subtitle}`.toLowerCase().includes(q));
    }

    // Teacher / Admin private conversations with learners across relevant assignments
    const list: Array<{
      key: string;
      assignmentId: string;
      learnerId: string;
      teacherId: string;
      title: string;
      subtitle: string;
      avatarUrl?: string;
      count: number;
    }> = [];
    for (const asgn of relevantAssignments) {
      const sub = getSubjectById(asgn.subjectId);
      const learners = state.learners
        .filter((l) => l.sectionId === asgn.sectionId)
        .sort((a, b) => a.lastName.localeCompare(b.lastName));
      for (const l of learners) {
        const name = formatLearnerFullName(l);
        if (q && !`${name} ${sub?.title ?? ''}`.toLowerCase().includes(q)) continue;
        const count = (state.chatMessages ?? []).filter(
          (m) =>
            m.channelType === 'private' &&
            m.assignmentId === asgn.id &&
            m.learnerId === l.id
        ).length;
        list.push({
          key: `${asgn.id}::${l.id}`,
          assignmentId: asgn.id,
          learnerId: l.id,
          teacherId: asgn.teacherId,
          title: name,
          subtitle: `${sub?.code ?? 'SUBJ'} · ${getSectionName(asgn.sectionId)}`,
          avatarUrl: l.avatarDataUrl,
          count,
        });
      }
    }
    return list;
  }, [
    mode,
    currentLearner,
    relevantAssignments,
    state.teachers,
    state.learners,
    state.chatMessages,
    getSubjectById,
    getTeacherName,
    getSectionName,
    search,
  ]);

  const activeGroup = groupConversations.find((c) => c.key === selectedKey);
  const activePrivate = privateConversations.find((c) => c.key === selectedKey);

  const threadMessages = useMemo(() => {
    const all = state.chatMessages ?? [];
    if (channel === 'group' && activeGroup) {
      return all.filter(
        (m) => m.channelType === 'group' && m.assignmentId === activeGroup.assignmentId
      );
    }
    if (channel === 'private' && activePrivate) {
      return all.filter(
        (m) =>
          m.channelType === 'private' &&
          m.assignmentId === activePrivate.assignmentId &&
          m.learnerId === activePrivate.learnerId
      );
    }
    return [];
  }, [state.chatMessages, channel, activeGroup, activePrivate]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Please select an image file.', 'warning');
      return;
    }
    resizeImageFileToDataUrl(
      file,
      (dataUrl) => {
        if (mode === 'learner' && currentLearner) {
          updateLearnerAvatar(currentLearner.id, dataUrl);
        } else if (currentTeacher) {
          updateTeacherAvatar(currentTeacher.id, dataUrl);
        } else {
          notify('Chat photo updated.', 'success');
        }
      },
      () => notify('Could not load that image.', 'warning')
    );
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    if (channel === 'group' && activeGroup) {
      sendChatMessage({
        channelType: 'group',
        assignmentId: activeGroup.assignmentId,
        text: draft,
      });
    } else if (channel === 'private' && activePrivate) {
      sendChatMessage({
        channelType: 'private',
        assignmentId: activePrivate.assignmentId,
        teacherId: activePrivate.teacherId,
        learnerId: activePrivate.learnerId,
        text: draft,
      });
    }
    setDraft('');
  };

  const myActorId = mode === 'learner' ? learnerId : mode === 'teacher' ? teacherId : 'admin';

  const getSenderAvatar = (senderId: string, senderRole: string) => {
    if (senderRole === 'learner') return state.learners.find((l) => l.id === senderId)?.avatarDataUrl;
    if (senderRole === 'teacher' || senderRole === 'adviser') {
      return state.teachers.find((t) => t.id === senderId)?.avatarDataUrl;
    }
    return undefined;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#0f2748]">
            {mode === 'learner' ? 'Messages & Subject Group Chats' : 'Learner Messages'}
          </h1>
          <p className="mt-0.5 text-sm text-[#5a6a86]">
            {mode === 'learner'
              ? 'Message your subject teachers privately or join your subject group chat.'
              : 'Chat with your learners, per subject. They write from the “Chat Subject Teacher” button in their account.'}
          </p>
        </div>
        <div className="shrink-0">
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="gp-btn-line inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap"
          >
            <Camera className="h-3.5 w-3.5" />
            My chat photo
          </button>
        </div>
      </div>

      {/* Rounded pill search bar */}
      <div className="gp-card p-1.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            mode === 'learner'
              ? 'Search teacher or subject...'
              : 'Search learner to message...'
          }
          className="w-full rounded-full border border-[#d4deec] bg-white px-4 py-2 text-sm text-[#0f2748] focus:border-[#14308f] focus:outline-none"
        />
      </div>

      {/* Private | Group chat switch buttons */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            setChannel('private');
            setSelectedKey('');
          }}
          className={`min-w-[140px] rounded-2xl px-6 py-2.5 text-sm font-extrabold transition-all ${
            channel === 'private'
              ? 'bg-[#0f2748] text-white shadow-[0_6px_16px_rgba(15,39,72,0.22)]'
              : 'border border-[#d5deee] bg-white text-[#0f2748] hover:bg-[#f4f7fc]'
          }`}
        >
          Private
        </button>
        <button
          type="button"
          onClick={() => {
            setChannel('group');
            setSelectedKey('');
          }}
          className={`min-w-[140px] rounded-2xl px-6 py-2.5 text-sm font-extrabold transition-all ${
            channel === 'group'
              ? 'bg-[#0f2748] text-white shadow-[0_6px_16px_rgba(15,39,72,0.22)]'
              : 'border border-[#d5deee] bg-white text-[#0f2748] hover:bg-[#f4f7fc]'
          }`}
        >
          Group chat
        </button>
      </div>

      {/* Split Conversation List + Chat Thread */}
      <section className="gp-card grid min-h-[440px] overflow-hidden md:grid-cols-[290px_1fr]">
        <div className="max-h-[540px] divide-y divide-[#eef2f8] overflow-y-auto border-b border-[#e5ecf5] md:border-r md:border-b-0">
          {channel === 'group' ? (
            groupConversations.length === 0 ? (
              <div className="p-5 text-xs text-[#5a6a86]">No subject group chats found.</div>
            ) : (
              groupConversations.map((c) => {
                const active = activeGroup?.key === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setSelectedKey(c.key)}
                    className={`flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left transition-colors ${
                      active ? 'bg-[#eef4ff]' : 'hover:bg-[#f7faff]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[13.5px] font-extrabold text-[#0f2748]">
                        {c.title}
                      </div>
                      <div className="truncate text-xs text-[#5a6a86]">{c.subtitle}</div>
                    </div>
                    {c.count > 0 && (
                      <span className="shrink-0 rounded-full bg-[#0f2748] px-2 py-0.5 font-mono text-[10px] font-bold text-[#fae28c]">
                        {c.count}
                      </span>
                    )}
                  </button>
                );
              })
            )
          ) : privateConversations.length === 0 ? (
            <div className="p-5 text-xs text-[#5a6a86]">No matching conversations.</div>
          ) : (
            privateConversations.map((c) => {
              const active = activePrivate?.key === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setSelectedKey(c.key)}
                  className={`flex w-full items-center justify-between gap-2.5 px-4 py-3 text-left transition-colors ${
                    active ? 'bg-[#eef4ff]' : 'hover:bg-[#f7faff]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarCircle src={c.avatarUrl} name={c.title} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-[#0f2748]">
                        {c.title}
                      </div>
                      <div className="truncate text-[11px] text-[#5a6a86]">{c.subtitle}</div>
                    </div>
                  </div>
                  {c.count > 0 && (
                    <span className="shrink-0 rounded-full bg-[#0f2748] px-2 py-0.5 font-mono text-[10px] font-bold text-[#fae28c]">
                      {c.count}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Thread panel */}
        <div className="flex flex-col bg-[#fbfcfe]">
          {!activeGroup && !activePrivate ? (
            <div className="p-6 text-sm text-[#5a6a86]">Select a conversation</div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 border-b border-[#e5ecf5] bg-white px-5 py-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {channel === 'private' && activePrivate ? (
                    <AvatarCircle src={activePrivate.avatarUrl} name={activePrivate.title} size="sm" />
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#eef4ff] text-[#14308f]">
                      <Users className="h-4 w-4" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-extrabold text-[#0f2748]">
                      {channel === 'group' ? activeGroup?.title : activePrivate?.title}
                    </div>
                    <div className="truncate text-[11px] text-[#5a6a86]">
                      {channel === 'group'
                        ? `Group chat · ${activeGroup?.subtitle}`
                        : `Private · ${activePrivate?.subtitle}`}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-5 max-h-[380px]">
                {threadMessages.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#64748b]">
                    No messages yet. Start the conversation below!
                  </div>
                ) : (
                  threadMessages.map((m) => {
                    const isMine = m.senderId === myActorId;
                    return (
                      <div
                        key={m.id}
                        className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        {!isMine && (
                          <AvatarCircle
                            src={getSenderAvatar(m.senderId, m.senderRole)}
                            name={m.senderName}
                            size="xs"
                          />
                        )}
                        <div
                          className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-xs shadow-sm ${
                            isMine
                              ? 'bg-[#0f2748] text-white'
                              : 'border border-[#e3eaf4] bg-white text-[#0f2748]'
                          }`}
                        >
                          {!isMine && (
                            <div className="mb-0.5 text-[10px] font-extrabold text-[#14308f]">
                              {m.senderName}
                            </div>
                          )}
                          <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>
                          <div
                            className={`mt-1 text-[9.5px] ${
                              isMine ? 'text-blue-200/80' : 'text-[#7888a0]'
                            }`}
                          >
                            {formatDateTime(m.timestamp)}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-[#e5ecf5] bg-white px-4 py-3"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 rounded-full border border-[#cfdceb] bg-[#f8fafd] px-4 py-2 text-sm text-[#0f2748] focus:border-[#14308f] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </form>
            </>
          )}
        </div>
      </section>
    </div>
  );
};

/* ============================================================================
   3. LEARNER STATUS (Dropped out / Transferred out synced to Class Record & Attendance)
============================================================================ */
interface LearnerStatusModuleProps {
  scopeSectionIds?: string[];
}

const DROP_REASONS = [
  'Financial constraint',
  'Illness / Health',
  'Work / Employment',
  'Family relocation',
  'Attendance / Lack of interest',
  'Others',
];

const TRANSFER_REASONS = [
  'Family relocation',
  'Program / Track change',
  'Distance to school',
  'Financial constraint',
  'Others',
];

export const LearnerStatusModule: React.FC<LearnerStatusModuleProps> = ({ scopeSectionIds }) => {
  const { state, activeTerm, setLearnerStatus } = useSchool();

  const sections = useMemo(() => {
    if (!scopeSectionIds) return state.sections;
    return state.sections.filter((s) => scopeSectionIds.includes(s.id));
  }, [state.sections, scopeSectionIds]);

  const [selectedSectionId, setSelectedSectionId] = useState<string>(sections[0]?.id ?? '');
  const months = useMemo(() => {
    const d = new Date(`${(state.meta.schoolYearStart ?? '2026-06-08').slice(0, 7)}-15`);
    const end = (state.meta.schoolYearEnd ?? '2027-04-08').slice(0, 7);
    const out: string[] = [];
    while (d.toISOString().slice(0, 7) <= end && out.length < 14) {
      out.push(d.toISOString().slice(0, 7));
      d.setMonth(d.getMonth() + 1);
    }
    return out;
  }, [state.meta.schoolYearStart, state.meta.schoolYearEnd]);
  const thisMonth = new Date().toLocaleDateString('en-CA').slice(0, 7);
  const [month, setMonth] = useState(months.includes(thisMonth) ? thisMonth : months[0]);
  const monthLabel = (m: string) => new Date(`${m}-15`).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
  const selectedTerm: TermId = [...state.terms].reverse().find((t) => t.startDate.slice(0, 7) <= month)?.id ?? activeTerm;
  const startMonth = (r: { effectiveMonth?: string; updatedAt: string }) => r.effectiveMonth ?? r.updatedAt.slice(0, 7);
  const [customReasonDrafts, setCustomReasonDrafts] = useState<Record<string, string>>({});

  const [query, setQuery] = useState('');
  const effectiveSectionId = sections.some((s) => s.id === selectedSectionId)
    ? selectedSectionId
    : sections[0]?.id ?? '';

  const learners = useMemo(
    () =>
      state.learners
        .filter((l) => l.sectionId === effectiveSectionId)
        .sort((a, b) => a.lastName.localeCompare(b.lastName)),
    [state.learners, effectiveSectionId]
  );

  const getStatusForControl = (learner: Learner): LearnerStatusValue => {
    const rec = state.learnerStatuses?.[learner.id];
    if (!rec) return 'active';
    return startMonth(rec) <= month ? rec.status : 'active';
  };

  return (
    <section className="gp-card space-y-4 p-5 sm:p-6">
      <p className="text-sm text-[#42526b]">
        A learner marked <strong>Dropped out</strong> or <strong>Transferred out</strong> is hidden in the Class Record from the term of the chosen month onward. Earlier terms and saved scores stay. Choosing <strong>Active</strong> shows the learner again. Attendance and Monthly Enrollment automatically sync the status and reason from that term onward.
      </p>

      <div className="flex flex-wrap items-center gap-2 border-b border-[#e5ecf5] pb-4">
        <select
          aria-label="Select section"
          value={effectiveSectionId}
          onChange={(e) => setSelectedSectionId(e.target.value)}
          className="rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm font-bold text-[#0f2748]"
        >
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select aria-label="Select month" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-lg border border-[#a9b8cf] bg-white px-3 py-1.5 text-sm font-bold text-[#0f2748]">
          {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
        </select>
        <span className="text-sm font-bold text-[#334b6b]">
          {(['active', 'dropped', 'transferred'] as const).map((v) => `${v === 'active' ? 'Active' : v === 'dropped' ? 'Dropped out' : 'Transferred out'}: ${learners.filter((l) => getStatusForControl(l) === v).length}`).join(', ')}
        </span>
      </div>

      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search learner by name" aria-label="Search learner by name" className="w-full rounded-xl border border-[#a9b8cf] bg-white px-4 py-3 text-base text-[#0f2748]" />

      <div className="divide-y divide-[#e9eef6]">
        {learners.filter((l) => query.toLowerCase().split(/[\s,]+/).every((w) => `${l.firstName} ${l.lastName}`.toLowerCase().includes(w))).map((learner) => {
          const rec = state.learnerStatuses?.[learner.id];
          const val = getStatusForControl(learner);
          const reasonsList = val === 'dropped' ? DROP_REASONS : TRANSFER_REASONS;
          const selectedReason =
            val !== 'active' && rec?.status === val
              ? rec.reason ?? reasonsList[0]
              : reasonsList[0];
          const otherDraft =
            customReasonDrafts[learner.id] ?? rec?.reasonDetail ?? '';
          return (
            <div
              key={learner.id}
              className="flex flex-wrap items-center justify-between gap-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <AvatarCircle src={learner.avatarDataUrl} name={formatLearnerFullName(learner)} size="sm" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-[#0f2748]">
                    <span className="uppercase">{learner.lastName}</span>, {learner.firstName}
                    {learner.middleInitial ? ` ${learner.middleInitial}.` : ''}
                  </div>
                  {rec && rec.status !== 'active' && (
                    <div
                      className={`text-[11px] font-bold ${
                        rec.status === 'dropped' ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    >
                      {rec.status === 'dropped' ? 'Dropped out' : 'Transferred out'} effective{' '}
                      {monthLabel(startMonth(rec))} onward
                      {rec.reason && (
                        <>
                          {' '}· Reason:{' '}
                          {rec.reason === 'Others' && rec.reasonDetail
                            ? `Others (${rec.reasonDetail})`
                            : rec.reason}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={val}
                  aria-label={`Status for ${formatLearnerFullName(learner)}`}
                  onChange={(e) => {
                    const nextVal = e.target.value as LearnerStatusValue;
                    if (nextVal === 'active') {
                      if (rec && startMonth(rec) < month && !window.confirm('This also clears the status in earlier months. Continue?')) return;
                      setLearnerStatus(learner.id, 'active', selectedTerm);
                    } else {
                      const defaultReason =
                        nextVal === 'dropped' ? DROP_REASONS[0] : TRANSFER_REASONS[0];
                      const nextReason =
                        rec?.status === nextVal && rec.reason ? rec.reason : defaultReason;
                      setLearnerStatus(
                        learner.id,
                        nextVal,
                        selectedTerm,
                        nextReason,
                        nextReason === 'Others' ? otherDraft : undefined,
                        month
                      );
                    }
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-extrabold ${
                    val === 'dropped'
                      ? 'border-rose-300 bg-rose-50 text-rose-800'
                      : val === 'transferred'
                      ? 'border-amber-300 bg-amber-50 text-amber-800'
                      : 'border-[#a9b8cf] bg-white text-[#0f2748]'
                  }`}
                >
                  <option value="active">Active</option>
                  <option value="dropped">Dropped out</option>
                  <option value="transferred">Transferred out</option>
                </select>
                {(val === 'dropped' || val === 'transferred') && (
                  <select
                    value={selectedReason}
                    aria-label={`Reason for ${formatLearnerFullName(learner)}`}
                    onChange={(e) => {
                      const nextReason = e.target.value;
                      setLearnerStatus(
                        learner.id,
                        val,
                        selectedTerm,
                        nextReason,
                        nextReason === 'Others' ? otherDraft : undefined,
                        month
                      );
                    }}
                    className="rounded-lg border border-[#cfdceb] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0f2748]"
                  >
                    {reasonsList.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                )}
                {(val === 'dropped' || val === 'transferred') && selectedReason === 'Others' && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={otherDraft}
                      onChange={(e) =>
                        setCustomReasonDrafts((prev) => ({
                          ...prev,
                          [learner.id]: e.target.value,
                        }))
                      }
                      placeholder="Specify reason..."
                      className="w-40 rounded-lg border border-[#cfdceb] bg-white px-2.5 py-1.5 text-xs text-[#0f2748]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setLearnerStatus(learner.id, val, selectedTerm, 'Others', otherDraft.trim(), month)
                      }
                      className="rounded-lg bg-[#0f2748] px-2.5 py-1.5 text-[11px] font-extrabold text-[#fae28c] hover:bg-[#193b6b]"
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

/* ============================================================================
   4. ADVISER CLASS SETUP (Scoped strictly to Adviser's own advisory section!)
============================================================================ */
interface AdviserClassSetupModuleProps {
  teacherId: string;
}

export const AdviserClassSetupModule: React.FC<AdviserClassSetupModuleProps> = ({ teacherId }) => {
  const {
    state,
    getSubjectById,
    getTeacherName,
    addSubject,
    addAssignment,
    deleteAssignment,
    addLearner,
    notify,
  } = useSchool();

  const adviserTag = state.advisers.find((a) => a.teacherId === teacherId);
  const section = adviserTag ? state.sections.find((s) => s.id === adviserTag.sectionId) : undefined;

  const [newSubjCode, setNewSubjCode] = useState('');
  const [newSubjTitle, setNewSubjTitle] = useState('');
  const [newSubjCat, setNewSubjCat] = useState<'Core' | 'Applied' | 'Specialized'>('Core');

  const [tagSubjectId, setTagSubjectId] = useState(state.subjects[0]?.id ?? '');
  const [tagTeacherId, setTagTeacherId] = useState(state.teachers[0]?.id ?? '');
  const [tagSchedule, setTagSchedule] = useState('Mon/Wed 8:00–9:00 AM');

  const [lrn, setLrn] = useState('');
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleInitial, setMiddleInitial] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female'>('Male');
  const [guardianName, setGuardianName] = useState('');

  if (!section) {
    return (
      <div className="gp-card p-10 text-center text-sm text-[#5a6a86]">
        Only section advisers can use Advisory Class Setup.
      </div>
    );
  }

  const sectionAssignments = state.assignments.filter((a) => a.sectionId === section.id && a.active);
  const sectionLearners = state.learners
    .filter((l) => l.sectionId === section.id)
    .sort((a, b) => a.lastName.localeCompare(b.lastName));

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjCode.trim() || !newSubjTitle.trim()) return;
    const res = addSubject({
      code: newSubjCode.trim().toUpperCase(),
      title: newSubjTitle.trim(),
      category: newSubjCat,
      defaultWeights: { WW: 25, PT: 50, QA: 25 },
    });
    if (!res.ok) {
      notify(res.error ?? 'Could not add subject.', 'warning');
      return;
    }
    setNewSubjCode('');
    setNewSubjTitle('');
  };

  const handleTagTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = state.subjects.find((s) => s.id === tagSubjectId);
    const res = addAssignment({
      sectionId: section.id,
      subjectId: tagSubjectId,
      teacherId: tagTeacherId,
      schedule: tagSchedule.trim() || 'TBA',
      weights: subject?.defaultWeights ?? { WW: 25, PT: 50, QA: 25 },
    });
    if (!res.ok) {
      notify(res.error ?? 'Could not assign subject teacher.', 'warning');
    }
  };

  const handleAddLearner = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addLearner({
      lrn: lrn.trim(),
      lastName: lastName.trim(),
      firstName: firstName.trim(),
      middleInitial: middleInitial.trim(),
      gender,
      sectionId: section.id,
      guardianName: guardianName.trim() || 'Parent / Guardian',
      guardianRelation: 'Parent',
      guardianContact: 'N/A',
    });
    if (!res.ok) {
      notify(res.error ?? 'Could not add learner.', 'warning');
      return;
    }
    setLrn('');
    setLastName('');
    setFirstName('');
    setMiddleInitial('');
    setGuardianName('');
  };

  return (
    <div className="space-y-5">
      <div className="gp-card p-5">
        <h1 className="font-display text-xl font-extrabold text-[#0f2748]">
          Class Setup — {section.name} ({section.gradeLevel})
        </h1>
        <p className="mt-0.5 text-xs text-[#5a6a86]">
          Adviser-exclusive access: only the Section Adviser creates and manages learner accounts, subjects, and subject teachers for their own advisory section. Non-adviser subject teachers cannot create learner accounts.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Tag Subject & Subject Teacher */}
        <section className="gp-card space-y-4 p-5">
          <h2 className="font-display text-base font-extrabold text-[#0f2748]">
            Subjects &amp; Subject Teachers ({sectionAssignments.length})
          </h2>

          <form onSubmit={handleTagTeacher} className="space-y-2.5 rounded-2xl border border-[#dce6f5] bg-[#f7faff] p-3.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4d6282]">
              Assign Subject Teacher to {section.name}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                value={tagSubjectId}
                onChange={(e) => setTagSubjectId(e.target.value)}
                className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
              >
                <SubjectOptions subjects={state.subjects} />
              </select>
              <select
                value={tagTeacherId}
                onChange={(e) => setTagTeacherId(e.target.value)}
                className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold text-[#0f2748]"
              >
                {state.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={tagSchedule}
                onChange={(e) => setTagSchedule(e.target.value)}
                placeholder="Schedule (e.g. Mon/Wed 8:00 AM)"
                className="flex-1 rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs"
              />
              <button type="submit" className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold">
                Add Class
              </button>
            </div>
          </form>

          {/* Quick Add New Subject */}
          <form onSubmit={handleAddSubject} className="space-y-2 rounded-2xl border border-[#e5ecf5] p-3">
            <div className="text-[11px] font-bold text-[#5a6a86]">Need a new subject?</div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newSubjCode}
                onChange={(e) => setNewSubjCode(e.target.value)}
                placeholder="Code (e.g. PR2)"
                className="w-28 rounded-lg border border-[#cfdceb] px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={newSubjTitle}
                onChange={(e) => setNewSubjTitle(e.target.value)}
                placeholder="Subject Title"
                className="min-w-[140px] flex-1 rounded-lg border border-[#cfdceb] px-2.5 py-1.5 text-xs"
              />
              <select
                value={newSubjCat}
                onChange={(e) => setNewSubjCat(e.target.value as 'Core' | 'Applied' | 'Specialized')}
                className="rounded-lg border border-[#cfdceb] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="Core">Core</option>
                <option value="Applied">Applied</option>
                <option value="Specialized">Specialized</option>
              </select>
              <button type="submit" className="gp-btn-line rounded-full px-3 py-1.5 text-xs font-bold">
                + Subject
              </button>
            </div>
          </form>

          <div className="divide-y divide-[#eef2f8]">
            {sectionAssignments.map((asgn) => {
              const sub = getSubjectById(asgn.subjectId);
              return (
                <div key={asgn.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="font-extrabold text-[#0f2748]">
                      {sub?.code} — {sub?.title}
                    </div>
                    <div className="text-[11px] text-[#5a6a86]">
                      {getTeacherName(asgn.teacherId)} · {asgn.schedule}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteAssignment(asgn.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                    title="Remove from section"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Learners under Advisory Section */}
        <section className="gp-card space-y-4 p-5">
          <h2 className="font-display text-base font-extrabold text-[#0f2748]">
            Learners in {section.name} ({sectionLearners.length})
          </h2>

          <form onSubmit={handleAddLearner} className="space-y-2.5 rounded-2xl border border-[#dce6f5] bg-[#f7faff] p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#4d6282]">
              <UserPlus className="h-3.5 w-3.5" />
              Add Learner (auto-generates username &amp; password)
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                required
                value={lrn}
                onChange={(e) => setLrn(e.target.value)}
                placeholder="12-digit LRN"
                className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-mono"
              />
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Male' | 'Female')}
                className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Last Name"
                className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="First Name"
                className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={middleInitial}
                onChange={(e) => setMiddleInitial(e.target.value)}
                placeholder="M.I."
                maxLength={2}
                className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="Guardian Name"
                className="rounded-xl border border-[#cfdceb] bg-white px-3 py-2 text-xs"
              />
            </div>
            <button type="submit" className="gp-btn-navy rounded-full px-4 py-2 text-xs font-extrabold">
              + Add Learner to {section.name}
            </button>
          </form>

          <div className="max-h-[360px] divide-y divide-[#eef2f8] overflow-y-auto">
            {sectionLearners.map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AvatarCircle src={l.avatarDataUrl} name={formatLearnerFullName(l)} size="xs" />
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[#0f2748]">
                      {formatLearnerFullName(l)}
                    </div>
                    <div className="font-mono text-[10.5px] text-[#5a6a86]">
                      {l.lrn} · @{l.portalUsername}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-[#f1f5fb] px-2 py-0.5 text-[10px] font-bold text-[#4d6282]">
                  {l.gender}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

/* ============================================================================
   5. SCHOOL ARCHIVES (Admin only)
============================================================================ */
export const SchoolArchivesModule: React.FC = () => {
  const { state, archiveCurrentSchoolYear } = useSchool();
  const [label, setLabel] = useState(`S.Y. ${state.meta.schoolYear} Snapshot`);
  const archives = state.schoolArchives ?? [];

  return (
    <div className="space-y-5">
      <div className="gp-card space-y-3 p-5">
        <div className="flex items-center gap-2.5">
          <Archive className="h-5 w-5 text-[#14308f]" />
          <div>
            <h1 className="font-display text-xl font-extrabold text-[#0f2748]">
              School Archives (Admin Only)
            </h1>
            <p className="text-xs text-[#5a6a86]">
              Save immutable snapshots of enrollment, sections, faculty, and posted grades per school year.
            </p>
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            archiveCurrentSchoolYear(label);
            setLabel(`S.Y. ${state.meta.schoolYear} Snapshot`);
          }}
          className="flex flex-wrap items-center gap-2.5"
        >
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Archive label..."
            className="min-w-[240px] flex-1 rounded-xl border border-[#cfdceb] px-3.5 py-2 text-sm text-[#0f2748]"
          />
          <button
            type="submit"
            className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-extrabold"
          >
            <Archive className="h-3.5 w-3.5" />
            Save Archive Snapshot
          </button>
        </form>
      </div>

      <section className="gp-card overflow-hidden">
        <div className="border-b border-[#e5ecf5] bg-[#f1f5fb] px-5 py-3 text-xs font-extrabold uppercase tracking-wide text-[#1b2f52]">
          Saved Archives ({archives.length})
        </div>
        {archives.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#5a6a86]">
            No school year archives saved yet.
          </div>
        ) : (
          <div className="divide-y divide-[#eef2f8]">
            {archives.map((arc) => (
              <div key={arc.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                <div>
                  <div className="font-extrabold text-[#0f2748]">{arc.label}</div>
                  <div className="text-[11px] text-[#5a6a86]">
                    Saved {formatDateTime(arc.archivedAt)} by {arc.archivedBy}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 font-mono text-[11px] font-bold text-[#14308f]">
                  <span className="rounded-full bg-[#eef4ff] px-2.5 py-0.5">{arc.summary.learners} learners</span>
                  <span className="rounded-full bg-[#eef4ff] px-2.5 py-0.5">{arc.summary.sections} sections</span>
                  <span className="rounded-full bg-[#eef4ff] px-2.5 py-0.5">{arc.summary.postedGrades} grades</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

/* ============================================================================
   6. ADVISER CLASS PROGRAM (Printable Weekly Section Schedule Mon–Fri)
============================================================================ */
const PROGRAM_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;

function parseDaysForProgram(days?: string[], fallback?: string): string[] {
  if (days && days.length > 0) return days;
  const raw = (fallback ?? '').toLowerCase();
  const out: string[] = [];
  if (raw.includes('mon–fri') || raw.includes('mon-fri')) return [...PROGRAM_DAYS];
  if (raw.includes('mon–thu') || raw.includes('mon-thu')) return ['Mon', 'Tue', 'Wed', 'Thu'];
  if (raw.includes('mon')) out.push('Mon');
  if (raw.includes('tue')) out.push('Tue');
  if (raw.includes('wed')) out.push('Wed');
  if (raw.includes('thu')) out.push('Thu');
  if (raw.includes('fri')) out.push('Fri');
  return out.length > 0 ? out : ['Mon'];
}

function timeToMinutesForSort(label: string): number {
  const m = label.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return 9999;
  let hh = Number(m[1]);
  const mm = Number(m[2]);
  const ap = (m[3] ?? '').toUpperCase();
  if (ap === 'PM' && hh !== 12) hh += 12;
  if (ap === 'AM' && hh === 12) hh = 0;
  return hh * 60 + mm;
}

export const AdviserClassProgramModule: React.FC<{ teacherId: string }> = ({ teacherId }) => {
  const { state, activeTerm, getSubjectById, getTeacherName } = useSchool();
  const adviserTag = state.advisers.find((a) => a.teacherId === teacherId);
  const section = adviserTag
    ? state.sections.find((s) => s.id === adviserTag.sectionId)
    : undefined;
  const adviser = state.teachers.find((t) => t.id === teacherId);

  const sectionSchedules = useMemo(() => {
    if (!section) return [];
    return state.schedules.filter((s) => s.sectionId === section.id);
  }, [state.schedules, section]);

  const timeBands = useMemo(() => {
    const map = new Map<string, { startTime: string; endTime: string; sortKey: number }>();
    for (const s of sectionSchedules) {
      const key = `${s.startTime}–${s.endTime}`;
      if (!map.has(key)) {
        map.set(key, {
          startTime: s.startTime,
          endTime: s.endTime,
          sortKey: timeToMinutesForSort(s.startTime),
        });
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => a[1].sortKey - b[1].sortKey)
      .map(([key, info]) => ({ key, ...info }));
  }, [sectionSchedules]);

  if (!section) {
    return (
      <div className="gp-card p-10 text-center text-sm text-[#5a6a86]">
        Only section advisers have a Class Program for an advisory section.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="no-print gp-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f2748] text-[#fae28c]">
            <CalendarDays className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-lg font-extrabold text-[#0f2748]">
              Class Program — {section.name}
            </h1>
            <p className="text-xs text-[#5a6a86]">
              Weekly Monday–Friday schedule across all subjects and subject teachers for {activeTerm} · S.Y. {state.meta.schoolYear}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="gp-btn-navy inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold whitespace-nowrap"
        >
          <Printer className="h-3.5 w-3.5" />
          Print Class Program
        </button>
      </div>

      <section className="gp-clean print-surface gp-card overflow-hidden">
        <div className="border-b border-[#e5ecf5] bg-gradient-to-r from-[#0f2748] to-[#1a3f75] px-6 py-4 text-white">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#fae28c]">
            {state.meta.name} · Official Section Schedule
          </div>
          <h2 className="mt-0.5 font-display text-xl font-extrabold">
            Class Program — {section.name} ({section.gradeLevel})
          </h2>
          <p className="mt-0.5 text-xs text-blue-100/90">
            Track: {section.track} · Specialization: {section.specialization ?? '—'} · Room: {section.room} · Adviser: {adviser?.name ?? '—'} · {activeTerm}
          </p>
        </div>

        {sectionSchedules.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5a6a86]">
            No schedules plotted for <strong>{section.name}</strong> yet. Once Grade Leaders or Admin plot your section&apos;s classes, the full weekly Class Program will appear here automatically.
          </div>
        ) : (
          <div className="overflow-x-auto p-4">
            <table className="w-full min-w-[780px] border-collapse border border-[#cbd7e8] text-xs">
              <thead>
                <tr className="bg-[#f1f5fb] text-[#0f2748]">
                  <th className="w-36 border border-[#cbd7e8] px-3 py-2.5 text-center font-extrabold uppercase">
                    Time
                  </th>
                  {PROGRAM_DAYS.map((d) => (
                    <th
                      key={d}
                      className="border border-[#cbd7e8] px-3 py-2.5 text-center font-extrabold uppercase"
                    >
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {timeBands.map((band) => (
                  <tr key={band.key}>
                    <td className="border border-[#cbd7e8] bg-[#f8fbff] px-3 py-3 text-center font-mono text-[11px] font-extrabold text-[#14308f] whitespace-nowrap">
                      {band.startTime} – {band.endTime}
                    </td>
                    {PROGRAM_DAYS.map((day) => {
                      const matches = sectionSchedules.filter(
                        (s) =>
                          `${s.startTime}–${s.endTime}` === band.key &&
                          parseDaysForProgram(s.days, s.day).includes(day)
                      );
                      return (
                        <td
                          key={day}
                          className={`border border-[#cbd7e8] px-2.5 py-2.5 align-top ${
                            matches.length > 0 ? 'bg-white' : 'bg-slate-50/60'
                          }`}
                        >
                          {matches.length === 0 ? (
                            <div className="py-2 text-center text-[11px] text-slate-300">—</div>
                          ) : (
                            <div className="space-y-1.5">
                              {matches.map((m) => {
                                const sub =
                                  m.subjectId === 'homeroom'
                                    ? { code: 'HOMEROOM', title: 'Homeroom Guidance' }
                                    : getSubjectById(m.subjectId);
                                return (
                                  <div
                                    key={m.id}
                                    className="rounded-lg border border-[#dce6f5] bg-[#eef4ff] p-2 text-left"
                                  >
                                    <div className="font-extrabold text-[#0f2748]">
                                      {sub?.code ?? 'SUBJ'} — {sub?.title ?? 'Subject'}
                                    </div>
                                    <div className="mt-0.5 text-[11px] font-semibold text-[#334b6b]">
                                      {getTeacherName(m.teacherId)}
                                    </div>
                                    <div className="mt-0.5 font-mono text-[10px] text-[#5a6a86]">
                                      {m.room}
                                      {m.isOverride && (
                                        <span className="ml-1.5 rounded bg-amber-200 px-1 py-0.5 font-sans text-[9px] font-extrabold text-amber-900">
                                          OVERRIDE
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

