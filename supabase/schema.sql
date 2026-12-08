-- Run once in the Supabase SQL editor.

create table if not exists public.user_shows (
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  show_id   integer not null,          -- TVmaze show id
  name      text not null,
  image     text,
  added_at  timestamptz not null default now(),
  primary key (user_id, show_id)
);

alter table public.user_shows enable row level security;

-- Each signed-in user can only see and change their own rows.
drop policy if exists "Users manage their own shows" on public.user_shows;
create policy "Users manage their own shows"
  on public.user_shows for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
