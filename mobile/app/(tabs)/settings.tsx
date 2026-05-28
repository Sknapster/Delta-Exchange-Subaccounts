import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { api } from '../../src/api/client';
import { Button, Card, Input, Row } from '../../src/components/ui';

type Slot = { id: number; label: string; api_key: string | null; has_secret: boolean };

export default function SettingsScreen() {
  const { theme, pref, setPref } = useTheme();
  const { user, logout } = useAuth();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [edits, setEdits] = useState<Record<number, { api_key: string; api_secret: string }>>({});

  useEffect(() => {
    api.get('/api/accounts').then((r) => setSlots(r.data));
  }, []);

  async function save(slot: Slot) {
    const e = edits[slot.id] ?? { api_key: '', api_secret: '' };
    try {
      await api.put(`/api/accounts/${slot.id}`, {
        api_key: e.api_key || slot.api_key || '',
        api_secret: e.api_secret || undefined,
      });
      Alert.alert('Saved', `${slot.label} credentials updated`);
      const r = await api.get('/api/accounts');
      setSlots(r.data);
      setEdits((s) => ({ ...s, [slot.id]: { api_key: '', api_secret: '' } }));
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Card>
        <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>Account</Text>
        <Text style={{ color: theme.textMuted, marginTop: 4 }}>{user?.email}</Text>
        <View style={{ marginTop: 12 }}>
          <Button title="Sign out" onPress={logout} variant="ghost" />
        </View>
      </Card>

      <Card>
        <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600', marginBottom: 8 }}>
          Theme
        </Text>
        <Row style={{ gap: 8 }}>
          {(['system', 'light', 'dark'] as const).map((p) => (
            <Pressable
              key={p}
              onPress={() => setPref(p)}
              style={{
                flex: 1,
                paddingVertical: 10,
                borderRadius: 8,
                backgroundColor: pref === p ? theme.accent : theme.surfaceAlt,
                alignItems: 'center',
              }}>
              <Text style={{ color: pref === p ? '#fff' : theme.text, textTransform: 'capitalize' }}>
                {p}
              </Text>
            </Pressable>
          ))}
        </Row>
      </Card>

      {slots.map((slot) => {
        const e = edits[slot.id] ?? { api_key: '', api_secret: '' };
        return (
          <Card key={slot.id}>
            <Row>
              <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{slot.label}</Text>
              <Text style={{ color: slot.has_secret ? theme.profit : theme.textMuted, fontSize: 12 }}>
                {slot.has_secret ? 'Configured' : 'Not configured'}
              </Text>
            </Row>
            <View style={{ gap: 10, marginTop: 12 }}>
              <Input
                placeholder={slot.api_key ? `Key: ${slot.api_key.slice(0, 6)}…` : 'API Key'}
                value={e.api_key}
                autoCapitalize="none"
                onChangeText={(v) => setEdits((s) => ({ ...s, [slot.id]: { ...e, api_key: v } }))}
              />
              <Input
                placeholder={slot.has_secret ? 'API Secret (hidden, leave blank to keep)' : 'API Secret'}
                value={e.api_secret}
                secureTextEntry
                autoCapitalize="none"
                onChangeText={(v) => setEdits((s) => ({ ...s, [slot.id]: { ...e, api_secret: v } }))}
              />
              <Button title="Save" onPress={() => save(slot)} />
            </View>
          </Card>
        );
      })}
    </ScrollView>
  );
}
