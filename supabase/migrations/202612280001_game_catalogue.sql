-- Slungus custom game catalogue. Run this in Supabase SQL Editor.
create table if not exists public.sl_game_catalogue (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 70),
  url text not null check (char_length(url) between 1 and 500),
  description text not null default '' check (char_length(description) <= 240),
  category text not null default 'Arcade' check (char_length(category) <= 35),
  creator text not null default 'COMMUNITY GAME' check (char_length(creator) <= 50),
  icon_url text,
  created_at timestamptz not null default now()
);
alter table public.sl_game_catalogue enable row level security;
drop policy if exists "Anyone can read Slungus game catalogue" on public.sl_game_catalogue;
create policy "Anyone can read Slungus game catalogue" on public.sl_game_catalogue for select to anon, authenticated using (true);
revoke all on public.sl_game_catalogue from anon, authenticated;
grant select on public.sl_game_catalogue to anon, authenticated;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('slungus-game-icons','slungus-game-icons',true,2097152,array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do update set public=true,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp','image/gif'];
-- Writes are performed only by the Edge Function using the service-role key.
