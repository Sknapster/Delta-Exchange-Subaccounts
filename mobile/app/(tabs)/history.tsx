import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../src/context/ThemeContext';
import { api } from '../../src/api/client';
import { Card, PnLText, Row } from '../../src/components/ui';
import { BarChart, Bar } from '../../src/components/BarChart';

type FilledOrder = {
  id: number;
  product_id: number;
  product_symbol?: string;
  side: string;
  size: number;
  average_fill_price?: string;
  state: string;
  order_type?: string;
  stop_order_type?: string | null;
  created_at?: string;
};

type AccountHistory = {
  account_id: number;
  label: string;
  configured: boolean;
  realized_pnl: number;
  orders: FilledOrder[];
  daily?: Bar[];
  placeholder?: boolean;
};

type HistoryResponse = {
  accounts: AccountHistory[];
  total_realized: number;
  daily?: Bar[];
};

function fmtTs(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString();
}

export default function HistoryScreen() {
  const { theme } = useTheme();
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const r = await api.get('/api/history');
      // Server returns daily as [{date, pnl}], BarChart wants [{date, value}].
      const map = (arr?: { date: string; pnl: number }[]) =>
        (arr ?? []).map((d) => ({ date: d.date, value: d.pnl }));
      setData({
        ...r.data,
        daily: map(r.data?.daily),
        accounts: (r.data?.accounts ?? []).map((a: any) => ({ ...a, daily: map(a.daily) })),
      });
    } catch {
      /* ignore */
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <ScrollView
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.text} />
      }>
      <Card>
        <Text style={{ color: theme.textMuted, fontSize: 13 }}>Total realized P&L (30d)</Text>
        <PnLText value={data?.total_realized ?? 0} size={32} />
        {data?.daily && data.daily.length > 0 && (
          <View style={{ marginTop: 12 }}>
            <BarChart data={data.daily} height={120} />
          </View>
        )}
      </Card>

      {(data?.accounts ?? []).map((a) => (
        <Card key={a.account_id}>
          <Row>
            <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{a.label}</Text>
            <PnLText value={a.realized_pnl} />
          </Row>
          {a.daily && a.daily.length > 0 && a.configured && (
            <View style={{ marginTop: 10 }}>
              <BarChart data={a.daily} height={70} showLabels={false} />
            </View>
          )}
          {!a.configured ? (
            <Text style={{ color: theme.textMuted, marginTop: 8 }}>
              Add API keys in Settings.
            </Text>
          ) : a.orders.length === 0 ? (
            <Text style={{ color: theme.textMuted, marginTop: 8 }}>No filled orders yet.</Text>
          ) : (
            a.orders.map((o) => {
              const isTrailing = o.stop_order_type && /trail|stop/i.test(o.stop_order_type);
              return (
                <View
                  key={`${a.account_id}-${o.id}`}
                  style={{
                    borderTopColor: theme.border,
                    borderTopWidth: 1,
                    paddingTop: 10,
                    marginTop: 10,
                  }}>
                  <Row>
                    <Text style={{ color: theme.text, fontWeight: '600' }}>
                      {o.product_symbol ?? `#${o.product_id}`}
                    </Text>
                    <Text
                      style={{
                        color: o.side === 'buy' ? theme.profit : theme.loss,
                        fontWeight: '600',
                        fontSize: 12,
                      }}>
                      {o.side?.toUpperCase()}
                    </Text>
                  </Row>
                  <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                    {Math.abs(o.size)} @ {o.average_fill_price ?? '—'}
                    {isTrailing ? '   • trailing SL' : ''}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>
                    {fmtTs(o.created_at)}
                  </Text>
                </View>
              );
            })
          )}
        </Card>
      ))}
    </ScrollView>
  );
}
