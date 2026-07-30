import 'package:flutter/foundation.dart';

import 'api_client.dart';

/// Shared unread notification badge state for the whole app.
class UnreadInboxController extends ChangeNotifier {
  UnreadInboxController(this._api);

  final ApiClient _api;

  int unread = 0;
  bool loading = false;

  Future<void> refresh() async {
    loading = true;
    notifyListeners();
    try {
      unread = await _api.unreadNotifications();
    } catch (_) {
      // Keep last known count on network blips.
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> markRead(String id) async {
    await _api.markNotificationRead(id);
    await refresh();
  }

  Future<void> markAllRead() async {
    await _api.markAllNotificationsRead();
    await refresh();
  }

  Future<void> deleteOne(String id) async {
    await _api.deleteNotification(id);
    await refresh();
  }

  Future<void> deleteAll() async {
    await _api.deleteAllNotifications();
    await refresh();
  }

  Future<void> markCareConversationOpened(int conversationId) async {
    try {
      await _api.markNotificationsForResource(
        resourceType: 'care_conversation',
        resourceId: conversationId,
      );
    } catch (_) {
      // Best-effort; listMessages also clears on the API.
    }
    await refresh();
  }

  void clear() {
    unread = 0;
    notifyListeners();
  }
}
