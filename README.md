# Slungus Games

A community arcade for discovering and playing browser games. PolyDash, Mudwater: Sport Fishing, Neon Drift, and Tidecore are included in the static launcher.

[![Creative Commons Attribution 4.0 International](https://i.creativecommons.org/l/by/4.0/88x31.png)](https://creativecommons.org/licenses/by/4.0/)

Original content in this repository that is owned by Slungus Games is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Third-party games, code, and assets remain subject to their respective licences.

## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm start
```

Open [http://localhost:3000](http://localhost:3000). The homepage's local profile is stored in browser `localStorage`; the server-backed account, game-upload, and community listing APIs remain available separately. Server accounts, sessions, categories, and game listings are stored in SQLite; uploaded files are stored alongside the database in `data/games/`. Set `DB_PATH` to move the database and uploads to another persistent location.

## Deploy the static arcade to GitHub Pages

GitHub Pages publishes the files in `public/`; the included GitHub Actions workflow deploys them whenever you push to `main` and attempts to enable Pages on its first run. If that first run cannot enable Pages, open **Settings → Pages** and choose **GitHub Actions** as the build and deployment source, then rerun the workflow. The site will then be available at `https://chdmi1.github.io/slungus-games/`. The games load their engines and fonts from CDNs, so players need an internet connection to those services.

The Pages launcher provides local sign-up, login, guest play, and profile import/export using browser `localStorage`. Accounts and scores exist only in the current device/browser and are not secure server accounts; clearing browser data erases them. Use **Export Save (.json)** to back up or transfer a profile. The Pages version lists the HTML games included in `public/games/`; update the game cards in `public/index.html` and the score labels in `public/auth.js` when adding another static game. Uploads and community game storage still require the Node.js server and SQLite database, so those server features are not available on Pages. The existing Render deployment configuration remains available for running them.

Press `J` while playing a built-in game to open Slungus Chat. Chat uses the signed-in Slungus account and supports friend requests by username, direct messages, group chats, servers, and peer-to-peer voice calls in direct messages. Guests need to sign in or create an account before using it. Run `supabase/slungus-chat-setup.sql` in the Supabase SQL Editor after applying the chat schema to enable username lookup and atomic group/server creation. Voice calls require HTTPS, microphone permission, and a network that permits WebRTC traffic.

### Use a custom domain

1. In **Settings → Pages → Custom domain**, enter your domain (for example, `games.example.com`) and save it before changing DNS.
2. At your domain provider, add the record for your domain:
   - For a subdomain such as `games.example.com`, add a `CNAME` record with host `games` pointing to `chdmi1.github.io` (not the repository URL).
   - For an apex domain such as `example.com`, add these four `A` records for host `@`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, and `185.199.111.153`. Optional IPv6 `AAAA` records are `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, and `2606:50c0:8003::153`.
3. Remove conflicting default DNS records, wait for propagation (up to 24 hours), then return to **Settings → Pages** and enable **Enforce HTTPS** once GitHub marks it available.

Because this repository deploys through a custom GitHub Actions workflow, a `CNAME` file is not required; enter the hostname in **Settings → Pages** instead.

## Deploy the full community arcade to Render

Create a Render Web Service from this repository. `render.yaml` configures the Node service, a persistent disk at `/var/data`, `DB_PATH`, and a generated `SESSION_SECRET`. The disk keeps the SQLite database and uploaded games across deploys. A persistent disk requires a paid Render instance.

## Game uploads

Uploaded games are served from a separate content route inside a sandboxed iframe, not from the arcade's origin context. The player adds a restrictive Content Security Policy; treat community HTML as untrusted regardless, since game scripts can still run within their isolated frame and make external requests.
