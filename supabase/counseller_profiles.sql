-- Run once in Supabase > SQL Editor. Safe to run again. It deletes no data.

begin;

-- 1. Link each profile to the login that owns it. Existing rows keep user_id empty.
alter table public.counseller_profiles
  add column if not exists user_id uuid references auth.users (id) on delete cascade;
create unique index if not exists counseller_profiles_user_id_key on public.counseller_profiles (user_id);

-- 2. Access rules. If row-level security was off, anyone could already read the table,
--    so reading stays public and your booking page keeps working. Policies you made stay as they are.
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.counseller_profiles'::regclass) then
    drop policy if exists "Profiles are public to read" on public.counseller_profiles;
    create policy "Profiles are public to read" on public.counseller_profiles for select using (true);
  end if;
end $$;
alter table public.counseller_profiles enable row level security;

drop policy if exists "Counsellors read own profile" on public.counseller_profiles;
create policy "Counsellors read own profile" on public.counseller_profiles
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Counsellors create own profile" on public.counseller_profiles;
create policy "Counsellors create own profile" on public.counseller_profiles
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Counsellors update own profile" on public.counseller_profiles;
create policy "Counsellors update own profile" on public.counseller_profiles
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.counseller_profiles to authenticated;

-- 3. Photos. Anyone with the link can see them; each counsellor manages only their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('counseller-photos', 'counseller-photos', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "Counsellors manage own photos" on storage.objects;
create policy "Counsellors manage own photos" on storage.objects
  for all to authenticated
  using (bucket_id = 'counseller-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'counseller-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;

-- Let the API see the new column straight away.
notify pgrst, 'reload schema';
