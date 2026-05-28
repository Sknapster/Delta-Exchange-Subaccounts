import { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { api } from '../api/client';
import { Input, Row } from './ui';

export type Product = {
  id: number;
  symbol: string;
  description?: string;
  contract_type?: string;
  state?: string;
};

export function ProductPicker({
  visible,
  onClose,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (p: Product) => void;
}) {
  const { theme } = useTheme();
  const [products, setProducts] = useState<Product[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible || products.length) return;
    setLoading(true);
    api
      .get('/api/products')
      .then((r) => setProducts(r.data?.products ?? []))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [visible]);

  const filtered = useMemo(() => {
    const tradable = products.filter((p) => !p.state || p.state === 'live');
    if (!q.trim()) return tradable.slice(0, 200);
    const needle = q.trim().toLowerCase();
    return tradable
      .filter(
        (p) =>
          p.symbol.toLowerCase().includes(needle) ||
          (p.description ?? '').toLowerCase().includes(needle)
      )
      .slice(0, 200);
  }, [products, q]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} transparent={false}>
      <View style={{ flex: 1, backgroundColor: theme.bg, padding: 16 }}>
        <Row>
          <Text style={{ color: theme.text, fontSize: 18, fontWeight: '700' }}>Select product</Text>
          <Pressable onPress={onClose}>
            <Text style={{ color: theme.accent, fontSize: 15 }}>Close</Text>
          </Pressable>
        </Row>
        <View style={{ marginTop: 12, marginBottom: 8 }}>
          <Input
            placeholder="Search symbol e.g. BTCUSD"
            autoCapitalize="characters"
            autoCorrect={false}
            value={q}
            onChangeText={setQ}
          />
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>
          {loading ? 'Loading…' : `${filtered.length} result${filtered.length === 1 ? '' : 's'}`}
        </Text>
        <FlatList
          data={filtered}
          keyExtractor={(p) => String(p.id)}
          ItemSeparatorComponent={() => (
            <View style={{ height: 1, backgroundColor: theme.border }} />
          )}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => {
                onPick(item);
                onClose();
              }}
              style={({ pressed }) => ({
                paddingVertical: 12,
                opacity: pressed ? 0.6 : 1,
              })}>
              <Row>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontWeight: '600' }}>{item.symbol}</Text>
                  {item.description ? (
                    <Text style={{ color: theme.textMuted, fontSize: 12 }} numberOfLines={1}>
                      {item.description}
                    </Text>
                  ) : null}
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {item.contract_type ?? ''}
                </Text>
              </Row>
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}
