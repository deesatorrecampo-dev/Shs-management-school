create table if not exists public.parent_confirmations (
  id uuid primary key default gen_random_uuid(),
  learner_id text not null,
  learner_name text not null,
  term_id text not null,
  guardian_name text not null,
  relation text not null,
  photo text not null,
  signature text not null,
  created_at timestamptz not null default now(),
  unique (learner_id, term_id)
);
alter table public.parent_confirmations enable row level security;
-- Only admins can view or delete. Rows are written by the learner-portal function.
drop policy if exists parent_conf_admin_read on public.parent_confirmations;
create policy parent_conf_admin_read on public.parent_confirmations for select to authenticated using (public.is_admin());
drop policy if exists parent_conf_admin_delete on public.parent_confirmations;
create policy parent_conf_admin_delete on public.parent_confirmations for delete to authenticated using (public.is_admin());
