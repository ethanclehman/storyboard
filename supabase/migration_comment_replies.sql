-- Run once in the Supabase SQL Editor to allow replies to comments.
alter table public.comments
  add column if not exists parent uuid references public.comments(id) on delete cascade;
create index if not exists comments_parent_idx on public.comments(parent);
