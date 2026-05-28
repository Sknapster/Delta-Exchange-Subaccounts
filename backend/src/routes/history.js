const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');
const { decrypt } = require('../crypto');
const { getOrdersHistory, getWalletTransactions } = require('../services/delta');

router.use(auth);

function credsFor(row) {
  return {
    apiKey: row.api_key || null,
    apiSecret: row.api_secret_enc ? decrypt(row.api_secret_enc) : null,
  };
}

async function loadAccountHistory(account) {
  const creds = credsFor(account);
  const [orders, txns] = await Promise.all([
    getOrdersHistory(creds, { states: 'filled,closed', page_size: 50 }).catch(() => null),
    getWalletTransactions(creds, { transaction_types: 'pnl', page_size: 100 }).catch(() => null),
  ]);

  if (!orders || orders._placeholder) {
    return {
      account_id: account.id,
      label: account.label,
      configured: !!(account.api_key && account.api_secret_enc),
      realized_pnl: 0,
      orders: [],
      placeholder: true,
    };
  }

  const realized = (txns?.result || []).reduce(
    (s, t) => s + Number(t.amount || 0),
    0
  );

  const trimmedOrders = (orders.result || []).map((o) => ({
    id: o.id,
    product_id: o.product_id,
    product_symbol: o.product_symbol,
    side: o.side,
    size: o.size,
    average_fill_price: o.average_fill_price,
    state: o.state,
    order_type: o.order_type,
    stop_order_type: o.stop_order_type,
    created_at: o.created_at,
  }));

  return {
    account_id: account.id,
    label: account.label,
    configured: true,
    realized_pnl: realized,
    orders: trimmedOrders,
  };
}

router.get('/', async (req, res, next) => {
  try {
    const accounts = db
      .prepare('SELECT * FROM accounts WHERE user_id = ? ORDER BY id')
      .all(req.user.id);
    const results = await Promise.all(accounts.map(loadAccountHistory));
    const total_realized = results.reduce((s, r) => s + (r.realized_pnl || 0), 0);
    res.json({ accounts: results, total_realized });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
