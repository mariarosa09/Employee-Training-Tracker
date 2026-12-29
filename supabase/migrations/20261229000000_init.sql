-- Plant Construction Training Record and Resume Tracker: database for the Supabase backend.
-- Run once: Supabase dashboard > SQL Editor > paste this file > Run (or `npx supabase db push`).
--
-- One workspace holds all records as one JSON document. People see it only if they are members:
--   owner  - can read, change, and add members
--   editor - can read and change
--   viewer - can only read
-- Row level security (below) enforces this on the server, whatever the browser sends.

create table public.workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Plant Construction',
  data        jsonb not null,
  version     integer not null default 1,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users (id) on delete set null
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null check (role in ('owner', 'editor', 'viewer')),
  added_at     timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

-- Every save raises the version by one and records who saved. The app saves only if the version it
-- started from is still current, so two people saving at once cannot overwrite each other unnoticed.
create function public.workspaces_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version    := old.version + 1;
  new.updated_at := now();
  new.updated_by := auth.uid();
  new.id         := old.id; -- the id never changes
  return new;
end $$;
create trigger workspaces_touch before update on public.workspaces
  for each row execute function public.workspaces_touch();

-- Membership checks used by the policies. security definer avoids policy recursion on workspace_members.
create function public.workspace_role(p_workspace uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.workspace_members where workspace_id = p_workspace and user_id = auth.uid()
$$;

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

create policy "members read" on public.workspaces for select to authenticated
  using (public.workspace_role(id) is not null);
create policy "owners and editors change" on public.workspaces for update to authenticated
  using (public.workspace_role(id) in ('owner', 'editor'))
  with check (public.workspace_role(id) in ('owner', 'editor'));
-- No insert or delete policy: workspaces are created only by create_workspace() below,
-- and deleted only from the dashboard.

create policy "members see their workspace's members" on public.workspace_members for select to authenticated
  using (public.workspace_role(workspace_id) is not null);
-- No insert, update or delete policy: members are added with add_workspace_member() below.

-- First sign-in: make a workspace and its owner. Each person can own at most one workspace.
create function public.create_workspace(p_name text, p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare ws uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.workspace_members where user_id = auth.uid()) then
    raise exception 'This account already belongs to a workspace.';
  end if;
  insert into public.workspaces (name, data, updated_by) values (coalesce(nullif(p_name, ''), 'Plant Construction'), p_data, auth.uid())
    returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, auth.uid(), 'owner');
  return ws;
end $$;

-- Owners add a person who has already created an account (with the same email) to their workspace.
-- Run it from the SQL Editor while impersonating the owner, or call it from a future "Members" screen:
--   select public.add_workspace_member('person@example.com', 'editor');
create function public.add_workspace_member(p_email text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare ws uuid; person uuid;
begin
  select workspace_id into ws from public.workspace_members where user_id = auth.uid() and role = 'owner' limit 1;
  if ws is null then raise exception 'Only a workspace owner can add members.'; end if;
  if p_role not in ('editor', 'viewer') then raise exception 'Role must be editor or viewer.'; end if;
  select id into person from auth.users where lower(email) = lower(p_email);
  if person is null then raise exception 'No account uses that email yet. Ask them to create one first.'; end if;
  if exists (select 1 from public.workspace_members where user_id = person and workspace_id <> ws) then
    raise exception 'That person already belongs to another workspace.';
  end if;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, person, p_role)
    on conflict (workspace_id, user_id) do update set role = excluded.role where public.workspace_members.role <> 'owner';
end $$;

-- Only signed-in people may call these; nobody may call them without an account.
revoke all on function public.create_workspace(text, jsonb) from public, anon;
revoke all on function public.add_workspace_member(text, text) from public, anon;
revoke all on function public.workspace_role(uuid) from public, anon;
grant execute on function public.create_workspace(text, jsonb) to authenticated;
grant execute on function public.add_workspace_member(text, text) to authenticated;
grant execute on function public.workspace_role(uuid) to authenticated;
revoke all on public.workspaces, public.workspace_members from anon;
grant select, update (data) on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;

-- Live updates: changes saved by one person appear for the others (row level security still applies).
alter publication supabase_realtime add table public.workspaces;
