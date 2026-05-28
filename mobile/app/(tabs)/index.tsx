import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../src/context/ThemeContext';
import { api } from '../../src/api/client';
import { Card, PnLText, Row } from '../../src/components/ui';
import { useLivePrices } from '../../src/hooks/useLivePrices';

type AccountSummary = {
  account_id: number;
  label: string;
  configured: boolean;
  balance: number;
  unrealized_pnl: number;
  position_count: number;
  positions?: { product_id: number; product_symbol?: string; size: number }[];
  placeholder?: boolean;
  error?: string;
};

type Dashboard = {
  accounts: AccountSummary[];
  total_unrealized: number;
  total_positions: number;
};

export default function DashboardScreen() {
  const { theme } = useTheme();
  const [data, setData] = useState<Dashboard | null>(null);
  const [refreshing, setRefreshing] = useState(false);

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

  return (
    <ScrollView
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.text} />}>
      <Card>
        <Text style={{ color: theme.textMuted, fontSize: 13 }}>Total unrealized P&L</Text>
        <PnLText value={data?.total_unrealized ?? 0} size={32} />
        <Text style={{ color: theme.textMuted, marginTop: 4 }}>
          {data?.total_positions ?? 0} open position{(data?.total_positions ?? 0) === 1 ? '' : 's'}
        </Text>
      </Card>

      {(data?.accounts ?? []).map((a) => {
        const symbols = (a.positions ?? [])
          .map((p) => p.product_symbol)
          .filter(Boolean) as string[];
        return (
          <Card key={a.account_id}>
            <Row>
              <View>
                <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{a.label}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {a.configured ? `Balance: ${a.balance.toFixed(2)}` : 'Not configured'}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <PnLText value={a.unrealized_pnl} />
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {a.position_count} position{a.position_count === 1 ? '' : 's'}
                </Text>
              </View>
            </Row>
            {symbols.length > 0 && (
              <View style={{ marginTop: 10, gap: 4 }}>
                {symbols.map((s) => (
                  <Row key={s}>
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>{s}</Text>
                    <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>
                      {livePrices[s] != null ? livePrices[s].toLocaleString() : '—'}
                    </Text>
                  </Row>
                ))}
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
