import Constants from 'expo-constants';

/**
 * Singleton WebSocket client for Delta Exchange's public market data.
 *
 * - Subscribes to the `v2/ticker` channel for the union of symbols all consumers ask for.
 * - Reference-counts symbols so unsubscribing one consumer doesn't kill another's feed.
 * - Auto-reconnects with exponential backoff and re-subscribes on reconnect.
 */

type TickerMsg = {
  type: 'v2/ticker' | string;
  symbol?: string;
  mark_price?: string | number;
  close?: string | number;
  timestamp?: number;
};

type Listener = (m: TickerMsg) => void;

const URL: string =
  (Constants.expoConfig?.extra as any)?.deltaWsUrl ||
  'wss://socket.india.delta.exchange';

class MarketWS {
  private ws: WebSocket | null = null;
  private status: 'idle' | 'connecting' | 'open' | 'closed' = 'idle';
  private refCounts = new Map<string, number>();
  private listeners = new Set<Listener>();
  private retry = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  private connect() {
    if (this.status === 'connecting' || this.status === 'open') return;
    this.status = 'connecting';
    try {
      this.ws = new WebSocket(URL);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this.status = 'open';
      this.retry = 0;
      const symbols = Array.from(this.refCounts.keys());
      if (symbols.length) this.send({ type: 'subscribe', payload: { channels: [{ name: 'v2/ticker', symbols }] } });
    };
    this.ws.onmessage = (ev: any) => {
      let msg: any;
      try {
        msg = JSON.parse(typeof ev.data === 'string' ? ev.data : '');
      } catch {
        return;
      }
      if (!msg || msg.type !== 'v2/ticker') return;
      this.listeners.forEach((l) => {
        try {
          l(msg as TickerMsg);
        } catch {
          /* ignore listener errors */
        }
      });
    };
    this.ws.onerror = () => {
      // onclose will follow; reconnect there.
    };
    this.ws.onclose = () => {
      this.status = 'closed';
      this.ws = null;
      if (this.refCounts.size > 0) this.scheduleReconnect();
    };
  }

  private scheduleReconnect() {
    if (this.retryTimer) return;
    const delay = Math.min(1000 * Math.pow(2, this.retry), 30_000);
    this.retry += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, delay);
  }

  private send(payload: unknown) {
    if (this.ws && this.status === 'open') {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        /* ignore */
      }
    }
  }

  subscribe(symbols: string[], listener: Listener): () => void {
    this.listeners.add(listener);
    const newlyAdded: string[] = [];
    for (const s of symbols) {
      if (!s) continue;
      const prev = this.refCounts.get(s) || 0;
      if (prev === 0) newlyAdded.push(s);
      this.refCounts.set(s, prev + 1);
    }

    if (this.status === 'idle' || this.status === 'closed') this.connect();
    if (newlyAdded.length && this.status === 'open') {
      this.send({ type: 'subscribe', payload: { channels: [{ name: 'v2/ticker', symbols: newlyAdded }] } });
    }

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.listeners.delete(listener);
      const toUnsub: string[] = [];
      for (const s of symbols) {
        if (!s) continue;
        const next = (this.refCounts.get(s) || 1) - 1;
        if (next <= 0) {
          this.refCounts.delete(s);
          toUnsub.push(s);
        } else {
          this.refCounts.set(s, next);
        }
      }
      if (toUnsub.length && this.status === 'open') {
        this.send({ type: 'unsubscribe', payload: { channels: [{ name: 'v2/ticker', symbols: toUnsub }] } });
      }
      if (this.refCounts.size === 0 && this.ws) {
        try {
          this.ws.close();
        } catch {
          /* ignore */
        }
      }
    };
  }
}

export const marketWS = new MarketWS();
export type { TickerMsg };
