const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');
const { decrypt } = require('../crypto');
const { placeOrder, cancelOrder } = require('../services/delta');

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

// Place an order (entry or exit). Body is forwarded to Delta as-is.
// Expected fields: product_id, size, side ('buy'|'sell'),
// order_type ('limit_order'|'market_order'), limit_price (if limit), reduce_only (for exits).
router.post('/:accountId', async (req, res, next) => {
  try {
    const data = await placeOrder(creds(req.user.id, req.params.accountId), req.body || {});
    res.json(data);
  } catch (e) {
    next(e);
  }
});

router.delete('/:accountId/:orderId', async (req, res, next) => {
  try {
    const data = await cancelOrder(
      creds(req.user.id, req.params.accountId),
      req.params.orderId,
      req.query.product_id
    );
    res.json(data);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
