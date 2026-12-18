-- Shared aerial KMZ storage for Raqeeb.
-- The imagery is an aerial basemap, not worker or personal data.
-- Public reads are intentional so every signed-in/out map client can display it.
-- Only the designated platform owner may upload or replace the shared KMZ.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'raqeeb-map-assets',
  'raqeeb-map-assets',
  true,
  15728640,
  array['application/vnd.google-earth.kmz', 'application/octet-stream']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Raqeeb owner uploads shared map" on storage.objects;
create policy "Raqeeb owner uploads shared map"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'raqeeb-map-assets'
  and (auth.jwt() ->> 'email') = 'alimimalimorad@gmail.com'
);

drop policy if exists "Raqeeb owner replaces shared map" on storage.objects;
create policy "Raqeeb owner replaces shared map"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'raqeeb-map-assets'
  and (auth.jwt() ->> 'email') = 'alimimalimorad@gmail.com'
)
with check (
  bucket_id = 'raqeeb-map-assets'
  and (auth.jwt() ->> 'email') = 'alimimalimorad@gmail.com'
);
