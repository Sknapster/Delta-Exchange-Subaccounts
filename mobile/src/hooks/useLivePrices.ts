import { useEffect, useRef, useState } from 'react';
import { marketWS, TickerMsg } from '../api/marketWS';

/**
 * Subscribe to live mark prices for a list of symbols.
 * Returns a map { symbol: mark_price (number) } that updates as ticks arrive.
 */
export function useLivePrices(symbols: string[]) {
  const [prices, setPrices] = useState<Record<string, number>>({});
  const symbolsKey = useRef('');

  useEffect(() => {
    const list = Array.from(new Set(symbols.filter(Boolean)));
    const key = list.sort().join(',');
    if (key === symbolsKey.current) return;
    symbolsKey.current = key;
    if (!list.length) return;

    const onMsg = (m: TickerMsg) => {
      if (!m.symbol) return;
      const price = Number(m.mark_price ?? m.close);
      if (!Number.isFinite(price)) return;
      setPrices((p) => (p[m.symbol!] === price ? p : { ...p, [m.symbol!]: price }));
    };
    const unsub = marketWS.subscribe(list, onMsg);
    return () => unsub();
  }, [symbols]);

  return prices;
}
