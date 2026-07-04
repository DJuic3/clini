import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: '#0F766E' },
          headerTintColor: '#fff',
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: '#F4F7F5' },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'CliniVoice AI' }} />
        <Stack.Screen name="home" options={{ title: 'Home' }} />
        <Stack.Screen name="triage" options={{ title: 'Voice Triage' }} />
        <Stack.Screen name="result" options={{ title: 'Risk Result' }} />
      </Stack>
    </>
  );
}
