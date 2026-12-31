-- People who join a team with its code start as viewers: they can read the records, not change them.
-- They can ask for edit access under Account, and an owner allows it on the Team Members screen.
-- Run after 20261231030000_team_requests.sql (SQL Editor > paste > Run). Running it again changes nothing.
-- People already in a team keep the access they have.

-- The same function as before, except for the role at the end. Returns 'joined', 'already' (already in a team),
-- 'wrong' (no team uses that code) or 'too-many' (5 wrong codes in 15 minutes).
create or replace function public.join_workspace(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare ws uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.workspace_members where user_id = auth.uid()) then return 'already'; end if;
  if (select count(*) from public.join_attempts where user_id = auth.uid() and at > now() - interval '15 minutes') >= 5 then
    return 'too-many';
  end if;
  select id into ws from public.workspaces where lower(join_code) = lower(btrim(p_code));
  if ws is null then
    insert into public.join_attempts (user_id) values (auth.uid());
    return 'wrong';
  end if;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, auth.uid(), 'viewer');
  delete from public.join_attempts where user_id = auth.uid();
  return 'joined';
end $$;

revoke all on function public.join_workspace(text) from public, anon;
grant execute on function public.join_workspace(text) to authenticated;
