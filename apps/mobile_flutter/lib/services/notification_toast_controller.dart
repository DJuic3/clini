import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/models.dart';

/// In-app top toast queue (shown while the app is foregrounded).
class NotificationToastController extends ChangeNotifier {
  AppNotification? active;
  final List<AppNotification> _queue = [];

  void enqueue(AppNotification notification) {
    if (active?.id == notification.id) return;
    if (_queue.any((item) => item.id == notification.id)) return;
    if (active == null) {
      active = notification;
    } else {
      _queue.add(notification);
    }
    notifyListeners();
  }

  void dismissActive() {
    if (active == null && _queue.isEmpty) return;
    active = _queue.isEmpty ? null : _queue.removeAt(0);
    notifyListeners();
  }

  void clear() {
    active = null;
    _queue.clear();
    notifyListeners();
  }
}

/// Tracks which notification IDs have already been surfaced.
class NotificationSeenStore {
  static const key = 'clini_voice_seen_notification_ids';

  static Future<Set<String>> load() async {
    final prefs = await SharedPreferences.getInstance();
    return {...(prefs.getStringList(key) ?? const <String>[])};
  }

  static Future<void> save(Set<String> ids) async {
    final prefs = await SharedPreferences.getInstance();
    final list = ids.toList();
    final keep = list.length <= 300 ? list : list.sublist(list.length - 300);
    await prefs.setStringList(key, keep);
  }

  static Future<void> clear() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(key);
  }
}
