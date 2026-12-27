create table if not exists public.parent_confirmations (
  learner_id text not null,
  term_id text not null check (term_id in ('T1','T2','T3')),
  guardian_name text not null,
  relation text not null default '',
  photo text not null,
  signature text not null,
  confirmed_at timestamptz not null default now(),
  primary key (learner_id, term_id)
);
alter table public.parent_confirmations enable row level security;
-- Only admins can view or delete. Rows are written by the learner-portal function.
drop policy if exists parent_confirmations_admin_read on public.parent_confirmations;
create policy parent_confirmations_admin_read on public.parent_confirmations for select to authenticated using (public.is_admin());
drop policy if exists parent_confirmations_admin_delete on public.parent_confirmations;
create policy parent_confirmations_admin_delete on public.parent_confirmations for delete to authenticated using (public.is_admin());

-- Advisers can read confirmations of learners in their own advisory section only.
drop policy if exists parent_confirmations_adviser_read on public.parent_confirmations;
create policy parent_confirmations_adviser_read on public.parent_confirmations for select to authenticated using (
  public.is_faculty() and exists (
    select 1 from public.school_data_slices s,
      jsonb_array_elements(s.payload->'teachers') t,
      jsonb_array_elements(s.payload->'advisers') a,
      jsonb_array_elements(s.payload->'learners') l
    where s.slice_key = 'workspace'
      and lower(t->>'email') = lower(auth.jwt()->>'email')
      and a->>'teacherId' = t->>'id'
      and l->>'sectionId' = a->>'sectionId'
      and l->>'id' = parent_confirmations.learner_id::text
  )
);
