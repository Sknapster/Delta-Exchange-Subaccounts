const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');
const { decrypt } = require('../crypto');
const { placeOrder } = require('../services/delta');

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

/**
 * Set a trailing stop loss on Delta Exchange for a product.
 * Body:
 *   product_id: number
 *   product_symbol?: string   (recorded for nicer push notifications)
 *   size: number              (contracts, positive)
 *   side: 'buy'|'sell'        (opposite of the open position side)
 *   trail_amount: number      (trail distance, in price units)
 *
 * Delta executes the trail server-side; we record the order so the fill
 * detector can push-notify when it fires.
 */
router.post('/:accountId', async (req, res, next) => {
  try {
    const { product_id, product_symbol, size, side, trail_amount } = req.body || {};
    if (!product_id || !size || !side || !trail_amount) {
      return res
        .status(400)
        .json({ error: 'product_id, size, side, trail_amount are required' });
    }
    const order = {
      product_id,
      size,
      side,
      order_type: 'market_order',
      stop_order_type: 'stop_loss_order',
      trail_amount: String(trail_amount),
      reduce_only: true,
    };
    const accountId = Number(req.params.accountId);
    const data = await placeOrder(creds(req.user.id, accountId), order);

    // Track the order so the background detector can push-notify on fill.
    const orderId = data?.result?.id || data?.id;
    if (orderId && !data?._placeholder) {
      db.prepare(
        `INSERT INTO trailing_orders
         (user_id, account_id, delta_order_id, product_id, product_symbol, trail_amount, state, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`
      ).run(
        req.user.id,
        accountId,
        String(orderId),
        Number(product_id),
        product_symbol || null,
        String(trail_amount),
        Date.now()
      );
    }

    res.json(data);
  } catch (e) {
    next(e);
  }
});

// List the current user's tracked trailing-SL orders, including fired_price for
// the alerts feed.
router.get('/', (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, account_id, delta_order_id, product_id, product_symbol,
              trail_amount, state, created_at, fired_at, fired_price
         FROM trailing_orders
        WHERE user_id = ?
        ORDER BY COALESCE(fired_at, created_at) DESC
        LIMIT 100`
    )
    .all(req.user.id);
  res.json(rows);
});

module.exports = router;
