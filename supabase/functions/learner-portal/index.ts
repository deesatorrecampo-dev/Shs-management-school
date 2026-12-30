import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { ...cors, 'Content-Type': 'application/json' } });
// deno-lint-ignore no-explicit-any
type Row = any;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const body = await req.json().catch(() => ({}));
  const username = String(body.username ?? '').replace(/\s+/g, '').toLowerCase().slice(0, 80);
  const pin = String(body.pin ?? '').replace(/\s+/g, '').toUpperCase().slice(0, 40);
  if (!username || !pin) return reply({ error: 'Enter both your portal username and password.' });

  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { count, error: countError } = await db.from('portal_login_attempts')
    .select('*', { count: 'exact', head: true }).eq('username', username).gte('at', since);
  if (countError) return reply({ error: 'Sign-in is unavailable. Try again later.' });
  if ((count ?? 0) >= 8) return reply({ error: 'Too many attempts. Wait 15 minutes, then try again.' });

  const { data: slice, error } = await db.from('school_data_slices')
    .select('payload').eq('slice_key', 'workspace').maybeSingle();
  if (error) return reply({ error: 'Sign-in is unavailable. Try again later.' });
  const s: Row = slice?.payload ?? {};
  const list = (key: string): Row[] => (Array.isArray(s[key]) ? s[key] : []);

  const learner = list('learners').find((l) =>
    (String(l.portalUsername ?? '').toLowerCase() === username || (!!l.lrn && l.lrn === username.replace(/-/g, ''))) &&
    String(l.portalPin ?? '').toUpperCase() === pin);
  if (!learner) {
    await db.from('portal_login_attempts').insert({ username });
    return reply({ error: 'Username or password did not match. Ask your section adviser for your current login slip.' });
  }

  if (body.confirm) {
    const c = body.confirm;
    const text = (v: unknown) => String(v ?? '').trim().slice(0, 120);
    const ok = (v: unknown, type: string) => typeof v === 'string' && v.startsWith(`data:image/${type};base64,`) && v.length < 150_000;
    if (c.consent !== true || !['T1', 'T2', 'T3'].includes(c.termId) || !text(c.guardianName) || !text(c.relation) || !ok(c.photo, 'jpeg') || !ok(c.signature, 'png')) {
      return reply({ error: 'The confirmation is incomplete.' });
    }
    const { error: saveError } = await db.from('parent_confirmations').upsert({
      learner_id: learner.id, term_id: c.termId,
      guardian_name: text(c.guardianName), relation: text(c.relation), photo: c.photo, signature: c.signature,
      confirmed_at: new Date().toISOString(),
    }, { onConflict: 'learner_id,term_id' });
    if (saveError) return reply({ error: 'Confirmation was not saved.' });
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data: row } = await db.from('school_data_slices')
        .select('payload, updated_at').eq('slice_key', 'workspace').single();
      if (!row) break;
      const payload = row.payload as Row;
      payload.parentAcknowledgements = [
        ...(payload.parentAcknowledgements ?? []).filter((a: Row) => !(a.learnerId === learner.id && a.termId === c.termId)),
        { learnerId: learner.id, termId: c.termId, guardianName: text(c.guardianName), acknowledgedAt: new Date().toISOString() },
      ];
      const { data: written } = await db.from('school_data_slices')
        .update({ payload, updated_by: null, updated_at: new Date().toISOString() })
        .eq('slice_key', 'workspace').eq('updated_at', row.updated_at).select('slice_key');
      if (written?.length) return reply({ saved: true });
    }
    return reply({ error: 'Confirmation was not saved.' });
  }

  // Unsend: a learner can only wipe their own message.
  if (body.unsend) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data: row } = await db.from('school_data_slices')
        .select('payload, updated_at').eq('slice_key', 'workspace').single();
      if (!row) break;
      const payload = row.payload as Row;
      payload.chatMessages = (payload.chatMessages ?? []).map((m: Row) =>
        m.id === body.unsend && m.senderId === learner.id ? { ...m, text: '', image: '', deleted: true } : m);
      const { data: written } = await db.from('school_data_slices')
        .update({ payload, updated_by: null, updated_at: new Date().toISOString() })
        .eq('slice_key', 'workspace').eq('updated_at', row.updated_at).select('slice_key');
      if (written?.length) return reply({ saved: true });
    }
    return reply({ error: 'Message was not unsent.' });
  }

  // Save a learner's comment on an announcement they can see.
  if (body.comment) {
    const text = String(body.comment.text ?? '').trim().slice(0, 500);
    for (let attempt = 0; attempt < 6; attempt++) {
      const { data: row } = await db.from('school_data_slices')
        .select('payload, updated_at').eq('slice_key', 'workspace').single();
      if (!row) break;
      const payload = row.payload as Row;
      const post = (payload.announcements ?? []).find((a: Row) => a.id === body.comment.announcementId);
      const visible = post && (post.audience === 'everyone' || post.audience === 'all_learners' ||
        (post.audience === 'section' && post.sectionId === learner.sectionId));
      if (!text || !visible || !post.commentsEnabled) return reply({ error: 'Comment was not posted.' });
      post.comments = [...(post.comments ?? []), {
        id: `cmt-${crypto.randomUUID()}`, authorId: learner.id, authorName: `${learner.lastName}, ${learner.firstName}`,
        authorRole: 'learner', text, createdAt: new Date().toISOString(),
      }];
      const { data: written } = await db.from('school_data_slices')
        .update({ payload, updated_by: null, updated_at: new Date().toISOString() })
        .eq('slice_key', 'workspace').eq('updated_at', row.updated_at).select('slice_key');
      if (written?.length) return reply({ saved: true });
    }
    return reply({ error: 'Comment was not posted.' });
  }

  // Save a chat message written by the learner.
  if (body.chat) {
    const c = body.chat;
    const text = String(c.text ?? '').trim().slice(0, 2000);
    const assignment = list('assignments').find((a) => a.id === c.assignmentId && a.sectionId === learner.sectionId);
    const image = typeof c.image === 'string' && c.image.startsWith('data:image/jpeg;base64,') && c.image.length < 120_000 ? c.image : undefined;
    if ((!text && !image) || !assignment || !['private', 'group'].includes(c.channelType)) return reply({ error: 'Message was not sent.' });
    const message = {
      id: /^msg-[a-z0-9-]{8,60}$/.test(c.id) && !(s.chatMessages ?? []).some((m: Row) => m.id === c.id) ? c.id : `msg-${crypto.randomUUID()}`,
      image,
      channelType: c.channelType,
      assignmentId: assignment.id,
      teacherId: assignment.teacherId,
      learnerId: c.channelType === 'private' ? learner.id : undefined,
      senderId: learner.id,
      senderName: `${learner.lastName}, ${learner.firstName}`,
      senderRole: 'learner',
      text,
      timestamp: new Date().toISOString(),
    };
    for (let attempt = 0; attempt < 6; attempt++) {
      const { data: row } = await db.from('school_data_slices')
        .select('payload, updated_at').eq('slice_key', 'workspace').single();
      if (!row) break;
      const payload = row.payload as Row;
      payload.chatMessages = [...(payload.chatMessages ?? []), message];
      const { data: written } = await db.from('school_data_slices')
        .update({ payload, updated_by: null, updated_at: new Date().toISOString() })
        .eq('slice_key', 'workspace').eq('updated_at', row.updated_at).select('slice_key');
      if (written?.length) return reply({ saved: true });
    }
    return reply({ error: 'Message was not sent.' });
  }

  // Save the learner's own personal information. Only these fields can change.
  if (body.profile) {
    const p = body.profile;
    const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
    const lrn = text(p.lrn, 12);
    const birthDate = text(p.birthDate, 10);
    if (lrn && !/^\d{12}$/.test(lrn)) return reply({ error: 'The LRN must be 12 digits.' });
    if (birthDate && (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate > new Date().toISOString().slice(0, 10))) {
      return reply({ error: 'Check the birthday.' });
    }
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data: row } = await db.from('school_data_slices')
        .select('payload, updated_at').eq('slice_key', 'workspace').single();
      if (!row) break;
      const payload = row.payload as Row;
      const me = payload.learners.find((l: Row) => l.id === learner.id);
      if (!me) break;
      // An LRN already on record can only be changed by the adviser.
      if (!me.lrn && lrn) {
        if (payload.learners.some((l: Row) => l.id !== me.id && l.lrn === lrn)) {
          return reply({ error: 'That LRN belongs to another learner. Please ask your adviser.' });
        }
        me.lrn = lrn;
      }
      if (birthDate) me.birthDate = birthDate;
      const middle = text(p.middleName, 40).replace(/\.$/, '');
      if (middle) {
        me.middleName = middle.length > 1 ? middle : '';
        me.middleInitial = middle.slice(0, 1).toUpperCase();
      }
      for (const [key, max] of [['guardianName', 80], ['guardianRelation', 30], ['guardianContact', 30]] as const) {
        const value = text(p[key], max);
        if (value) me[key] = value;
      }
      const { data: written } = await db.from('school_data_slices')
        .update({ payload, updated_by: null, updated_at: new Date().toISOString() })
        .eq('slice_key', 'workspace').eq('updated_at', row.updated_at).select('slice_key');
      if (written?.length) return reply({ saved: true });
    }
    return reply({ error: 'Your information was not saved.' });
  }

  // Save the learner's own photo.
  if (body.avatar !== undefined) {
    const avatar = body.avatar;
    if (avatar !== null && !(typeof avatar === 'string' && avatar.startsWith('data:image/jpeg;base64,') && avatar.length < 120_000)) {
      return reply({ error: 'Invalid photo.' });
    }
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data: row } = await db.from('school_data_slices')
        .select('payload, updated_at').eq('slice_key', 'workspace').single();
      if (!row) break;
      const payload = row.payload as Row;
      payload.learners = payload.learners.map((l: Row) =>
        l.id === learner.id ? { ...l, avatarDataUrl: avatar ?? undefined } : l);
      const { data: written } = await db.from('school_data_slices')
        .update({ payload, updated_by: null, updated_at: new Date().toISOString() })
        .eq('slice_key', 'workspace').eq('updated_at', row.updated_at).select('slice_key');
      if (written?.length) return reply({ saved: true });
    }
    return reply({ error: 'Photo was not saved.' });
  }

  const own = (key: string) => list(key).filter((x) => x.learnerId === learner.id);
  const inSection = (key: string) => list(key).filter((x) => x.sectionId === learner.sectionId);
  const assignments = inSection('assignments');
  const ids = new Set(assignments.map((a) => a.id));
  const assessments = list('assessments').filter((a) => ids.has(a.assignmentId));
  const assessmentIds = new Set(assessments.map((a) => a.id));
  const advisers = inSection('advisers');
  const teacherIds = new Set([...assignments, ...advisers].map((x) => x.teacherId));

  // Grades a teacher has hidden never leave the server.
  const hidden = new Set(list('gradeApprovals').filter((x) => x.visibleToLearners === false)
    .map((x) => `${x.assignmentId}|${x.termId}`));
  // Only this learner's records leave the server.
  return reply({
    learnerId: learner.id,
    data: {
      meta: s.meta,
      gradingMode: s.gradingMode,
      terms: s.terms,
      trackConfigs: s.trackConfigs,
      subjects: s.subjects,
      sections: list('sections').filter((x) => x.id === learner.sectionId),
      teachers: list('teachers').filter((t) => teacherIds.has(t.id))
        .map((t) => ({ id: t.id, name: t.name, department: t.department, avatarDataUrl: t.avatarDataUrl })),
      learners: [learner],
      // Own private threads and the group chats of this section, with each sender's photo.
      chatMessages: list('chatMessages')
        .filter((m) => ids.has(m.assignmentId) && (m.channelType === 'group' || m.learnerId === learner.id))
        .slice(-200)
        .map((m) => ({
          ...m,
          senderAvatar: m.senderRole === 'learner'
            ? list('learners').find((l) => l.id === m.senderId)?.avatarDataUrl
            : undefined,
        })),
      assignments,
      advisers,
      assessments,
      scores: own('scores').filter((x) => assessmentIds.has(x.assessmentId)),
      feedbacks: own('feedbacks'),
      lackingItems: own('lackingItems'),
      postedGrades: own('postedGrades').filter((x) => !hidden.has(`${x.assignmentId}|${x.termId}`)),
      parentAcknowledgements: own('parentAcknowledgements'),
      attendance: own('attendance'),
      gradeApprovals: list('gradeApprovals').filter((x) => ids.has(x.assignmentId))
        .map((x) => ({ id: x.id, assignmentId: x.assignmentId, termId: x.termId, sectionId: x.sectionId, status: x.status, visibleToLearners: x.visibleToLearners })),
      schedules: inSection('schedules'),
      schoolEvents: s.schoolEvents ?? [],
      holidays: s.holidays ?? [],
      depEdCalendar: s.depEdCalendar ?? [],
      announcements: list('announcements').filter((a) =>
        a.audience === 'everyone' || a.audience === 'all_learners' ||
        (a.audience === 'section' && a.sectionId === learner.sectionId)),
    },
  });
});
