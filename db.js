const fs = require('node:fs');
const path = require('node:path');
const session = require('express-session');
const Database = require('better-sqlite3');

const databasePath =
  process.env.DB_PATH || path.join(__dirname, 'data', 'slungus.sqlite');
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

const db = new Database(databasePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Arcade',
    file_name TEXT NOT NULL UNIQUE,
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    sid TEXT PRIMARY KEY,
    sess TEXT NOT NULL,
    expired INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS sessions_expired_idx ON sessions(expired);
  CREATE INDEX IF NOT EXISTS games_created_at_idx ON games(created_at DESC);
`);

if (!db.pragma('table_info(games)').some((column) => column.name === 'category')) {
  db.exec("ALTER TABLE games ADD COLUMN category TEXT NOT NULL DEFAULT 'Arcade'");
}

class SQLiteSessionStore extends session.Store {
  get(sid, callback) {
    try {
      const row = db
        .prepare('SELECT sess, expired FROM sessions WHERE sid = ?')
        .get(sid);
      if (!row) return callback(null, null);
      if (row.expired <= Date.now()) {
        db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
        return callback(null, null);
      }
      callback(null, JSON.parse(row.sess));
    } catch (error) {
      callback(error);
    }
  }

  set(sid, sess, callback = () => {}) {
    try {
      const serialized = JSON.stringify(sess);
      const expiresAt = getExpiration(sess);
      db.prepare(`
        INSERT INTO sessions (sid, sess, expired) VALUES (?, ?, ?)
        ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expired = excluded.expired
      `).run(sid, serialized, expiresAt);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }

  touch(sid, sess, callback = () => {}) {
    try {
      db.prepare('UPDATE sessions SET expired = ? WHERE sid = ?')
        .run(getExpiration(sess), sid);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }

  destroy(sid, callback = () => {}) {
    try {
      db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }
}

function getExpiration(sess) {
  const expires = sess.cookie && sess.cookie.expires;
  if (expires) return new Date(expires).getTime();
  const maxAge = sess.cookie && sess.cookie.maxAge;
  return Date.now() + (Number.isFinite(maxAge) ? maxAge : 86400000);
}

const cleanupTimer = setInterval(() => {
  db.prepare('DELETE FROM sessions WHERE expired <= ?').run(Date.now());
}, 60 * 60 * 1000);
cleanupTimer.unref();

module.exports = { db, SQLiteSessionStore };
