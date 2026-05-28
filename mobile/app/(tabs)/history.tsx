import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../src/context/ThemeContext';
import { api } from '../../src/api/client';
import { Card, PnLText, Row } from '../../src/components/ui';
import { BarChart, Bar } from '../../src/components/BarChart';
import { SegmentedControl } from '../../src/components/SegmentedControl';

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

type Alert = {
  id: number;
  account_id: number;
  delta_order_id: string;
  product_id: number;
  product_symbol?: string;
  trail_amount?: string;
  state: 'open' | 'fired' | 'cancelled';
  created_at: number;
  fired_at?: number;
  fired_price?: string;
};

function fmtTs(input?: string | number) {
  if (!input) return '';
  const d = typeof input === 'number' ? new Date(input) : new Date(input);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString();
}

function alertBadge(state: Alert['state']) {
  if (state === 'fired') return { label: 'FIRED', dotKey: 'profit' as const };
  if (state === 'cancelled') return { label: 'CANCELLED', dotKey: 'textMuted' as const };
  return { label: 'WATCHING', dotKey: 'accent' as const };
}

export default function HistoryScreen() {
  const { theme } = useTheme();
  const [view, setView] = useState<'trades' | 'alerts'>('trades');
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadTrades = useCallback(async () => {
    const r = await api.get('/api/history');
    const map = (arr?: { date: string; pnl: number }[]) =>
      (arr ?? []).map((d) => ({ date: d.date, value: d.pnl }));
    setData({
      ...r.data,
      daily: map(r.data?.daily),
      accounts: (r.data?.accounts ?? []).map((a: any) => ({ ...a, daily: map(a.daily) })),
    });
  }, []);

  const loadAlerts = useCallback(async () => {
    const r = await api.get('/api/trailing');
    setAlerts(r.data ?? []);
  }, []);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([loadTrades(), loadAlerts()]);
    } catch {
      /* ignore */
    } finally {
      setRefreshing(false);
    }
  }, [loadTrades, loadAlerts]);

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
      <SegmentedControl
        value={view}
        onChange={setView}
        options={[
          { value: 'trades', label: 'Trades' },
          { value: 'alerts', label: `Alerts${alerts.length ? ` (${alerts.length})` : ''}` },
        ]}
      />

      {view === 'trades' ? (
        <>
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
                <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>
                  {a.label}
                </Text>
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
                  const isTrailing =
                    o.stop_order_type && /trail|stop/i.test(o.stop_order_type);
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
        </>
      ) : (
        <>
          <Card>
            <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>
              Trailing stop alerts
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
              Push notifications fire as soon as Delta executes a trailing stop you set from
              this app.
            </Text>
          </Card>
          {alerts.length === 0 ? (
            <Card>
              <Text style={{ color: theme.textMuted }}>
                No trailing stops yet. Set one from the Positions tab to start watching.
              </Text>
            </Card>
          ) : (
            alerts.map((alert) => {
              const badge = alertBadge(alert.state);
              const dotColor = (theme as any)[badge.dotKey];
              const when = alert.fired_at ?? alert.created_at;
              return (
                <Card key={alert.id}>
                  <Row>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 4,
                          backgroundColor: dotColor,
                        }}
                      />
                      <Text style={{ color: theme.text, fontWeight: '600' }}>
                        {alert.product_symbol ?? `#${alert.product_id}`}
                      </Text>
                    </View>
                    <Text style={{ color: dotColor, fontSize: 11, fontWeight: '700' }}>
                      {badge.label}
                    </Text>
                  </Row>
                  <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
                    Trail amount {alert.trail_amount ?? '—'}
                    {alert.fired_price ? `   • fired @ ${alert.fired_price}` : ''}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>
                    {alert.fired_at
                      ? `Fired ${fmtTs(alert.fired_at)}`
                      : `Set ${fmtTs(when)}`}
                  </Text>
                </Card>
              );
            })
          )}
        </>
      )}
    </ScrollView>
  );
}
