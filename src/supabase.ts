import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'deesatorrecampo0518@gmail.com';
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export async function signInWithGoogleSupabase() {
  if (!supabase) {
    return {
      error: new Error(
        'Supabase is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment variables.'
      ),
    };
  }
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
}

export async function signOutSupabase() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function signInWithEmailPasswordSupabase(email: string, password: string) {
  if (!supabase) {
    return {
      data: null,
      error: new Error(
        'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment variables.'
      ),
    };
  }
  const id = email.trim().toLowerCase();
  return supabase.auth.signInWithPassword({
    // A faculty code (no @) maps to the account made by the admin.
    email: id.includes('@') ? id : `${id}@faculty.lnhs.local`,
    password,
  });
}

export async function signUpWithEmailPasswordSupabase(
  email: string,
  password: string,
  fullName?: string
) {
  if (!supabase) {
    return {
      data: null,
      error: new Error(
        'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment variables.'
      ),
    };
  }
  return supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      emailRedirectTo: window.location.origin,
      data: {
        full_name: fullName?.trim() || '',
      },
    },
  });
}

export interface StaffResolution {
  role: 'admin' | 'teacher' | 'adviser';
  teacherId: string | null;
}

export async function resolveStaffAccess(user: User): Promise<StaffResolution | null> {
  if (!supabase) return null;
  const email = (user.email ?? '').trim().toLowerCase();
  if (!email) return null;

  if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return { role: 'admin', teacherId: null };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, teacher_id')
    .eq('id', user.id)
    .maybeSingle();

  if (profile?.role === 'admin') {
    return { role: 'admin', teacherId: null };
  }

  if ((profile?.role === 'teacher' || profile?.role === 'adviser') && profile.teacher_id) {
    return { role: profile.role, teacherId: profile.teacher_id };
  }

  const { data: teacherRow } = await supabase
    .from('teachers')
    .select('id')
    .ilike('email', email)
    .maybeSingle();

  if (teacherRow?.id) {
    return { role: 'teacher', teacherId: teacherRow.id };
  }

  return null;
}
