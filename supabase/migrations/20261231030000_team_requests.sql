-- Edit requests, more than one owner, and news about who joined.
-- Run after 20261231020000_team_members.sql (SQL Editor > paste > Run). Running it again changes nothing.
--
-- - A viewer can ask for edit access; an owner allows or declines it on the Team Members screen.
-- - An owner can make other people owners too. Owners can change or remove each other, but never themselves,
--   so a team always keeps at least one owner.
-- - Owners see who joined since they last opened Team Members.
-- What people start as when they join is set in 20261231040000_join_as_viewer.sql.

alter table public.workspace_members add column if not exists edit_requested_at timestamptz;
-- Up to when this owner has seen who joined. People already in the team when this file is run do not count as new.
alter table public.workspace_members add column if not exists members_seen_at timestamptz not null default now();

-- For changes: locks the team first, then checks that the caller (still) owns it. Two owners who remove each
-- other at the same moment therefore take turns, and the second one is refused.
create or replace function public.owned_team_locked() returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_team uuid := public.owned_team();
begin
  perform 1 from public.workspaces where id = v_team for update;
  return public.owned_team();
end $$;

-- The list now also says who asked for edit access and who is new.
drop function if exists public.team_members();
create function public.team_members()
returns table (user_id uuid, name text, email text, role text, added_at timestamptz, edit_requested_at timestamptz, is_new boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_team uuid := public.owned_team();
  v_seen timestamptz;
begin
  select m.members_seen_at into v_seen from public.workspace_members m where m.workspace_id = v_team and m.user_id = auth.uid();
  return query
    select m.user_id,
           coalesce(nullif(btrim(u.raw_user_meta_data ->> 'name'), ''), nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), ''),
           u.email::text, m.role, m.added_at,
           case when m.role = 'viewer' then m.edit_requested_at end,
           m.user_id <> auth.uid() and m.added_at > v_seen
      from public.workspace_members m join auth.users u on u.id = m.user_id
     where m.workspace_id = v_team
     order by (m.role = 'viewer' and m.edit_requested_at is not null) desc, (m.role = 'owner') desc, 2, 3;
end $$;

-- The caller has seen everyone who joined up to p_until (the newest person on their list).
create or replace function public.team_seen(p_until timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.workspace_members set members_seen_at = greatest(members_seen_at, least(p_until, now()))
   where user_id = auth.uid() and role = 'owner';
end $$;

-- Set a member's access: 'owner', 'editor' or 'viewer'. This also answers a request for edit access.
create or replace function public.set_member_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_team uuid := public.owned_team_locked();
begin
  if p_role is null or p_role not in ('owner', 'editor', 'viewer') then raise exception 'Access must be owner, editor or viewer.'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own access. Ask another owner.'; end if;
  update public.workspace_members
     set role = p_role, edit_requested_at = null,
         members_seen_at = case when p_role = 'owner' and role <> 'owner' then now() else members_seen_at end
   where workspace_id = v_team and user_id = p_user;
  if not found then raise exception 'That person is no longer in your team.'; end if;
end $$;

create or replace function public.remove_member(p_user uuid, p_new_code text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_team uuid := public.owned_team_locked();
begin
  if p_user = auth.uid() then raise exception 'You cannot remove yourself. Ask another owner.'; end if;
  delete from public.workspace_members where workspace_id = v_team and user_id = p_user;
  if not found then raise exception 'That person is no longer in your team.'; end if;
  if p_new_code is not null then perform public.set_join_code(p_new_code); end if;
end $$;

-- A viewer asks for edit access. Asking again while a request is waiting changes nothing.
create or replace function public.request_edit_access() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.workspace_members set edit_requested_at = coalesce(edit_requested_at, now())
   where user_id = auth.uid() and role = 'viewer';
  if not found then raise exception 'Only a viewer can ask for edit access.'; end if;
end $$;

create or replace function public.decline_edit_access(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_team uuid := public.owned_team();
begin
  update public.workspace_members set edit_requested_at = null where workspace_id = v_team and user_id = p_user;
end $$;

-- As before, except that a team with another owner simply keeps that owner.
create or replace function public.purge_deleted_accounts() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record; w record; v_next uuid; n integer := 0;
begin
  for r in select user_id from public.account_deletions where requested_at < now() - interval '30 days' loop
    for w in select workspace_id from public.workspace_members where user_id = r.user_id and role = 'owner' loop
      select user_id into v_next from public.workspace_members
       where workspace_id = w.workspace_id and user_id <> r.user_id
       order by (role = 'owner') desc, (role = 'editor') desc, added_at limit 1;
      if v_next is null then
        delete from public.workspaces where id = w.workspace_id;
      else
        update public.workspace_members set role = 'owner', edit_requested_at = null where workspace_id = w.workspace_id and user_id = v_next;
      end if;
    end loop;
    delete from auth.users where id = r.user_id; -- memberships, picture and this mark go with it (on delete cascade)
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.owned_team_locked() from public, anon, authenticated;
revoke all on function public.purge_deleted_accounts() from public, anon, authenticated;
revoke all on function public.team_members() from public, anon;
revoke all on function public.team_seen(timestamptz) from public, anon;
revoke all on function public.set_member_role(uuid, text) from public, anon;
revoke all on function public.remove_member(uuid, text) from public, anon;
revoke all on function public.request_edit_access() from public, anon;
revoke all on function public.decline_edit_access(uuid) from public, anon;
grant execute on function public.team_members() to authenticated;
grant execute on function public.team_seen(timestamptz) to authenticated;
grant execute on function public.set_member_role(uuid, text) to authenticated;
grant execute on function public.remove_member(uuid, text) to authenticated;
grant execute on function public.request_edit_access() to authenticated;
grant execute on function public.decline_edit_access(uuid) to authenticated;
