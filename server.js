require('dotenv').config();

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const express = require('express');
const session = require('express-session');
const { rateLimit } = require('express-rate-limit');
const helmet = require('helmet');
const multer = require('multer');
const { db, SQLiteSessionStore } = require('./db');

const app = express();
const port = Number(process.env.PORT) || 3000;
const publicDirectory = path.join(__dirname, 'public');
const gamesDirectory = path.join(publicDirectory, 'games');
const uploadPassword = process.env.UPLOAD_PASSWORD || 'slungus';
const sessionSecret = process.env.SESSION_SECRET;

if (process.env.NODE_ENV === 'production' && !sessionSecret) {
  throw new Error('SESSION_SECRET must be set in production.');
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    if (path.extname(file.originalname).toLowerCase() !== '.html') {
      return callback(new Error('Please choose an .html file.'));
    }
    callback(null, true);
  }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false
});

const GAME_CONTENT_SECURITY_POLICY = [
  "sandbox allow-scripts",
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval' https: http: data: blob:",
  "style-src 'unsafe-inline' https: http: data:",
  "img-src https: http: data: blob:",
  "font-src https: http: data:",
  "media-src https: http: data: blob:",
  "connect-src https: http:",
  "manifest-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'"
].join('; ');

app.disable('x-powered-by');
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '16kb' }));
app.use(session({
  name: 'slungus.sid',
  secret: sessionSecret || crypto.randomBytes(32).toString('hex'),
  store: new SQLiteSessionStore(),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 24 * 60 * 60 * 1000
  }
}));

const userById = db.prepare('SELECT id, username FROM users WHERE id = ?');
const gamesList = db.prepare(`
  SELECT games.id, games.title, games.description, games.created_at,
         users.username AS creator
  FROM games JOIN users ON users.id = games.owner_id
  ORDER BY games.created_at DESC, games.id DESC
`);

function requireAuth(req, res, next) {
  const user = req.session.userId && userById.get(req.session.userId);
  if (!user) return res.status(401).json({ error: 'Please log in to continue.' });
  req.user = user;
  next();
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => error ? reject(error) : resolve());
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => error ? reject(error) : resolve());
  });
}

function constantTimeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length &&
    crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

app.get('/', (req, res) => res.sendFile(path.join(publicDirectory, 'index.html')));
app.get('/login', (req, res) => res.sendFile(path.join(publicDirectory, 'login.html')));
app.get('/signup', (req, res) => res.sendFile(path.join(publicDirectory, 'signup.html')));
app.get('/upload', (req, res) => res.sendFile(path.join(publicDirectory, 'upload.html')));
app.get('/style.css', (req, res) => res.sendFile(path.join(publicDirectory, 'style.css')));
app.get('/app.js', (req, res) => res.sendFile(path.join(publicDirectory, 'app.js')));

app.get('/api/games', (req, res) => {
  res.json(gamesList.all());
});

app.get('/api/me', (req, res) => {
  const user = req.session.userId && userById.get(req.session.userId);
  res.json({ user: user || null });
});

app.post('/api/signup', authLimiter, async (req, res) => {
  const body = req.body || {};
  const username = typeof body.username === 'string'
    ? body.username.trim()
    : '';
  const password = typeof body.password === 'string'
    ? body.password
    : '';

  if (!/^[a-zA-Z0-9_-]{3,24}$/.test(username)) {
    return res.status(400).json({
      error: 'Username must be 3–24 characters (letters, numbers, _ or -).'
    });
  }
  if (password.length < 10 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be 10–128 characters.' });
  }

  let result;
  try {
    const passwordHash = bcrypt.hashSync(password, 12);
    result = db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
      .run(username, passwordHash);
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'That username is already taken.' });
    }
    throw error;
  }

  await regenerateSession(req);
  req.session.userId = Number(result.lastInsertRowid);
  await saveSession(req);
  res.status(201).json({ user: { id: Number(result.lastInsertRowid), username } });
});

app.post('/api/login', authLimiter, async (req, res) => {
  const body = req.body || {};
  const username = typeof body.username === 'string'
    ? body.username.trim()
    : '';
  const password = typeof body.password === 'string'
    ? body.password
    : '';
  const user = db.prepare('SELECT id, username, password_hash FROM users WHERE username = ?')
    .get(username);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect username or password.' });
  }

  await regenerateSession(req);
  req.session.userId = user.id;
  await saveSession(req);
  res.json({ user: { id: user.id, username: user.username } });
});

app.post('/api/logout', (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('slungus.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production'
    });
    res.status(204).end();
  });
});

app.post('/api/games', requireAuth, upload.single('gameFile'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose an HTML game to upload.' });

  const body = req.body || {};
  const providedPassword = typeof body.uploadPassword === 'string'
    ? body.uploadPassword
    : '';
  if (!constantTimeEqual(providedPassword, uploadPassword)) {
    return res.status(403).json({ error: 'The upload password is incorrect.' });
  }

  let html;
  try {
    html = new TextDecoder('utf-8', { fatal: true }).decode(req.file.buffer);
  } catch {
    return res.status(400).json({ error: 'The HTML file must use UTF-8 encoding.' });
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string'
    ? body.description.trim()
    : '';
  if (!title || title.length > 80) {
    return res.status(400).json({ error: 'Title must be 1–80 characters.' });
  }
  if (description.length > 300) {
    return res.status(400).json({ error: 'Description must be 300 characters or fewer.' });
  }

  await fs.mkdir(gamesDirectory, { recursive: true });
  const fileName = `${crypto.randomUUID()}.html`;
  const filePath = path.join(gamesDirectory, fileName);
  await fs.writeFile(filePath, html, { flag: 'wx' });

  try {
    const result = db.prepare(`
      INSERT INTO games (title, description, file_name, owner_id)
      VALUES (?, ?, ?, ?)
    `).run(title, description, fileName, req.user.id);
    res.status(201).json({ id: Number(result.lastInsertRowid), title });
  } catch (error) {
    await fs.unlink(filePath);
    throw error;
  }
});

app.get('/play/:id', (req, res, next) => {
  const game = db.prepare('SELECT id, title FROM games WHERE id = ?')
    .get(req.params.id);
  if (!game) return res.status(404).send('Game not found.');

  const title = escapeHtml(game.title);
  res.type('html').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#090b12">
  <title>${title} — Slungus Games</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body class="play-page">
  <header class="play-bar">
    <a class="brand brand-small" href="/">SLUNGUS<span>GAMES</span></a>
    <h1>${title}</h1>
    <a class="button button-quiet" href="/">Back to games</a>
  </header>
  <main class="game-stage">
    <iframe class="game-frame" src="/game-file/${game.id}" title="${title}"
      sandbox="allow-scripts" allow="fullscreen"></iframe>
  </main>
</body>
</html>`);
});

app.get('/game-file/:id', (req, res, next) => {
  const game = db.prepare('SELECT file_name FROM games WHERE id = ?')
    .get(req.params.id);
  if (!game) return res.status(404).send('Game not found.');

  res.set({
    'Content-Security-Policy': GAME_CONTENT_SECURITY_POLICY,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.sendFile(path.join(gamesDirectory, game.file_name), (error) => {
    if (error && !res.headersSent) next(error);
  });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'HTML files must be 5 MB or smaller.'
      : 'The upload could not be processed.';
    return res.status(400).json({ error: message });
  }
  if (error.message === 'Please choose an .html file.') {
    return res.status(400).json({ error: error.message });
  }

  console.error(error);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

app.listen(port, () => {
  console.log(`Slungus Games is listening on port ${port}`);
});
