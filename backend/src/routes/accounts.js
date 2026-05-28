const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');
const { encrypt } = require('../crypto');

router.use(auth);

// List the user's account slots (without secrets). The 3 default slots
// (Main, Sub 1, Sub 2) are auto-created at registration; users can add more.
router.get('/', (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, label, api_key, (api_secret_enc IS NOT NULL) AS has_secret
         FROM accounts WHERE user_id = ? ORDER BY id`
    )
    .all(req.user.id);
  res.json(rows.map((r) => ({ ...r, has_secret: !!r.has_secret })));
});

// Create a new account slot. Body: { label, api_key?, api_secret? }
router.post('/', (req, res) => {
  const { label, api_key, api_secret } = req.body || {};
  const trimmed = (label || '').trim();
  if (!trimmed) return res.status(400).json({ error: 'label required' });
  if (trimmed.length > 40)
    return res.status(400).json({ error: 'label too long (max 40)' });

  const existing = db
    .prepare('SELECT id FROM accounts WHERE user_id = ? AND label = ?')
    .get(req.user.id, trimmed);
  if (existing) return res.status(409).json({ error: 'An account with that label already exists' });

  const info = db
    .prepare(
      `INSERT INTO accounts (user_id, label, api_key, api_secret_enc, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      trimmed,
      api_key || null,
      api_secret ? encrypt(api_secret) : null,
      Date.now()
    );

  res.json({
    id: info.lastInsertRowid,
    label: trimmed,
    api_key: api_key || null,
    has_secret: !!api_secret,
  });
});

// Update a slot's API credentials and/or label.
router.put('/:id', (req, res) => {
  const { api_key, api_secret, label } = req.body || {};
  const row = db
    .prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Account not found' });

  let nextLabel = row.label;
  if (typeof label === 'string') {
    const trimmed = label.trim();
    if (!trimmed) return res.status(400).json({ error: 'label cannot be empty' });
    if (trimmed.length > 40)
      return res.status(400).json({ error: 'label too long (max 40)' });
    if (trimmed !== row.label) {
      const clash = db
        .prepare('SELECT id FROM accounts WHERE user_id = ? AND label = ? AND id != ?')
        .get(req.user.id, trimmed, row.id);
      if (clash) return res.status(409).json({ error: 'Another account already has that label' });
      nextLabel = trimmed;
    }
  }

  db.prepare(
    `UPDATE accounts
        SET label = ?,
            api_key = ?,
            api_secret_enc = ?
      WHERE id = ?`
  ).run(
    nextLabel,
    api_key !== undefined ? api_key || null : row.api_key,
    api_secret ? encrypt(api_secret) : row.api_secret_enc,
    row.id
  );
  res.json({ ok: true });
});

// Delete an account slot. Cascades to trailing_orders via the FK.
router.delete('/:id', (req, res) => {
  const row = db
    .prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Account not found' });

  // Block deletion of the very last account so the user always has at least one slot.
  const count = db
    .prepare('SELECT COUNT(*) AS n FROM accounts WHERE user_id = ?')
    .get(req.user.id).n;
  if (count <= 1) {
    return res
      .status(400)
      .json({ error: 'Cannot delete the only account. Create another one first.' });
  }

  db.prepare('DELETE FROM accounts WHERE id = ?').run(row.id);
  res.json({ ok: true });
});

module.exports = router;
