import 'dart:async';
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:workmanager/workmanager.dart';

import '../config/app_config.dart';
import '../models/models.dart';
import 'api_client.dart';
import 'app_preferences.dart';
import 'local_notification_service.dart';
import 'notification_toast_controller.dart';
import 'unread_inbox_controller.dart';

const notificationPollTask = 'clinivoice_notification_poll';

/// Foreground + background delivery of new inbox items.
///
/// - App open → top toast
/// - App backgrounded / closed (Android via Workmanager) → system notification
class NotificationDeliveryController with WidgetsBindingObserver {
  NotificationDeliveryController({
    required ApiClient api,
    required UnreadInboxController inbox,
    required AppPreferences prefs,
    required NotificationToastController toasts,
    required void Function(String location) navigate,
  })  : _api = api,
        _inbox = inbox,
        _prefs = prefs,
        _toasts = toasts,
        _navigate = navigate;

  final ApiClient _api;
  final UnreadInboxController _inbox;
  final AppPreferences _prefs;
  final NotificationToastController _toasts;
  final void Function(String location) _navigate;

  Timer? _timer;
  bool _started = false;
  bool _checking = false;
  bool _seeded = false;
  AppLifecycleState _lifecycle = AppLifecycleState.resumed;
  Set<String> _seen = {};

  bool get _isForeground =>
      _lifecycle == AppLifecycleState.resumed ||
      _lifecycle == AppLifecycleState.inactive;

  Future<void> start() async {
    if (_started) return;
    _started = true;
    WidgetsBinding.instance.addObserver(this);
    _seen = await NotificationSeenStore.load();
    _prefs.addListener(_onPrefsChanged);
    await LocalNotificationService.instance.requestPermission();
    await _scheduleBackgroundPoll();
    await checkForNew(forceSeed: true);
    _restartTimer();
  }

  void stop() {
    if (!_started) return;
    _started = false;
    WidgetsBinding.instance.removeObserver(this);
    _prefs.removeListener(_onPrefsChanged);
    _timer?.cancel();
    _timer = null;
  }

  Future<void> onAuthenticated() async {
    _seeded = false;
    await checkForNew(forceSeed: true);
    await _scheduleBackgroundPoll();
    _restartTimer();
  }

  Future<void> onLoggedOut() async {
    _timer?.cancel();
    _timer = null;
    _seeded = false;
    _seen = {};
    _toasts.clear();
    await NotificationSeenStore.clear();
    try {
      await Workmanager().cancelByUniqueName(notificationPollTask);
    } catch (_) {
      // Ignore when the native Workmanager channel is unavailable.
    }
  }

  void openFromPayload(String? payload) {
    final parsed = LocalNotificationService.parsePayload(payload);
    final resourceType = parsed['type'];
    final resourceId = int.tryParse(parsed['rid'] ?? '');
    if (resourceType == 'incident' && resourceId != null) {
      _navigate('/incidents/$resourceId');
      return;
    }
    if (resourceType == 'care_conversation' && resourceId != null) {
      _navigate('/chat/$resourceId');
      return;
    }
    if (resourceType == 'care_tip' && resourceId != null) {
      _navigate('/care/healthy-child/$resourceId');
      return;
    }
    if ((resourceType == 'child_profile' ||
            resourceType == 'child_immunization' ||
            resourceType == 'child_appointment') &&
        resourceId != null) {
      _navigate('/children/$resourceId');
      return;
    }
    _navigate('/notifications?focus=care');
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _lifecycle = state;
    if (state == AppLifecycleState.resumed) {
      unawaited(checkForNew());
      _restartTimer();
    }
  }

  void _onPrefsChanged() {
    if (_prefs.notificationsEnabled) {
      _restartTimer();
      unawaited(_scheduleBackgroundPoll());
    } else {
      _timer?.cancel();
      _timer = null;
      unawaited(() async {
        try {
          await Workmanager().cancelByUniqueName(notificationPollTask);
        } catch (_) {}
      }());
    }
  }

  void _restartTimer() {
    _timer?.cancel();
    if (!_prefs.notificationsEnabled) return;
    _timer = Timer.periodic(const Duration(seconds: 20), (_) {
      unawaited(checkForNew());
    });
  }

  Future<void> _scheduleBackgroundPoll() async {
    if (!_prefs.notificationsEnabled) return;
    try {
      await Workmanager().registerPeriodicTask(
        notificationPollTask,
        notificationPollTask,
        frequency: const Duration(minutes: 15),
        existingWorkPolicy: ExistingPeriodicWorkPolicy.keep,
        constraints: Constraints(networkType: NetworkType.connected),
        backoffPolicy: BackoffPolicy.linear,
        backoffPolicyDelay: const Duration(minutes: 5),
      );
    } catch (_) {
      // Workmanager is best-effort (limited on iOS / simulators).
    }
  }

  Future<void> checkForNew({bool forceSeed = false}) async {
    if (_checking || !_prefs.notificationsEnabled) return;
    _checking = true;
    try {
      final items = await _api.listNotifications(status: 'unread');
      await _inbox.refresh();

      final ids = items.map((item) => item.id).toSet();
      if (!_seeded || forceSeed) {
        _seen = {..._seen, ...ids};
        _seeded = true;
        await NotificationSeenStore.save(_seen);
        return;
      }

      final fresh = items.where((item) => !_seen.contains(item.id)).toList();
      if (fresh.isEmpty) return;

      for (final item in fresh) {
        _seen.add(item.id);
        if (_isForeground) {
          _toasts.enqueue(item);
        } else {
          await LocalNotificationService.instance.showAppNotification(item);
        }
      }
      await NotificationSeenStore.save(_seen);
    } catch (_) {
      // Ignore transient network errors; next tick retries.
    } finally {
      _checking = false;
    }
  }
}

@pragma('vm:entry-point')
void notificationBackgroundDispatcher() {
  Workmanager().executeTask((task, inputData) async {
    if (task != notificationPollTask) return true;
    try {
      final prefs = await SharedPreferences.getInstance();
      final enabled = prefs.getBool('pref_notifications_enabled') ?? true;
      if (!enabled) return true;

      await AppConfig.init();
      await AppConfig.resolveApiBaseUrl();

      final session = SessionStore();
      await session.migrateLegacySessionIfNeeded();
      final token = await session.getToken();
      if (token == null || token.isEmpty) return true;

      final response = await http
          .get(
            Uri.parse('${AppConfig.apiBaseUrl}/notifications?status=unread'),
            headers: {
              'Authorization': 'Bearer $token',
              'Accept': 'application/json',
            },
          )
          .timeout(const Duration(seconds: 20));
      if (response.statusCode < 200 || response.statusCode >= 300) {
        return true;
      }

      final decoded = jsonDecode(response.body) as Map<String, dynamic>;
      final rows = (decoded['notifications'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((row) => AppNotification.fromJson(Map<String, dynamic>.from(row)))
          .toList();

      final seen = await NotificationSeenStore.load();
      final fresh = rows.where((item) => !seen.contains(item.id)).toList();
      if (fresh.isEmpty) return true;

      await LocalNotificationService.instance.init();
      for (final item in fresh) {
        seen.add(item.id);
        await LocalNotificationService.instance.showAppNotification(item);
      }
      await NotificationSeenStore.save(seen);
    } catch (_) {
      // Background failures are silent.
    }
    return true;
  });
}

/// Warm secure-storage key layout for background isolates (no UI).
Future<void> ensureBackgroundSessionReadable() async {
  // Touch FlutterSecureStorage once on the main isolate so iOS keychain
  // access groups are initialized before a background isolate reads tokens.
  const storage = FlutterSecureStorage();
  await storage.read(key: 'clini_voice_background_warmup');
}
