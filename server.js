require('dotenv').config();

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const express = require('express');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const multer = require('multer');
const session = require('express-session');
const { db, SQLiteSessionStore } = require('./db');

const app = express();
const isProduction = process.env.NODE_ENV === 'production';
const sessionSecret = process.env.SESSION_SECRET;

if (isProduction && !sessionSecret) {
  throw new Error('SESSION_SECRET must be set in production.');
}

app.set('trust proxy', isProduction ? 1 : false);
app.use(helmet({
  originAgentCluster: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https:'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https:'],
      fontSrc: ["'self'", 'data:', 'https:'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'", 'https:', 'wss:'],
      frameSrc: ["'self'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: isProduction ? [] : null
    }
  }
}));
app.use(express.json({ limit: '16kb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  name: 'slungus.sid',
  secret: sessionSecret || crypto.randomBytes(32).toString('hex'),
  store: new SQLiteSessionStore(),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false
});
const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false
});
const uploadDirectory = path.join(path.dirname(process.env.DB_PATH || path.join(__dirname, 'data', 'slungus.sqlite')), 'games');
fs.mkdirSync(uploadDirectory, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    if (extension !== '.html' || !['text/html', 'application/xhtml+xml'].includes(file.mimetype)) {
      return callback(new Error('Upload one .html game file.'));
    }
    callback(null, true);
  }
});

const gameCategories = ['Racing', 'Action', 'Puzzle', 'Arcade'];

const builtInGame = {
  id: 'polydash',
  title: 'PolyDash — Time Trial',
  description: 'Race a low-poly circuit, hit every checkpoint, and chase your best time.',
  category: 'Racing',
  creator: 'Slungus Games',
  builtIn: true
};

function isValidUsername(username) {
  return typeof username === 'string' && /^[A-Za-z0-9_-]{3,24}$/.test(username);
}

function getPublicGame(row) {
  return {
    id: String(row.id),
    title: row.title,
    description: row.description,
    category: row.category,
    creator: row.creator,
    builtIn: false
  };
}

function findGame(id) {
  if (id === builtInGame.id) return builtInGame;
  const row = db.prepare(`
    SELECT games.id, games.title, games.description, games.file_name, users.username AS creator
    FROM games JOIN users ON users.id = games.owner_id
    WHERE games.id = ?
  `).get(Number(id));
  return row ? { ...getPublicGame(row), fileName: row.file_name } : null;
}

function requireUser(req, res, next) {
  const user = req.session.userId
    ? db.prepare('SELECT id, username FROM users WHERE id = ?').get(req.session.userId)
    : null;
  if (!user) return res.status(401).json({ error: 'Log in to continue.' });
  req.user = user;
  next();
}

app.get('/api/me', (req, res) => {
  const user = req.session.userId
    ? db.prepare('SELECT username FROM users WHERE id = ?').get(req.session.userId)
    : null;
  res.json({ user: user || null });
});

app.post('/api/signup', authLimiter, (req, res, next) => {
  const { username, password } = req.body || {};
  if (!isValidUsername(username)) {
    return res.status(400).json({ error: 'Username must be 3–24 characters using letters, numbers, _ or -.' });
  }
  if (typeof password !== 'string' || password.length < 10 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be between 10 and 128 characters.' });
  }
  try {
    const result = db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
      .run(username, bcrypt.hashSync(password, 12));
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.userId = Number(result.lastInsertRowid);
      res.status(201).json({ user: { username } });
    });
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'That username is already taken.' });
    }
    next(error);
  }
});

app.post('/api/login', authLimiter, (req, res, next) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Enter your username and password.' });
  }
  const user = db.prepare('SELECT id, username, password_hash FROM users WHERE username = ?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect username or password.' });
  }
  req.session.regenerate((error) => {
    if (error) return next(error);
    req.session.userId = user.id;
    res.json({ user: { username: user.username } });
  });
});

app.post('/api/logout', (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('slungus.sid');
    res.status(204).end();
  });
});

app.get('/api/games', (req, res) => {
  const rows = db.prepare(`
    SELECT games.id, games.title, games.description, games.category, users.username AS creator
    FROM games JOIN users ON users.id = games.owner_id
    ORDER BY games.created_at DESC, games.id DESC
  `).all();
  res.json([builtInGame, ...rows.map(getPublicGame)]);
});

app.get('/api/games/:id', (req, res) => {
  const game = findGame(req.params.id);
  if (!game) return res.status(404).json({ error: 'Game not found.' });
  res.json(game);
});

app.post('/api/games', requireUser, uploadLimiter, (req, res, next) => {
  upload.single('gameFile')(req, res, (error) => {
    if (error) {
      return res.status(400).json({ error: error.message });
    }
    const { title, description = '', category = 'Arcade' } = req.body || {};
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 80) {
      return res.status(400).json({ error: 'Enter a game title of up to 80 characters.' });
    }
    if (typeof description !== 'string' || description.length > 300) {
      return res.status(400).json({ error: 'Descriptions must be 300 characters or fewer.' });
    }
    if (typeof category !== 'string' || !gameCategories.includes(category)) {
      return res.status(400).json({ error: 'Choose a valid game category.' });
    }
    if (!req.file || !/<(?:!doctype\s+html|html)(?:\s|>)/i.test(req.file.buffer.toString('utf8', 0, 2048))) {
      return res.status(400).json({ error: 'The file must contain an HTML document.' });
    }
    const fileName = `${crypto.randomUUID()}.html`;
    const destination = path.join(uploadDirectory, fileName);
    try {
      fs.writeFileSync(destination, req.file.buffer, { flag: 'wx' });
      const result = db.prepare(`
        INSERT INTO games (title, description, category, file_name, owner_id)
        VALUES (?, ?, ?, ?, ?)
      `).run(title.trim(), description.trim(), category, fileName, req.user.id);
      res.status(201).json({ id: String(result.lastInsertRowid) });
    } catch (writeError) {
      fs.rmSync(destination, { force: true });
      next(writeError);
    }
  });
});

app.get('/play/:id', (req, res) => {
  if (!findGame(req.params.id)) return res.status(404).send('Game not found.');
  res.sendFile(path.join(__dirname, 'public', 'play.html'));
});

app.get('/game-content/:id', (req, res, next) => {
  const game = findGame(req.params.id);
  if (!game) return res.status(404).send('Game not found.');
  const filePath = game.builtIn
    ? path.join(__dirname, 'public', 'games', 'polydash.html')
    : path.join(uploadDirectory, game.fileName);
  res.set({
    'Content-Security-Policy': "default-src 'self' data: blob: https:; script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https:; font-src 'self' data: https:; connect-src 'self' https: wss:; frame-src https:; frame-ancestors 'self'; sandbox allow-scripts allow-pointer-lock allow-forms",
    'X-Content-Type-Options': 'nosniff'
  });
  res.sendFile(filePath, (error) => {
    if (error && !res.headersSent) next(error);
  });
});

app.get('/healthz', (req, res) => res.status(200).send('ok'));

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, '0.0.0.0', () => {
  console.log(`Slungus Games listening on port ${port}`);
});
