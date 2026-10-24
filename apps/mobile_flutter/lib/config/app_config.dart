import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// A selectable API backend (kept for labels; mobile always uses Cloud).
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
/// The app always talks to the Cloud API (`productionApiBaseUrl`).
class AppConfig {
  static const serverHost = '64.23.132.106';
  static const serverPort = 83;
  static const _selectedServerKey = 'clini_voice_selected_server';
  static const resolvedApiBaseKey = 'clini_voice_resolved_api_base';

  static const productionApiBaseUrl =
      'http://$serverHost:$serverPort/backend';

  static String? _resolvedApiBaseUrl;
  static String _selectedServerId = 'production';
  static SharedPreferences? _prefs;

  static String get selectedServerId => _selectedServerId;

  static String get apiBaseUrl =>
      _resolvedApiBaseUrl ?? productionApiBaseUrl;

  static bool get isUsingLocalApi => false;

  static List<ApiServerOption> get serverOptions => [
        ApiServerOption(
          id: 'production',
          label: 'Cloud',
          description: 'Live server ($serverHost)',
          baseUrls: [productionApiBaseUrl],
        ),
      ];

  static ApiServerOption get selectedServer => serverOptions.first;

  static Future<void> init() async {
    _prefs = await SharedPreferences.getInstance();
    _selectedServerId = 'production';
    await _prefs?.setString(_selectedServerKey, 'production');
    // Drop any old local/auto cached base so cold start always uses cloud.
    await _prefs?.remove(resolvedApiBaseKey);
    _resolvedApiBaseUrl = productionApiBaseUrl;
  }

  static Future<void> _persistResolvedApiBase(String base) async {
    await _prefs?.setString(resolvedApiBaseKey, base);
  }

  static Future<void> setSelectedServerId(String id) async {
    // Mobile is cloud-only; ignore attempts to switch away.
    _selectedServerId = 'production';
    await _prefs?.setString(_selectedServerKey, 'production');
    _resolvedApiBaseUrl = productionApiBaseUrl;
  }

  /// Resolve the active base URL (always Cloud).
  static Future<String> resolveApiBaseUrl({http.Client? client}) async {
    final httpClient = client ?? http.Client();
    final ownedClient = client == null;
    try {
      final base = productionApiBaseUrl;
      if (await _isReachable(httpClient, base)) {
        _resolvedApiBaseUrl = base;
        await _persistResolvedApiBase(base);
        debugPrint('CliniVoice API [production]: $base');
        return base;
      }

      _resolvedApiBaseUrl = base;
      await _persistResolvedApiBase(base);
      debugPrint('CliniVoice API [production] fallback: $base');
      return base;
    } finally {
      if (ownedClient) httpClient.close();
    }
  }

  /// Kept for callers; always stays on Cloud.
  static Future<String> switchServer(String id, {http.Client? client}) async {
    await setSelectedServerId('production');
    return resolveApiBaseUrl(client: client);
  }

  static Future<bool> _isReachable(http.Client client, String baseUrl) async {
    try {
      final uri = Uri.parse('$baseUrl/health');
      final response = await client
          .get(uri)
          .timeout(const Duration(milliseconds: 3500));
      return response.statusCode == 200 &&
          response.body.contains('clini_voice_ai_api');
    } catch (_) {
      return false;
    }
  }

  static void resetResolvedApiBaseUrl() {
    _resolvedApiBaseUrl = productionApiBaseUrl;
  }
}
