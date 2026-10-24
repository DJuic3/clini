import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:permission_handler/permission_handler.dart';

import '../models/models.dart';

typedef NotificationTapCallback = void Function(String? payload);

/// OS notification tray / banner when the app is backgrounded or closed.
class LocalNotificationService {
  LocalNotificationService._();

  static final LocalNotificationService instance = LocalNotificationService._();

  static const androidChannelId = 'clinivoice_alerts';
  static const androidChannelName = 'CliniVoice alerts';
  static const androidChannelDescription =
      'Announcements and care alerts from CliniVoice';

  final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();

  bool _ready = false;
  NotificationTapCallback? onTap;

  Future<void> init({NotificationTapCallback? onTap}) async {
    this.onTap = onTap;
    if (_ready || kIsWeb) return;

    const android = AndroidInitializationSettings('@mipmap/ic_launcher');
    const darwin = DarwinInitializationSettings(
      requestAlertPermission: false,
      requestBadgePermission: false,
      requestSoundPermission: false,
    );

    await _plugin.initialize(
      settings: const InitializationSettings(
        android: android,
        iOS: darwin,
        macOS: darwin,
      ),
      onDidReceiveNotificationResponse: (response) {
        this.onTap?.call(response.payload);
      },
    );

    final androidPlugin = _plugin.resolvePlatformSpecificImplementation<
        AndroidFlutterLocalNotificationsPlugin>();
    await androidPlugin?.createNotificationChannel(
      const AndroidNotificationChannel(
        androidChannelId,
        androidChannelName,
        description: androidChannelDescription,
        importance: Importance.high,
      ),
    );

    _ready = true;
  }

  Future<String?> takeLaunchPayload() async {
    if (kIsWeb) return null;
    final details = await _plugin.getNotificationAppLaunchDetails();
    if (details?.didNotificationLaunchApp != true) return null;
    return details?.notificationResponse?.payload;
  }

  Future<bool> requestPermission() async {
    if (kIsWeb) return false;

    if (Platform.isAndroid) {
      final status = await Permission.notification.request();
      return status.isGranted || status.isLimited;
    }

    if (Platform.isIOS) {
      final ios = _plugin.resolvePlatformSpecificImplementation<
          IOSFlutterLocalNotificationsPlugin>();
      final granted = await ios?.requestPermissions(
            alert: true,
            badge: true,
            sound: true,
          ) ??
          false;
      return granted;
    }

    return true;
  }

  Future<void> showAppNotification(AppNotification notification) async {
    if (!_ready || kIsWeb) return;

    final id = notification.id.hashCode & 0x7fffffff;
    final body = (notification.message ?? '').trim();
    await _plugin.show(
      id: id,
      title: notification.title,
      body: body.isEmpty ? 'Open CliniVoice to view details.' : body,
      notificationDetails: NotificationDetails(
        android: AndroidNotificationDetails(
          androidChannelId,
          androidChannelName,
          channelDescription: androidChannelDescription,
          importance: Importance.high,
          priority: Priority.high,
          styleInformation: body.isEmpty
              ? null
              : BigTextStyleInformation(body, contentTitle: notification.title),
        ),
        iOS: const DarwinNotificationDetails(
          presentAlert: true,
          presentBadge: true,
          presentSound: true,
        ),
      ),
      payload: _payloadFor(notification),
    );
  }

  String _payloadFor(AppNotification notification) {
    final resourceType = notification.resourceType ?? '';
    final resourceId = notification.resourceId?.toString() ?? '';
    return 'id=${notification.id};type=$resourceType;rid=$resourceId';
  }

  static Map<String, String> parsePayload(String? payload) {
    if (payload == null || payload.isEmpty) return const {};
    final out = <String, String>{};
    for (final part in payload.split(';')) {
      final idx = part.indexOf('=');
      if (idx <= 0) continue;
      out[part.substring(0, idx)] = part.substring(idx + 1);
    }
    return out;
  }
}
