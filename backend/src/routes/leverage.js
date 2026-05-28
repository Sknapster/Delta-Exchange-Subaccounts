const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');
const { decrypt } = require('../crypto');
const { setLeverage, getLeverage } = require('../services/delta');

router.use(auth);

function creds(userId, accountId) {
  const row = db
    .prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?')
    .get(accountId, userId);
  if (!row) {
    const err = new Error('Account not found');
    err.status = 404;
    throw err;
  }
  return {
    apiKey: row.api_key || null,
    apiSecret: row.api_secret_enc ? decrypt(row.api_secret_enc) : null,
  };
}

router.get('/:accountId/:productId', async (req, res, next) => {
  try {
    const data = await getLeverage(
      creds(req.user.id, req.params.accountId),
      req.params.productId
    );
    res.json(data);
  } catch (e) {
    next(e);
  }
});

router.post('/:accountId/:productId', async (req, res, next) => {
  try {
    const { leverage } = req.body || {};
    if (!leverage) return res.status(400).json({ error: 'leverage required' });
    const data = await setLeverage(
      creds(req.user.id, req.params.accountId),
      req.params.productId,
      leverage
    );
    res.json(data);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
