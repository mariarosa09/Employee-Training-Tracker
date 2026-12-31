-- Employee photos and resume files in Supabase Storage instead of inside the records.
-- Run after the other files (SQL Editor > paste > Run). Running it again changes nothing.
--
-- Each team has a folder in the private bucket team-files: "<team id>/photos/..." and "<team id>/files/...".
-- Members of a team can open its files; owners and editors can add and remove them. Nobody else can, and there
-- are no public links: the app shows photos through signed links that stop working after 12 hours.
-- Until this file has been run, the app keeps photos and files inside the records, as before. After it has run,
-- they move to Storage the next time an owner or editor opens the team.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('team-files', 'team-files', false, 3145728, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'application/pdf', 'application/msword', 'application/rtf', 'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- The caller's role in the team a file belongs to (the first folder of its path), or null.
create or replace function public.team_file_role(p_name text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_team uuid;
begin
  begin
    v_team := (storage.foldername(p_name))[1]::uuid;
  exception when others then
    return null; -- not a team folder
  end;
  return (select role from public.workspace_members where workspace_id = v_team and user_id = auth.uid());
end $$;
revoke all on function public.team_file_role(text) from public, anon;
grant execute on function public.team_file_role(text) to authenticated;

drop policy if exists "team files: members open" on storage.objects;
drop policy if exists "team files: editors add" on storage.objects;
drop policy if exists "team files: editors change" on storage.objects;
drop policy if exists "team files: editors remove" on storage.objects;

create policy "team files: members open" on storage.objects for select to authenticated
  using (bucket_id = 'team-files' and public.team_file_role(name) is not null);
create policy "team files: editors add" on storage.objects for insert to authenticated
  with check (bucket_id = 'team-files' and (storage.foldername(name))[2] in ('photos', 'files')
              and public.team_file_role(name) in ('owner', 'editor'));
create policy "team files: editors change" on storage.objects for update to authenticated
  using (bucket_id = 'team-files' and public.team_file_role(name) in ('owner', 'editor'))
  with check (bucket_id = 'team-files' and public.team_file_role(name) in ('owner', 'editor'));
create policy "team files: editors remove" on storage.objects for delete to authenticated
  using (bucket_id = 'team-files' and public.team_file_role(name) in ('owner', 'editor'));
