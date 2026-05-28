const WebSocket = require('ws');
const db = require('../db');
const { decrypt } = require('../crypto');
const { wsAuthPayload } = require('./delta');
const { notifyUser } = require('./pushNotifications');

const WS_URL = process.env.DELTA_WS_URL || 'wss://socket.india.delta.exchange';
const TERMINAL_FILLED = new Set(['filled', 'closed']);

/**
 * One authenticated WebSocket per configured account. Subscribes to the
 * `orders` channel; when one of our tracked trailing orders fills, marks the
 * row as fired and pushes an Expo notification immediately.
 */
class AccountStream {
  constructor(account) {
    this.account = account;
    this.ws = null;
    this.alive = true;
    this.retry = 0;
    this.retryTimer = null;
    this.pingTimer = null;
    this.connected = false;
  }

  connect() {
    if (!this.alive) return;
    if (!this.account.api_key || !this.account.api_secret_enc) return;

    let ws;
    try {
      ws = new WebSocket(WS_URL, { handshakeTimeout: 10000 });
    } catch (e) {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.on('open', () => {
      this.connected = true;
      this.retry = 0;
      try {
        const secret = decrypt(this.account.api_secret_enc);
        const payload = wsAuthPayload(this.account.api_key, secret);
        ws.send(JSON.stringify({ type: 'auth', payload }));
        ws.send(
          JSON.stringify({
            type: 'subscribe',
            payload: { channels: [{ name: 'orders' }] },
          })
        );
      } catch (e) {
        try { ws.close(); } catch {}
      }
      this.startPing();
    });

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      this.handle(msg);
    });

    ws.on('close', () => {
      this.connected = false;
      this.stopPing();
      this.ws = null;
      if (this.alive) this.scheduleReconnect();
    });

    ws.on('error', () => {
      // 'close' will follow.
    });
  }

  startPing() {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.ping();
        } catch {
          /* ignore */
        }
      }
    }, 25000);
  }

  stopPing() {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  handle(msg) {
    if (!msg || msg.type !== 'orders') return;
    // Delta's orders channel emits one update per order state change.
    const orderId = msg.id ?? msg.order_id;
    if (orderId == null) return;
    const state = String(msg.state || '').toLowerCase();
    if (!TERMINAL_FILLED.has(state)) return;

    const row = db
      .prepare(
        `SELECT * FROM trailing_orders
          WHERE delta_order_id = ? AND user_id = ? AND state = 'open'`
      )
      .get(String(orderId), this.account.user_id);
    if (!row) return;

    const firedPrice = msg.average_fill_price || msg.fill_price || null;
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
  }

  scheduleReconnect() {
    if (!this.alive || this.retryTimer) return;
    const delay = Math.min(1000 * Math.pow(2, this.retry), 30000);
    this.retry += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, delay);
  }

  close() {
    this.alive = false;
    this.stopPing();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (this.ws) {
      try {
        this.ws.terminate();
      } catch {
        /* ignore */
      }
    }
  }
}

class UserStreamManager {
  constructor() {
    this.streams = new Map(); // accountId -> AccountStream
    this.reconcileTimer = null;
  }

  start() {
    this.reconcile();
    this.reconcileTimer = setInterval(() => this.reconcile(), 60000);
    console.log('Delta user stream manager started');
  }

  reconcile() {
    let accounts = [];
    try {
      accounts = db
        .prepare(
          `SELECT * FROM accounts
            WHERE api_key IS NOT NULL
              AND api_secret_enc IS NOT NULL`
        )
        .all();
    } catch (e) {
      return;
    }
    const seen = new Set();
    for (const a of accounts) {
      seen.add(a.id);
      const existing = this.streams.get(a.id);
      // Restart the stream if the credentials changed since it last connected.
      if (
        existing &&
        (existing.account.api_key !== a.api_key ||
          existing.account.api_secret_enc !== a.api_secret_enc)
      ) {
        existing.close();
        this.streams.delete(a.id);
      }
      if (!this.streams.has(a.id)) {
        const s = new AccountStream(a);
        this.streams.set(a.id, s);
        s.connect();
      }
    }
    for (const [id, s] of this.streams) {
      if (!seen.has(id)) {
        s.close();
        this.streams.delete(id);
      }
    }
  }

  stop() {
    if (this.reconcileTimer) clearInterval(this.reconcileTimer);
    for (const s of this.streams.values()) s.close();
    this.streams.clear();
  }
}

module.exports = new UserStreamManager();
