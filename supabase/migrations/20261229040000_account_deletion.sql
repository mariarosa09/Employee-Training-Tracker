-- Delete account, with 30 days to change your mind.
-- Run after the other files (SQL Editor > paste > Run). Running it again changes nothing.
--
-- 1. Account > Delete account calls request_account_deletion(): the account is marked, and the person is signed out.
-- 2. Logging in within 30 days calls revive_account(), which removes the mark: the account is back as it was.
-- 3. Once a day, purge_deleted_accounts() deletes accounts marked more than 30 days ago, for good: the login,
--    the profile picture and team memberships. A team the person owned passes to its longest-standing member
--    (editors first); a team with nobody else in it is deleted with its records.
-- Step 3 needs pg_cron (Supabase > Integrations > Cron). This file turns it on; if that is not allowed in your
-- project, turn on Cron there and run this file again.

create table if not exists public.account_deletions (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  requested_at timestamptz not null default now()
);
alter table public.account_deletions enable row level security;
-- No policies: only the functions below read or change this table.
revoke all on public.account_deletions from anon, authenticated;

create or replace function public.request_account_deletion() returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare v_at timestamptz;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if coalesce((select (raw_user_meta_data ->> 'test')::boolean from auth.users where id = auth.uid()), false) then
    raise exception 'The shared test account cannot be deleted.';
  end if;
  insert into public.account_deletions (user_id) values (auth.uid())
    on conflict (user_id) do update set requested_at = public.account_deletions.requested_at
    returning requested_at into v_at;
  return v_at + interval '30 days'; -- when the account is deleted for good
end $$;

-- Called after every log-in: 'active', 'restored' (the deletion is cancelled) or 'deleted' (the 30 days are over).
create or replace function public.revive_account() returns text
language plpgsql security definer set search_path = '' as $$
declare v_at timestamptz;
begin
  if auth.uid() is null then return 'active'; end if;
  select requested_at into v_at from public.account_deletions where user_id = auth.uid();
  if v_at is null then return 'active'; end if;
  if v_at < now() - interval '30 days' then return 'deleted'; end if;
  delete from public.account_deletions where user_id = auth.uid();
  return 'restored';
end $$;

create or replace function public.purge_deleted_accounts() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record; w record; v_next uuid; n integer := 0;
begin
  for r in select user_id from public.account_deletions where requested_at < now() - interval '30 days' loop
    for w in select workspace_id from public.workspace_members where user_id = r.user_id and role = 'owner' loop
      select user_id into v_next from public.workspace_members
       where workspace_id = w.workspace_id and user_id <> r.user_id
       order by (role = 'editor') desc, added_at limit 1;
      if v_next is null then
        delete from public.workspaces where id = w.workspace_id;
      else
        update public.workspace_members set role = 'owner' where workspace_id = w.workspace_id and user_id = v_next;
      end if;
    end loop;
    delete from auth.users where id = r.user_id; -- memberships, picture and this mark go with it (on delete cascade)
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.request_account_deletion() from public, anon;
revoke all on function public.revive_account() from public, anon;
revoke all on function public.purge_deleted_accounts() from public, anon, authenticated;
grant execute on function public.request_account_deletion() to authenticated;
grant execute on function public.revive_account() to authenticated;

-- Every day at 03:17 (UTC): delete the accounts whose 30 days are over.
do $$
begin
  execute 'create extension if not exists pg_cron with schema pg_catalog';
  perform cron.schedule('purge-deleted-accounts', '17 3 * * *', 'select public.purge_deleted_accounts()');
exception when others then
  raise notice 'The daily clean-up could not be scheduled (%). Turn on Supabase > Integrations > Cron, then run this file again.', sqlerrm;
end $$;
