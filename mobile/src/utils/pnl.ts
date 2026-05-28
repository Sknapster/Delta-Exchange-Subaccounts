import type { Product } from '../components/ProductPicker';

/**
 * Compute live unrealized P&L from an entry price + size + current mark price.
 *
 * Linear (USDT-settled, the typical Delta India perpetual):
 *   pnl = (mark - entry) * size * contract_value
 *
 * Inverse (coin-settled, e.g. BTCUSD inverse):
 *   pnl = size * contract_value * (1/entry - 1/mark)
 *
 * `size` carries the side: positive = long, negative = short.
 */
export function computeLivePnL(
  position: { entry_price: string | number; size: string | number },
  product: Product | undefined,
  livePrice: number | undefined,
  fallback: number = 0
): number {
  if (livePrice == null || !Number.isFinite(livePrice)) return fallback;
  const entry = Number(position.entry_price);
  const size = Number(position.size);
  if (!Number.isFinite(entry) || !Number.isFinite(size) || entry === 0) return fallback;

  const cv = product?.contract_value != null ? Number(product.contract_value) : 1;
  const ct = (product?.contract_type || '').toLowerCase();
  // Heuristic: contract type names containing "inverse" are inverse perpetuals.
  // Otherwise treat as linear, which covers all USDT-settled Delta perpetuals.
  const isInverse = ct.includes('inverse');

  if (isInverse) {
    return size * cv * (1 / entry - 1 / livePrice);
  }
  return (livePrice - entry) * size * cv;
}

/**
 * Percent change of mark vs entry (always linear-style; just for display).
 */
export function pctMove(entry: number, mark: number): number {
  if (!entry) return 0;
  return ((mark - entry) / entry) * 100;
}
