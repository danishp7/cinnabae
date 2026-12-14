-- Optional picture per flavor.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Running it again is harmless.

alter table public.flavors add column if not exists image_path text
  check (image_path is null or length(image_path) <= 200);

-- availability() gains the image_path column, so its return type changes: drop and recreate.
drop function if exists public.availability(date);
create function public.availability(p_day date)
returns table (flavor_id text, name text, description text, price integer, capacity integer, taken integer, remaining integer, image_path text)
language sql stable security definer set search_path = public as $$
  select f.id, f.name, f.description, f.price,
         coalesce(c.qty, 0),
         public.rolls_taken(p_day, f.id),
         greatest(coalesce(c.qty, 0) - public.rolls_taken(p_day, f.id), 0),
         f.image_path
  from public.flavors f
  left join public.capacity c on c.flavor_id = f.id and c.day = p_day
  where f.active
  order by f.sort, f.name;
$$;
grant execute on function public.availability(date) to anon, authenticated;

-- Public bucket for the flavor pictures (they are shown to every customer). Only admins can add or change them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('flavor-images', 'flavor-images', true, 1048576, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "flavor images: admin write" on storage.objects;
create policy "flavor images: admin write" on storage.objects
  for all to authenticated
  using (bucket_id = 'flavor-images' and public.is_admin())
  with check (bucket_id = 'flavor-images' and public.is_admin());
