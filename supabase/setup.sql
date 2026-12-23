-- Counsellor workspace: everything the website needs in Supabase.
-- Run the whole file in Supabase > SQL Editor. It can be run again safely, and it deletes no rows.
-- It replaces counseller_profiles.sql and claim_counsellor_signup.sql.
--
-- Existing tables: adds columns to bookings, and access rules to bookings, packages and counseller_profiles.
-- children, user_profiles, payments and handle_new_user() are not changed.
-- Your backend must use the service_role (secret) key, which these rules don't affect.

begin;

-- ---------------------------------------------------------------- helpers

-- Text to a time, or null when it can't be read, so one bad row never breaks a page.
create or replace function public.try_time(value text) returns timestamptz
language plpgsql stable set search_path = '' as $$
begin return value::timestamptz; exception when others then return null; end $$;

-- A jsonb value as an object, also when it was saved as JSON text.
create or replace function public.try_object(value jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(value) = 'string' then value := (value #>> '{}')::jsonb; end if;
  return case when jsonb_typeof(value) = 'object' then value else '{}'::jsonb end;
exception when others then return '{}'::jsonb;
end $$;

-- ---------------------------------------------------------------- 1. bookings: one row is one session

alter table public.bookings
  add column if not exists session_ref uuid not null default gen_random_uuid(), -- the session's id in the website and its join link
  add column if not exists status text not null default 'scheduled',
  add column if not exists kind text,               -- individual, child, parent, joint, assessment
  add column if not exists client_package_id uuid,
  add column if not exists session_no integer,      -- its number in the package
  add column if not exists minutes integer,         -- how long it lasted
  add column if not exists moved_from text,
  add column if not exists fee integer,             -- the counsellor's price when it was completed
  add column if not exists booked_by text not null default 'parent';

create unique index if not exists bookings_session_ref_key on public.bookings (session_ref);
create index if not exists bookings_psychologist_id_idx on public.bookings (psychologist_id);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_status_check' and conrelid = 'public.bookings'::regclass) then
    alter table public.bookings add constraint bookings_status_check check (status in ('scheduled', 'done', 'noshow', 'cancelled'));
  end if;
end $$;

-- A client is a child, or the parent when the booking has no child's name.
create or replace function public.is_my_client(client uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bookings where psychologist_id = auth.uid() and coalesce(child_id, user_id) = client)
$$;
create or replace function public.is_my_family(parent uuid, child uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bookings where psychologist_id = auth.uid() and user_id = parent and child_id is not distinct from child)
$$;
revoke execute on function public.is_my_client(uuid), public.is_my_family(uuid, uuid) from public, anon;
grant execute on function public.is_my_client(uuid), public.is_my_family(uuid, uuid) to authenticated;

alter table public.bookings enable row level security;
grant select, insert, update on public.bookings to authenticated;

-- FirstSkill: parents keep reading their own bookings.
drop policy if exists "Parents read their own bookings" on public.bookings;
create policy "Parents read their own bookings" on public.bookings
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Counsellors read their bookings" on public.bookings;
create policy "Counsellors read their bookings" on public.bookings
  for select to authenticated using (psychologist_id = (select auth.uid()));
drop policy if exists "Counsellors book their own clients" on public.bookings;
create policy "Counsellors book their own clients" on public.bookings
  for insert to authenticated with check (psychologist_id = (select auth.uid()) and public.is_my_family(user_id, child_id));
drop policy if exists "Counsellors update their bookings" on public.bookings;
create policy "Counsellors update their bookings" on public.bookings
  for update to authenticated using (psychologist_id = (select auth.uid())) with check (psychologist_id = (select auth.uid()));

-- What a counsellor may change on a booking from the website. The backend is not affected.
create or replace function public.guard_counsellor_booking() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' or new.psychologist_id is distinct from auth.uid() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'scheduled';
    new.fee := null;
    new.booked_by := 'counsellor';
    new.about := null;
    new.user_about := null;
    select jsonb_build_object('name', p.name, 'psychologistId', p.user_id) into new.psychologist
      from public.counseller_profiles p where p.user_id = new.psychologist_id;
    select b.help_with into new.help_with from public.bookings b
      where b.psychologist_id = new.psychologist_id and b.user_id = new.user_id and b.help_with is not null
      order by b.created_at desc limit 1;
    return new;
  end if;
  if (new.id, new.session_ref, new.user_id, new.child_id, new.psychologist_id, new.booked_by, new.fee, new.created_at, new.help_with)
       is distinct from (old.id, old.session_ref, old.user_id, old.child_id, old.psychologist_id, old.booked_by, old.fee, old.created_at, old.help_with)
     or new.about is distinct from old.about or new.user_about is distinct from old.user_about then
    raise exception 'That part of a booking can''t be changed here.';
  end if;
  if old.status <> 'scheduled' and (new.status is distinct from old.status or new.time is distinct from old.time) then
    raise exception 'This session is already closed.';
  end if;
  if new.status = 'done' and old.status <> 'done' then
    new.fee := coalesce(
      (select round(k.session_price)::integer from public.client_packages k where k.id = new.client_package_id),
      (select p."Price" from public.counseller_profiles p where p.user_id = new.psychologist_id));
  end if;
  return new;
end $$;
drop trigger if exists guard_counsellor_booking on public.bookings;
create trigger guard_counsellor_booking before insert or update on public.bookings
  for each row execute function public.guard_counsellor_booking();

-- ---------------------------------------------------------------- 2. counsellor profiles and their open slots

-- If row security was off, everyone could already read this table, so reading stays public and FirstSkill keeps working.
do $$ begin
  if not (select relrowsecurity from pg_class where oid = 'public.counseller_profiles'::regclass) then
    drop policy if exists "Profiles are public to read" on public.counseller_profiles;
    create policy "Profiles are public to read" on public.counseller_profiles for select using (true);
  end if;
end $$;
alter table public.counseller_profiles enable row level security;
grant select, insert, update on public.counseller_profiles to authenticated;
drop policy if exists "Counsellors read own profile" on public.counseller_profiles;
create policy "Counsellors read own profile" on public.counseller_profiles
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Counsellors create own profile" on public.counseller_profiles;
create policy "Counsellors create own profile" on public.counseller_profiles
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Counsellors update own profile" on public.counseller_profiles;
create policy "Counsellors update own profile" on public.counseller_profiles
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- counseller_profiles.bookings holds the slots of "Availability" that are taken. The backend hides those by id.
-- It is worked out from the bookings table, so cancelled, moved and past sessions free their slot again.
create or replace function public.set_booked_slots() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new."Availability" is null then return new; end if;
  select array_agg(slot order by slot ->> 'from_time') into new.bookings
  from unnest(new."Availability") slot
  where exists (
    select 1 from public.bookings b
    cross join lateral (select public.try_object(b.time) as t) x
    where b.psychologist_id = new.user_id and b.status = 'scheduled'
      and public.try_time(t ->> 'from_time') < public.try_time(slot ->> 'to_time')
      and coalesce(public.try_time(t ->> 'to_time'), public.try_time(t ->> 'from_time') + interval '50 minutes') > public.try_time(slot ->> 'from_time')
  );
  return new;
exception when others then
  raise warning 'set_booked_slots: %', sqlerrm; -- never stop a profile or booking being saved
  return new;
end $$;
drop trigger if exists set_booked_slots on public.counseller_profiles;
create trigger set_booked_slots before insert or update of "Availability", bookings on public.counseller_profiles
  for each row execute function public.set_booked_slots();

create or replace function public.refresh_booked_slots() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.counseller_profiles set bookings = bookings where user_id = new.psychologist_id;
  return null;
exception when others then
  raise warning 'refresh_booked_slots: %', sqlerrm;
  return null;
end $$;
drop trigger if exists refresh_booked_slots on public.bookings;
create trigger refresh_booked_slots after insert or update of time, status on public.bookings
  for each row execute function public.refresh_booked_slots();

-- Slots repeat weekly. Once a slot's time has passed, its date moves to the same weekday next week.
create or replace function public.roll_availability(counsellor uuid default null) returns void
language sql security definer set search_path = '' as $$
  update public.counseller_profiles p
  set "Availability" = (
    select array_agg(case when x.starts <= now() then s.slot || jsonb_build_object(
        'from_time', to_char((x.starts + x.shift) at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS') || '+05:30',
        'to_time', to_char((x.ends + x.shift) at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS') || '+05:30')
      else s.slot end order by s.n)
    from unnest(p."Availability") with ordinality s(slot, n)
    cross join lateral (
      select public.try_time(s.slot ->> 'from_time') as starts, public.try_time(s.slot ->> 'to_time') as ends,
        interval '7 days' * (floor(extract(epoch from now() - public.try_time(s.slot ->> 'from_time')) / 604800) + 1) as shift
    ) x)
  where (counsellor is null or p.user_id = counsellor)
    and exists (select 1 from unnest(p."Availability") slot where public.try_time(slot ->> 'from_time') <= now() and public.try_time(slot ->> 'to_time') is not null)
$$;
create or replace function public.roll_my_availability() returns void
language sql security definer set search_path = '' as $$ select public.roll_availability(auth.uid()) where auth.uid() is not null $$;
revoke execute on function public.roll_availability(uuid), public.set_booked_slots(), public.refresh_booked_slots() from public, anon, authenticated;
revoke execute on function public.roll_my_availability() from public, anon;
grant execute on function public.roll_my_availability() to authenticated;
grant execute on function public.roll_availability(uuid) to service_role;

-- ---------------------------------------------------------------- 3. the counsellor's clients

-- Each child (or parent) who has booked the caller, with only the contact details a counsellor needs.
create or replace function public.counsellor_clients()
returns table (client_id uuid, user_id uuid, child_id uuid, name text, age integer, symptoms text[], duration text, concern_note text,
  seen_before boolean, help_with text, since timestamptz, parent_name text, parent_email text, relationship text, mobile text, second_parent text)
language sql stable security definer set search_path = '' as $$
  select distinct on (coalesce(b.child_id, b.user_id))
    coalesce(b.child_id, b.user_id), b.user_id, b.child_id,
    coalesce(c.name, nullif(btrim(public.try_object(b.about) ->> 'name'), ''), nullif(btrim(public.try_object(b.user_about) ->> 'name'), '')),
    c.age, c.symptoms, c.duration, c.concern_note, c.seen_before, b.help_with,
    min(b.created_at) over (partition by coalesce(b.child_id, b.user_id)),
    u.full_name, u.email, u.relationship, u.mobile::text, u.second_parent::text
  from public.bookings b
  left join public.children c on c.id = b.child_id
  left join public.user_profiles u on u.id = b.user_id
  where b.psychologist_id = auth.uid() and coalesce(b.child_id, b.user_id) is not null
  order by coalesce(b.child_id, b.user_id), b.created_at desc
$$;
revoke execute on function public.counsellor_clients() from public, anon;
grant execute on function public.counsellor_clients() to authenticated;

-- ---------------------------------------------------------------- 4. new tables

-- The clinical record: one row per counsellor and client. client_id is children.id, or user_profiles.id without a child.
create table if not exists public.client_records (
  counsellor_id uuid not null default auth.uid() references auth.users (id),
  client_id uuid not null,
  status text not null default 'active' check (status in ('active', 'closed')),
  safety boolean not null default false,
  prep jsonb, guardians jsonb, background jsonb, background_updated jsonb,
  goals jsonb, activities jsonb, plan jsonb,
  pending jsonb, completed jsonb, scores jsonb,   -- assessments
  consents jsonb, observations jsonb, documents jsonb,
  risk jsonb, changes jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (counsellor_id, client_id)
);

create table if not exists public.session_notes (
  id uuid primary key default gen_random_uuid(),
  counsellor_id uuid not null default auth.uid() references auth.users (id),
  client_id uuid not null,
  session_ref uuid references public.bookings (session_ref),
  note_date date not null,
  status text not null default 'draft' check (status in ('draft', 'returned', 'awaiting', 'finalized', 'cosigned')),
  body jsonb not null default '{}'::jsonb,        -- template, text, goals, interventions, private notes, signature
  addenda jsonb not null default '[]'::jsonb,
  versions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists session_notes_counsellor_idx on public.session_notes (counsellor_id, client_id);
create unique index if not exists session_notes_session_key on public.session_notes (session_ref) where session_ref is not null;

create table if not exists public.followups (
  id uuid primary key default gen_random_uuid(),
  counsellor_id uuid not null default auth.uid() references auth.users (id),
  client_id uuid not null,
  title text not null, due text, tab text, action text,
  safety boolean not null default false,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists followups_counsellor_idx on public.followups (counsellor_id);

-- A package given to a client. paid is set only by your backend, once the payment is confirmed.
create table if not exists public.client_packages (
  id uuid primary key default gen_random_uuid(),
  counsellor_id uuid not null default auth.uid() references auth.users (id),
  client_id uuid not null,
  package_id uuid references public.packages (id) on delete set null,
  name text not null,
  total integer not null check (total between 1 and 100),
  session_price numeric(10, 2),
  summary text,
  valid_until date,
  slots jsonb,                                    -- the drafted schedule, until it is confirmed
  status text not null default 'to_schedule' check (status in ('to_schedule', 'scheduled')),
  paid boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists client_packages_counsellor_idx on public.client_packages (counsellor_id, client_id);

-- A parent asking to move a session. The FirstSkill website can insert here.
create table if not exists public.reschedule_requests (
  id uuid primary key default gen_random_uuid(),
  session_ref uuid not null references public.bookings (session_ref),
  counsellor_id uuid not null references auth.users (id),
  user_id uuid not null default auth.uid(),
  to_time timestamptz not null,
  reason text,
  status text not null default 'open' check (status in ('open', 'approved', 'declined')),
  created_at timestamptz not null default now()
);
create index if not exists reschedule_requests_counsellor_idx on public.reschedule_requests (counsellor_id, status);

create table if not exists public.counsellor_settings (
  counsellor_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  practice text, mobile text, signature text,
  hours jsonb,                                    -- { "week": ["09:00","19:00"], "sat": ["09:00","13:00"] }
  leave_days date[] not null default '{}',
  session_modes text[] not null default '{}',
  ask_package boolean not null default true,
  notify jsonb,
  registration jsonb,                             -- the uploaded registration document
  payout_request text,
  updated_at timestamptz not null default now()
);

-- Who opened a restricted section, and when. Rows can only be added.
create table if not exists public.record_access_log (
  id uuid primary key default gen_random_uuid(),
  counsellor_id uuid not null default auth.uid() references auth.users (id),
  client_id uuid not null,
  section text not null,
  viewed_at timestamptz not null default now()
);
create index if not exists record_access_log_idx on public.record_access_log (counsellor_id, viewed_at desc);

-- Payouts made to counsellors. You or your backend add these; counsellors only read them.
create table if not exists public.counsellor_payouts (
  id uuid primary key default gen_random_uuid(),
  counsellor_id uuid not null references auth.users (id),
  paid_on date not null,
  period_start date not null,
  period_end date not null,
  amount integer not null check (amount >= 0),
  created_at timestamptz not null default now()
);
create index if not exists counsellor_payouts_idx on public.counsellor_payouts (counsellor_id, paid_on desc);

-- A signed note is locked. Only addenda and history can be added.
create or replace function public.lock_signed_note() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status in ('draft', 'returned') then return new; end if;
  if new.body is distinct from old.body or new.status is distinct from old.status or new.note_date is distinct from old.note_date
     or new.session_ref is distinct from old.session_ref or new.client_id is distinct from old.client_id
     or not new.addenda @> old.addenda or not new.versions @> old.versions then
    raise exception 'This note is signed and can''t be changed. Add an addendum instead.';
  end if;
  return new;
end $$;
drop trigger if exists lock_signed_note on public.session_notes;
create trigger lock_signed_note before update on public.session_notes
  for each row execute function public.lock_signed_note();

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['client_records', 'session_notes', 'counsellor_settings'] loop
    execute format('drop trigger if exists touch_updated_at on public.%I', t);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- Access: a counsellor reaches only their own rows, and only for their own clients. Nobody can delete from the website.
do $$ declare t text; begin
  foreach t in array array['client_records', 'session_notes', 'followups', 'client_packages', 'reschedule_requests', 'counsellor_settings', 'record_access_log', 'counsellor_payouts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists "Own rows: read" on public.%I', t);
    execute format('create policy "Own rows: read" on public.%I for select to authenticated using (counsellor_id = (select auth.uid()))', t);
  end loop;
  foreach t in array array['client_records', 'session_notes', 'followups', 'client_packages', 'record_access_log'] loop
    execute format('drop policy if exists "Own clients: add" on public.%I', t);
    execute format('create policy "Own clients: add" on public.%I for insert to authenticated with check (counsellor_id = (select auth.uid()) and public.is_my_client(client_id))', t);
  end loop;
  foreach t in array array['client_records', 'session_notes', 'followups', 'client_packages', 'reschedule_requests', 'counsellor_settings'] loop
    execute format('drop policy if exists "Own rows: change" on public.%I', t);
    execute format('create policy "Own rows: change" on public.%I for update to authenticated using (counsellor_id = (select auth.uid())) with check (counsellor_id = (select auth.uid()))', t);
  end loop;
end $$;
grant insert on public.client_records, public.session_notes, public.followups, public.record_access_log, public.counsellor_settings to authenticated;
grant update on public.session_notes, public.followups, public.counsellor_settings to authenticated;
grant update (status, safety, prep, guardians, background, background_updated, goals, activities, plan, pending, completed, scores,
  consents, observations, documents, risk, changes) on public.client_records to authenticated;
grant insert (id, counsellor_id, client_id, package_id, name, total, session_price, summary, valid_until, slots, status) on public.client_packages to authenticated;
grant update (slots, status) on public.client_packages to authenticated;
grant insert (id, session_ref, counsellor_id, user_id, to_time, reason) on public.reschedule_requests to authenticated;
grant update (status) on public.reschedule_requests to authenticated;

drop policy if exists "Own settings: add" on public.counsellor_settings;
create policy "Own settings: add" on public.counsellor_settings
  for insert to authenticated with check (counsellor_id = (select auth.uid()));
drop policy if exists "Parents read their requests" on public.reschedule_requests;
create policy "Parents read their requests" on public.reschedule_requests
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.can_request_move(ref uuid, counsellor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bookings b where b.session_ref = ref and b.psychologist_id = counsellor
    and b.user_id = auth.uid() and b.status = 'scheduled')
$$;
revoke execute on function public.can_request_move(uuid, uuid) from public, anon;
grant execute on function public.can_request_move(uuid, uuid) to authenticated;
drop policy if exists "Parents ask to move their sessions" on public.reschedule_requests;
create policy "Parents ask to move their sessions" on public.reschedule_requests
  for insert to authenticated with check (user_id = (select auth.uid()) and public.can_request_move(session_ref, counsellor_id));

-- Counsellors see their own packages, to give to a client.
grant select on public.packages to authenticated;
drop policy if exists "Counsellors read their packages" on public.packages;
create policy "Counsellors read their packages" on public.packages
  for select to authenticated using (counseller_id = (select auth.uid()));

-- What a parent sees of their child's record on FirstSkill: goals and homework, and nothing else from the record.
-- Only for their own child, and only while the counsellor has sharing switched on for them (Family & consent).
create or replace function public.family_plans()
returns table (client_id uuid, goals jsonb, activities jsonb)
language sql stable security definer set search_path = '' as $$
  select r.client_id,
    (select coalesce(jsonb_agg(jsonb_build_object('id', g -> 'id', 'title', g -> 'title', 'who', g -> 'who', 'by', g -> 'by', 'pct', g -> 'pct') order by n), '[]'::jsonb)
      from jsonb_array_elements(case when jsonb_typeof(r.goals) = 'array' then r.goals else '[]'::jsonb end) with ordinality x(g, n)),
    (select coalesce(jsonb_agg(jsonb_build_object('id', a -> 'id', 'title', a -> 'title', 'who', a -> 'who', 'often', a -> 'often', 'due', a -> 'due', 'done', a -> 'done') order by n), '[]'::jsonb)
      from jsonb_array_elements(case when jsonb_typeof(r.activities) = 'array' and r.status = 'active' then r.activities else '[]'::jsonb end) with ordinality x(a, n))
  from public.client_records r
  where r.guardians @> '[{"id": "parent", "access": {"summaries": true}}]'::jsonb
    and (r.client_id = auth.uid() or exists (select 1 from public.children c where c.id = r.client_id and c.user_id = auth.uid()))
  order by r.created_at
$$;
revoke execute on function public.family_plans() from public, anon;
grant execute on function public.family_plans() to authenticated;

-- ---------------------------------------------------------------- 5. video sessions

-- What the join page shows before a parent joins. The link's random id is the key to it.
create or replace function public.session_info(ref uuid)
returns table (starts_at text, ends_at text, status text, counsellor text)
language sql stable security definer set search_path = '' as $$
  select public.try_object(b.time) ->> 'from_time', public.try_object(b.time) ->> 'to_time', b.status, p.name
  from public.bookings b left join public.counseller_profiles p on p.user_id = b.psychologist_id
  where b.session_ref = ref
$$;
revoke execute on function public.session_info(uuid) from public;
grant execute on function public.session_info(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- 6. files

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('counseller-photos', 'counseller-photos', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit)
values ('client-documents', 'client-documents', false, 10485760) -- private: opened only through short-lived links
on conflict (id) do nothing;

drop policy if exists "Counsellors manage own photos" on storage.objects;
create policy "Counsellors manage own photos" on storage.objects for all to authenticated
  using (bucket_id = 'counseller-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'counseller-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Counsellors manage own documents" on storage.objects;
create policy "Counsellors manage own documents" on storage.objects for all to authenticated
  using (bucket_id = 'client-documents' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'client-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------- 7. Google sign-ups

-- Google can't send signup_source, so handle_new_user() files those accounts under user_profiles. The counsellor
-- website calls this on a first login, which moves the caller's own brand-new account to counseller_profiles.
create or replace function public.claim_counsellor_signup() returns boolean
language plpgsql security definer set search_path = '' as $$
declare account auth.users;
begin
  select * into account from auth.users where id = auth.uid();
  if account.id is null
    or account.created_at < now() - interval '10 minutes'
    or account.raw_app_meta_data ->> 'provider' is distinct from 'google'
    or account.raw_user_meta_data ->> 'signup_source' is not null
    or exists (select 1 from public.counseller_profiles where user_id = account.id)
  then return false;
  end if;
  insert into public.counseller_profiles (user_id, name, image_url)
  values (account.id,
    coalesce(account.raw_user_meta_data ->> 'full_name', account.raw_user_meta_data ->> 'name', split_part(account.email, '@', 1)),
    account.raw_user_meta_data ->> 'avatar_url')
  on conflict (user_id) do nothing;
  delete from public.user_profiles where id = account.id;
  return true;
end $$;
revoke all on function public.claim_counsellor_signup() from public, anon;
grant execute on function public.claim_counsellor_signup() to authenticated;

commit;

-- ---------------------------------------------------------------- 8. finishing up

-- Work out the taken slots once from the bookings you already have.
update public.counseller_profiles set bookings = bookings where "Availability" is not null;

-- Move passed slots forward every hour. If this can't be set up, it still happens whenever a counsellor opens the website.
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('roll-counsellor-availability', '5 * * * *', 'select public.roll_availability()');
exception when others then
  raise notice 'Hourly slot refresh was not set up: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';
