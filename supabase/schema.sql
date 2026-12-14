-- Run this once in Supabase: SQL Editor > New query > paste > Run.

create table if not exists public.stories (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null default 'Untitled story',
  data       jsonb not null default '{}'::jsonb,
  is_public  boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists stories_owner_idx on public.stories(owner, updated_at desc);

create table if not exists public.comments (
  id          uuid primary key default gen_random_uuid(),
  story_id    uuid not null references public.stories(id) on delete cascade,
  user_id     uuid references auth.users(id) on delete set null,
  author_name text not null check (char_length(author_name) between 1 and 45),
  body        text not null check (char_length(body) between 1 and 1000),
  created_at  timestamptz not null default now(),
  card        text check (char_length(card) <= 40),   -- id of the scene/marker the note is stuck to (null = board)
  ax          real,                                    -- offset from that card, or board position if card is null
  ay          real
);
create index if not exists comments_story_idx on public.comments(story_id, created_at);

alter table public.stories  enable row level security;
alter table public.comments enable row level security;

-- Stories: owners have full control; anyone can read stories marked public.
drop policy if exists "owner full access" on public.stories;
create policy "owner full access" on public.stories
  for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());

drop policy if exists "public stories are readable" on public.stories;
create policy "public stories are readable" on public.stories
  for select to anon, authenticated
  using (is_public);

-- Comments: readable and postable (logged in or guest) on public stories and on your own.
drop policy if exists "read comments" on public.comments;
create policy "read comments" on public.comments
  for select to anon, authenticated
  using (exists (select 1 from public.stories s
                 where s.id = story_id and (s.is_public or s.owner = auth.uid())));

drop policy if exists "post comments" on public.comments;
create policy "post comments" on public.comments
  for insert to anon, authenticated
  with check (exists (select 1 from public.stories s
                      where s.id = story_id and (s.is_public or s.owner = auth.uid())));

-- Delete: your own comments, or any comment on a story you own.
drop policy if exists "delete comments" on public.comments;
create policy "delete comments" on public.comments
  for delete to authenticated
  using (user_id = auth.uid()
         or exists (select 1 from public.stories s where s.id = story_id and s.owner = auth.uid()));

-- Server-side author naming so nobody can impersonate another user.
create or replace function public.set_comment_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.user_id := auth.uid();
    new.author_name := coalesce(
      (select raw_user_meta_data->>'username' from auth.users where id = auth.uid()),
      new.author_name);
  else
    new.user_id := null;
    new.author_name := left(new.author_name, 30) || ' (guest)';
  end if;
  return new;
end $$;
drop trigger if exists comment_author on public.comments;
create trigger comment_author before insert on public.comments
  for each row execute function public.set_comment_author();

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists stories_touch on public.stories;
create trigger stories_touch before update on public.stories
  for each row execute function public.touch_updated_at();

-- Lets the “invited to comment on X by Y” popup show who shared a story (only for public stories or your own).
create or replace function public.story_owner(sid uuid) returns text
language sql stable security definer set search_path = public as $$
  select u.raw_user_meta_data->>'username'
  from public.stories s join auth.users u on u.id = s.owner
  where s.id = sid and (s.is_public or s.owner = auth.uid());
$$;
grant execute on function public.story_owner(uuid) to anon, authenticated;
