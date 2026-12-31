-- Leave a team (editors and viewers) and delete a team (owners).
-- Run after 20261231040000_join_as_viewer.sql (SQL Editor > paste > Run). Running it again changes nothing.
--
-- Leaving removes only the person's place in the team: their account, and the records they entered, stay.
-- Deleting removes the team with its records, team code and members' places. Everyone's accounts stay.
-- The app deletes the team's photos and resume files from Storage first, because SQL cannot do that.

create or replace function public.leave_team() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if coalesce((select (raw_user_meta_data ->> 'test')::boolean from auth.users where id = auth.uid()), false) then
    raise exception 'The shared test account cannot leave its team.';
  end if;
  delete from public.workspace_members where user_id = auth.uid() and role <> 'owner';
  if not found then
    if exists (select 1 from public.workspace_members where user_id = auth.uid()) then
      raise exception 'An owner cannot leave the team. Ask another owner to change your access first, or delete the team.';
    end if;
    raise exception 'You are no longer in a team.';
  end if;
end $$;

-- p_name: the team's name, typed by the owner to confirm. With p_check nothing is deleted: the app asks this
-- way first, so the files in Storage are only deleted when the team can be deleted too.
create or replace function public.delete_team(p_name text, p_check boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare v_team uuid := public.owned_team_locked();
begin
  if not exists (select 1 from public.workspaces where id = v_team and lower(btrim(name)) = lower(btrim(p_name))) then
    raise exception 'That is not the name of your team.';
  end if;
  if p_check then return; end if;
  delete from public.workspaces where id = v_team; -- the members' places go with it (on delete cascade)
end $$;

revoke all on function public.leave_team() from public, anon;
revoke all on function public.delete_team(text, boolean) from public, anon;
grant execute on function public.leave_team() to authenticated;
grant execute on function public.delete_team(text, boolean) to authenticated;
