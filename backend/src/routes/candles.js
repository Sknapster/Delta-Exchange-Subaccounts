const router = require('express').Router();
const auth = require('../middleware/auth');
const { getCandlesPublic } = require('../services/delta');

router.use(auth);

// Cache candles in-memory: key = `${symbol}:${resolution}:${hours}` -> { at, data }
const cache = new Map();
const TTL_MS = 5 * 60 * 1000;

function getCached(key) {
  const v = cache.get(key);
  if (!v) return null;
  if (Date.now() - v.at > TTL_MS) {
    cache.delete(key);
    return null;
  }
  return v.data;
}

/**
 * Public-data candle proxy. Used by the mobile sparkline.
 * GET /api/candles/:symbol?resolution=1h&hours=24
 */
router.get('/:symbol', async (req, res, next) => {
  try {
    const symbol = req.params.symbol;
    const resolution = req.query.resolution || '1h';
    const hours = Math.min(Math.max(parseInt(req.query.hours, 10) || 24, 1), 168);
    const key = `${symbol}:${resolution}:${hours}`;
    const cached = getCached(key);
    if (cached) return res.json(cached);

    const end = Math.floor(Date.now() / 1000);
    const start = end - hours * 3600;
    const raw = await getCandlesPublic({ symbol, resolution, start, end });

    // Normalize to { closes: number[], times: number[] }
    const list = raw?.result || [];
    const closes = [];
    const times = [];
    for (const c of list) {
      const close = Number(c.close ?? c.c);
      const time = Number(c.time ?? c.t);
      if (Number.isFinite(close)) closes.push(close);
      if (Number.isFinite(time)) times.push(time);
    }
    const payload = { symbol, resolution, hours, closes, times };
    cache.set(key, { at: Date.now(), data: payload });
    res.json(payload);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
