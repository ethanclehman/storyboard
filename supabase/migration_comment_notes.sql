-- Already ran schema.sql before? Run just this once in the Supabase SQL Editor.
alter table public.comments
  add column if not exists card text check (char_length(card) <= 40),
  add column if not exists ax real,
  add column if not exists ay real;
