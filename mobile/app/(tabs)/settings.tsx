import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { api } from '../../src/api/client';
import { Button, Card, Input, Row } from '../../src/components/ui';
import { AddAccountSheet } from '../../src/components/AddAccountSheet';

type Slot = { id: number; label: string; api_key: string | null; has_secret: boolean };

/**
 * Pick a default label for a new account. Counts existing "Sub N" slots and
 * suggests the next number.
 */
function nextSubLabel(slots: Slot[]) {
  const used = new Set(slots.map((s) => s.label));
  let n = 1;
  while (used.has(`Sub ${n}`)) n += 1;
  return `Sub ${n}`;
}

export default function SettingsScreen() {
  const { theme, pref, setPref } = useTheme();
  const { user, logout } = useAuth();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [edits, setEdits] = useState<
    Record<number, { api_key: string; api_secret: string; label: string }>
  >({});
  const [adding, setAdding] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const reload = useCallback(async () => {
    const r = await api.get('/api/accounts');
    setSlots(r.data ?? []);
  }, []);

  useEffect(() => {
    reload().catch(() => {});
  }, [reload]);

  const suggested = useMemo(() => nextSubLabel(slots), [slots]);

  async function save(slot: Slot) {
    const e = edits[slot.id] ?? { api_key: '', api_secret: '', label: '' };
    setSavingId(slot.id);
    try {
      const body: any = { api_secret: e.api_secret || undefined };
      // Only send api_key if user typed something; otherwise keep existing.
      if (e.api_key) body.api_key = e.api_key;
      // Only send label if user typed something different.
      if (e.label && e.label !== slot.label) body.label = e.label;
      await api.put(`/api/accounts/${slot.id}`, body);
      Alert.alert('Saved', `${e.label || slot.label} updated`);
      setEdits((s) => ({ ...s, [slot.id]: { api_key: '', api_secret: '', label: '' } }));
      await reload();
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setSavingId(null);
    }
  }

  function confirmDelete(slot: Slot) {
    Alert.alert(
      'Delete account?',
      `Remove "${slot.label}" from this app? This does not affect your Delta Exchange account itself — it only deletes the API key from this app.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeletingId(slot.id);
            try {
              await api.delete(`/api/accounts/${slot.id}`);
              await reload();
            } catch (err: any) {
              Alert.alert('Could not delete', err.message);
            } finally {
              setDeletingId(null);
            }
          },
        },
      ]
    );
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
              <Text
                style={{
                  color: pref === p ? '#fff' : theme.text,
                  textTransform: 'capitalize',
                }}>
                {p}
              </Text>
            </Pressable>
          ))}
        </Row>
      </Card>

      <Card>
        <Row>
          <View>
            <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>
              Delta Exchange accounts
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
              {slots.length} account{slots.length === 1 ? '' : 's'} · main + sub-accounts
            </Text>
          </View>
          <Pressable
            onPress={() => setAdding(true)}
            style={{
              paddingVertical: 8,
              paddingHorizontal: 12,
              borderRadius: 8,
              backgroundColor: theme.accent,
            }}>
            <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>+ Add</Text>
          </Pressable>
        </Row>
      </Card>

      {slots.map((slot) => {
        const e = edits[slot.id] ?? { api_key: '', api_secret: '', label: '' };
        const isLast = slots.length <= 1;
        return (
          <Card key={slot.id}>
            <Row>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>
                  {slot.label}
                </Text>
                <Text
                  style={{
                    color: slot.has_secret ? theme.profit : theme.textMuted,
                    fontSize: 12,
                    marginTop: 2,
                  }}>
                  {slot.has_secret ? 'Configured' : 'Not configured'}
                </Text>
              </View>
              <Pressable
                onPress={() => confirmDelete(slot)}
                disabled={isLast || deletingId === slot.id}
                style={{
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  borderRadius: 8,
                  backgroundColor: theme.surfaceAlt,
                  opacity: isLast || deletingId === slot.id ? 0.4 : 1,
                }}>
                <Text style={{ color: theme.loss, fontSize: 13, fontWeight: '600' }}>
                  {deletingId === slot.id ? '…' : 'Delete'}
                </Text>
              </Pressable>
            </Row>

            <View style={{ gap: 10, marginTop: 12 }}>
              <Input
                placeholder="Label"
                autoCapitalize="words"
                value={e.label || slot.label}
                onChangeText={(v) =>
                  setEdits((s) => ({ ...s, [slot.id]: { ...e, label: v } }))
                }
              />
              <Input
                placeholder={slot.api_key ? `Key: ${slot.api_key.slice(0, 6)}…` : 'API Key'}
                value={e.api_key}
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={(v) =>
                  setEdits((s) => ({ ...s, [slot.id]: { ...e, api_key: v } }))
                }
              />
              <Input
                placeholder={
                  slot.has_secret
                    ? 'API Secret (hidden, leave blank to keep)'
                    : 'API Secret'
                }
                value={e.api_secret}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={(v) =>
                  setEdits((s) => ({ ...s, [slot.id]: { ...e, api_secret: v } }))
                }
              />
              <Button
                title="Save"
                onPress={() => save(slot)}
                loading={savingId === slot.id}
              />
            </View>
          </Card>
        );
      })}

      <AddAccountSheet
        visible={adding}
        onClose={() => setAdding(false)}
        suggestedLabel={suggested}
        onCreated={reload}
      />
    </ScrollView>
  );
}
