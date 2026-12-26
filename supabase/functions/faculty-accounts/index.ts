import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const newPassword = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');

// Username is the surname, e.g. "Torrecampo" or "delacruz"
const surname = (name: string) => {
  const comma = name.includes(',');
  const words = name.split(',')[0].trim().split(/\s+/).filter((w) => !/^(jr|sr|ii|iii|iv)\.?$/i.test(w));
  if (comma) return words.join('');
  let i = words.length - 1;
  while (i > 1 && /^(de|del|dela|la|san|sta|santa|delos)$/i.test(words[i - 1])) i--;
  return words.slice(i).join('');
};

// Passwords are stored encrypted (AES-GCM) with a server-only key (CRED_KEY if set)
const key = async () => crypto.subtle.importKey('raw',
  await crypto.subtle.digest('SHA-256', new TextEncoder().encode(Deno.env.get('CRED_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)),
  'AES-GCM', false, ['encrypt', 'decrypt']);
const seal = async (text: string) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...iv, ...data));
};
const open = async (sealed: string) => {
  const b = Uint8Array.from(atob(sealed), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await key(), b.slice(12)));
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  const { data: caller } = await db.auth.getUser(token);
  if (!caller.user) return reply({ error: 'Please sign in again.' }, 401);
  const body = await req.json();
  const save = async (id: string, password: string) =>
    db.from('faculty_secrets').upsert({ user_id: id, secret: await seal(password) });

  if (body.action === 'change') {
    const password = String(body.password ?? '');
    if (password.length < 6 || !caller.user.email?.endsWith('@faculty.lnhs.local')) return reply({ error: 'Not allowed.' }, 400);
    const { error } = await db.auth.admin.updateUserById(caller.user.id, { password });
    if (error) return reply({ error: error.message }, 500);
    const { error: saveError } = await save(caller.user.id, password);
    return saveError ? reply({ error: saveError.message }, 500) : reply({ changed: true });
  }

  const { data: me } = await db.from('profiles').select('role').eq('id', caller.user.id).maybeSingle();
  if (me?.role !== 'admin') return reply({ error: 'Only the School Admin can manage faculty accounts.' }, 403);

  const { action, teacher } = body;
  if (!teacher?.id || !teacher?.employeeId) return reply({ error: 'Missing faculty details.' }, 400);
  const code = surname(String(teacher.name ?? '')).normalize('NFD').toLowerCase().replace(/[^a-z0-9._-]/g, '');
  if (!code) return reply({ error: 'Name cannot be used as a username.' }, 400);
  let email = `${code}@faculty.lnhs.local`;

  const { data: found, error: findError } = await db
    .from('profiles').select('id').eq('teacher_id', teacher.id).like('email', '%@faculty.lnhs.local').maybeSingle();
  if (findError) return reply({ error: findError.message }, 500);

  if (action === 'view' || (action === 'ensure' && found)) {
    if (!found) return reply({ error: 'This faculty member has no login yet.' }, 404);
    const { data: row } = await db.from('faculty_secrets').select('secret').eq('user_id', found.id).maybeSingle();
    const user = (await db.auth.admin.getUserById(found.id)).data.user;
    return reply({
      code: user?.email?.split('@')[0],
      password: row ? await open(row.secret) : '(not saved, press Generate / Reset)',
    });
  }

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
    const create = () => db.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: teacher.name },
    });
    let { data, error } = await create();
    // Same name already taken: add 2, 3, ...
    for (let n = 2; error && /already/i.test(error.message) && n < 10; n++) {
      email = `${code}${n}@faculty.lnhs.local`;
      ({ data, error } = await create());
    }
    if (error) return reply({ error: error.message }, 500);
    userId = data.user.id;
  }
  const { error: roleError } = await db
    .from('profiles').update({ role: 'teacher', teacher_id: teacher.id }).eq('id', userId);
  if (roleError) return reply({ error: roleError.message }, 500);

  const { error: saveError } = await save(userId!, password);
  if (saveError) return reply({ error: saveError.message }, 500);

  return reply({ code: (found ? (await db.auth.admin.getUserById(userId!)).data.user?.email ?? email : email).split('@')[0], password });
});
