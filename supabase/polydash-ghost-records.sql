-- PolyDash world-record ghost replays (default track)
create table if not exists public.polydash_ghost_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  track_key text not null default 'default-v1',
  score integer not null check (score > 0),
  replay jsonb not null,
  updated_at timestamptz not null default now(),
  constraint polydash_ghost_records_user_track_unique unique (user_id, track_key)
);
alter table public.polydash_ghost_records enable row level security;
drop policy if exists "PolyDash ghosts are publicly readable" on public.polydash_ghost_records;
create policy "PolyDash ghosts are publicly readable"
  on public.polydash_ghost_records for select using (true);
drop policy if exists "Players can insert their own PolyDash ghost" on public.polydash_ghost_records;
create policy "Players can insert their own PolyDash ghost"
  on public.polydash_ghost_records for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "Players can update their own PolyDash ghost" on public.polydash_ghost_records;
create policy "Players can update their own PolyDash ghost"
  on public.polydash_ghost_records for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select on public.polydash_ghost_records to anon, authenticated;
grant insert, update on public.polydash_ghost_records to authenticated;
