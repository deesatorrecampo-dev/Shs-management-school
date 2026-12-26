import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const newPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => chars[n % chars.length]).join('');
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  const { data: caller } = await db.auth.getUser(token);
  if (!caller.user) return reply({ error: 'Please sign in again.' }, 401);
  const { data: me } = await db.from('profiles').select('role').eq('id', caller.user.id).maybeSingle();
  if (me?.role !== 'admin') return reply({ error: 'Only the School Admin can manage faculty accounts.' }, 403);

  const { action, teacher } = await req.json();
  if (!teacher?.id || !teacher?.employeeId) return reply({ error: 'Missing faculty details.' }, 400);
  const code = String(teacher.employeeId).toLowerCase().replace(/[^a-z0-9._-]/g, '');
  if (!code) return reply({ error: 'Employee ID cannot be used as a login code.' }, 400);
  const email = `${code}@faculty.lnhs.local`;

  const { data: found, error: findError } = await db
    .from('profiles').select('id').eq('teacher_id', teacher.id).eq('email', email).maybeSingle();
  if (findError) return reply({ error: findError.message }, 500);

  if (action === 'remove') {
    if (!found) return reply({ error: 'This faculty member has no code login.' }, 404);
    const { error } = await db.auth.admin.deleteUser(found.id);
    return error ? reply({ error: error.message }, 500) : reply({ removed: true });
  }

  const { error: teacherError } = await db.from('teachers').upsert({
    id: teacher.id,
    name: teacher.name,
    employee_id: teacher.employeeId,
    department: teacher.department,
    email: String(teacher.email || email).toLowerCase(),
  }, { onConflict: 'id' });
  if (teacherError) return reply({ error: teacherError.message }, 500);

  const password = newPassword();
  let userId = found?.id;
  if (userId) {
    const { error } = await db.auth.admin.updateUserById(userId, { password });
    if (error) return reply({ error: error.message }, 500);
  } else {
    const { data, error } = await db.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: teacher.name },
    });
    if (error) return reply({ error: error.message }, 500);
    userId = data.user.id;
  }
  const { error: roleError } = await db
    .from('profiles').update({ role: 'teacher', teacher_id: teacher.id }).eq('id', userId);
  if (roleError) return reply({ error: roleError.message }, 500);

  return reply({ code, password });
});
