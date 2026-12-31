-- Indexes for the lookups the app makes that the earlier files did not cover.
-- Run after the other files (SQL Editor > paste > Run). Running it again changes nothing.
--
-- Already indexed by the earlier files: a team by its id (primary key), a person's team at log-in
-- (workspace_members.user_id), a team code (workspaces_join_code_idx), join attempts, profile pictures and
-- deletion marks (primary keys).

-- 1. Log-in and every access check (workspace_role, used by the row level security policies) look up a person's
--    membership by user_id and read its team and role. With both in the index, the answer comes from the index
--    alone, without reading the table. It replaces the plain user_id index from the first file.
create index if not exists workspace_members_user_role_idx
  on public.workspace_members (user_id) include (workspace_id, role);
drop index if exists public.workspace_members_user_idx;

-- 2. When an account is deleted for good, the teams it saved last have updated_by set to null. Without an index
--    that means reading every team.
create index if not exists workspaces_updated_by_idx
  on public.workspaces (updated_by) where updated_by is not null;

-- 3. The daily clean-up (purge_deleted_accounts) looks for marks older than 30 days.
create index if not exists account_deletions_requested_at_idx
  on public.account_deletions (requested_at);

-- Refresh the planner's statistics so it starts using the new indexes straight away.
analyze public.workspace_members;
analyze public.workspaces;
analyze public.account_deletions;
