import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';

import 'api_client.dart';
import 'offline_store.dart';

/// Tracks online/offline state, last cached-data age, and pending sync work.
///
/// Uses connectivity_plus as a wake-up signal, plus a background timer that
/// probes the API `/health` endpoint so we detect real internet (not just Wi‑Fi).
class OfflineController extends ChangeNotifier {
  OfflineController({
    required ApiClient api,
    OfflineStore? store,
    Connectivity? connectivity,
  })  : _api = api,
        _store = store ?? OfflineStore(),
        _connectivity = connectivity ?? Connectivity();

  final ApiClient _api;
  final OfflineStore _store;
  final Connectivity _connectivity;

  StreamSubscription<List<ConnectivityResult>>? _sub;
  Timer? _probeTimer;
  bool _probing = false;
  bool _online = true;
  bool _servingCachedData = false;
  DateTime? _cachedDataFrom;
  int _pendingCount = 0;
  bool _syncing = false;
  String? _lastSyncError;
  DateTime? _lastProbeAt;

  bool get isOnline => _online;
  bool get isOffline => !_online;
  bool get servingCachedData => _servingCachedData || isOffline;
  DateTime? get cachedDataFrom => _cachedDataFrom;
  int get pendingCount => _pendingCount;
  bool get syncing => _syncing;
  String? get lastSyncError => _lastSyncError;
  OfflineStore get store => _store;

  String get statusMessage {
    if (_syncing) return 'Syncing offline changes…';
    if (isOffline) {
      final when = _formatWhen(_cachedDataFrom);
      if (when != null) {
        return 'You are offline — showing last updated data from $when';
      }
      return 'You are offline — some actions will sync when you reconnect';
    }
    if (_servingCachedData && _cachedDataFrom != null) {
      final when = _formatWhen(_cachedDataFrom);
      return 'Connection is weak — showing last updated data from $when';
    }
    if (_pendingCount > 0) {
      return '$_pendingCount change${_pendingCount == 1 ? '' : 's'} waiting to sync';
    }
    return '';
  }

  bool get showBanner =>
      isOffline ||
      _servingCachedData ||
      _pendingCount > 0 ||
      _syncing ||
      (_lastSyncError != null && _lastSyncError!.isNotEmpty);

  Future<void> start() async {
    _api.attachOffline(this);
    await refreshPendingCount();
    _sub ??= _connectivity.onConnectivityChanged.listen((_) {
      // Interface changed (Airplane Mode, Wi‑Fi, etc.) — check the API now.
      unawaited(checkConnectivity(force: true));
    });
    _restartProbeTimer();
    await checkConnectivity(force: true);
  }

  /// Call when the app returns to the foreground or the user signs in.
  Future<void> syncIfNeeded() async {
    await checkConnectivity(force: true);
  }

  Future<void> stop() async {
    await _sub?.cancel();
    _sub = null;
    _probeTimer?.cancel();
    _probeTimer = null;
  }

  void _restartProbeTimer() {
    _probeTimer?.cancel();
    // Offline / pending: check often. Online & idle: check less often.
    final interval = (isOffline || _pendingCount > 0)
        ? const Duration(seconds: 5)
        : const Duration(seconds: 20);
    _probeTimer = Timer.periodic(interval, (_) {
      unawaited(checkConnectivity());
    });
  }

  /// Probes the API. When [force] is true, skips the short cooldown between probes.
  Future<void> checkConnectivity({bool force = false}) async {
    if (_probing) return;
    final now = DateTime.now();
    if (!force &&
        _lastProbeAt != null &&
        now.difference(_lastProbeAt!) < const Duration(seconds: 3)) {
      return;
    }

    _probing = true;
    _lastProbeAt = now;
    final wasOnline = _online;
    try {
      // Skip expensive ping if the OS says there is no interface at all.
      try {
        final results = await _connectivity.checkConnectivity();
        final hasInterface = results.any((r) => r != ConnectivityResult.none);
        if (!hasInterface) {
          if (_online) {
            markNetworkDown(cachedAt: _cachedDataFrom);
          }
          return;
        }
      } catch (_) {
        // Plugin failure — still try the API ping.
      }

      final reachable = await _api.pingHealth();
      if (reachable) {
        final recovered = !wasOnline;
        markNetworkOk();
        if (recovered || _pendingCount > 0) {
          _lastSyncError = null;
          await syncPending();
        }
      } else if (_online) {
        markNetworkDown(cachedAt: _cachedDataFrom);
      }
    } finally {
      _probing = false;
      _restartProbeTimer();
    }
  }

  void markServedFromCache(DateTime savedAt) {
    _servingCachedData = true;
    _cachedDataFrom = savedAt;
    _online = false;
    notifyListeners();
    _restartProbeTimer();
  }

  void markNetworkOk() {
    final changed = !_online || _servingCachedData;
    _online = true;
    if (_servingCachedData) {
      _servingCachedData = false;
      _cachedDataFrom = null;
    }
    if (changed) notifyListeners();
  }

  void markNetworkDown({DateTime? cachedAt}) {
    final changed = _online ||
        _cachedDataFrom != cachedAt ||
        (cachedAt != null && !_servingCachedData);
    _online = false;
    if (cachedAt != null) {
      _servingCachedData = true;
      _cachedDataFrom = cachedAt;
    }
    if (changed) {
      notifyListeners();
      _restartProbeTimer();
    }
  }

  Future<void> refreshPendingCount() async {
    _pendingCount = await _store.pendingCount();
    notifyListeners();
    _restartProbeTimer();
  }

  Future<void> enqueueWrite({
    required String method,
    required String path,
    Map<String, dynamic>? body,
    String? label,
  }) async {
    await _store.enqueue(
      method: method,
      path: path,
      body: body,
      label: label,
    );
    await refreshPendingCount();
  }

  Future<void> syncPending() async {
    if (_syncing) return;

    // Always re-check the API before flushing — don't trust a stale offline flag.
    final reachable = await _api.pingHealth();
    if (!reachable) {
      markNetworkDown(cachedAt: _cachedDataFrom);
      return;
    }
    markNetworkOk();

    final items = await _store.listQueue();
    if (items.isEmpty) {
      _pendingCount = 0;
      notifyListeners();
      return;
    }

    _syncing = true;
    _lastSyncError = null;
    notifyListeners();

    try {
      for (final item in items) {
        try {
          await _api.request(
            item.path,
            method: item.method,
            body: item.body,
            cacheGet: false,
            queueWhenOffline: false,
            forceNetwork: true,
          );
          await _store.removeFromQueue(item.id);
        } catch (err) {
          _lastSyncError = err.toString();
          // Stop on first failure so order is preserved.
          break;
        }
      }
    } finally {
      _syncing = false;
      await refreshPendingCount();
    }
  }

  void onServerChanged() {
    _store.resetRoot();
    _servingCachedData = false;
    _cachedDataFrom = null;
    unawaited(refreshPendingCount());
    unawaited(checkConnectivity(force: true));
  }

  static String? _formatWhen(DateTime? value) {
    if (value == null) return null;
    final local = value.toLocal();
    final now = DateTime.now();
    final sameDay = local.year == now.year &&
        local.month == now.month &&
        local.day == now.day;
    final hh = local.hour.toString().padLeft(2, '0');
    final mm = local.minute.toString().padLeft(2, '0');
    if (sameDay) return 'today at $hh:$mm';
    final dd = local.day.toString().padLeft(2, '0');
    final mo = local.month.toString().padLeft(2, '0');
    return '$dd/$mo/${local.year} at $hh:$mm';
  }
}

class OfflineQueuedException implements Exception {
  OfflineQueuedException([
    this.message =
        'You are offline. Your change was saved on this phone and will sync when you are back online.',
  ]);

  final String message;

  @override
  String toString() => message;
}
