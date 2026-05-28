const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');
const { encrypt } = require('../crypto');

router.use(auth);

// List the 3 account slots (without secrets).
router.get('/', (req, res) => {
  const rows = db
    .prepare('SELECT id, label, api_key, (api_secret_enc IS NOT NULL) AS has_secret FROM accounts WHERE user_id = ? ORDER BY id')
    .all(req.user.id);
  res.json(rows.map((r) => ({ ...r, has_secret: !!r.has_secret })));
});

// Update a slot's API credentials.
router.put('/:id', (req, res) => {
  const { api_key, api_secret } = req.body || {};
  const row = db
    .prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Account not found' });
  db.prepare('UPDATE accounts SET api_key = ?, api_secret_enc = ? WHERE id = ?').run(
    api_key || null,
    api_secret ? encrypt(api_secret) : row.api_secret_enc,
    row.id
  );
  res.json({ ok: true });
});

module.exports = router;
