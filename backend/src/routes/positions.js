const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');
const { decrypt } = require('../crypto');
const { getPositions, closePosition } = require('../services/delta');

router.use(auth);

function credsForAccount(userId, accountId) {
  const row = db
    .prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?')
    .get(accountId, userId);
  if (!row) {
    const err = new Error('Account not found');
    err.status = 404;
    throw err;
  }
  return {
    row,
    apiKey: row.api_key || null,
    apiSecret: row.api_secret_enc ? decrypt(row.api_secret_enc) : null,
  };
}

router.get('/:accountId', async (req, res, next) => {
  try {
    const { apiKey, apiSecret } = credsForAccount(req.user.id, req.params.accountId);
    const data = await getPositions({ apiKey, apiSecret });
    res.json(data);
  } catch (e) {
    next(e);
  }
});

router.post('/:accountId/close', async (req, res, next) => {
  try {
    const { apiKey, apiSecret } = credsForAccount(req.user.id, req.params.accountId);
    const data = await closePosition({ apiKey, apiSecret }, req.body || {});
    res.json(data);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
