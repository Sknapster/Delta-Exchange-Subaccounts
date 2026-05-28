const router = require('express').Router();
const auth = require('../middleware/auth');
const { getProductsPublic } = require('../services/delta');

router.use(auth);

// Cache the product list for 1 hour. Delta's /v2/products is heavy and rarely changes.
let cache = { at: 0, data: null };
const TTL_MS = 60 * 60 * 1000;

router.get('/', async (_req, res, next) => {
  try {
    if (cache.data && Date.now() - cache.at < TTL_MS) {
      return res.json(cache.data);
    }
    const raw = await getProductsPublic();
    // Trim to fields the UI actually needs.
    const products = (raw?.result || []).map((p) => ({
      id: p.id,
      symbol: p.symbol,
      description: p.description,
      contract_type: p.contract_type,
      contract_value: p.contract_value,
      tick_size: p.tick_size,
      state: p.state,
      underlying_asset: p.underlying_asset?.symbol,
      quoting_asset: p.quoting_asset?.symbol,
    }));
    const payload = { products };
    cache = { at: Date.now(), data: payload };
    res.json(payload);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
