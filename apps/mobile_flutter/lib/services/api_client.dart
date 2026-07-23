import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

import '../config/app_config.dart';
import '../models/models.dart';

class ApiException implements Exception {
  ApiException(this.message);
  final String message;

  @override
  String toString() => message;
}

class SessionStore {
  SessionStore({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage();

  static const _tokenKey = 'clini_voice_token';
  static const _userKey = 'clini_voice_user';

  final FlutterSecureStorage _storage;

  Future<String?> getToken() => _storage.read(key: _tokenKey);

  Future<AuthUser?> getUser() async {
    final raw = await _storage.read(key: _userKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      return AuthUser.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      return null;
    }
  }

  Future<void> saveSession(String token, AuthUser user) async {
    await _storage.write(key: _tokenKey, value: token);
    await _storage.write(key: _userKey, value: jsonEncode(user.toJson()));
  }

  Future<void> clear() async {
    await _storage.delete(key: _tokenKey);
    await _storage.delete(key: _userKey);
  }
}

class ApiClient {
  ApiClient(this._session);

  final SessionStore _session;
  final http.Client _http = http.Client();

  Uri _uri(String path) => Uri.parse('${AppConfig.apiBaseUrl}$path');

  Future<Map<String, dynamic>> request(
    String path, {
    String method = 'GET',
    Map<String, dynamic>? body,
  }) async {
    final token = await _session.getToken();
    final headers = <String, String>{
      'Content-Type': 'application/json',
      if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
    };

    try {
      late http.Response response;
      final uri = _uri(path);
      final future = switch (method) {
        'POST' => _http.post(
            uri,
            headers: headers,
            body: body == null ? null : jsonEncode(body),
          ),
        'PATCH' => _http.patch(
            uri,
            headers: headers,
            body: body == null ? null : jsonEncode(body),
          ),
        _ => _http.get(uri, headers: headers),
      };
      response = await future.timeout(const Duration(seconds: 15));

      final decoded = response.body.isEmpty
          ? <String, dynamic>{}
          : jsonDecode(response.body) as Map<String, dynamic>;

      if (response.statusCode < 200 || response.statusCode >= 300) {
        final error = decoded['error'];
        throw ApiException(_formatError(error, response.statusCode));
      }
      return decoded;
    } on ApiException {
      rethrow;
    } on http.ClientException catch (err) {
      throw ApiException(_networkMessage(err.message));
    } catch (err) {
      final text = err.toString();
      if (text.contains('TimeoutException') ||
          text.contains('timed out') ||
          text.contains('SocketException') ||
          text.contains('Connection refused') ||
          text.contains('Failed host lookup')) {
        throw ApiException(_networkMessage(text));
      }
      rethrow;
    }
  }

  String _networkMessage(String detail) {
    return 'Cannot reach the CliniVoice API at ${AppConfig.apiBaseUrl}. '
        'Make sure the API and web admin are running on the server, '
        'and that port ${AppConfig.serverPort} is open.';
  }

  String _formatError(Object? error, int statusCode) {
    if (error is String && error.trim().isNotEmpty) return error;
    if (error is Map) {
      final formErrors = error['formErrors'];
      if (formErrors is List && formErrors.isNotEmpty) {
        return formErrors.map((e) => e.toString()).join(', ');
      }
      final fieldErrors = error['fieldErrors'];
      if (fieldErrors is Map && fieldErrors.isNotEmpty) {
        return fieldErrors.entries
            .map((entry) => '${entry.key}: ${entry.value}')
            .join(', ');
      }
    }
    return 'Request failed ($statusCode)';
  }

  Future<LoginResponse> login({
    required String identifier,
    String? pin,
    String? password,
  }) async {
    final data = await request(
      '/auth/login',
      method: 'POST',
      body: {
        'identifier': identifier,
        if (pin != null && pin.isNotEmpty) 'pin': pin,
        if (password != null && password.isNotEmpty) 'password': password,
      },
    );
    return LoginResponse.fromJson(data);
  }

  Future<AuthUser> me() async {
    final data = await request('/auth/me');
    final user = AuthUser.fromJson(data['user'] as Map<String, dynamic>);
    final token = data['token'] as String?;
    if (token != null && token.isNotEmpty) {
      await _session.saveSession(token, user);
    }
    return user;
  }

  Future<TriageResult> createEncounter({
    required String encounterType,
    required Map<String, dynamic> symptoms,
    String inputMode = 'form',
    String? notes,
    int? patientUserId,
  }) async {
    final data = await request(
      '/encounters',
      method: 'POST',
      body: {
        'encounterType': encounterType,
        'inputMode': inputMode,
        'symptoms': symptoms,
        'notes': ?notes,
        'patientUserId': ?patientUserId,
      },
    );
    return TriageResult.fromJson(data);
  }

  Future<List<PatientSummary>> listPatients() async {
    final data = await request('/users');
    final users = (data['users'] as List<dynamic>? ?? const [])
        .map((row) => PatientSummary.fromJson(row as Map<String, dynamic>))
        .toList();
    return users;
  }

  Future<List<ChildSummary>> listMyChildren() async {
    final data = await request('/children/mine');
    return (data['children'] as List<dynamic>? ?? const [])
        .map((row) => ChildSummary.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<ChildDetail> getMyChild(int childId) async {
    final data = await request('/children/mine/$childId');
    return ChildDetail.fromJson(data['child'] as Map<String, dynamic>);
  }

  Future<List<EncounterSummary>> listEncounters() async {
    final data = await request('/encounters');
    return (data['encounters'] as List<dynamic>? ?? const [])
        .map((row) => EncounterSummary.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<int> createIncident({
    required String category,
    required String title,
    String? description,
    String severity = 'medium',
  }) async {
    final data = await request(
      '/incidents',
      method: 'POST',
      body: {
        'category': category,
        'title': title,
        'description': ?description,
        'severity': severity,
      },
    );
    return (data['incidentId'] as num).toInt();
  }

  Future<Map<String, dynamic>> sendSos({String? note}) async {
    return request(
      '/incidents/sos',
      method: 'POST',
      body: {'note': ?note},
    );
  }

  Future<List<CarePartner>> listCarePartners() async {
    final data = await request('/care/partners');
    return (data['partners'] as List<dynamic>? ?? const [])
        .map((row) => CarePartner.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<List<CareConversation>> listConversations() async {
    final data = await request('/care/conversations');
    return (data['conversations'] as List<dynamic>? ?? const [])
        .map((row) => CareConversation.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<int> openConversation(int partnerUserId) async {
    final data = await request(
      '/care/conversations',
      method: 'POST',
      body: {'partnerUserId': partnerUserId},
    );
    return (data['conversationId'] as num).toInt();
  }

  Future<List<CareMessage>> listMessages(int conversationId, {int? afterId}) async {
    final query = afterId != null ? '?afterId=$afterId' : '';
    final data = await request('/care/conversations/$conversationId/messages$query');
    return (data['messages'] as List<dynamic>? ?? const [])
        .map((row) => CareMessage.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<int> sendMessage(int conversationId, String body) async {
    final data = await request(
      '/care/conversations/$conversationId/messages',
      method: 'POST',
      body: {'body': body},
    );
    return (data['messageId'] as num).toInt();
  }

  Future<List<AppNotification>> listNotifications({String status = 'all'}) async {
    final data = await request('/notifications?status=$status');
    return (data['notifications'] as List<dynamic>? ?? const [])
        .map((row) => AppNotification.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<void> markNotificationRead(String id) async {
    final numeric = int.tryParse(id);
    if (numeric == null) return;
    await request('/notifications/$numeric/read', method: 'PATCH');
  }

  Future<void> markAllNotificationsRead() async {
    await request('/notifications/read-all', method: 'PATCH');
  }

  Future<int> unreadNotifications() async {
    final data = await request('/notifications/summary');
    return (data['unread'] as num?)?.toInt() ?? 0;
  }

  Future<List<AdBanner>> listActiveBanners({String placement = 'home'}) async {
    final data = await request('/banners/active?placement=$placement');
    return (data['banners'] as List<dynamic>? ?? const [])
        .map((row) => AdBanner.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<List<Campaign>> listActiveCampaigns() async {
    final data = await request('/campaigns/active');
    return (data['campaigns'] as List<dynamic>? ?? const [])
        .map((row) => Campaign.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<WardOverview> getMyWard() async {
    final data = await request('/wards/mine');
    return WardOverview.fromJson(data);
  }

  Future<AuthUser> updateProfile({
    required String fullName,
    String? phone,
    String? email,
    required String languagePref,
  }) async {
    final data = await request(
      '/auth/profile',
      method: 'PATCH',
      body: {
        'fullName': fullName,
        'phone': ?phone,
        'email': ?email,
        'languagePref': languagePref,
      },
    );
    final user = AuthUser.fromJson(data['user'] as Map<String, dynamic>);
    final token = data['token'] as String?;
    if (token != null && token.isNotEmpty) {
      await _session.saveSession(token, user);
    }
    return user;
  }

  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    final data = await request(
      '/auth/change-password',
      method: 'POST',
      body: {
        'currentPassword': currentPassword,
        'newPassword': newPassword,
      },
    );
    final user = AuthUser.fromJson(data['user'] as Map<String, dynamic>);
    final token = data['token'] as String?;
    if (token != null && token.isNotEmpty) {
      await _session.saveSession(token, user);
    }
  }

  Future<void> changePin({
    required String currentPin,
    required String newPin,
  }) async {
    await request(
      '/auth/change-pin',
      method: 'POST',
      body: {
        'currentPin': currentPin,
        'newPin': newPin,
      },
    );
  }
}
