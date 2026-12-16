# Slungus Games

A community arcade for discovering, playing, and sharing browser games. PolyDash, a keyboard-driven time trial, is included out of the box.

The home page organizes games into Racing, Action, Puzzle, and Arcade categories. PolyDash is listed under Racing; newly uploaded games can be assigned a category and the category filters show an empty state until more games are added.

## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm start
```

Open [http://localhost:3000](http://localhost:3000). Create an account to upload one `.html` game file (up to 5 MB) and choose its category. Accounts, sessions, categories, and game listings are stored in SQLite; uploaded files are stored alongside the database in `data/games/`. Set `DB_PATH` to move the database and uploads to another persistent location.

## Deploy the static arcade to GitHub Pages

GitHub Pages publishes the files in `public/`; the included GitHub Actions workflow deploys them whenever you push to `main` and attempts to enable Pages on its first run. If that first run cannot enable Pages, open **Settings → Pages** and choose **GitHub Actions** as the build and deployment source, then rerun the workflow. The site will then be available at `https://chdmi1.github.io/slungus-games/`. PolyDash loads Three.js and cannon-es from jsDelivr, so players need an internet connection to those CDN files.

Pages serves static files only. PolyDash and the static arcade listing work there, but accounts, uploads, and community games need the Node.js server and SQLite database; those features will not work on Pages. The existing Render deployment configuration is still in the repository for running those server features.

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
