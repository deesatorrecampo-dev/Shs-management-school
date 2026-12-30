-- Run once in the Supabase SQL Editor: private storage for LIS Request attachments.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lis-documents', 'lis-documents', false, 10485760, array['application/pdf','image/jpeg','image/png'])
on conflict (id) do nothing;

create policy "lis_docs_staff_upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'lis-documents' and public.current_user_role() in ('admin','teacher','adviser'));
create policy "lis_docs_owner_or_admin_read" on storage.objects for select to authenticated
  using (bucket_id = 'lis-documents' and (owner = auth.uid() or public.is_admin()));
create policy "lis_docs_owner_or_admin_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'lis-documents' and (owner = auth.uid() or public.is_admin()));
