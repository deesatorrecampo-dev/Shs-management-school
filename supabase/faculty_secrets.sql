-- RLS on with no policies: only the Edge Function (service role) can read this
create table if not exists public.faculty_secrets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  secret text not null
);
alter table public.faculty_secrets enable row level security;
