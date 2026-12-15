# Slungus Games

A community arcade for discovering, playing, and sharing browser games. PolyDash, a keyboard-driven time trial, is included out of the box.

## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm start
```

Open [http://localhost:3000](http://localhost:3000). Create an account to upload one `.html` game file (up to 5 MB). Accounts, sessions, and game listings are stored in SQLite; uploaded files are stored alongside the database in `data/games/`. Set `DB_PATH` to move the database and uploads to another persistent location.

## Deploy to Render

Create a Render Web Service from this repository. `render.yaml` configures the Node service, a persistent disk at `/var/data`, `DB_PATH`, and a generated `SESSION_SECRET`. The disk keeps the SQLite database and uploaded games across deploys. A persistent disk requires a paid Render instance.

## Game uploads

Uploaded games are served from a separate content route inside a sandboxed iframe, not from the arcade's origin context. The player adds a restrictive Content Security Policy; treat community HTML as untrusted regardless, since game scripts can still run within their isolated frame and make external requests.
