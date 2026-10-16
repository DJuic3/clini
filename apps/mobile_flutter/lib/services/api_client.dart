import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import 'package:path/path.dart' as p;

import '../config/app_config.dart';
import '../models/models.dart';
import 'offline_controller.dart';

class ApiException implements Exception {
  ApiException(this.message);
  final String message;

  @override
  String toString() => message;
}

class AuthException extends ApiException {
  AuthException([super.message = 'Please sign in again.']);
}

MediaType _imageMediaType(String filePath, {String? fileName}) {
  final ext = p.extension(fileName ?? filePath).toLowerCase();
  switch (ext) {
    case '.png':
      return MediaType('image', 'png');
    case '.webp':
      return MediaType('image', 'webp');
    case '.gif':
      return MediaType('image', 'gif');
    case '.heic':
      return MediaType('image', 'heic');
    case '.heif':
      return MediaType('image', 'heif');
    case '.jpg':
    case '.jpeg':
      return MediaType('image', 'jpeg');
    default:
      // Camera temps on Android/iOS often lack a reliable extension.
      return MediaType('image', 'jpeg');
  }
}

String _imageUploadFileName(String filePath, {String? fileName}) {
  final name = fileName ?? p.basename(filePath);
  final ext = p.extension(name).toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.heic', '.heif']
      .contains(ext)) {
    return name;
  }
  return 'avatar.jpg';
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

  String _serverTokenKey([String? serverId]) =>
      'clini_voice_token_server::${serverId ?? AppConfig.selectedServerId}';

  String _serverUserKey([String? serverId]) =>
      'clini_voice_user_server::${serverId ?? AppConfig.selectedServerId}';

  Future<String?> getToken() async {
    final byUrl = await _storage.read(key: _tokenKey());
    if (byUrl != null && byUrl.isNotEmpty) return byUrl;

    // LAN IP / resolved URL can change between launches; fall back to the
    // session saved for this server option (local / cloud / auto).
    final byServer = await _storage.read(key: _serverTokenKey());
    if (byServer == null || byServer.isEmpty) return null;
    await _storage.write(key: _tokenKey(), value: byServer);
    return byServer;
  }

  Future<AuthUser?> getUser() async {
    final raw = await _storage.read(key: _userKey());
    final parsed = _parseUser(raw);
    if (parsed != null) return parsed;

    final serverRaw = await _storage.read(key: _serverUserKey());
    final serverUser = _parseUser(serverRaw);
    if (serverUser == null) return null;
    await _storage.write(key: _userKey(), value: serverRaw);
    return serverUser;
  }

  AuthUser? _parseUser(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    try {
      return AuthUser.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      return null;
    }
  }

  Future<void> saveSession(String token, AuthUser user) async {
    final base = AppConfig.apiBaseUrl;
    final encoded = jsonEncode(user.toJson());
    await _storage.write(key: _tokenKey(base), value: token);
    await _storage.write(key: _userKey(base), value: encoded);
    await _storage.write(key: _serverTokenKey(), value: token);
    await _storage.write(key: _serverUserKey(), value: encoded);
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
      await _storage.write(key: _serverTokenKey(), value: legacyToken);
      if (legacyUser != null && legacyUser.isNotEmpty) {
        await _storage.write(key: _serverUserKey(), value: legacyUser);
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
    await _storage.delete(key: _serverTokenKey());
    await _storage.delete(key: _serverUserKey());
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
  OfflineController? _offline;

  void attachOffline(OfflineController offline) {
    _offline = offline;
  }

  Uri _uri(String path) => Uri.parse('${AppConfig.apiBaseUrl}$path');

  bool _isNetworkFailure(Object err) {
    final text = err.toString();
    return text.contains('TimeoutException') ||
        text.contains('timed out') ||
        text.contains('SocketException') ||
        text.contains('Connection refused') ||
        text.contains('Failed host lookup') ||
        text.contains('Network is unreachable') ||
        text.contains('ClientException');
  }

  /// Lightweight reachability check against `/health` (no auth, no offline short-circuit).
  Future<bool> pingHealth({Duration timeout = const Duration(seconds: 4)}) async {
    try {
      final response = await _http
          .get(_uri('/health'), headers: const {'Accept': 'application/json'})
          .timeout(timeout);
      return response.statusCode >= 200 && response.statusCode < 500;
    } catch (_) {
      return false;
    }
  }

  Future<Map<String, dynamic>> request(
    String path, {
    String method = 'GET',
    Map<String, dynamic>? body,
    bool cacheGet = true,
    bool queueWhenOffline = false,
    String? offlineLabel,
    bool forceNetwork = false,
  }) async {
    final token = await _session.getToken();
    final headers = <String, String>{
      'Content-Type': 'application/json',
      if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
    };

    Future<Map<String, dynamic>> handleOffline() async {
      final offline = _offline;
      if (method == 'GET' && cacheGet && offline != null) {
        final cached = await offline.store.getCache(path);
        if (cached != null) {
          offline.markServedFromCache(cached.savedAt);
          return cached.data;
        }
      }
      if (method != 'GET' && queueWhenOffline && offline != null) {
        await offline.enqueueWrite(
          method: method,
          path: path,
          body: body,
          label: offlineLabel,
        );
        offline.markNetworkDown();
        throw OfflineQueuedException(
          offlineLabel == null
              ? 'You are offline. Your change was saved on this phone and will sync when you are back online.'
              : '$offlineLabel saved on this phone. It will sync when you are back online.',
        );
      }
      offline?.markNetworkDown();
      throw ApiException(_networkMessage('offline'));
    }

    if (!forceNetwork && _offline?.isOffline == true) {
      return handleOffline();
    }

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
        'DELETE' => _http.delete(uri, headers: headers),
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

      _offline?.markNetworkOk();
      if (method == 'GET' && cacheGet) {
        await _offline?.store.putCache(path, decoded);
      }
      return decoded;
    } on AuthException {
      rethrow;
    } on OfflineQueuedException {
      rethrow;
    } on ApiException {
      rethrow;
    } on http.ClientException catch (err) {
      if (_isNetworkFailure(err)) return handleOffline();
      throw ApiException(_networkMessage(err.message));
    } catch (err) {
      if (_isNetworkFailure(err)) return handleOffline();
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
      queueWhenOffline: true,
      offlineLabel: 'Sickness / triage record',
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

  Future<PatientSummary> getPatient(int userId) async {
    final data = await request('/users/$userId');
    return PatientSummary.fromJson(data['user'] as Map<String, dynamic>);
  }

  Future<PatientHealthSummary> getPatientHealthSummary(int userId) async {
    final data = await request('/users/$userId/health-summary');
    return PatientHealthSummary.fromJson(
      data['summary'] as Map<String, dynamic>,
    );
  }

  Future<List<ChildSummary>> listMyChildren() async {
    final data = await request('/children/mine');
    return (data['children'] as List<dynamic>? ?? const [])
        .map((row) => ChildSummary.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<List<ChildScheduleItem>> listMyChildSchedule({int daysAhead = 30}) async {
    final data = await request('/children/mine/schedule?daysAhead=$daysAhead');
    return (data['items'] as List<dynamic>? ?? const [])
        .map((row) => ChildScheduleItem.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<String> createMyChildScheduleItem({
    required String kind,
    required int childId,
    required String dueAt,
    required String title,
    String? doseLabel,
    String? notes,
    String? appointmentType,
    String? visitType,
  }) async {
    final data = await request(
      '/children/mine/schedule',
      method: 'POST',
      queueWhenOffline: true,
      offlineLabel: 'Visit / vaccine schedule',
      body: {
        'kind': kind,
        'childId': childId,
        'dueAt': dueAt,
        'title': title,
        'doseLabel': ?doseLabel,
        'notes': ?notes,
        'appointmentType': ?appointmentType,
        'visitType': ?visitType,
      },
    );
    return data['itemId']?.toString() ?? '';
  }

  Future<ChildScheduleItem> getMyChildScheduleItem(String itemId) async {
    // Keep hyphens readable for Express `:itemId` (e.g. clinic-visit-3).
    final safeId = Uri.encodeComponent(itemId).replaceAll('%2D', '-');
    final data = await request('/children/mine/schedule/$safeId');
    return ChildScheduleItem.fromJson(data['item'] as Map<String, dynamic>);
  }

  Future<ChildDetail> getMyChild(int childId) async {
    final data = await request('/children/mine/$childId');
    return ChildDetail.fromJson(data['child'] as Map<String, dynamic>);
  }

  /// Caregiver/clinic edit of a child's basic details. Send only changed fields
  /// (snake_case keys, e.g. `full_name`, `date_of_birth`, `notes`).
  Future<void> updateMyChild(int childId, Map<String, dynamic> changes) async {
    await request(
      '/children/mine/$childId',
      method: 'PATCH',
      body: changes,
      queueWhenOffline: true,
      offlineLabel: 'Child details update',
    );
  }

  Future<int> addChildGuardian(
    int childId,
    Map<String, dynamic> guardian,
  ) async {
    final data = await request(
      '/children/mine/$childId/guardians',
      method: 'POST',
      body: guardian,
      queueWhenOffline: true,
      offlineLabel: 'New guardian',
    );
    return (data['guardianId'] as num?)?.toInt() ?? 0;
  }

  Future<void> updateChildGuardian(
    int childId,
    int guardianId,
    Map<String, dynamic> changes,
  ) async {
    await request(
      '/children/mine/$childId/guardians/$guardianId',
      method: 'PATCH',
      body: changes,
      queueWhenOffline: true,
      offlineLabel: 'Guardian update',
    );
  }

  /// Adds a health record; [section] is e.g. `growth`, `immunizations`.
  Future<int> addChildRecord(
    int childId,
    String section,
    Map<String, dynamic> record,
  ) async {
    final data = await request(
      '/children/mine/$childId/records/$section',
      method: 'POST',
      body: record,
      queueWhenOffline: true,
      offlineLabel: 'Child health record',
    );
    return (data['recordId'] as num?)?.toInt() ?? 0;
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
      queueWhenOffline: true,
      offlineLabel: 'Care-team alert',
      body: {
        'category': category,
        'title': title,
        'description': ?description,
        'severity': severity,
      },
    );
    return (data['incidentId'] as num?)?.toInt() ?? 0;
  }

  Future<CareIncident> getIncident(int incidentId) async {
    final data = await request('/incidents/$incidentId');
    final raw = data['incident'];
    if (raw is! Map) {
      throw ApiException('Incident details unavailable');
    }
    return CareIncident.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<List<CareIncident>> listIncidents() async {
    final data = await request('/incidents');
    return (data['incidents'] as List<dynamic>? ?? const [])
        .map((row) => CareIncident.fromJson(row as Map<String, dynamic>))
        .toList();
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

  Future<({CareThreadInfo? conversation, List<CareMessage> messages})>
      listMessages(
    int conversationId, {
    int? afterId,
  }) async {
    final query = afterId != null ? '?afterId=$afterId' : '';
    final data =
        await request('/care/conversations/$conversationId/messages$query');
    final conversationRaw = data['conversation'];
    CareThreadInfo? conversation;
    if (conversationRaw is Map) {
      conversation = CareThreadInfo.fromJson(
        Map<String, dynamic>.from(conversationRaw),
      );
    }
    return (
      conversation: conversation,
      messages: (data['messages'] as List<dynamic>? ?? const [])
          .map((row) => CareMessage.fromJson(
                Map<String, dynamic>.from(row as Map),
              ))
          .toList(),
    );
  }

  /// Best-effort contact details for a care partner (by id or name).
  Future<CarePartner?> findCarePartner({
    int? userId,
    String? fullName,
  }) async {
    final partners = await listCarePartners();
    if (userId != null && userId > 0) {
      for (final partner in partners) {
        if (partner.id == userId) return partner;
      }
    }
    final needle = fullName?.trim().toLowerCase();
    if (needle != null && needle.isNotEmpty) {
      for (final partner in partners) {
        if (partner.fullName.trim().toLowerCase() == needle) return partner;
      }
    }
    return null;
  }

  Future<int> sendMessage(int conversationId, String body) async {
    final data = await request(
      '/care/conversations/$conversationId/messages',
      method: 'POST',
      body: {'body': body},
      queueWhenOffline: true,
      offlineLabel: 'Chat message',
    );
    return (data['messageId'] as num?)?.toInt() ?? 0;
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

  Future<void> deleteNotification(String id) async {
    final encoded = Uri.encodeComponent(id);
    await request('/notifications/$encoded', method: 'DELETE');
  }

  Future<void> deleteAllNotifications() async {
    await request('/notifications', method: 'DELETE');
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

  Future<List<MotherCareTip>> listActiveCareTips() async {
    final data = await request('/care-tips/active');
    return (data['tips'] as List<dynamic>? ?? const [])
        .map((row) => MotherCareTip.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<MotherCareTip> getActiveCareTip(int tipId) async {
    final data = await request('/care-tips/active/$tipId');
    return MotherCareTip.fromJson(data['tip'] as Map<String, dynamic>);
  }

  Future<int> createCareTip({
    required String title,
    String? summary,
    required String body,
    required String category,
    String audience = 'mother',
    bool notifyAudience = true,
    bool isActive = true,
  }) async {
    final data = await request(
      '/care-tips',
      method: 'POST',
      body: {
        'title': title,
        'summary': ?summary,
        'body': body,
        'category': category,
        'audience': audience,
        'notifyAudience': notifyAudience,
        'isActive': isActive,
      },
    );
    return (data['tipId'] as num).toInt();
  }

  Future<void> uploadCareTipImage(int tipId, String filePath) async {
    final token = await _session.getToken();
    final request = http.MultipartRequest('POST', _uri('/care-tips/$tipId/image'));
    if (token != null && token.isNotEmpty) {
      request.headers['Authorization'] = 'Bearer $token';
    }
    final uploadName = _imageUploadFileName(filePath);
    request.files.add(
      await http.MultipartFile.fromPath(
        'image',
        filePath,
        filename: uploadName,
        contentType: _imageMediaType(filePath, fileName: uploadName),
      ),
    );
    final streamed =
        await _http.send(request).timeout(const Duration(seconds: 30));
    final response = await http.Response.fromStream(streamed);
    Map<String, dynamic> decoded;
    try {
      decoded = response.body.isEmpty
          ? <String, dynamic>{}
          : jsonDecode(response.body) as Map<String, dynamic>;
    } on FormatException {
      throw ApiException('Unable to upload tip image (${response.statusCode})');
    }
    if (response.statusCode == 401) {
      await onUnauthorized?.call();
      throw AuthException();
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        decoded['error']?.toString() ??
            'Unable to upload tip image (${response.statusCode})',
      );
    }
  }

  Future<Uint8List> fetchCareTipImageBytes(String imageUrl) async {
    final path = imageUrl.startsWith('http')
        ? Uri.parse(imageUrl).path +
            (Uri.parse(imageUrl).hasQuery ? '?${Uri.parse(imageUrl).query}' : '')
        : imageUrl;
    final token = await _session.getToken();
    final response = await _http
        .get(
          path.startsWith('http') ? Uri.parse(imageUrl) : _uri(path),
          headers: {
            if (token != null && token.isNotEmpty)
              'Authorization': 'Bearer $token',
          },
        )
        .timeout(const Duration(seconds: 20));
    if (response.statusCode == 401) {
      await onUnauthorized?.call();
      throw AuthException();
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException('Care tip image unavailable (${response.statusCode})');
    }
    return response.bodyBytes;
  }

  Future<WardOverview> getMyWard() async {
    final data = await request('/wards/mine');
    return WardOverview.fromJson(data);
  }

  Future<OutbreakSummary> getOutbreakSummary({
    String? from,
    String? to,
    int? diseaseId,
  }) async {
    final params = <String, String>{
      if (from != null && from.isNotEmpty) 'from': from,
      if (to != null && to.isNotEmpty) 'to': to,
      if (diseaseId != null) 'diseaseId': '$diseaseId',
    };
    final qs = params.isEmpty
        ? ''
        : '?${params.entries.map((e) => '${e.key}=${Uri.encodeQueryComponent(e.value)}').join('&')}';
    final data = await request('/outbreaks/summary$qs');
    final summary = data['summary'];
    if (summary is! Map) {
      throw ApiException('Outbreak summary unavailable');
    }
    return OutbreakSummary.fromJson(Map<String, dynamic>.from(summary));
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

  Future<AuthUser> uploadAvatar(String filePath) async {
    final token = await _session.getToken();
    final request = http.MultipartRequest('POST', _uri('/auth/avatar'));
    if (token != null && token.isNotEmpty) {
      request.headers['Authorization'] = 'Bearer $token';
    }
    final uploadName = _imageUploadFileName(filePath);
    request.files.add(
      await http.MultipartFile.fromPath(
        'avatar',
        filePath,
        filename: uploadName,
        contentType: _imageMediaType(filePath, fileName: uploadName),
      ),
    );
    final streamed = await _http.send(request).timeout(const Duration(seconds: 30));
    final response = await http.Response.fromStream(streamed);
    Map<String, dynamic> decoded;
    try {
      decoded = response.body.isEmpty
          ? <String, dynamic>{}
          : jsonDecode(response.body) as Map<String, dynamic>;
    } on FormatException {
      throw ApiException('Unable to upload photo (${response.statusCode})');
    }
    if (response.statusCode == 401) {
      await onUnauthorized?.call();
      throw AuthException();
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        decoded['error']?.toString() ??
            'Unable to upload photo (${response.statusCode})',
      );
    }
    final user = AuthUser.fromJson(decoded['user'] as Map<String, dynamic>);
    final nextToken = decoded['token'] as String?;
    if (nextToken != null && nextToken.isNotEmpty) {
      await _session.saveSession(nextToken, user);
    }
    return user;
  }

  Future<AuthUser> removeAvatar() async {
    final data = await request('/auth/avatar', method: 'DELETE');
    final user = AuthUser.fromJson(data['user'] as Map<String, dynamic>);
    final token = data['token'] as String?;
    if (token != null && token.isNotEmpty) {
      await _session.saveSession(token, user);
    }
    return user;
  }

  Future<Uint8List> fetchAvatarBytes(int userId) async {
    final token = await _session.getToken();
    final response = await _http
        .get(
          _uri('/auth/avatar/$userId'),
          headers: {
            if (token != null && token.isNotEmpty)
              'Authorization': 'Bearer $token',
          },
        )
        .timeout(const Duration(seconds: 20));
    if (response.statusCode == 401) {
      await onUnauthorized?.call();
      throw AuthException();
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException('Avatar unavailable (${response.statusCode})');
    }
    return response.bodyBytes;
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

  Future<AssistantReply> askAssistant(
    String question, {
    String inputSource = 'typed',
  }) async {
    final data = await request(
      '/assistant/assess',
      method: 'POST',
      body: {
        'description': question.trim(),
        'inputSource': inputSource,
      },
    );
    return AssistantReply.fromJson(data);
  }

  Future<PlaygroundSearchResult> searchPlayground(String query) async {
    final data = await request(
      '/playground/search',
      method: 'POST',
      body: {'query': query.trim()},
    );
    return PlaygroundSearchResult.fromJson(data);
  }

  Future<int> submitSuggestion({
    required String message,
    String category = 'improvement',
  }) async {
    final data = await request(
      '/suggestions',
      method: 'POST',
      body: {
        'message': message.trim(),
        'category': category,
      },
    );
    return (data['suggestionId'] as num?)?.toInt() ?? 0;
  }
}
