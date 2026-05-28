const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');
const { decrypt } = require('../crypto');
const { getPositions, getWallet } = require('../services/delta');

router.use(auth);

function credsFor(row) {
  return {
    apiKey: row.api_key || null,
    apiSecret: row.api_secret_enc ? decrypt(row.api_secret_enc) : null,
  };
}

function summarizeWallet(payload) {
  if (!payload || payload._placeholder) {
    return { balance: 0, available_balance: 0, position_margin: 0, order_margin: 0 };
  }
  const rows = payload.result || [];
  return {
    balance: rows.reduce((s, b) => s + Number(b.balance || 0), 0),
    available_balance: rows.reduce((s, b) => s + Number(b.available_balance || 0), 0),
    position_margin: rows.reduce((s, b) => s + Number(b.position_margin || 0), 0),
    order_margin: rows.reduce((s, b) => s + Number(b.order_margin || 0), 0),
  };
}

function summarizePositions(payload) {
  if (!payload || payload._placeholder) {
    return { unrealized_pnl: 0, position_count: 0, positions: [], placeholder: true };
  }
  const positions = (payload.result || [])
    .filter((p) => Number(p.size) !== 0)
    .map((p) => ({
      product_id: p.product_id,
      product_symbol: p.product_symbol,
      size: p.size,
      entry_price: p.entry_price,
      unrealized_pnl: p.unrealized_pnl,
      leverage: p.leverage,
      margin: p.margin,
    }));
  const unrealized = positions.reduce((s, p) => s + Number(p.unrealized_pnl || 0), 0);
  return { unrealized_pnl: unrealized, position_count: positions.length, positions };
}

router.get('/', async (req, res, next) => {
  try {
    const accounts = db
      .prepare('SELECT * FROM accounts WHERE user_id = ? ORDER BY id')
      .all(req.user.id);

    const results = await Promise.all(
      accounts.map(async (a) => {
        const creds = credsFor(a);
        try {
          const [pos, wallet] = await Promise.all([getPositions(creds), getWallet(creds)]);
          const summary = summarizePositions(pos);
          const w = summarizeWallet(wallet);
          return {
            account_id: a.id,
            label: a.label,
            configured: !!(a.api_key && a.api_secret_enc),
            balance: w.balance,
            available_balance: w.available_balance,
            position_margin: w.position_margin,
            order_margin: w.order_margin,
            ...summary,
          };
        } catch (e) {
          return {
            account_id: a.id,
            label: a.label,
            configured: !!(a.api_key && a.api_secret_enc),
            error: e.message,
            balance: 0,
            available_balance: 0,
            position_margin: 0,
            order_margin: 0,
            unrealized_pnl: 0,
            position_count: 0,
            positions: [],
          };
        }
      })
    );

    const total_unrealized = results.reduce((s, r) => s + (r.unrealized_pnl || 0), 0);
    const total_positions = results.reduce((s, r) => s + (r.position_count || 0), 0);
    const total_balance = results.reduce((s, r) => s + (r.balance || 0), 0);
    const total_available = results.reduce((s, r) => s + (r.available_balance || 0), 0);
    res.json({
      accounts: results,
      total_unrealized,
      total_positions,
      total_balance,
      total_available,
    });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
