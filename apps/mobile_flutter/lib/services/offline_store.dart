import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import '../config/app_config.dart';

class CachedApiResponse {
  CachedApiResponse({required this.data, required this.savedAt});

  final Map<String, dynamic> data;
  final DateTime savedAt;
}

class PendingSyncItem {
  PendingSyncItem({
    required this.id,
    required this.method,
    required this.path,
    required this.body,
    required this.createdAt,
    this.label,
  });

  final String id;
  final String method;
  final String path;
  final Map<String, dynamic>? body;
  final DateTime createdAt;
  final String? label;

  Map<String, dynamic> toJson() => {
        'id': id,
        'method': method,
        'path': path,
        'body': body,
        'createdAt': createdAt.toIso8601String(),
        'label': label,
      };

  factory PendingSyncItem.fromJson(Map<String, dynamic> json) {
    return PendingSyncItem(
      id: json['id'] as String,
      method: json['method'] as String,
      path: json['path'] as String,
      body: json['body'] is Map
          ? Map<String, dynamic>.from(json['body'] as Map)
          : null,
      createdAt: DateTime.tryParse(json['createdAt']?.toString() ?? '') ??
          DateTime.now(),
      label: json['label'] as String?,
    );
  }
}

/// File-backed GET cache + outbound write queue, scoped per API base URL.
class OfflineStore {
  Directory? _root;

  Future<Directory> _ensureRoot() async {
    if (_root != null) return _root!;
    final docs = await getApplicationDocumentsDirectory();
    final hostKey = Uri.parse(AppConfig.apiBaseUrl)
        .host
        .replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
    final dir = Directory(p.join(docs.path, 'clini_offline', hostKey));
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
    _root = dir;
    return dir;
  }

  String _cacheFileName(String path) {
    final safe = path.replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
    return 'cache_$safe.json';
  }

  Future<File> _cacheFile(String path) async {
    final root = await _ensureRoot();
    return File(p.join(root.path, _cacheFileName(path)));
  }

  Future<File> _queueFile() async {
    final root = await _ensureRoot();
    return File(p.join(root.path, 'sync_queue.json'));
  }

  Future<void> putCache(String path, Map<String, dynamic> data) async {
    final file = await _cacheFile(path);
    await file.writeAsString(
      jsonEncode({
        'savedAt': DateTime.now().toIso8601String(),
        'data': data,
      }),
    );
  }

  Future<CachedApiResponse?> getCache(String path) async {
    final file = await _cacheFile(path);
    if (!await file.exists()) return null;
    try {
      final decoded = jsonDecode(await file.readAsString()) as Map<String, dynamic>;
      final data = decoded['data'];
      if (data is! Map) return null;
      return CachedApiResponse(
        data: Map<String, dynamic>.from(data),
        savedAt: DateTime.tryParse(decoded['savedAt']?.toString() ?? '') ??
            DateTime.fromMillisecondsSinceEpoch(0),
      );
    } catch (_) {
      return null;
    }
  }

  Future<List<PendingSyncItem>> listQueue() async {
    final file = await _queueFile();
    if (!await file.exists()) return const [];
    try {
      final decoded = jsonDecode(await file.readAsString());
      if (decoded is! List) return const [];
      return decoded
          .whereType<Map>()
          .map((row) => PendingSyncItem.fromJson(Map<String, dynamic>.from(row)))
          .toList();
    } catch (_) {
      return const [];
    }
  }

  Future<void> _writeQueue(List<PendingSyncItem> items) async {
    final file = await _queueFile();
    await file.writeAsString(jsonEncode(items.map((e) => e.toJson()).toList()));
  }

  Future<PendingSyncItem> enqueue({
    required String method,
    required String path,
    Map<String, dynamic>? body,
    String? label,
  }) async {
    final items = await listQueue();
    final item = PendingSyncItem(
      id: DateTime.now().microsecondsSinceEpoch.toString(),
      method: method,
      path: path,
      body: body,
      createdAt: DateTime.now(),
      label: label,
    );
    items.add(item);
    await _writeQueue(items);
    return item;
  }

  Future<void> removeFromQueue(String id) async {
    final items = await listQueue();
    await _writeQueue(items.where((item) => item.id != id).toList());
  }

  Future<int> pendingCount() async => (await listQueue()).length;

  /// Call after switching servers so files are written under the new host key.
  void resetRoot() {
    _root = null;
  }
}
