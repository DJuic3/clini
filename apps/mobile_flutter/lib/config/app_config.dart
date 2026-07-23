/// Runtime config for CliniVoice mobile.
///
/// Defaults to the production API proxy on the CliniVoice server.
/// Override for local development:
/// - USB phone + adb reverse:
///   `--dart-define=API_BASE_URL=http://127.0.0.1:4000`
/// - Android emulator:
///   `--dart-define=API_BASE_URL=http://10.0.2.2:4000`
/// - Mac LAN:
///   `--dart-define=API_BASE_URL=http://<lan-ip>:4000`
class AppConfig {
  static const serverHost = '63.23.132.106';
  static const serverPort = 82;

  /// Public API base (nginx :82 → Next.js `/backend` → API :4000).
  static const productionApiBaseUrl =
      'http://$serverHost:$serverPort/backend';

  static const apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: productionApiBaseUrl,
  );
}
