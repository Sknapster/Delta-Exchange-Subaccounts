import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../src/context/ThemeContext';
import { api } from '../../src/api/client';
import { Button, Card, Input, Row } from '../../src/components/ui';
import { ProductPicker, Product } from '../../src/components/ProductPicker';
import { useLivePrices } from '../../src/hooks/useLivePrices';

type Account = { id: number; label: string; configured: boolean };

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

  const livePrices = useLivePrices(product ? [product.symbol] : []);
  const livePrice = product ? livePrices[product.symbol] : undefined;

  useEffect(() => {
    api.get('/api/accounts').then((r) => {
      const accs = r.data.map((x: any) => ({
        id: x.id,
        label: x.label,
        configured: !!(x.api_key && x.has_secret),
      }));
      setAccounts(accs);
      const first = accs.find((a: Account) => a.configured);
      if (first) setAccountId(first.id);
    });
  }, []);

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
    } catch (e: any) {
      Alert.alert('Order failed', e.message);
    } finally {
      setSubmitting(false);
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

      <ProductPicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={(p) => setProduct(p)}
      />
    </ScrollView>
  );
}
