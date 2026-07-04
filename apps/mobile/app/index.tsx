import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { colors } from '@/constants/theme';
import { getStoredUser, login, setSession } from '@/lib/api';

export default function LoginScreen() {
  const [identifier, setIdentifier] = useState('chw@clinivoice.local');
  const [pin, setPin] = useState('1234');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    getStoredUser()
      .then((user) => {
        if (user) router.replace('/home');
      })
      .finally(() => setChecking(false));
  }, []);

  async function onLogin() {
    setLoading(true);
    setError('');
    try {
      const result = await login(identifier.trim(), pin.trim());
      await setSession(result.token, result.user);
      router.replace('/home');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>CliniVoice AI</Text>
      <Text style={styles.subtitle}>
        Voice-first maternal and under-5 child health triage for Senga, Gweru
      </Text>

      <Text style={styles.label}>Phone or email</Text>
      <TextInput
        style={styles.input}
        autoCapitalize="none"
        value={identifier}
        onChangeText={setIdentifier}
        placeholder="chw@clinivoice.local"
      />

      <Text style={styles.label}>PIN</Text>
      <TextInput
        style={styles.input}
        keyboardType="number-pad"
        secureTextEntry
        value={pin}
        onChangeText={setPin}
        placeholder="1234"
        maxLength={6}
      />

      <Pressable style={styles.button} onPress={onLogin} disabled={loading}>
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Sign in</Text>
        )}
      </Pressable>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.hint}>Demo PIN for all users: 1234</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { flex: 1, padding: 24, justifyContent: 'center' },
  title: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.ink,
    marginBottom: 8,
  },
  subtitle: { color: colors.muted, marginBottom: 28, fontSize: 16 },
  label: {
    color: colors.muted,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
  },
  button: {
    marginTop: 20,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  error: { color: colors.danger, marginTop: 12 },
  hint: { color: colors.muted, marginTop: 16 },
});
