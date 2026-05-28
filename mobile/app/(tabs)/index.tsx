import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../src/context/ThemeContext';
import { api } from '../../src/api/client';
import { Card, PnLText, Row } from '../../src/components/ui';
import { useLivePrices } from '../../src/hooks/useLivePrices';
import { useProducts } from '../../src/hooks/useProducts';
import { computeLivePnL } from '../../src/utils/pnl';

type Position = {
  product_id: number;
  product_symbol?: string;
  size: number;
  entry_price?: string;
  unrealized_pnl?: string;
};

type AccountSummary = {
  account_id: number;
  label: string;
  configured: boolean;
  balance: number;
  available_balance?: number;
  position_margin?: number;
  order_margin?: number;
  unrealized_pnl: number;
  position_count: number;
  positions?: Position[];
  placeholder?: boolean;
  error?: string;
};

type Dashboard = {
  accounts: AccountSummary[];
  total_unrealized: number;
  total_positions: number;
  total_balance?: number;
  total_available?: number;
};

function MetricRow({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <Row>
      <Text style={{ color, fontSize: 12 }}>{label}</Text>
      <Text style={{ color, fontSize: 12, fontWeight: '600' }}>{value}</Text>
    </Row>
  );
}

export default function DashboardScreen() {
  const { theme } = useTheme();
  const [data, setData] = useState<Dashboard | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const products = useProducts();

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await api.get('/api/dashboard');
      setData(res.data);
    } catch {
      /* ignore */
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 10000);
    return () => clearInterval(id);
  }, [load]);

  const liveSymbols = useMemo(() => {
    const set = new Set<string>();
    (data?.accounts ?? []).forEach((a) =>
      (a.positions ?? []).forEach((p) => p.product_symbol && set.add(p.product_symbol))
    );
    return Array.from(set);
  }, [data]);
  const livePrices = useLivePrices(liveSymbols);

  const liveTotal = useMemo(() => {
    if (!data) return 0;
    let total = 0;
    for (const a of data.accounts) {
      for (const p of a.positions ?? []) {
        const product = products[p.product_id];
        const live = p.product_symbol ? livePrices[p.product_symbol] : undefined;
        const fallback = Number(p.unrealized_pnl) || 0;
        total += computeLivePnL(
          { entry_price: p.entry_price ?? '0', size: p.size },
          product,
          live,
          fallback
        );
      }
      if (!a.positions) total += a.unrealized_pnl || 0;
    }
    return total;
  }, [data, products, livePrices]);

  return (
    <ScrollView
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.text} />}>
      <Card>
        <Text style={{ color: theme.textMuted, fontSize: 13 }}>Total unrealized P&L</Text>
        <PnLText value={liveTotal} size={32} />
        <Row style={{ marginTop: 6 }}>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            {data?.total_positions ?? 0} open position
            {(data?.total_positions ?? 0) === 1 ? '' : 's'}
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            Available {(data?.total_available ?? 0).toFixed(2)} / {(data?.total_balance ?? 0).toFixed(2)}
          </Text>
        </Row>
      </Card>

      {(data?.accounts ?? []).map((a) => {
        let accountLive = 0;
        const positions = a.positions ?? [];
        for (const p of positions) {
          const product = products[p.product_id];
          const live = p.product_symbol ? livePrices[p.product_symbol] : undefined;
          const fallback = Number(p.unrealized_pnl) || 0;
          accountLive += computeLivePnL(
            { entry_price: p.entry_price ?? '0', size: p.size },
            product,
            live,
            fallback
          );
        }
        return (
          <Card key={a.account_id}>
            <Row>
              <View>
                <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{a.label}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {a.configured ? `Balance ${a.balance.toFixed(2)}` : 'Not configured'}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <PnLText value={accountLive || a.unrealized_pnl} />
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {a.position_count} position{a.position_count === 1 ? '' : 's'}
                </Text>
              </View>
            </Row>
            {a.configured && (
              <View style={{ marginTop: 10, gap: 4 }}>
                <MetricRow
                  label="Available"
                  value={(a.available_balance ?? 0).toFixed(2)}
                  color={theme.textMuted}
                />
                <MetricRow
                  label="Position margin"
                  value={(a.position_margin ?? 0).toFixed(2)}
                  color={theme.textMuted}
                />
                {(a.order_margin ?? 0) > 0 && (
                  <MetricRow
                    label="Order margin"
                    value={(a.order_margin ?? 0).toFixed(2)}
                    color={theme.textMuted}
                  />
                )}
              </View>
            )}
            {positions.length > 0 && (
              <View
                style={{
                  marginTop: 10,
                  gap: 4,
                  borderTopColor: theme.border,
                  borderTopWidth: 1,
                  paddingTop: 10,
                }}>
                {positions.map((p) => {
                  const live = p.product_symbol ? livePrices[p.product_symbol] : undefined;
                  return (
                    <Row key={`${a.account_id}-${p.product_id}`}>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        {p.product_symbol ?? `#${p.product_id}`} {p.size}
                      </Text>
                      <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>
                        {live != null ? live.toLocaleString() : '—'}
                      </Text>
                    </Row>
                  );
                })}
              </View>
            )}
            {a.error ? (
              <Text style={{ color: theme.loss, marginTop: 8, fontSize: 12 }}>{a.error}</Text>
            ) : null}
          </Card>
        );
      })}
    </ScrollView>
  );
}
