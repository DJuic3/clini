import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { colors } from '@/constants/theme';
import { createEncounter } from '@/lib/api';

const SYMPTOMS = [
  { key: 'severeHeadache', label: 'Severe headache' },
  { key: 'blurredVision', label: 'Blurred vision' },
  { key: 'convulsions', label: 'Convulsions' },
  { key: 'vaginalBleeding', label: 'Vaginal bleeding' },
  { key: 'severeAbdominalPain', label: 'Severe abdominal pain' },
  { key: 'fever', label: 'Fever' },
  { key: 'reducedFetalMovement', label: 'Reduced fetal movement' },
  { key: 'unableToFeed', label: 'Under-5 unable to feed/breastfeed' },
  { key: 'vomitingEverything', label: 'Vomiting everything' },
  { key: 'lethargy', label: 'Lethargy / unconscious' },
  { key: 'chestIndrawing', label: 'Chest indrawing' },
  { key: 'rapidBreathing', label: 'Fast breathing' },
  { key: 'diarrhea', label: 'Diarrhoea / dehydration concern' },
] as const;

type SymptomKey = (typeof SYMPTOMS)[number]['key'];
type EncounterType = 'maternal' | 'child';

export default function TriageScreen() {
  const [encounterType, setEncounterType] = useState<EncounterType>('maternal');
  const [ageYears, setAgeYears] = useState('');
  const [selected, setSelected] = useState<Record<SymptomKey, boolean>>(
    {} as Record<SymptomKey, boolean>,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function toggle(key: SymptomKey) {
    setSelected((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function submit() {
    setLoading(true);
    setError('');

    if (encounterType === 'child') {
      const age = Number(ageYears);
      if (!ageYears || Number.isNaN(age) || age < 0 || age > 5) {
        setError('Enter a child age from 0 to 5 years');
        setLoading(false);
        return;
      }
    }

    try {
      const symptoms = Object.fromEntries(
        SYMPTOMS.map((item) => [item.key, !!selected[item.key]]),
      );
      const age = ageYears ? Number(ageYears) : undefined;
      const result = await createEncounter({
        encounterType,
        inputMode: 'form',
        symptoms: {
          ...symptoms,
          isPregnant: encounterType === 'maternal' ? true : undefined,
          ageYears: age,
        },
      });

      router.push({
        pathname: '/result',
        params: {
          riskLevel: result.risk.riskLevel,
          score: String(result.risk.score),
          action: result.risk.recommendedAction,
          rationale: result.risk.rationale,
          protocols: result.risk.protocolSnippets.join(' | '),
          encounterId: String(result.encounterId),
          referralId: result.referralId ? String(result.referralId) : '',
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Triage failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Select symptoms</Text>
      <Text style={styles.subtitle}>
        Large buttons for maternal and under-5 child triage. Tap all that apply,
        then assess risk.
      </Text>

      <View style={styles.selector}>
        <Pressable
          onPress={() => setEncounterType('maternal')}
          style={[
            styles.selectorButton,
            encounterType === 'maternal' && styles.selectorButtonActive,
          ]}
        >
          <Text
            style={[
              styles.selectorText,
              encounterType === 'maternal' && styles.selectorTextActive,
            ]}
          >
            Maternal
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setEncounterType('child')}
          style={[
            styles.selectorButton,
            encounterType === 'child' && styles.selectorButtonActive,
          ]}
        >
          <Text
            style={[
              styles.selectorText,
              encounterType === 'child' && styles.selectorTextActive,
            ]}
          >
            Child under 5
          </Text>
        </Pressable>
      </View>

      {encounterType === 'child' ? (
        <View style={styles.field}>
          <Text style={styles.label}>Child age in years (0-5)</Text>
          <TextInput
            style={styles.input}
            value={ageYears}
            onChangeText={setAgeYears}
            keyboardType="numeric"
            placeholder="Example: 2"
          />
        </View>
      ) : null}

      <View style={styles.grid}>
        {SYMPTOMS.map((item) => {
          const active = !!selected[item.key];
          return (
            <Pressable
              key={item.key}
              onPress={() => toggle(item.key)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable style={styles.button} onPress={submit} disabled={loading}>
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Assess risk</Text>
        )}
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '800', color: colors.ink },
  subtitle: { color: colors.muted, marginTop: 8, marginBottom: 18 },
  selector: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  selectorButton: {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  selectorButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  selectorText: { color: colors.ink, fontWeight: '800' },
  selectorTextActive: { color: '#fff' },
  field: { marginBottom: 16 },
  label: { color: colors.muted, fontWeight: '700', marginBottom: 6 },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.ink,
  },
  grid: { gap: 10 },
  chip: {
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 16,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: { fontSize: 17, fontWeight: '700', color: colors.ink },
  chipTextActive: { color: '#fff' },
  button: {
    marginTop: 22,
    backgroundColor: colors.accent,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  error: { color: colors.danger, marginTop: 12 },
});
