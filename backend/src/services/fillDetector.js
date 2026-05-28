const db = require('../db');
const { decrypt } = require('../crypto');
const { getOrder } = require('./delta');
const { notifyUser } = require('./pushNotifications');

// Slow safety-net poll. Real-time fills come from services/deltaUserStream.js
// over the authenticated WebSocket; this loop only catches anything the WS
// missed (e.g. while reconnecting).
const POLL_MS = Number(process.env.FILL_POLL_MS || 60000);

const TERMINAL_FILLED = new Set(['filled', 'closed']);
const TERMINAL_DEAD = new Set(['cancelled', 'rejected', 'expired']);

async function checkOne(row) {
  const account = db
    .prepare('SELECT * FROM accounts WHERE id = ?')
    .get(row.account_id);
  if (!account || !account.api_key || !account.api_secret_enc) return;

  const creds = {
    apiKey: account.api_key,
    apiSecret: decrypt(account.api_secret_enc),
  };

  let payload;
  try {
    payload = await getOrder(creds, row.delta_order_id);
  } catch {
    db.prepare('UPDATE trailing_orders SET last_checked_at = ? WHERE id = ?').run(
      Date.now(),
      row.id
    );
    return;
  }

  const order = payload?.result || payload || {};
  const state = String(order.state || '').toLowerCase();

  if (TERMINAL_FILLED.has(state)) {
    const firedPrice = order.average_fill_price || null;
    db.prepare(
      `UPDATE trailing_orders
          SET state = 'fired', fired_at = ?, fired_price = ?, last_checked_at = ?
        WHERE id = ?`
    ).run(Date.now(), firedPrice ? String(firedPrice) : null, Date.now(), row.id);

    const symbol = row.product_symbol || `product #${row.product_id}`;
    const px = firedPrice ? ` @ ${firedPrice}` : '';
    notifyUser(row.user_id, {
      title: 'Trailing stop fired',
      body: `${symbol} closed${px}`,
      data: {
        type: 'trailing_sl_fired',
        account_id: row.account_id,
        product_id: row.product_id,
        product_symbol: row.product_symbol,
        delta_order_id: row.delta_order_id,
        fired_price: firedPrice,
      },
    }).catch((e) => console.error('notifyUser error', e.message));
    return;
  }

  if (TERMINAL_DEAD.has(state)) {
    db.prepare(
      `UPDATE trailing_orders
          SET state = 'cancelled', last_checked_at = ?
        WHERE id = ?`
    ).run(Date.now(), row.id);
    return;
  }

  db.prepare('UPDATE trailing_orders SET last_checked_at = ? WHERE id = ?').run(
    Date.now(),
    row.id
  );
}

let timer = null;

async function tick() {
  try {
    const rows = db
      .prepare(`SELECT * FROM trailing_orders WHERE state = 'open' LIMIT 200`)
      .all();
    await Promise.all(rows.map((r) => checkOne(r).catch(() => {})));
  } catch (e) {
    console.error('fillDetector tick error:', e.message);
  }
}

function start() {
  if (timer) return;
  timer = setInterval(tick, POLL_MS);
  setTimeout(tick, 5000);
  console.log(`Fill detector (safety-net poll) started, every ${POLL_MS}ms`);
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { start, stop, tick };
