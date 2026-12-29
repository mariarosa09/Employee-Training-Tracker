-- Profile pictures: one small picture per account, shown on the Account button and in the Account dialog.
-- Run after the other files (SQL Editor > paste > Run). Running it again changes nothing.
--
-- The app shrinks each picture to a 256 x 256 JPEG before saving it here, so a row stays small.
-- Each person can read, add, change and remove only their own picture.

create table if not exists public.account_photos (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  photo      text not null check (photo like 'data:image/jpeg;base64,%' and length(photo) <= 200000),
  updated_at timestamptz not null default now()
);

alter table public.account_photos enable row level security;

drop policy if exists "own photo: read" on public.account_photos;
drop policy if exists "own photo: add" on public.account_photos;
drop policy if exists "own photo: change" on public.account_photos;
drop policy if exists "own photo: remove" on public.account_photos;

create policy "own photo: read" on public.account_photos for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own photo: add" on public.account_photos for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "own photo: change" on public.account_photos for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own photo: remove" on public.account_photos for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.account_photos from anon;
grant select, insert, update, delete on public.account_photos to authenticated;
