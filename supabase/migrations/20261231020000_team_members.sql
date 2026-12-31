-- Team Members screen: the team owner sees who is in the team, sets their access and removes people.
-- Run after the other files (SQL Editor > paste > Run). Running it again changes nothing.
--
-- Every function checks on the server that the caller owns the team, whatever the browser sends.
-- The owner's own row cannot be changed or removed here, so a team always keeps an owner.

-- The team the caller owns, or an error. Used only by the functions below.
create or replace function public.owned_team() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_team uuid;
begin
  select workspace_id into v_team from public.workspace_members where user_id = auth.uid() and role = 'owner' limit 1;
  if v_team is null then raise exception 'Only the team owner can manage members.'; end if;
  return v_team;
end $$;

-- Everyone in the caller's team: the owner first, then by name.
create or replace function public.team_members()
returns table (user_id uuid, name text, email text, role text, added_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_team uuid := public.owned_team();
begin
  return query
    select m.user_id,
           coalesce(nullif(btrim(u.raw_user_meta_data ->> 'name'), ''), nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), ''),
           u.email::text, m.role, m.added_at
      from public.workspace_members m join auth.users u on u.id = m.user_id
     where m.workspace_id = v_team
     order by (m.role = 'owner') desc, 2, 3;
end $$;

-- Set a member's access: 'editor' (can change records) or 'viewer' (can only read them).
create or replace function public.set_member_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_team uuid := public.owned_team();
begin
  if p_role is null or p_role not in ('editor', 'viewer') then raise exception 'Access must be editor or viewer.'; end if;
  update public.workspace_members set role = p_role
   where workspace_id = v_team and user_id = p_user and role <> 'owner';
  if not found then raise exception 'That person is no longer in your team.'; end if;
end $$;

-- Remove a member. With p_new_code the team code changes in the same step, so the person cannot join again
-- with the code they know: either both happen or neither.
create or replace function public.remove_member(p_user uuid, p_new_code text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_team uuid := public.owned_team();
begin
  delete from public.workspace_members
   where workspace_id = v_team and user_id = p_user and role <> 'owner';
  if not found then raise exception 'That person is no longer in your team.'; end if;
  if p_new_code is not null then perform public.set_join_code(p_new_code); end if;
end $$;

revoke all on function public.owned_team() from public, anon, authenticated;
revoke all on function public.team_members() from public, anon;
revoke all on function public.set_member_role(uuid, text) from public, anon;
revoke all on function public.remove_member(uuid, text) from public, anon;
grant execute on function public.team_members() to authenticated;
grant execute on function public.set_member_role(uuid, text) to authenticated;
grant execute on function public.remove_member(uuid, text) to authenticated;
