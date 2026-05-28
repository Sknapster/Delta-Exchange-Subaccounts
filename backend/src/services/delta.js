const axios = require('axios');
const crypto = require('crypto');

const BASE = process.env.DELTA_BASE_URL || 'https://api.india.delta.exchange';

/**
 * Build HMAC-SHA256 signature for Delta Exchange.
 * Signature payload: method + timestamp + path + queryString + body
 */
function sign({ method, path, query = '', body = '', timestamp, secret }) {
  const message = method + timestamp + path + query + body;
  return crypto.createHmac('sha256', secret).update(message).digest('hex');
}

/**
 * Build the authentication payload Delta's WebSocket expects.
 * Signature payload: 'GET' + timestamp + '/live'
 */
function wsAuthPayload(apiKey, apiSecret) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = crypto
    .createHmac('sha256', apiSecret)
    .update('GET' + timestamp + '/live')
    .digest('hex');
  return { 'api-key': apiKey, signature, timestamp };
}

async function deltaRequest({ apiKey, apiSecret, method, path, params, data, isPublic = false }) {
  if (!isPublic && (!apiKey || !apiSecret)) {
    // Placeholder mode: return a clearly-tagged stub so the UI can render.
    return { _placeholder: true, path, method };
  }
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const query = params ? '?' + new URLSearchParams(params).toString() : '';
  const body = data ? JSON.stringify(data) : '';

  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'delta-tracker/0.1',
  };
  if (!isPublic) {
    headers['api-key'] = apiKey;
    headers['signature'] = sign({ method, path, query, body, timestamp, secret: apiSecret });
    headers['timestamp'] = timestamp;
  }

  const res = await axios({
    method,
    url: BASE + path + query,
    data: data || undefined,
    headers,
    timeout: 15000,
    validateStatus: () => true,
  });
  if (res.status >= 400) {
    const err = new Error(res.data?.error?.code || res.data?.message || 'Delta API error');
    err.status = res.status;
    err.details = res.data;
    throw err;
  }
  return res.data;
}

// Authenticated helpers
const getPositions = (creds) =>
  deltaRequest({ ...creds, method: 'GET', path: '/v2/positions/margined' });

const getWallet = (creds) =>
  deltaRequest({ ...creds, method: 'GET', path: '/v2/wallet/balances' });

const placeOrder = (creds, body) =>
  deltaRequest({ ...creds, method: 'POST', path: '/v2/orders', data: body });

const cancelOrder = (creds, id, productId) =>
  deltaRequest({
    ...creds,
    method: 'DELETE',
    path: '/v2/orders',
    data: { id, product_id: productId },
  });

const closePosition = (creds, body) =>
  deltaRequest({ ...creds, method: 'POST', path: '/v2/positions/close_all', data: body });

const getOrder = (creds, orderId) =>
  deltaRequest({ ...creds, method: 'GET', path: `/v2/orders/${orderId}` });

// Active (working / open) orders for an account.
const getOpenOrders = (creds, params) =>
  deltaRequest({
    ...creds,
    method: 'GET',
    path: '/v2/orders',
    params: { states: 'open,pending', page_size: 100, ...(params || {}) },
  });

const getOrdersHistory = (creds, params) =>
  deltaRequest({ ...creds, method: 'GET', path: '/v2/orders/history', params });

const getWalletTransactions = (creds, params) =>
  deltaRequest({ ...creds, method: 'GET', path: '/v2/wallet/transactions', params });

const setLeverage = (creds, productId, leverage) =>
  deltaRequest({
    ...creds,
    method: 'POST',
    path: `/v2/products/${productId}/orders/leverage`,
    data: { leverage: String(leverage) },
  });

const getLeverage = (creds, productId) =>
  deltaRequest({
    ...creds,
    method: 'GET',
    path: `/v2/products/${productId}/orders/leverage`,
  });

// Public helpers (no API key needed)
const getProductsPublic = () =>
  deltaRequest({ method: 'GET', path: '/v2/products', isPublic: true });

const getCandlesPublic = ({ symbol, resolution, start, end }) =>
  deltaRequest({
    method: 'GET',
    path: '/v2/history/candles',
    params: { symbol, resolution, start, end },
    isPublic: true,
  });

module.exports = {
  deltaRequest,
  wsAuthPayload,
  getPositions,
  getWallet,
  placeOrder,
  cancelOrder,
  closePosition,
  getOrder,
  getOpenOrders,
  getOrdersHistory,
  getWalletTransactions,
  setLeverage,
  getLeverage,
  getProductsPublic,
  getCandlesPublic,
};
