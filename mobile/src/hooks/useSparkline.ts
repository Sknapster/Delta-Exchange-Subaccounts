import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';

type Cache = { at: number; closes: number[] };
const cache = new Map<string, Cache>();
const TTL_MS = 5 * 60 * 1000;

/**
 * Returns the array of 24h hourly closes for a symbol, fetched once and
 * cached for 5 minutes. Empty array while loading.
 */
export function useSparkline(symbol: string | undefined, hours = 24) {
  const [closes, setCloses] = useState<number[]>(() => {
    if (!symbol) return [];
    const c = cache.get(`${symbol}:${hours}`);
    return c && Date.now() - c.at < TTL_MS ? c.closes : [];
  });
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    if (!symbol) return;
    const key = `${symbol}:${hours}`;
    if (lastKey.current === key) return;
    lastKey.current = key;

    const cached = cache.get(key);
    if (cached && Date.now() - cached.at < TTL_MS) {
      setCloses(cached.closes);
      return;
    }
    let cancelled = false;
    api
      .get(`/api/candles/${encodeURIComponent(symbol)}?resolution=1h&hours=${hours}`)
      .then((r) => {
        if (cancelled) return;
        const arr: number[] = Array.isArray(r.data?.closes) ? r.data.closes : [];
        cache.set(key, { at: Date.now(), closes: arr });
        setCloses(arr);
      })
      .catch(() => {
        if (!cancelled) setCloses([]);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, hours]);

  return closes;
}
