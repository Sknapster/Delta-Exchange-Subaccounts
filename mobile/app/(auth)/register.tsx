import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { Button, Input } from '../../src/components/ui';

export default function Register() {
  const { theme } = useTheme();
  const { register } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    try {
      setLoading(true);
      await register(email.trim(), password);
    } catch (e: any) {
      Alert.alert('Registration failed', e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ padding: 24, gap: 14, flex: 1, justifyContent: 'center' }}>
        <Text style={{ color: theme.text, fontSize: 28, fontWeight: '700' }}>Create account</Text>
        <Input
          placeholder="Email"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <Input placeholder="Password" secureTextEntry value={password} onChangeText={setPassword} />
        <Button title="Sign up" onPress={onSubmit} loading={loading} />
        <Link href="/(auth)/login" style={{ color: theme.accent, textAlign: 'center', marginTop: 8 }}>
          Already have an account? Sign in
        </Link>
      </View>
    </SafeAreaView>
  );
}
