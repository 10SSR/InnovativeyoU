-- ==============================================================================
-- 0003_storage.sql — Supabase Storage Buckets & RLS Policies
-- ==============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
  ('product-documents', 'product-documents', true, 15728640, array['application/pdf', 'text/plain', 'text/markdown']),
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('project-files', 'project-files', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain', 'text/csv', 'application/json', 'application/zip'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- product-images: public read, admin write
create policy "product_images_public_select" on storage.objects
  for select using (bucket_id = 'product-images');
create policy "product_images_admin_insert" on storage.objects
  for insert with check (bucket_id = 'product-images' and public.is_admin());
create policy "product_images_admin_update" on storage.objects
  for update using (bucket_id = 'product-images' and public.is_admin());
create policy "product_images_admin_delete" on storage.objects
  for delete using (bucket_id = 'product-images' and public.is_admin());

-- product-documents: public read, admin write
create policy "product_documents_public_select" on storage.objects
  for select using (bucket_id = 'product-documents');
create policy "product_documents_admin_insert" on storage.objects
  for insert with check (bucket_id = 'product-documents' and public.is_admin());
create policy "product_documents_admin_delete" on storage.objects
  for delete using (bucket_id = 'product-documents' and public.is_admin());

-- avatars: public read, owner-only write in {user_id}/...
create policy "avatars_public_select" on storage.objects
  for select using (bucket_id = 'avatars');
create policy "avatars_owner_insert" on storage.objects
  for insert with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
create policy "avatars_owner_update" on storage.objects
  for update using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
create policy "avatars_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- project-files: PRIVATE, owner-only read/write in {user_id}/...
create policy "project_files_owner_select" on storage.objects
  for select using (
    bucket_id = 'project-files'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
create policy "project_files_owner_insert" on storage.objects
  for insert with check (
    bucket_id = 'project-files'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
create policy "project_files_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'project-files'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
