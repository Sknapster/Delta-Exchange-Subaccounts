import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../api/client';
import type { Product } from '../components/ProductPicker';

const CACHE_KEY = 'products_cache_v1';
const TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

type ById = Record<number, Product>;
let memo: { at: number; byId: ById } | null = null;
let inflight: Promise<ById> | null = null;

async function fetchProducts(): Promise<ById> {
  if (memo && Date.now() - memo.at < TTL_MS) return memo.byId;

  // Try AsyncStorage cache first to avoid network on cold start.
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { at: number; byId: ById };
      if (parsed?.at && Date.now() - parsed.at < TTL_MS) {
        memo = parsed;
        return parsed.byId;
      }
    }
  } catch {
    /* ignore parse errors */
  }

  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const r = await api.get('/api/products');
      const list = (r.data?.products ?? []) as Product[];
      const byId: ById = {};
      for (const p of list) byId[p.id] = p;
      memo = { at: Date.now(), byId };
      AsyncStorage.setItem(CACHE_KEY, JSON.stringify(memo)).catch(() => {});
      return byId;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/**
 * Returns a map { product_id: Product } populated once on mount.
 * Subsequent components reuse the in-memory cache, so this is cheap.
 */
export function useProducts() {
  const [byId, setById] = useState<ById>(memo?.byId ?? {});
  useEffect(() => {
    let cancelled = false;
    fetchProducts()
      .then((m) => {
        if (!cancelled) setById(m);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return byId;
}
