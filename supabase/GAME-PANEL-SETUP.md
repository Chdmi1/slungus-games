# Slungus game panel setup

The static panel and homepage integration are committed, but GitHub Pages cannot run the private admin API. Complete this one-time Supabase setup before using `https://slungus.net/panel/`.

## 1. Create the catalogue table and icon bucket

1. Open the Slungus project in the Supabase dashboard.
2. Open **SQL Editor**.
3. Run the complete contents of `supabase/migrations/202612280001_game_catalogue.sql`.

## 2. Deploy the private admin function

1. In Supabase, open **Edge Functions** and create a function named `slungus-game-admin`.
2. Paste the complete contents of `supabase/functions/slungus-game-admin/index.ts` into its editor and deploy it.
3. Open **Edge Function Secrets** (or Project Settings → Edge Functions → Secrets) and set:
   - `SLUNGUS_PANEL_PASSWORD`: a new, unique password for the panel. Do not reuse the password previously shared in chat.
   - `SLUNGUS_PANEL_SESSION_SECRET`: a long random secret (at least 32 random bytes, preferably 64 hex characters).
4. The Supabase URL and service-role key are normally injected into Edge Functions automatically as `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. If your project does not inject them, add those two values as secrets. Never put the service-role key in the website or GitHub.

## 3. Use the panel

After the function is deployed and the secrets are saved, open `https://slungus.net/panel/`. Sign in with the new panel password. Add a title, game URL, description and category; choose the Slungus icon or upload a PNG/JPG/WEBP/GIF icon (up to 2 MB). The homepage reads the public catalogue and displays custom games automatically.

## Security notes

- The admin password and session-signing secret are server-side Supabase secrets, not public website files.
- Public visitors can read the published game catalogue, but browser clients cannot insert, edit or delete catalogue rows.
- Only the Edge Function uses the service-role key for admin writes.
- The panel session expires after eight hours.
- GitHub Pages deployment of the front-end is automatic; Supabase SQL and Edge Function deployment are separate steps.
