const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');
const { decrypt } = require('../crypto');
const { placeOrder, cancelOrder, getOpenOrders } = require('../services/delta');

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

// List active (working) orders for an account, e.g. resting limits + pending stops.
router.get('/:accountId', async (req, res, next) => {
  try {
    const data = await getOpenOrders(creds(req.user.id, req.params.accountId));
    if (data?._placeholder) return res.json({ result: [] });
    const trimmed = (data?.result || []).map((o) => ({
      id: o.id,
      product_id: o.product_id,
      product_symbol: o.product_symbol,
      side: o.side,
      size: o.size,
      unfilled_size: o.unfilled_size,
      limit_price: o.limit_price,
      stop_price: o.stop_price,
      trail_amount: o.trail_amount,
      order_type: o.order_type,
      stop_order_type: o.stop_order_type,
      state: o.state,
      created_at: o.created_at,
    }));
    res.json({ result: trimmed });
  } catch (e) {
    next(e);
  }
});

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

// Cancel a working order. Delta requires both id and product_id, so the client
// supplies product_id via either query string or JSON body.
router.delete('/:accountId/:orderId', async (req, res, next) => {
  try {
    const productId =
      req.query.product_id ||
      (req.body && req.body.product_id) ||
      undefined;
    if (!productId) {
      return res.status(400).json({ error: 'product_id is required to cancel an order' });
    }
    const data = await cancelOrder(
      creds(req.user.id, req.params.accountId),
      req.params.orderId,
      productId
    );
    res.json(data);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
