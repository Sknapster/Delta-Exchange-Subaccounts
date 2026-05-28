import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Button, Input, Row } from './ui';
import { api } from '../api/client';

/**
 * Modal for creating a new Delta Exchange account slot. Label is required;
 * API key + secret are optional and can be filled in later from Settings.
 */
export function AddAccountSheet({
  visible,
  onClose,
  suggestedLabel,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  suggestedLabel?: string;
  onCreated?: () => void;
}) {
  const { theme } = useTheme();
  const [label, setLabel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setLabel(suggestedLabel ?? '');
      setApiKey('');
      setApiSecret('');
    }
  }, [visible, suggestedLabel]);

  async function save() {
    const trimmed = label.trim();
    if (!trimmed) return Alert.alert('Label required', 'Give this account a name.');
    setSaving(true);
    try {
      await api.post('/api/accounts', {
        label: trimmed,
        api_key: apiKey || undefined,
        api_secret: apiSecret || undefined,
      });
      onCreated?.();
      onClose();
    } catch (e: any) {
      Alert.alert('Could not add account', e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'center' }}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={{
            margin: 24,
            padding: 20,
            borderRadius: 16,
            backgroundColor: theme.surface,
            borderColor: theme.border,
            borderWidth: 1,
            gap: 12,
          }}>
          <Row>
            <Text style={{ color: theme.text, fontSize: 18, fontWeight: '700' }}>
              Add account
            </Text>
            <Pressable onPress={onClose}>
              <Text style={{ color: theme.accent, fontSize: 15 }}>Close</Text>
            </Pressable>
          </Row>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            Add another Delta Exchange sub-account (or any extra API key). You can leave the
            key/secret blank now and fill them in later.
          </Text>

          <Input
            placeholder="Label e.g. Sub 3 / Algo Bot"
            autoCapitalize="words"
            value={label}
            onChangeText={setLabel}
          />
          <Input
            placeholder="API Key (optional)"
            autoCapitalize="none"
            autoCorrect={false}
            value={apiKey}
            onChangeText={setApiKey}
          />
          <Input
            placeholder="API Secret (optional)"
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            value={apiSecret}
            onChangeText={setApiSecret}
          />

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <View style={{ flex: 1 }}>
              <Button title="Cancel" onPress={onClose} variant="ghost" />
            </View>
            <View style={{ flex: 2 }}>
              <Button title="Add account" onPress={save} loading={saving} />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
