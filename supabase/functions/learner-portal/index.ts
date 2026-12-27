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
    (String(l.portalUsername ?? '').toLowerCase() === username || l.lrn === username.replace(/-/g, '')) &&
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
      learner_id: learner.id, learner_name: `${learner.lastName}, ${learner.firstName}`, term_id: c.termId,
      guardian_name: text(c.guardianName), relation: text(c.relation), photo: c.photo, signature: c.signature,
      created_at: new Date().toISOString(),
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
        .update({ payload, updated_at: new Date().toISOString() })
        .eq('slice_key', 'workspace').eq('updated_at', row.updated_at).select('slice_key');
      if (written?.length) return reply({ saved: true });
    }
    return reply({ error: 'Confirmation was not saved.' });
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
        .update({ payload, updated_at: new Date().toISOString() })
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
        .map((t) => ({ id: t.id, name: t.name, department: t.department })),
      learners: [learner],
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
