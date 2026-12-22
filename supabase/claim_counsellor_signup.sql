-- Run once in Supabase > SQL Editor. Safe to run again. It changes no table and no trigger.
--
-- Google sign-ups can't send signup_source, so handle_new_user() files them under user_profiles.
-- The counsellor app calls this on a first login, which moves that brand-new account to
-- counseller_profiles. It only ever acts on the caller's own account, and only if that account:
--   * was created with Google in the last 10 minutes,
--   * has no signup_source, and
--   * has no counseller_profiles row yet.
-- FirstSkill never calls it. Returns true if the account was moved.

create or replace function public.claim_counsellor_signup()
returns boolean
language plpgsql
security definer
set search_path to ''
as $$
declare
  account auth.users;
begin
  select * into account from auth.users where id = auth.uid();

  if account.id is null
    or account.created_at < now() - interval '10 minutes'
    or account.raw_app_meta_data->>'provider' is distinct from 'google'
    or account.raw_user_meta_data->>'signup_source' is not null
    or exists (select 1 from public.counseller_profiles where user_id = account.id)
  then
    return false;
  end if;

  insert into public.counseller_profiles (user_id, name, image_url)
  values (
    account.id,
    coalesce(account.raw_user_meta_data->>'full_name', account.raw_user_meta_data->>'name', split_part(account.email, '@', 1)),
    account.raw_user_meta_data->>'avatar_url'
  )
  on conflict (user_id) do nothing;

  delete from public.user_profiles where id = account.id;
  return true;
end;
$$;

revoke all on function public.claim_counsellor_signup() from public, anon;
grant execute on function public.claim_counsellor_signup() to authenticated;

notify pgrst, 'reload schema';
