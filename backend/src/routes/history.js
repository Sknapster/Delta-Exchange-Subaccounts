const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');
const { decrypt } = require('../crypto');
const { getOrdersHistory, getWalletTransactions } = require('../services/delta');

router.use(auth);

const DAILY_DAYS = 30;

function credsFor(row) {
  return {
    apiKey: row.api_key || null,
    apiSecret: row.api_secret_enc ? decrypt(row.api_secret_enc) : null,
  };
}

function ymd(d) {
  return d.toISOString().slice(0, 10);
}

// Build a [{date, pnl}] array of length `days`, ending today, zero-filled.
function emptyDailyBuckets(days = DAILY_DAYS) {
  const out = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    out.push({ date: ymd(d), pnl: 0 });
  }
  return out;
}

function bucketize(transactions) {
  const buckets = emptyDailyBuckets();
  const idx = new Map(buckets.map((b, i) => [b.date, i]));
  for (const t of transactions || []) {
    const ts = t.created_at || t.transaction_time;
    const amount = Number(t.amount || 0);
    if (!ts || !Number.isFinite(amount)) continue;
    const key = ymd(new Date(ts));
    const i = idx.get(key);
    if (i != null) buckets[i].pnl += amount;
  }
  return buckets;
}

async function loadAccountHistory(account) {
  const creds = credsFor(account);
  const [orders, txns] = await Promise.all([
    getOrdersHistory(creds, { states: 'filled,closed', page_size: 50 }).catch(() => null),
    getWalletTransactions(creds, { transaction_types: 'pnl', page_size: 200 }).catch(() => null),
  ]);

  if (!orders || orders._placeholder) {
    return {
      account_id: account.id,
      label: account.label,
      configured: !!(account.api_key && account.api_secret_enc),
      realized_pnl: 0,
      orders: [],
      daily: emptyDailyBuckets(),
      placeholder: true,
    };
  }

  const txList = txns?.result || [];
  const realized = txList.reduce((s, t) => s + Number(t.amount || 0), 0);
  const daily = bucketize(txList);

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
    daily,
  };
}

function combineDaily(perAccount) {
  // Sum each day's pnl across all accounts.
  const empty = emptyDailyBuckets();
  const idx = new Map(empty.map((b, i) => [b.date, i]));
  for (const a of perAccount) {
    for (const d of a.daily || []) {
      const i = idx.get(d.date);
      if (i != null) empty[i].pnl += d.pnl;
    }
  }
  return empty;
}

router.get('/', async (req, res, next) => {
  try {
    const accounts = db
      .prepare('SELECT * FROM accounts WHERE user_id = ? ORDER BY id')
      .all(req.user.id);
    const results = await Promise.all(accounts.map(loadAccountHistory));
    const total_realized = results.reduce((s, r) => s + (r.realized_pnl || 0), 0);
    const daily = combineDaily(results);
    res.json({ accounts: results, total_realized, daily });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
