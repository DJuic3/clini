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

class AuthException extends ApiException {
  AuthException([super.message = 'Please sign in again.']);
}

class SessionStore {
  SessionStore({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage();

  static const _legacyTokenKey = 'clini_voice_token';
  static const _legacyUserKey = 'clini_voice_user';
  static const _legacyApiBaseKey = 'clini_voice_api_base';

  final FlutterSecureStorage _storage;

  String _tokenKey([String? base]) =>
      'clini_voice_token::${base ?? AppConfig.apiBaseUrl}';

  String _userKey([String? base]) =>
      'clini_voice_user::${base ?? AppConfig.apiBaseUrl}';

  Future<String?> getToken() => _storage.read(key: _tokenKey());

  Future<AuthUser?> getUser() async {
    final raw = await _storage.read(key: _userKey());
    if (raw == null || raw.isEmpty) return null;
    try {
      return AuthUser.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      return null;
    }
  }

  Future<void> saveSession(String token, AuthUser user) async {
    final base = AppConfig.apiBaseUrl;
    await _storage.write(key: _tokenKey(base), value: token);
    await _storage.write(
      key: _userKey(base),
      value: jsonEncode(user.toJson()),
    );
  }

  /// Migrate old single-server session keys once.
  Future<void> migrateLegacySessionIfNeeded() async {
    final legacyToken = await _storage.read(key: _legacyTokenKey);
    if (legacyToken == null || legacyToken.isEmpty) return;

    final legacyBase =
        await _storage.read(key: _legacyApiBaseKey) ?? AppConfig.apiBaseUrl;
    final existing = await _storage.read(key: _tokenKey(legacyBase));
    if (existing == null || existing.isEmpty) {
      final legacyUser = await _storage.read(key: _legacyUserKey);
      await _storage.write(key: _tokenKey(legacyBase), value: legacyToken);
      if (legacyUser != null && legacyUser.isNotEmpty) {
        await _storage.write(key: _userKey(legacyBase), value: legacyUser);
      }
    }
    await _storage.delete(key: _legacyTokenKey);
    await _storage.delete(key: _legacyUserKey);
    await _storage.delete(key: _legacyApiBaseKey);
  }

  Future<void> clear({String? base}) async {
    final target = base ?? AppConfig.apiBaseUrl;
    await _storage.delete(key: _tokenKey(target));
    await _storage.delete(key: _userKey(target));
  }

  Future<void> clearAll() async {
    await clear();
    await _storage.delete(key: _legacyTokenKey);
    await _storage.delete(key: _legacyUserKey);
    await _storage.delete(key: _legacyApiBaseKey);
  }
}

class ApiClient {
  ApiClient(this._session, {this.onUnauthorized});

  final SessionStore _session;
  final http.Client _http = http.Client();
  Future<void> Function()? onUnauthorized;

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

      Map<String, dynamic> decoded;
      try {
        decoded = response.body.isEmpty
            ? <String, dynamic>{}
            : jsonDecode(response.body) as Map<String, dynamic>;
      } on FormatException {
        final snippet = response.body.trim();
        throw ApiException(
          snippet.isEmpty
              ? 'Server error (${response.statusCode}). Please try again.'
              : snippet.length > 160
                  ? 'Server error (${response.statusCode}).'
                  : snippet,
        );
      }

      if (response.statusCode == 401) {
        await _session.clear();
        final callback = onUnauthorized;
        if (callback != null) {
          await callback();
        }
        final message = _formatError(decoded['error'], response.statusCode);
        throw AuthException(
          message.contains('token') || message.contains('expired')
              ? 'Your session expired or belongs to another server. Please sign in again.'
              : message,
        );
      }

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
        'Tried localhost first, then the server. '
        'If you are developing locally, start the API on port 4000 '
        '(or use adb reverse / 10.0.2.2 on Android). '
        'Otherwise ensure the server at ${AppConfig.serverHost}:'
        '${AppConfig.serverPort} is reachable.';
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

  Future<int> sendVoiceNote(
    int conversationId,
    String filePath, {
    int? durationMs,
  }) async {
    return sendCareMedia(
      conversationId,
      filePath,
      fieldName: 'file',
      durationMs: durationMs,
      fileName: 'voice-note.m4a',
    );
  }

  Future<int> sendCareMedia(
    int conversationId,
    String filePath, {
    String fieldName = 'file',
    String? fileName,
    int? durationMs,
    String? caption,
  }) async {
    final token = await _session.getToken();
    final request = http.MultipartRequest(
      'POST',
      _uri('/care/conversations/$conversationId/media'),
    );
    if (token != null && token.isNotEmpty) {
      request.headers['Authorization'] = 'Bearer $token';
    }
    if (durationMs != null && durationMs > 0) {
      request.fields['durationMs'] = '$durationMs';
    }
    if (caption != null && caption.trim().isNotEmpty) {
      request.fields['caption'] = caption.trim();
    }
    request.files.add(
      await http.MultipartFile.fromPath(
        fieldName,
        filePath,
        filename: fileName ?? filePath.split('/').last,
      ),
    );

    final streamed = await request.send().timeout(const Duration(seconds: 90));
    final response = await http.Response.fromStream(streamed);
    final decoded = response.body.isEmpty
        ? <String, dynamic>{}
        : jsonDecode(response.body) as Map<String, dynamic>;

    if (response.statusCode == 401) {
      await _session.clear();
      final callback = onUnauthorized;
      if (callback != null) await callback();
      throw AuthException('Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(_formatError(decoded['error'], response.statusCode));
    }
    return (decoded['messageId'] as num).toInt();
  }

  Future<List<int>> downloadCareMedia(int messageId) async {
    final token = await _session.getToken();
    final response = await _http
        .get(
          _uri('/care/messages/$messageId/media'),
          headers: {
            if (token != null && token.isNotEmpty)
              'Authorization': 'Bearer $token',
          },
        )
        .timeout(const Duration(seconds: 30));

    if (response.statusCode == 401) {
      await _session.clear();
      final callback = onUnauthorized;
      if (callback != null) await callback();
      throw AuthException('Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException('Unable to download voice note (${response.statusCode})');
    }
    return response.bodyBytes;
  }

  Future<List<AppNotification>> listNotifications({String status = 'all'}) async {
    final data = await request('/notifications?status=$status');
    return (data['notifications'] as List<dynamic>? ?? const [])
        .map((row) => AppNotification.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<void> markNotificationRead(String id) async {
    final encoded = Uri.encodeComponent(id);
    await request('/notifications/$encoded/read', method: 'PATCH');
  }

  Future<void> markAllNotificationsRead() async {
    await request('/notifications/read-all', method: 'PATCH');
  }

  Future<void> markNotificationsForResource({
    required String resourceType,
    required int resourceId,
  }) async {
    await request(
      '/notifications/resource/read',
      method: 'PATCH',
      body: {
        'resourceType': resourceType,
        'resourceId': resourceId,
      },
    );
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
