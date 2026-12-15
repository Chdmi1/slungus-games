# Slungus Games

A dark-themed community arcade for browser games made with Node.js, Express, and SQLite.

## Run locally

Requires Node.js 18 or newer.

```sh
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). The default upload password is `slungus`; set `UPLOAD_PASSWORD` to change it. Users, games, and sessions are stored in SQLite at `data/slungus.sqlite`, and uploaded UTF-8 HTML files are stored in `public/games/`. Set `DB_PATH` to choose another database location.

## Production and hosting

Deploy the Express server to Render or another Node.js host. GitHub Pages only serves static files and cannot run this backend; use it for the source repository, not as the application server. On Render, add a persistent disk and set `DB_PATH` to a location on that disk so the database and uploaded games survive restarts or redeploys.

Set `SESSION_SECRET` to a long, random secret and set `UPLOAD_PASSWORD` to a private value in the host's environment settings. HTTPS is required in production for secure session cookies. The application rejects production startup if `SESSION_SECRET` is missing.

## Upload and game isolation

Account passwords are bcrypt-hashed, and sessions are stored in SQLite. Uploads require an account and the upload password; only `.html` files up to 5 MB are accepted. Games run in a sandboxed iframe with a restrictive Content Security Policy. Treat community HTML as untrusted: the sandbox prevents access to the parent page and its session, but published games can still execute scripts inside their isolated frame and may request external resources.
