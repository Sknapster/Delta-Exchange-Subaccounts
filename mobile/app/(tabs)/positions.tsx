import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../src/context/ThemeContext';
import { api } from '../../src/api/client';
import { Button, Card, Input, PnLText, Row } from '../../src/components/ui';
import { useLivePrices } from '../../src/hooks/useLivePrices';
import { useProducts } from '../../src/hooks/useProducts';
import { computeLivePnL, pctMove } from '../../src/utils/pnl';
import { Sparkline } from '../../src/components/Sparkline';
import { useSparkline } from '../../src/hooks/useSparkline';
import { LeverageSheet } from '../../src/components/LeverageSheet';

type Account = { id: number; label: string; configured: boolean };
type Position = {
  product_id: number;
  product_symbol?: string;
  size: number;
  entry_price: string;
  unrealized_pnl: string;
  leverage?: string | number;
};

function PositionRow({
  account,
  position,
  livePrice,
  product,
  trail,
  setTrail,
  onClose,
  onSetTrailingSL,
  onEditLeverage,
}: {
  account: Account;
  position: Position;
  livePrice: number | undefined;
  product: ReturnType<typeof useProducts>[number] | undefined;
  trail: string;
  setTrail: (v: string) => void;
  onClose: () => void;
  onSetTrailingSL: () => void;
  onEditLeverage: () => void;
}) {
  const { theme } = useTheme();
  const closes = useSparkline(position.product_symbol, 24);
  const serverPnl = Number(position.unrealized_pnl) || 0;
  const livePnl = computeLivePnL(position, product, livePrice, serverPnl);
  const entry = Number(position.entry_price);
  const pct = livePrice != null ? pctMove(entry, livePrice) : 0;
  const sizeNum = Number(position.size);
  const dir = sizeNum >= 0 ? 'LONG' : 'SHORT';
  const dirColor = sizeNum >= 0 ? theme.profit : theme.loss;
  const lev = position.leverage ? `${position.leverage}x` : '—';

  return (
    <View
      style={{
        borderTopColor: theme.border,
        borderTopWidth: 1,
        paddingTop: 12,
        marginTop: 12,
        gap: 8,
      }}>
      <Row>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ color: theme.text, fontWeight: '600' }}>
            {position.product_symbol ?? `#${position.product_id}`}
          </Text>
          <View
            style={{
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 4,
              backgroundColor: dirColor + '22',
            }}>
            <Text style={{ color: dirColor, fontSize: 11, fontWeight: '700' }}>{dir}</Text>
          </View>
          <Pressable
            onPress={onEditLeverage}
            style={{
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 4,
              backgroundColor: theme.surfaceAlt,
            }}>
            <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '600' }}>{lev}</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Sparkline values={closes} />
          <PnLText value={livePnl} />
        </View>
      </Row>
      <Row>
        <Text style={{ color: theme.textMuted, fontSize: 12 }}>
          {Math.abs(sizeNum)} @ {entry}
        </Text>
        <Text
          style={{
            color: livePrice != null ? (pct >= 0 ? theme.profit : theme.loss) : theme.textMuted,
            fontSize: 12,
            fontWeight: '600',
          }}>
          {livePrice != null
            ? `${livePrice.toLocaleString()}  ${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`
            : '—'}
        </Text>
      </Row>
      <Row style={{ gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Input
            placeholder="Trail amount"
            keyboardType="numeric"
            value={trail}
            onChangeText={setTrail}
          />
        </View>
        <Button title="Set SL" onPress={onSetTrailingSL} variant="ghost" />
        <Button title="Close" onPress={onClose} variant="danger" />
      </Row>
    </View>
  );
}

export default function PositionsScreen() {
  const { theme } = useTheme();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [byAccount, setByAccount] = useState<Record<number, Position[]>>({});
  const [trail, setTrail] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [leverageEditor, setLeverageEditor] = useState<
    { accountId: number; productId: number; symbol?: string; current?: string | number } | null
  >(null);

  const products = useProducts();

  const allSymbols = useMemo(() => {
    const set = new Set<string>();
    Object.values(byAccount).forEach((list) =>
      list.forEach((p) => p.product_symbol && set.add(p.product_symbol))
    );
    return Array.from(set);
  }, [byAccount]);
  const livePrices = useLivePrices(allSymbols);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await api.get('/api/accounts');
      const accs: Account[] = res.data.map((r: any) => ({
        id: r.id,
        label: r.label,
        configured: !!(r.api_key && r.has_secret),
      }));
      setAccounts(accs);
      const next: Record<number, Position[]> = {};
      await Promise.all(
        accs.map(async (a) => {
          if (!a.configured) {
            next[a.id] = [];
            return;
          }
          try {
            const r = await api.get(`/api/positions/${a.id}`);
            const list = (r.data?.result ?? []).filter((p: any) => Number(p.size) !== 0);
            next[a.id] = list;
          } catch {
            next[a.id] = [];
          }
        })
      );
      setByAccount(next);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [load]);

  async function close(accountId: number, p: Position) {
    try {
      await api.post(`/api/positions/${accountId}/close`, { product_id: p.product_id });
      Alert.alert('Closed', `${p.product_symbol ?? p.product_id} closed`);
      load();
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  }

  async function setTrailingSL(accountId: number, p: Position) {
    const key = `${accountId}-${p.product_id}`;
    const amt = trail[key];
    if (!amt) return Alert.alert('Trail amount required');
    const side = Number(p.size) > 0 ? 'sell' : 'buy';
    try {
      await api.post(`/api/trailing/${accountId}`, {
        product_id: p.product_id,
        product_symbol: p.product_symbol,
        size: Math.abs(Number(p.size)),
        side,
        trail_amount: amt,
      });
      Alert.alert('Trailing SL set', `Trail ${amt} on ${p.product_symbol ?? p.product_id}`);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.text} />
      }>
      {accounts.map((a) => {
        const positions = byAccount[a.id] ?? [];
        return (
          <Card key={a.id}>
            <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600', marginBottom: 8 }}>
              {a.label}
            </Text>
            {!a.configured ? (
              <Text style={{ color: theme.textMuted }}>Add API keys in Settings.</Text>
            ) : positions.length === 0 ? (
              <Text style={{ color: theme.textMuted }}>No open positions.</Text>
            ) : (
              positions.map((p) => {
                const key = `${a.id}-${p.product_id}`;
                const product = products[p.product_id];
                const live = p.product_symbol ? livePrices[p.product_symbol] : undefined;
                return (
                  <PositionRow
                    key={key}
                    account={a}
                    position={p}
                    livePrice={live}
                    product={product}
                    trail={trail[key] ?? ''}
                    setTrail={(v) => setTrail((s) => ({ ...s, [key]: v }))}
                    onClose={() => close(a.id, p)}
                    onSetTrailingSL={() => setTrailingSL(a.id, p)}
                    onEditLeverage={() =>
                      setLeverageEditor({
                        accountId: a.id,
                        productId: p.product_id,
                        symbol: p.product_symbol,
                        current: p.leverage,
                      })
                    }
                  />
                );
              })
            )}
          </Card>
        );
      })}

      {leverageEditor && (
        <LeverageSheet
          visible
          accountId={leverageEditor.accountId}
          productId={leverageEditor.productId}
          symbol={leverageEditor.symbol}
          current={leverageEditor.current}
          onClose={() => setLeverageEditor(null)}
          onSaved={() => load()}
        />
      )}
    </ScrollView>
  );
}
