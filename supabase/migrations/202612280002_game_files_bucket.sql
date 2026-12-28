-- Public bucket for uploaded HTML and ZIP-extracted Slungus games.
-- Each file is limited to 4 MB; the panel limits each game to 30 MB total.
insert into storage.buckets (id, name, public, file_size_limit)
values ('slungus-game-files', 'slungus-game-files', true, 4194304)
on conflict (id) do update
set public = true, file_size_limit = 4194304;

-- No browser write policies are added. Uploads go through the authenticated
-- slungus-game-admin Edge Function using the service-role key.
