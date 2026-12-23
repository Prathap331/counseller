-- Package payments: a parent pays on FirstSkill for the package their counsellor added, before the next session.
-- Run the whole file in Supabase > SQL Editor, after setup.sql. It can be run again safely, and it deletes nothing.
-- It adds columns to client_packages and one to payments, a trigger on each, and five functions.
-- counseller_profiles and every access rule stay as they are.

begin;

-- ---------------------------------------------------------------- what a package costs, fixed when it is given

alter table public.client_packages
  add column if not exists program text,
  add column if not exists child_sessions integer,
  add column if not exists parent_sessions integer,
  add column if not exists list_price integer,        -- rupees, before the discount
  add column if not exists amount integer,            -- rupees, what the parent pays
  add column if not exists order_id text,             -- Razorpay's ids
  add column if not exists payment_id text,
  add column if not exists reported_at timestamptz,   -- the parent's browser said the payment succeeded
  add column if not exists paid_at timestamptz;       -- Razorpay confirmed it to the backend

-- The price comes from the packages table, never from a browser. The same sum as FirstSkill shows: sessions x fee, less the discount.
create or replace function public.price_client_package() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k jsonb; list numeric;
begin
  select to_jsonb(p) into k from public.packages p where p.id = new.package_id and p.counseller_id = new.counsellor_id;
  new.child_sessions := coalesce((k ->> 'child_sessions')::integer, 0);
  new.parent_sessions := coalesce((k ->> 'parent_sessions')::integer, 0);
  new.program := k ->> 'program';
  if new.child_sessions + new.parent_sessions > 0 then
    list := (k ->> 'session_amount')::numeric * (new.child_sessions + new.parent_sessions);
  else
    list := new.session_price * new.total;
  end if;
  new.list_price := round(list);
  new.amount := round(list - round(list * coalesce((k ->> 'discount_percentage')::numeric, 0) / 100));
  return new;
end $$;
revoke execute on function public.price_client_package() from public, anon, authenticated;
drop trigger if exists price_client_package on public.client_packages;
create trigger price_client_package before insert on public.client_packages
  for each row execute function public.price_client_package();

-- Packages given before this file was run.
update public.client_packages c set
  child_sessions = coalesce((to_jsonb(p) ->> 'child_sessions')::integer, 0), parent_sessions = coalesce((to_jsonb(p) ->> 'parent_sessions')::integer, 0),
  program = to_jsonb(p) ->> 'program', list_price = round(s.list),
  amount = round(s.list - round(s.list * coalesce((to_jsonb(p) ->> 'discount_percentage')::numeric, 0) / 100))
from public.packages p,
  lateral (select p.session_amount * (coalesce(p.child_sessions, 0) + coalesce(p.parent_sessions, 0)) as list) s
where c.amount is null and p.id = c.package_id and s.list > 0;
update public.client_packages set list_price = round(session_price * total), amount = round(session_price * total)
where amount is null and session_price > 0;

-- ---------------------------------------------------------------- the payment

-- Which package a payment is for, with its details. Null for a single session.
alter table public.payments add column if not exists package jsonb;

create or replace function public.is_my_package(package uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.client_packages k
    join public.bookings b on b.psychologist_id = k.counsellor_id and coalesce(b.child_id, b.user_id) = k.client_id
    where k.id = package and b.user_id = auth.uid())
$$;
revoke execute on function public.is_my_package(uuid) from public, anon, authenticated;

-- Step 1, before the payment window opens: ties the Razorpay order to the package. Refused if the amount is wrong.
create or replace function public.start_package_payment(package uuid, razorpay_order text) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.client_packages; done integer;
begin
  select * into k from public.client_packages where id = start_package_payment.package;
  if k.id is null or not public.is_my_package(k.id) then raise exception 'This package was not found.' using errcode = 'P0002'; end if;
  if k.paid or k.reported_at is not null then raise exception 'This package is already paid.' using errcode = '23505'; end if;
  update public.payments p set package = jsonb_build_object(
      'client_package_id', k.id, 'package_id', k.package_id, 'name', k.name, 'program', k.program, 'sessions', k.total,
      'child_sessions', k.child_sessions, 'parent_sessions', k.parent_sessions, 'list_price', k.list_price, 'amount', k.amount,
      'counsellor_id', k.counsellor_id, 'counsellor_name', (select c.name from public.counseller_profiles c where c.user_id = k.counsellor_id),
      'client_id', k.client_id, 'client_name', (select c.name from public.children c where c.id = k.client_id), 'parent_id', auth.uid())
    where p.order_id = razorpay_order and p.user_id::text = auth.uid()::text and p.amount::numeric = k.amount * 100
      and (p.package is null or p.package ->> 'client_package_id' = k.id::text);
  get diagnostics done = row_count;
  if done = 0 then raise exception 'This payment does not match the package.' using errcode = '22023'; end if;
end $$;

-- Step 2, straight after paying: the browser's word, so a parent who has paid is never kept waiting for the confirmation.
create or replace function public.report_package_payment(razorpay_order text, razorpay_payment text) returns void
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if razorpay_payment !~ '^pay_' then raise exception 'That is not a Razorpay payment.' using errcode = '22023'; end if;
  update public.payments p set package = p.package || jsonb_build_object('payment_id', razorpay_payment)
    where p.order_id = razorpay_order and p.user_id::text = auth.uid()::text and p.package is not null
    returning (p.package ->> 'client_package_id')::uuid into target;
  if target is null then raise exception 'This payment was not found.' using errcode = 'P0002'; end if;
  update public.client_packages k set order_id = razorpay_order, payment_id = razorpay_payment, reported_at = now()
    where k.id = target and not k.paid and k.reported_at is null;
end $$;

-- Step 3, when Razorpay tells the backend and it sets payments.status to 'paid': the package is paid for certain.
create or replace function public.confirm_package_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.client_packages k set paid = true, paid_at = coalesce(k.paid_at, now()), order_id = new.order_id,
      payment_id = coalesce(to_jsonb(new) ->> 'payment_id', k.payment_id)
    where k.id = (new.package ->> 'client_package_id')::uuid and not k.paid;
  return null;
end $$;
revoke execute on function public.confirm_package_payment() from public, anon, authenticated;
drop trigger if exists confirm_package_payment on public.payments;
create trigger confirm_package_payment after insert or update on public.payments
  for each row when (new.status = 'paid' and new.package is not null) execute function public.confirm_package_payment();

revoke execute on function public.start_package_payment(uuid, text), public.report_package_payment(text, text) from public, anon;
grant execute on function public.start_package_payment(uuid, text), public.report_package_payment(text, text) to authenticated;

-- ---------------------------------------------------------------- what the websites read

-- The parent's packages. state: due, confirming (paid, waiting for Razorpay's word) or paid.
create or replace function public.my_packages()
returns table (id uuid, counsellor_id uuid, client_id uuid, name text, program text, sessions integer, child_sessions integer, parent_sessions integer,
  list_price integer, amount integer, state text, payment_id text, paid_on timestamptz, sessions_done integer, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select k.id, k.counsellor_id, k.client_id, k.name, k.program, k.total, k.child_sessions, k.parent_sessions, k.list_price, k.amount,
    case when k.paid then 'paid' when k.reported_at is not null then 'confirming' else 'due' end,
    k.payment_id, coalesce(k.reported_at, k.paid_at),
    (select count(*)::integer from public.bookings b where b.client_package_id = k.id and b.status = 'done'), k.created_at
  from public.client_packages k where public.is_my_package(k.id) order by k.created_at
$$;
revoke execute on function public.my_packages() from public, anon;
grant execute on function public.my_packages() to authenticated;

-- The unpaid package that holds back a session, or null. Sessions a parent booked were paid when booking, so they are never
-- held back. One the counsellor booked waits for its own package, or for the client's latest package if it has none.
create or replace function public.package_due_for(ref uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select k.id from public.bookings b
  cross join lateral (select * from public.client_packages c
    where c.counsellor_id = b.psychologist_id and c.client_id = coalesce(b.child_id, b.user_id)
      and (b.client_package_id is null or c.id = b.client_package_id)
    order by c.created_at desc limit 1) k
  where b.session_ref = ref and b.status = 'scheduled' and b.booked_by = 'counsellor'
    and not k.paid and k.reported_at is null and k.amount > 0
$$;
revoke execute on function public.package_due_for(uuid) from public, anon, authenticated;

create or replace function public.my_locked_sessions() returns table (session_ref uuid, package_id uuid)
language sql stable security definer set search_path = '' as $$
  select b.session_ref, d.id from public.bookings b, lateral (select public.package_due_for(b.session_ref) as id) d
  where b.user_id = auth.uid() and b.status = 'scheduled' and d.id is not null
$$;
revoke execute on function public.my_locked_sessions() from public, anon;
grant execute on function public.my_locked_sessions() to authenticated;

-- For the join link, which works without a login: only yes or no.
create or replace function public.session_is_locked(ref uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select public.package_due_for(ref) is not null $$;
revoke execute on function public.session_is_locked(uuid) from public;
grant execute on function public.session_is_locked(uuid) to anon, authenticated;

commit;
