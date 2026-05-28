import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../src/context/ThemeContext';
import { api } from '../../src/api/client';
import { Button, Card, Input, Row } from '../../src/components/ui';
import { ProductPicker, Product } from '../../src/components/ProductPicker';
import { useLivePrices } from '../../src/hooks/useLivePrices';

type Account = { id: number; label: string; configured: boolean };
type OpenOrder = {
  id: number;
  product_id: number;
  product_symbol?: string;
  side: string;
  size: number;
  unfilled_size?: number;
  limit_price?: string;
  stop_price?: string;
  trail_amount?: string;
  order_type?: string;
  stop_order_type?: string | null;
};

export default function TradeScreen() {
  const { theme } = useTheme();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [product, setProduct] = useState<Product | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [size, setSize] = useState('');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [orderType, setOrderType] = useState<'market_order' | 'limit_order'>('market_order');
  const [limitPrice, setLimitPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [openOrders, setOpenOrders] = useState<OpenOrder[]>([]);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const livePrices = useLivePrices(product ? [product.symbol] : []);
  const livePrice = product ? livePrices[product.symbol] : undefined;

  const loadAccounts = useCallback(async () => {
    const r = await api.get('/api/accounts');
    const accs = r.data.map((x: any) => ({
      id: x.id,
      label: x.label,
      configured: !!(x.api_key && x.has_secret),
    }));
    setAccounts(accs);
    setAccountId((curr) => curr ?? accs.find((a: Account) => a.configured)?.id ?? null);
  }, []);

  const loadOpenOrders = useCallback(async (id: number | null) => {
    if (!id) return;
    try {
      const r = await api.get(`/api/orders/${id}`);
      setOpenOrders(r.data?.result ?? []);
    } catch {
      setOpenOrders([]);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    loadOpenOrders(accountId);
    if (!accountId) return;
    const id = setInterval(() => loadOpenOrders(accountId), 10000);
    return () => clearInterval(id);
  }, [accountId, loadOpenOrders]);

  async function submit() {
    if (!accountId) return Alert.alert('Select an account');
    if (!product || !size) return Alert.alert('Pick a product and enter size');
    setSubmitting(true);
    try {
      const body: any = {
        product_id: product.id,
        product_symbol: product.symbol,
        size: Number(size),
        side,
        order_type: orderType,
      };
      if (orderType === 'limit_order') body.limit_price = limitPrice;
      await api.post(`/api/orders/${accountId}`, body);
      Alert.alert('Order placed', `${side.toUpperCase()} ${size} ${product.symbol}`);
      setSize('');
      setLimitPrice('');
      loadOpenOrders(accountId);
    } catch (e: any) {
      Alert.alert('Order failed', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelOrder(o: OpenOrder) {
    if (!accountId) return;
    setCancellingId(o.id);
    try {
      await api.delete(`/api/orders/${accountId}/${o.id}?product_id=${o.product_id}`);
      loadOpenOrders(accountId);
    } catch (e: any) {
      Alert.alert('Cancel failed', e.message);
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Card>
        <Text style={{ color: theme.textMuted, marginBottom: 8 }}>Account</Text>
        <Row style={{ gap: 8, flexWrap: 'wrap' }}>
          {accounts.map((a) => (
            <Pressable
              key={a.id}
              disabled={!a.configured}
              onPress={() => setAccountId(a.id)}
              style={{
                paddingVertical: 8,
                paddingHorizontal: 12,
                borderRadius: 8,
                backgroundColor: accountId === a.id ? theme.accent : theme.surfaceAlt,
                opacity: a.configured ? 1 : 0.5,
              }}>
              <Text style={{ color: accountId === a.id ? '#fff' : theme.text }}>{a.label}</Text>
            </Pressable>
          ))}
        </Row>
      </Card>

      <Card>
        <Text style={{ color: theme.textMuted, marginBottom: 8 }}>Product</Text>
        <Pressable
          onPress={() => setPickerOpen(true)}
          style={{
            backgroundColor: theme.surfaceAlt,
            borderRadius: 10,
            paddingVertical: 12,
            paddingHorizontal: 14,
          }}>
          <Row>
            <View>
              <Text style={{ color: theme.text, fontWeight: '600' }}>
                {product ? product.symbol : 'Select product…'}
              </Text>
              {product?.description ? (
                <Text style={{ color: theme.textMuted, fontSize: 12 }} numberOfLines={1}>
                  {product.description}
                </Text>
              ) : null}
            </View>
            <Text style={{ color: theme.text, fontWeight: '700' }}>
              {livePrice != null ? livePrice.toLocaleString() : ''}
            </Text>
          </Row>
        </Pressable>

        <Text style={{ color: theme.textMuted, marginTop: 14, marginBottom: 8 }}>Side</Text>
        <Row style={{ gap: 8 }}>
          {(['buy', 'sell'] as const).map((s) => (
            <Pressable
              key={s}
              onPress={() => setSide(s)}
              style={{
                flex: 1,
                paddingVertical: 10,
                borderRadius: 8,
                backgroundColor:
                  side === s ? (s === 'buy' ? theme.profit : theme.loss) : theme.surfaceAlt,
                alignItems: 'center',
              }}>
              <Text style={{ color: side === s ? '#fff' : theme.text, fontWeight: '600' }}>
                {s.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </Row>

        <Text style={{ color: theme.textMuted, marginTop: 14, marginBottom: 8 }}>Order type</Text>
        <Row style={{ gap: 8 }}>
          {(['market_order', 'limit_order'] as const).map((t) => (
            <Pressable
              key={t}
              onPress={() => setOrderType(t)}
              style={{
                flex: 1,
                paddingVertical: 10,
                borderRadius: 8,
                backgroundColor: orderType === t ? theme.accent : theme.surfaceAlt,
                alignItems: 'center',
              }}>
              <Text style={{ color: orderType === t ? '#fff' : theme.text }}>
                {t === 'market_order' ? 'Market' : 'Limit'}
              </Text>
            </Pressable>
          ))}
        </Row>

        <View style={{ gap: 10, marginTop: 14 }}>
          <Input
            placeholder="Size (contracts)"
            keyboardType="numeric"
            value={size}
            onChangeText={setSize}
          />
          {orderType === 'limit_order' && (
            <Input
              placeholder="Limit price"
              keyboardType="numeric"
              value={limitPrice}
              onChangeText={setLimitPrice}
            />
          )}
          <Button
            title={`Place ${side.toUpperCase()} order`}
            onPress={submit}
            loading={submitting}
            variant={side === 'buy' ? 'primary' : 'danger'}
          />
        </View>
      </Card>

      <Card>
        <Row>
          <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>Open orders</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            {openOrders.length} working
          </Text>
        </Row>
        {openOrders.length === 0 ? (
          <Text style={{ color: theme.textMuted, marginTop: 8 }}>
            {accountId ? 'No working orders.' : 'Select a configured account.'}
          </Text>
        ) : (
          openOrders.map((o) => {
            const isTrailing = !!o.trail_amount;
            const px = o.limit_price || o.stop_price || '—';
            return (
              <View
                key={o.id}
                style={{
                  borderTopColor: theme.border,
                  borderTopWidth: 1,
                  paddingTop: 10,
                  marginTop: 10,
                }}>
                <Row>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ color: theme.text, fontWeight: '600' }}>
                      {o.product_symbol ?? `#${o.product_id}`}
                    </Text>
                    <Text
                      style={{
                        color: o.side === 'buy' ? theme.profit : theme.loss,
                        fontSize: 11,
                        fontWeight: '700',
                      }}>
                      {o.side?.toUpperCase()}
                    </Text>
                  </View>
                  <Button
                    title={cancellingId === o.id ? '…' : 'Cancel'}
                    onPress={() => cancelOrder(o)}
                    loading={cancellingId === o.id}
                    variant="ghost"
                  />
                </Row>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                  {o.unfilled_size ?? o.size} @ {px}
                  {isTrailing ? `  • trail ${o.trail_amount}` : ''}
                  {o.order_type ? `  • ${o.order_type.replace('_order', '')}` : ''}
                </Text>
              </View>
            );
          })
        )}
      </Card>

      <ProductPicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={(p) => setProduct(p)}
      />
    </ScrollView>
  );
}
