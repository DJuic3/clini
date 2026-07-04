import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { colors } from '@/constants/theme';

export default function ResultScreen() {
  const params = useLocalSearchParams<{
    riskLevel: string;
    score: string;
    action: string;
    rationale: string;
    protocols: string;
    encounterId: string;
    referralId: string;
  }>();

  const riskLevel = params.riskLevel || 'low';
  const tone =
    riskLevel === 'high'
      ? styles.high
      : riskLevel === 'medium'
        ? styles.medium
        : styles.low;

  return (
    <View style={styles.container}>
      <View style={[styles.banner, tone]}>
        <Text style={styles.bannerLabel}>Risk level</Text>
        <Text style={styles.bannerValue}>{riskLevel.toUpperCase()}</Text>
        <Text style={styles.bannerMeta}>
          Score {Number(params.score || 0).toFixed(2)} · Action:{' '}
          {(params.action || '').replace('_', ' ')}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Recommendation</Text>
        <Text style={styles.body}>{params.rationale}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Protocol guidance</Text>
        {(params.protocols || '')
          .split(' | ')
          .filter(Boolean)
          .map((snippet) => (
            <Text key={snippet} style={styles.body}>
              • {snippet}
            </Text>
          ))}
      </View>

      <Text style={styles.meta}>
        Encounter #{params.encounterId}
        {params.referralId ? ` · Referral #${params.referralId}` : ''}
      </Text>

      <Pressable style={styles.button} onPress={() => router.replace('/home')}>
        <Text style={styles.buttonText}>Back to home</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  banner: {
    borderRadius: 18,
    padding: 20,
    marginBottom: 16,
  },
  high: { backgroundColor: colors.highBg },
  medium: { backgroundColor: colors.mediumBg },
  low: { backgroundColor: colors.lowBg },
  bannerLabel: { fontWeight: '700', color: colors.muted },
  bannerValue: {
    fontSize: 32,
    fontWeight: '900',
    color: colors.ink,
    marginVertical: 4,
  },
  bannerMeta: { color: colors.ink, fontWeight: '600' },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 12,
  },
  cardTitle: { fontWeight: '800', marginBottom: 8, color: colors.ink },
  body: { color: colors.ink, lineHeight: 22, marginBottom: 4 },
  meta: { color: colors.muted, marginTop: 8 },
  button: {
    marginTop: 20,
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '800' },
});
