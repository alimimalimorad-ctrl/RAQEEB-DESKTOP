-- Upsert checks SELECT as well as UPDATE in Supabase Storage.
-- Keep object listing/read authorization limited to the designated owner;
-- public bucket delivery remains available for the non-sensitive aerial basemap.
drop policy if exists "Raqeeb owner can inspect shared map object" on storage.objects;
create policy "Raqeeb owner can inspect shared map object"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'raqeeb-map-assets'
  and (auth.jwt() ->> 'email') = 'alimimalimorad@gmail.com'
);
