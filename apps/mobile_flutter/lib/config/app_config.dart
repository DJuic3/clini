/// Runtime config for CliniVoice mobile.
///
/// Defaults:
/// - Physical Android over USB: use `adb reverse tcp:4000 tcp:4000`, then localhost works
/// - Android emulator: `--dart-define=API_BASE_URL=http://10.0.2.2:4000`
/// - Physical device on Wi‑Fi: `--dart-define=API_BASE_URL=http://<your-mac-lan-ip>:4000`
class AppConfig {
  static const apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://127.0.0.1:4000',
  );
}
