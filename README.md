# Delta Tracker

Mobile app to track P&L across a Delta Exchange main account + 2 sub-accounts in one
dashboard, place / exit positions, set trailing stop losses (executed by Delta), and
get push notifications when those trailing stops fire.

## Stack

- **Mobile**: Expo (React Native) + TypeScript + expo-router
- **Backend**: Node.js + Express + SQLite (`better-sqlite3`)
- **Auth**: JWT (custom email/password)
- **Storage**: SQLite for users, 3 account slots per user, push devices, tracked trailing orders. API secrets are AES-256-GCM encrypted at rest.
- **Live prices**: Public WebSocket to `wss://socket.india.delta.exchange` (`v2/ticker` channel)
- **Push**: Expo Push Notifications (`expo-server-sdk` on backend, `expo-notifications` on device)
- **Theming**: System default with manual Light / Dark override
- **Colors**: Profit green, Loss red

## Repo layout

```
backend/   Express API + Delta REST client + fill detector + push sender
mobile/    Expo app (5 tabs)
```

## Backend

```bash
cd backend
cp .env.example .env
# Generate ENCRYPTION_KEY: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm install
npm run dev
```

Endpoints (all under `/api`, all except `/auth/*` require `Authorization: Bearer <jwt>`):

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register` | Register + auto-create 3 account slots (Main, Sub 1, Sub 2) |
| POST | `/auth/login` | Login, returns JWT |
| GET | `/accounts` | List slots (no secrets) |
| POST | `/accounts` | Add a new account slot (`{label, api_key?, api_secret?}`) |
| PUT | `/accounts/:id` | Save API key/secret/label for a slot |
| DELETE | `/accounts/:id` | Remove a slot (refuses to delete the last one) |
| GET | `/products` | Cached Delta product list (powers the symbol picker) |
| GET | `/candles/:symbol` | 24h hourly closes for the position sparkline (5 min cache) |
| GET | `/dashboard` | Aggregated P&L + balance / available / margin per account |
| GET | `/positions/:accountId` | Raw open positions |
| POST | `/positions/:accountId/close` | Close a position |
| GET | `/orders/:accountId` | List active (working) orders |
| POST | `/orders/:accountId` | Place an order (supports `reduce_only`, `stop_order_type`, `stop_price`, `trail_amount`) |
| DELETE | `/orders/:accountId/:orderId` | Cancel order (`product_id` required as query/body) |
| POST | `/trailing/:accountId` | Submit a trailing stop-loss order to Delta and track it |
| GET | `/trailing` | Trailing orders for the alerts feed (state, fired_at, fired_price) |
| GET | `/history` | Filled orders + realized P&L per account, plus 30-day daily series |
| GET | `/leverage/:accountId/:productId` | Get current leverage for a product |
| POST | `/leverage/:accountId/:productId` | Set leverage for a product (body `{leverage}`) |
| POST | `/devices` | Register Expo push token |
| DELETE | `/devices` | Unregister Expo push token |

### Real-time fill detection

When a trailing SL is submitted via `/api/trailing/:accountId`, the order is recorded
in `trailing_orders`. Two systems watch it:

1. **Authenticated WebSocket** (`services/deltaUserStream.js`) — opens one connection
   per configured account to `wss://socket.india.delta.exchange`, signs an `auth`
   payload (HMAC of `'GET' + timestamp + '/live'`), and subscribes to the `orders`
   channel. When the channel emits a `filled`/`closed` event for one of our tracked
   orders, the row is marked `fired` (with `fired_price`) and an Expo push goes out
   immediately. Reconnects with exponential backoff up to 30s; pings every 25s.
2. **Polling safety net** (`services/fillDetector.js`, every 60s) — walks any rows
   still `open` and checks `GET /v2/orders/{id}`. Catches anything the WS missed
   while reconnecting.

## Mobile

```bash
cd mobile
npm install
# Point the app at your backend in app.json -> expo.extra.apiBaseUrl
# (Use your machine's LAN IP if testing on a real device, e.g. http://192.168.1.10:4000)
# Optionally override expo.extra.deltaWsUrl (defaults to wss://socket.india.delta.exchange)
npm start
```

Tabs:

- **Dashboard** — live total unrealized P&L (on-device recompute using mark price + product `contract_value`); per-account cards show **Available / Position margin / Order margin** plus per-position live mark prices.
- **Positions** — every position card carries a live mark, percent move from entry, on-device live PnL, LONG/SHORT badge, **a 24h sparkline**, and a tappable **leverage pill** that opens a sheet with presets (1×–100×) and a free-form input.
- **Trade** — searchable product picker (`/api/products`), BUY/SELL, market/limit, **Stop type picker (None / Take Profit / Stop Loss)** with a stop-price input, **Reduce-only toggle** for exit orders, and an open-orders panel below the form with one-tap cancel.
- **History** — segmented control with two views:
  - **Trades** — total realized P&L over 30 days as a green/red bar chart (per-account mini-charts too) plus the recent filled-orders list (trailing-SL fills tagged).
  - **Alerts** — every trailing stop you've set, with state badge (`WATCHING` / `FIRED` / `CANCELLED`), fire timestamp, and fire price.
- **Settings** — manage API keys, **rename, add, or delete account slots** (Delta supports a main + 2 sub-accounts but you can add as many slots as you like — useful if you also have algo bots, share access with a partner, etc.), theme (System/Light/Dark), sign out.

### Live prices

`src/api/marketWS.ts` is a singleton client that:
- Connects to `wss://socket.india.delta.exchange`
- Subscribes to `v2/ticker` for the union of symbols any screen is viewing
- Reference-counts symbols across consumers, so unsubscribing one screen doesn't drop another's stream
- Reconnects with exponential backoff (max 30s) and re-subscribes on resume

`src/hooks/useLivePrices.ts` wraps it with a hook that returns `{ symbol: mark_price }`.

### Push notifications

`src/hooks/usePushNotifications.ts` runs once after login: requests permission, fetches
the Expo push token, and posts it to `/api/devices`. Tokens are kept in the `devices`
table; invalidated tokens (returned as `DeviceNotRegistered` by Expo) are pruned on send.

> Push only works on a real device, not the simulator. For production builds you'll
> also need an EAS project ID in `app.json -> expo.extra.eas.projectId`.

## Notes

- API keys are placeholders by default. The backend's Delta client returns a
  `_placeholder` response for unconfigured accounts so the UI renders cleanly. Once
  you save real API keys in **Settings**, calls hit Delta Exchange.
- Registration auto-creates 3 default slots (Main / Sub 1 / Sub 2) so the original
  spec works out of the box. Use Settings → **+ Add** to add more, or **Delete** to
  remove ones you don't use. The WS user stream auto-reconciles within 60s.
- Trailing stop loss: this app only submits the order with `trail_amount`. Delta
  Exchange handles the trail server-side, exactly like in the Delta app. The
  authenticated WS notifies us within ~1s of fill; the 60s poll is a safety net.
- Switch base URL in `backend/.env` between `https://api.delta.exchange` (global) and
  `https://api.india.delta.exchange` (India). Update `expo.extra.deltaWsUrl` in
  `mobile/app.json` to the matching WebSocket if you change region.
