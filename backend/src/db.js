const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'data.sqlite'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    label TEXT NOT NULL,                -- "Main", "Sub 1", "Sub 2"
    api_key TEXT,
    api_secret_enc TEXT,                -- AES-256-GCM encrypted
    created_at INTEGER NOT NULL,
    UNIQUE(user_id, label),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    expo_push_token TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE(user_id, expo_push_token),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  -- Tracks trailing stop-loss orders we've submitted so we can detect when they fire
  -- and push a notification. State transitions: 'open' -> 'fired' (or 'cancelled').
  CREATE TABLE IF NOT EXISTS trailing_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    account_id INTEGER NOT NULL,
    delta_order_id TEXT NOT NULL,
    product_id INTEGER NOT NULL,
    product_symbol TEXT,
    trail_amount TEXT,
    state TEXT NOT NULL DEFAULT 'open',
    created_at INTEGER NOT NULL,
    fired_at INTEGER,
    last_checked_at INTEGER,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(account_id) REFERENCES accounts(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_trailing_orders_state ON trailing_orders(state);
  CREATE INDEX IF NOT EXISTS idx_trailing_orders_delta_id ON trailing_orders(delta_order_id);
`);

// Lightweight migration: add fired_price if it doesn't already exist.
const cols = db.prepare(`PRAGMA table_info(trailing_orders)`).all();
const hasFiredPrice = cols.some((c) => c.name === 'fired_price');
if (!hasFiredPrice) {
  db.exec(`ALTER TABLE trailing_orders ADD COLUMN fired_price TEXT`);
}

module.exports = db;
