import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { AuthUser } from '@clini_voice_ai/shared';
import { ROLE_LABELS, type RoleCode } from '@clini_voice_ai/shared';
import { colors } from '@/constants/theme';
import { clearSession, getStoredUser } from '@/lib/api';

export default function HomeScreen() {
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    getStoredUser().then((stored) => {
      if (!stored) {
        router.replace('/');
        return;
      }
      setUser(stored);
    });
  }, []);

  async function logout() {
    await clearSession();
    router.replace('/');
  }

  if (!user) return null;

  const roleLabels = user.roles
    .map((role) => ROLE_LABELS[role as RoleCode] || role)
    .join(', ');

  return (
    <View style={styles.container}>
      <Text style={styles.hello}>Hello, {user.fullName}</Text>
      <Text style={styles.role}>{roleLabels}</Text>
      <Text style={styles.copy}>
        Start a triage session using large symptom buttons. Voice capture can be
        added on top of this flow.
      </Text>

      {user.permissions.includes('encounter:create') ? (
        <Pressable style={styles.primary} onPress={() => router.push('/triage')}>
          <Text style={styles.primaryText}>Start triage</Text>
        </Pressable>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Your rights include</Text>
        {user.permissions.slice(0, 8).map((permission) => (
          <Text key={permission} style={styles.permission}>
            • {permission}
          </Text>
        ))}
        {user.permissions.length > 8 ? (
          <Text style={styles.permission}>
            • +{user.permissions.length - 8} more
          </Text>
        ) : null}
      </View>

      <Pressable style={styles.secondary} onPress={logout}>
        <Text style={styles.secondaryText}>Sign out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24 },
  hello: { fontSize: 28, fontWeight: '800', color: colors.ink },
  role: { color: colors.primary, fontWeight: '700', marginTop: 4 },
  copy: { color: colors.muted, marginTop: 12, marginBottom: 24, fontSize: 16 },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
  },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  card: {
    marginTop: 20,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  cardTitle: { fontWeight: '800', marginBottom: 8, color: colors.ink },
  permission: { color: colors.muted, marginBottom: 4 },
  secondary: {
    marginTop: 20,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    backgroundColor: '#E8F2EF',
  },
  secondaryText: { color: colors.ink, fontWeight: '700' },
});
