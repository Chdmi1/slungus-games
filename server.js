require('dotenv').config();
const express = require('express');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const cloudinary = require('cloudinary').v2;
const fs = require('fs');
const path = require('path');

// --- Setup Cloudinary ---
cloudinary.config({ 
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME, 
  api_key: process.env.CLOUDINARY_API_KEY, 
  api_secret: process.env.CLOUDINARY_API_SECRET 
});

const app = express();
app.use(express.json());
app.use(express.static('public')); // Serve your HTML/CSS/JS

// --- SQLite Session Store ---
// This ensures login sessions persist even after server restarts
const store = new SQLiteStore({
  db: 'sessions.db',
  dir: './',
  table: 'sessions',
  interval: 120000
});

app.use(session({
  secret: process.env.SESSION_SECRET || 'default-secret-change-me',
  resave: false,
  saveUninitialized: true,
  store: store
}));

// --- Multer Config for Temporary Uploads ---
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = './uploads';
    if (!fs.existsSync(dir)){
      fs.mkdirSync(dir);
    }
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, `${uuidv4()}-${file.originalname}`);
  }
});
const upload = multer({ storage });

// --- In-Memory User Store (Simple for demo) ---
// In production, put this in SQLite too, but let's keep it simple first.
let users = []; 

// --- Routes ---

// Login Check Middleware
function isLoggedIn(req, res, next) {
  if (req.session.userId) return next();
  res.redirect('/login');
}

// Upload Route
app.post('/upload', isLoggedIn, upload.single('gameFile'), async (req, res) => {
  const password = req.body.uploadPassword;
  
  if (password !== 'slungus') {
    return res.send('<h1>Wrong Password!</h1><a href="/upload">Try Again</a>');
  }

  try {
    // Upload to Cloudinary
    const result = await cloudinary.uploader.upload(req.file.path, {
      resource_type: 'auto',
      folder: 'slungus-games'
    });

    // Save Game Info to Local JSON (Simple DB)
    const gamesFile = './games.json';
    let games = [];
    if (fs.existsSync(gamesFile)) {
      games = JSON.parse(fs.readFileSync(gamesFile));
    }
    
    games.unshift({
      id: uuidv4(),
      title: req.body.gameTitle || 'Untitled Game',
      url: result.secure_url,
      date: new Date().toISOString()
    });

    fs.writeFileSync(gamesFile, JSON.stringify(games, null, 2));

    // Clean up temp file
    fs.unlinkSync(req.file.path);

    res.redirect('/');
  } catch (error) {
    console.error(error);
    res.status(500).send('Upload failed');
  }
});

// Play Game
app.get('/play/:id', async (req, res) => {
  const gamesFile = './games.json';
  if (!fs.existsSync(gamesFile)) return res.status(404).send('No games found');
  
  const games = JSON.parse(fs.readFileSync(gamesFile));
  const game = games.find(g => g.id === req.params.id);
  
  if (!game) return res.status(404).send('Game not found');
  
  res.redirect(game.url);
});

// Home Page
app.get('/', (req, res) => {
  const gamesFile = './games.json';
  let games = [];
  if (fs.existsSync(gamesFile)) {
    games = JSON.parse(fs.readFileSync(gamesFile));
  }

  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Slungus Games</title>
      <style>
        body { background: #1a1a1a; color: white; font-family: sans-serif; padding: 20px; }
        .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 20px; }
        .card { background: #333; padding: 15px; border-radius: 8px; text-align: center; }
        .card h3 { margin: 0 0 10px 0; }
        a { color: #00ffcc; text-decoration: none; }
        button { background: #00ffcc; border: none; padding: 10px; cursor: pointer; border-radius: 5px; }
      </style>
    </head>
    <body>
      <h1>Slungus Games</h1>
      <div class="grid">
        ${games.map(g => `
          <div class="card">
            <h3>${g.title}</h3>
            <a href="/play/${g.id}">Play Now</a>
          </div>
        `).join('')}
      </div>
      <br>
      <a href="/upload"><button>Upload New Game</button></a>
    </body>
    </html>
  `);
});

// Simple Login/Signup Page (In-memory for now)
app.get('/login', (req, res) => {
  if (req.session.userId) return res.redirect('/');
  
  res.send(`
    <form method="POST" action="/login">
      Username: <input name="username"><br>
      Password: <input type="password" name="password"><br>
      <button type="submit">Login</button>
    </form>
  `);
});

app.post('/login', (req, res) => {
  const { username, password } = req.body;
  // Simple check: if user exists in our array or create them
  let user = users.find(u => u.username === username && u.password === password);
  if (!user) {
    // Auto-register if not exists (for simplicity)
    user = { username, password };
    users.push(user);
  }
  req.session.userId = user.username;
  res.redirect('/');
});

app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

// Start Server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
