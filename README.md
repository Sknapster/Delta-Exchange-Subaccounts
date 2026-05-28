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
| PUT | `/accounts/:id` | Save API key/secret for a slot |
| GET | `/products` | Cached Delta product list (powers the symbol picker) |
| GET | `/dashboard` | Aggregated P&L + per-account summary (positions trimmed) |
| GET | `/positions/:accountId` | Raw open positions |
| POST | `/positions/:accountId/close` | Close a position |
| GET | `/orders/:accountId` | List active (working) orders |
| POST | `/orders/:accountId` | Place an order (entry or exit via `reduce_only`) |
| DELETE | `/orders/:accountId/:orderId` | Cancel order (`product_id` required as query/body) |
| POST | `/trailing/:accountId` | Submit a trailing stop-loss order to Delta and track it |
| GET | `/trailing` | List your tracked trailing orders (open / fired / cancelled) |
| GET | `/history` | Filled orders + realized P&L per account, plus 30-day daily series |
| POST | `/devices` | Register Expo push token |
| DELETE | `/devices` | Unregister Expo push token |

### Background fill detector

When you submit a trailing SL via `/api/trailing/:accountId`, the order is recorded in
`trailing_orders`. A background loop (`services/fillDetector.js`, every 20s) calls
`GET /v2/orders/{id}` on Delta for each `open` row. If the state moves to
`filled`/`closed` it sends an Expo push notification to all devices for that user and
marks the row `fired`. Cancelled/rejected/expired moves the row to `cancelled`.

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

- **Dashboard** — total unrealized P&L (color-coded). Live mark prices stream over the public WebSocket; per-position PnL is recomputed on-device using `(mark - entry) * size * contract_value` (linear) or `size * cv * (1/entry - 1/mark)` (inverse). Server PnL is the fallback and refreshes every 10s.
- **Positions** — per-account list with live mark price + percent move from entry, on-device live PnL, LONG/SHORT badge, close button, trailing-SL input.
- **Trade** — searchable product picker (`/api/products`), BUY/SELL toggle, market/limit, live mark preview. **Open-orders panel** below the form lists working orders for the selected account with one-tap cancel.
- **History** — total realized P&L over the last 30 days as a green/red bar chart (per-account mini-charts too) plus the recent filled-orders list (trailing-SL fills tagged).
- **Settings** — manage API keys per slot, theme (System/Light/Dark), sign out.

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
- Trailing stop loss: this app only submits the order with `trail_amount`. Delta
  Exchange handles the trail server-side, exactly like in the Delta app. We poll the
  order's state every 20s server-side so we can push-notify when it fires.
- Switch base URL in `backend/.env` between `https://api.delta.exchange` (global) and
  `https://api.india.delta.exchange` (India). Update `expo.extra.deltaWsUrl` in
  `mobile/app.json` to the matching WebSocket if you change region.
