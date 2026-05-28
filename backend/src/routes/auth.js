const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');

function sign(user) {
  return jwt.sign({ sub: user.id, email: user.email }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
}

router.post('/register', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) return res.status(409).json({ error: 'Email already registered' });
  const hash = await bcrypt.hash(password, 10);
  const info = db
    .prepare('INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)')
    .run(email, hash, Date.now());
  const user = { id: info.lastInsertRowid, email };
  // Pre-create the 3 account slots so the UI has them ready.
  const insertAcc = db.prepare(
    'INSERT INTO accounts (user_id, label, created_at) VALUES (?, ?, ?)'
  );
  ['Main', 'Sub 1', 'Sub 2'].forEach((label) => insertAcc.run(user.id, label, Date.now()));
  res.json({ token: sign(user), user });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email || '');
  if (!row) return res.status(401).json({ error: 'Invalid credentials' });
  const ok = await bcrypt.compare(password || '', row.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
  res.json({ token: sign(row), user: { id: row.id, email: row.email } });
});

module.exports = router;
