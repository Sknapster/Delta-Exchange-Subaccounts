import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Button, Input, Row } from './ui';
import { api } from '../api/client';

const PRESETS = [1, 2, 5, 10, 20, 50, 100];

export function LeverageSheet({
  visible,
  onClose,
  accountId,
  productId,
  symbol,
  current,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  accountId: number;
  productId: number;
  symbol?: string;
  current?: string | number;
  onSaved?: (lev: string) => void;
}) {
  const { theme } = useTheme();
  const [value, setValue] = useState(String(current ?? '10'));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) setValue(String(current ?? '10'));
  }, [visible, current]);

  async function save() {
    const lev = Number(value);
    if (!Number.isFinite(lev) || lev <= 0) {
      return Alert.alert('Invalid leverage', 'Enter a positive number');
    }
    setSaving(true);
    try {
      await api.post(`/api/leverage/${accountId}/${productId}`, { leverage: String(lev) });
      onSaved?.(String(lev));
      onClose();
    } catch (e: any) {
      Alert.alert('Failed to set leverage', e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'center' }}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={{
            margin: 24,
            padding: 20,
            borderRadius: 16,
            backgroundColor: theme.surface,
            borderColor: theme.border,
            borderWidth: 1,
            gap: 14,
          }}>
          <Row>
            <Text style={{ color: theme.text, fontSize: 18, fontWeight: '700' }}>
              Leverage{symbol ? ` · ${symbol}` : ''}
            </Text>
            <Pressable onPress={onClose}>
              <Text style={{ color: theme.accent, fontSize: 15 }}>Close</Text>
            </Pressable>
          </Row>

          <Input
            keyboardType="numeric"
            value={value}
            onChangeText={setValue}
            placeholder="e.g. 10"
          />
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {PRESETS.map((p) => (
              <Pressable
                key={p}
                onPress={() => setValue(String(p))}
                style={{
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  borderRadius: 8,
                  backgroundColor: value === String(p) ? theme.accent : theme.surfaceAlt,
                }}>
                <Text style={{ color: value === String(p) ? '#fff' : theme.text }}>{p}x</Text>
              </Pressable>
            ))}
          </View>
          <Button title={`Set ${value}x`} onPress={save} loading={saving} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
