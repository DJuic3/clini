import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// A selectable API backend. Local and production can hold the same seeded data;
/// each keeps its own login session on the device.
class ApiServerOption {
  const ApiServerOption({
    required this.id,
    required this.label,
    required this.description,
    required this.baseUrls,
  });

  final String id;
  final String label;
  final String description;

  /// One or more base URLs to try (first reachable wins for this option).
  final List<String> baseUrls;
}

/// Runtime config for CliniVoice mobile.
///
/// Users can pick Local / Cloud / Auto. Sessions are stored per server URL.
///
/// Overrides:
///   `--dart-define=API_BASE_URL=http://10.0.2.2:4000`
///   `--dart-define=LOCAL_API_HOST=192.168.1.20`
class AppConfig {
  static const serverHost = '64.23.132.106';
  static const serverPort = 82;
  static const _selectedServerKey = 'clini_voice_selected_server';

  static const productionApiBaseUrl =
      'http://$serverHost:$serverPort/backend';

  static const apiBaseUrlOverride = String.fromEnvironment('API_BASE_URL');

  static const localApiHost = String.fromEnvironment(
    'LOCAL_API_HOST',
    defaultValue: '10.251.82.27',
  );

  static String? _resolvedApiBaseUrl;
  static String _selectedServerId = 'auto';
  static SharedPreferences? _prefs;

  static String get selectedServerId => _selectedServerId;

  static String get apiBaseUrl =>
      _resolvedApiBaseUrl ??
      (apiBaseUrlOverride.isNotEmpty
          ? apiBaseUrlOverride
          : productionApiBaseUrl);

  static bool get isUsingLocalApi {
    final base = apiBaseUrl;
    return base.contains('127.0.0.1') ||
        base.contains('localhost') ||
        base.contains('10.0.2.2') ||
        (localApiHost.isNotEmpty && base.contains(localApiHost));
  }

  static List<String> get localBaseCandidates {
    final list = <String>[
      'http://127.0.0.1:4000',
      'http://localhost:4000',
    ];
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      list.add('http://10.0.2.2:4000');
    }
    if (localApiHost.isNotEmpty &&
        localApiHost != '127.0.0.1' &&
        localApiHost != 'localhost') {
      list.add('http://$localApiHost:4000');
      list.add('http://$localApiHost:82/backend');
    }
    return list;
  }

  static List<ApiServerOption> get serverOptions {
    if (apiBaseUrlOverride.isNotEmpty) {
      return [
        ApiServerOption(
          id: 'override',
          label: 'Custom',
          description: apiBaseUrlOverride,
          baseUrls: [apiBaseUrlOverride],
        ),
      ];
    }

    return [
      ApiServerOption(
        id: 'auto',
        label: 'Auto',
        description: 'Try local first, then cloud',
        baseUrls: [...localBaseCandidates, productionApiBaseUrl],
      ),
      ApiServerOption(
        id: 'local',
        label: 'Local',
        description: 'This computer / clinic Wi‑Fi API',
        baseUrls: localBaseCandidates,
      ),
      ApiServerOption(
        id: 'production',
        label: 'Cloud',
        description: 'Live server ($serverHost)',
        baseUrls: [productionApiBaseUrl],
      ),
    ];
  }

  static ApiServerOption get selectedServer {
    return serverOptions.firstWhere(
      (option) => option.id == _selectedServerId,
      orElse: () => serverOptions.first,
    );
  }

  static Future<void> init() async {
    _prefs = await SharedPreferences.getInstance();
    if (apiBaseUrlOverride.isNotEmpty) {
      _selectedServerId = 'override';
    } else {
      _selectedServerId = _prefs?.getString(_selectedServerKey) ?? 'auto';
    }
  }

  static Future<void> setSelectedServerId(String id) async {
    if (apiBaseUrlOverride.isNotEmpty) return;
    final exists = serverOptions.any((option) => option.id == id);
    if (!exists) return;
    _selectedServerId = id;
    await _prefs?.setString(_selectedServerKey, id);
    _resolvedApiBaseUrl = null;
  }

  /// Resolve the active base URL for the selected server option.
  static Future<String> resolveApiBaseUrl({http.Client? client}) async {
    if (_resolvedApiBaseUrl != null) return _resolvedApiBaseUrl!;

    final option = selectedServer;
    final httpClient = client ?? http.Client();
    final ownedClient = client == null;
    try {
      for (final base in option.baseUrls) {
        if (await _isReachable(httpClient, base)) {
          _resolvedApiBaseUrl = base;
          debugPrint('CliniVoice API [${option.id}]: $base');
          return base;
        }
      }
    } finally {
      if (ownedClient) httpClient.close();
    }

    // Fallbacks when nothing answered health checks.
    if (option.id == 'local') {
      _resolvedApiBaseUrl = option.baseUrls.first;
    } else if (option.id == 'production' || option.id == 'override') {
      _resolvedApiBaseUrl = option.baseUrls.first;
    } else {
      _resolvedApiBaseUrl = productionApiBaseUrl;
    }
    debugPrint('CliniVoice API [${option.id}] fallback: $_resolvedApiBaseUrl');
    return _resolvedApiBaseUrl!;
  }

  /// Switch server and re-resolve the base URL.
  static Future<String> switchServer(String id, {http.Client? client}) async {
    await setSelectedServerId(id);
    return resolveApiBaseUrl(client: client);
  }

  static Future<bool> _isReachable(http.Client client, String baseUrl) async {
    try {
      final uri = Uri.parse('$baseUrl/health');
      final response = await client
          .get(uri)
          .timeout(const Duration(milliseconds: 1500));
      return response.statusCode >= 200 && response.statusCode < 500;
    } catch (_) {
      return false;
    }
  }

  static void resetResolvedApiBaseUrl() {
    _resolvedApiBaseUrl = null;
  }
}
