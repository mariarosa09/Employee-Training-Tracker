-- Team codes: each person signs up with their own email, then joins a team by typing its code,
-- or creates a team and chooses its code. Run after 20261229000000_init.sql (SQL Editor > paste > Run).

alter table public.workspaces add column join_code text
  check (join_code is null or char_length(join_code) between 8 and 64);
-- Codes are compared without regard to capital letters, so "Plant-2026" and "plant-2026" are the same code.
create unique index workspaces_join_code_idx on public.workspaces (lower(join_code));

-- Wrong codes are counted per person, so codes cannot be guessed by trying many in a row.
create table public.join_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);
create index join_attempts_user_idx on public.join_attempts (user_id, at);
alter table public.join_attempts enable row level security; -- no policies: only the functions below touch it
revoke all on public.join_attempts from anon, authenticated;

-- Replaces the version without a code.
drop function if exists public.create_workspace(text, jsonb);

create function public.create_workspace(p_name text, p_code text, p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare ws uuid; code text := btrim(p_code);
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.workspace_members where user_id = auth.uid()) then
    raise exception 'This account already belongs to a team.';
  end if;
  if char_length(code) < 8 then raise exception 'The team code needs at least 8 characters.'; end if;
  if exists (select 1 from public.workspaces where lower(join_code) = lower(code)) then
    raise exception 'That team code is already taken. Choose a different one.';
  end if;
  insert into public.workspaces (name, join_code, data, updated_by)
    values (coalesce(nullif(btrim(p_name), ''), 'Plant Construction'), code, p_data, auth.uid())
    returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, auth.uid(), 'owner');
  return ws;
end $$;

-- Returns 'joined', 'already' (already in a team), 'wrong' (no team uses that code) or 'too-many'
-- (5 wrong codes in 15 minutes). It returns instead of raising, so the wrong attempt stays counted.
create function public.join_workspace(p_code text) returns text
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
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, auth.uid(), 'editor');
  delete from public.join_attempts where user_id = auth.uid();
  return 'joined';
end $$;

-- The team owner sets a new code (people already in the team stay in it).
create function public.set_join_code(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare ws uuid; code text := btrim(p_code);
begin
  select workspace_id into ws from public.workspace_members where user_id = auth.uid() and role = 'owner' limit 1;
  if ws is null then raise exception 'Only the team owner can change the team code.'; end if;
  if char_length(code) < 8 then raise exception 'The team code needs at least 8 characters.'; end if;
  if exists (select 1 from public.workspaces where lower(join_code) = lower(code) and id <> ws) then
    raise exception 'That team code is already taken. Choose a different one.';
  end if;
  update public.workspaces set join_code = code where id = ws;
end $$;

-- Only a change to the records counts as a save; changing the name or code keeps the version.
create or replace function public.workspaces_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.id := old.id; -- the id never changes
  if new.data is distinct from old.data then
    new.version    := old.version + 1;
    new.updated_at := now();
    new.updated_by := auth.uid();
  else
    new.version := old.version; new.updated_at := old.updated_at; new.updated_by := old.updated_by;
  end if;
  return new;
end $$;

revoke all on function public.create_workspace(text, text, jsonb) from public, anon;
revoke all on function public.join_workspace(text) from public, anon;
revoke all on function public.set_join_code(text) from public, anon;
grant execute on function public.create_workspace(text, text, jsonb) to authenticated;
grant execute on function public.join_workspace(text) to authenticated;
grant execute on function public.set_join_code(text) to authenticated;
