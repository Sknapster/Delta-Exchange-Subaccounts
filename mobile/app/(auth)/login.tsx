import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { Button, Input } from '../../src/components/ui';

export default function Login() {
  const { theme } = useTheme();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    try {
      setLoading(true);
      await login(email.trim(), password);
    } catch (e: any) {
      Alert.alert('Login failed', e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ padding: 24, gap: 14, flex: 1, justifyContent: 'center' }}>
        <Text style={{ color: theme.text, fontSize: 28, fontWeight: '700' }}>Delta Tracker</Text>
        <Text style={{ color: theme.textMuted, marginBottom: 8 }}>Sign in to continue</Text>
        <Input
          placeholder="Email"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <Input placeholder="Password" secureTextEntry value={password} onChangeText={setPassword} />
        <Button title="Sign in" onPress={onSubmit} loading={loading} />
        <Link href="/(auth)/register" style={{ color: theme.accent, textAlign: 'center', marginTop: 8 }}>
          Create an account
        </Link>
      </View>
    </SafeAreaView>
  );
}
