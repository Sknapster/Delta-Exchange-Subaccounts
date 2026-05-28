const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

router.use(auth);

// Register an Expo push token for the current user.
router.post('/', (req, res) => {
  const token = (req.body && req.body.expo_push_token) || '';
  if (!token) return res.status(400).json({ error: 'expo_push_token required' });
  db.prepare(
    `INSERT INTO devices (user_id, expo_push_token, created_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id, expo_push_token) DO NOTHING`
  ).run(req.user.id, token, Date.now());
  res.json({ ok: true });
});

router.delete('/', (req, res) => {
  const token = (req.body && req.body.expo_push_token) || '';
  if (!token) return res.status(400).json({ error: 'expo_push_token required' });
  db.prepare('DELETE FROM devices WHERE user_id = ? AND expo_push_token = ?').run(
    req.user.id,
    token
  );
  res.json({ ok: true });
});

module.exports = router;
