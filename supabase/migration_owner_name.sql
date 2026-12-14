-- Run once in the Supabase SQL Editor.

-- Lets the “invited to comment on X by Y” popup show who shared a story (only for public stories or your own).
create or replace function public.story_owner(sid uuid) returns text
language sql stable security definer set search_path = public as $$
  select u.raw_user_meta_data->>'username'
  from public.stories s join auth.users u on u.id = s.owner
  where s.id = sid and (s.is_public or s.owner = auth.uid());
$$;
grant execute on function public.story_owner(uuid) to anon, authenticated;
