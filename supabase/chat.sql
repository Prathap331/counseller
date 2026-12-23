-- Chat between a parent (FirstSkill) and their counsellor (counsellor website).
-- Run the whole file in Supabase > SQL Editor, after setup.sql. It can be run again safely, and it deletes nothing.
-- It adds one table and three functions. No existing table, access rule or setting is changed: counseller_profiles stays public.

begin;

-- ---------------------------------------------------------------- messages

-- A chat is one counsellor and one client. client_id is children.id, or the parent's id when the booking has no child.
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),     -- chosen by the website, so trying again never sends twice
  counsellor_id uuid not null references auth.users (id),
  client_id uuid not null,
  parent_id uuid not null references auth.users (id), -- the FirstSkill account that booked
  from_counsellor boolean not null,
  body text not null check (body ~ '\S' and char_length(body) <= 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz                                -- when the other side opened it
);
create index if not exists chat_messages_chat_idx on public.chat_messages (counsellor_id, client_id, created_at desc);
create index if not exists chat_messages_parent_idx on public.chat_messages (parent_id);
create index if not exists chat_messages_unread_idx on public.chat_messages (counsellor_id, client_id) where read_at is null;

-- True when the caller is the parent or counsellor of this chat and may write in it: they have a booking together and the
-- counsellor hasn't closed the case.
create or replace function public.chat_is_open(counsellor uuid, client uuid, parent uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() in (counsellor, parent)
    and exists (select 1 from public.bookings b
      where b.psychologist_id = counsellor and b.user_id = parent and coalesce(b.child_id, b.user_id) = client)
    and not exists (select 1 from public.client_records r
      where r.counsellor_id = counsellor and r.client_id = client and r.status = 'closed')
$$;
revoke execute on function public.chat_is_open(uuid, uuid, uuid) from public, anon;
grant execute on function public.chat_is_open(uuid, uuid, uuid) to authenticated;

-- Only the two people in a chat can read it. Messages can't be changed or deleted from the websites, and the time and
-- "read" mark can't be set by the sender.
alter table public.chat_messages enable row level security;
revoke all on public.chat_messages from anon, authenticated;
grant select on public.chat_messages to authenticated;
grant insert (id, counsellor_id, client_id, parent_id, from_counsellor, body) on public.chat_messages to authenticated;
grant all on public.chat_messages to service_role;

drop policy if exists "People read their own chats" on public.chat_messages;
create policy "People read their own chats" on public.chat_messages
  for select to authenticated using ((select auth.uid()) in (counsellor_id, parent_id));
drop policy if exists "People write in their own open chats" on public.chat_messages;
create policy "People write in their own open chats" on public.chat_messages
  for insert to authenticated with check (
    (select auth.uid()) = case when from_counsellor then counsellor_id else parent_id end
    and public.chat_is_open(counsellor_id, client_id, parent_id));

-- ---------------------------------------------------------------- what the websites call

-- The caller's chats with the last message and unread count. Every booking gives a chat, even before the first message.
create or replace function public.my_chats(as_counsellor boolean)
returns table (counsellor_id uuid, client_id uuid, parent_id uuid, counsellor_name text, client_name text, parent_name text,
  is_open boolean, last_body text, last_from_counsellor boolean, last_at timestamptz, unread integer)
language sql stable security definer set search_path = '' as $$
  with booked as (
    select distinct on (b.psychologist_id, coalesce(b.child_id, b.user_id))
      b.psychologist_id as counsellor, coalesce(b.child_id, b.user_id) as client, b.user_id as parent, b.child_id,
      coalesce(public.try_object(b.about) ->> 'name', public.try_object(b.user_about) ->> 'name') as typed_name
    from public.bookings b
    where auth.uid() = case when as_counsellor then b.psychologist_id else b.user_id end
      and b.psychologist_id is not null and b.user_id is not null
    order by b.psychologist_id, coalesce(b.child_id, b.user_id), b.created_at desc
  ), chats as (
    select counsellor, client, parent, child_id, typed_name from booked
    union all
    -- Messages stay readable if their booking is gone.
    select distinct m.counsellor_id, m.client_id, m.parent_id, m.client_id, null::text from public.chat_messages m
    where auth.uid() = case when as_counsellor then m.counsellor_id else m.parent_id end
      and not exists (select 1 from booked k where k.counsellor = m.counsellor_id and k.client = m.client_id)
  )
  select c.counsellor, c.client, c.parent, p.name, coalesce(k.name, nullif(btrim(c.typed_name), '')), coalesce(u.full_name, u.email),
    public.chat_is_open(c.counsellor, c.client, c.parent), l.body, l.from_counsellor, l.created_at,
    (select count(*)::integer from public.chat_messages m where m.counsellor_id = c.counsellor and m.client_id = c.client
      and m.parent_id = c.parent and m.read_at is null and m.from_counsellor <> as_counsellor)
  from chats c
  left join public.counseller_profiles p on p.user_id = c.counsellor
  left join public.children k on k.id = c.child_id
  left join public.user_profiles u on u.id = c.parent
  left join lateral (select m.body, m.from_counsellor, m.created_at from public.chat_messages m
    where m.counsellor_id = c.counsellor and m.client_id = c.client and m.parent_id = c.parent
    order by m.created_at desc limit 1) l on true
  order by l.created_at desc nulls last, 5
$$;
revoke execute on function public.my_chats(boolean) from public, anon;
grant execute on function public.my_chats(boolean) to authenticated;

-- Marks the other side's messages in one chat as read.
create or replace function public.read_chat(counsellor uuid, client uuid, as_counsellor boolean) returns void
language sql security definer set search_path = '' as $$
  update public.chat_messages m set read_at = now()
  where m.counsellor_id = counsellor and m.client_id = client and m.read_at is null and m.from_counsellor <> as_counsellor
    and auth.uid() = case when as_counsellor then m.counsellor_id else m.parent_id end
$$;
revoke execute on function public.read_chat(uuid, uuid, boolean) from public, anon;
grant execute on function public.read_chat(uuid, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------- live updates

-- New messages appear at once. Supabase applies the read rule above to these too.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end $$;

commit;
