import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../services/app_preferences.dart';
import '../services/unread_inbox_controller.dart';
import '../theme/app_theme.dart';
import 'shell_screen.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  late Future<List<AppNotification>> _future;

  @override
  void initState() {
    super.initState();
    _future = context.read<ApiClient>().listNotifications();
  }

  Future<void> _reload() async {
    setState(() {
      _future = context.read<ApiClient>().listNotifications();
    });
    await _future;
    if (mounted) {
      await context.read<UnreadInboxController>().refresh();
    }
  }

  Future<void> _markAll() async {
    await context.read<UnreadInboxController>().markAllRead();
    await _reload();
  }

  Future<void> _open(AppNotification notification) async {
    if (notification.isUnread) {
      await context.read<UnreadInboxController>().markRead(notification.id);
    } else {
      await context.read<UnreadInboxController>().refresh();
    }
    await _reload();
    if (!mounted) return;

    final resourceType = notification.resourceType;
    final resourceId = notification.resourceId;
    if (resourceType == 'care_conversation' && resourceId != null) {
      context.push('/chat/$resourceId');
      return;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: brandAppBar(context, 'Notifications',
        actions: [
          TextButton(
            onPressed: _markAll,
            child: const Text('Mark all read'),
          ),
        ],
      ),
      body: FutureBuilder<List<AppNotification>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      snapshot.error.toString(),
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: AppColors.danger),
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton(onPressed: _reload, child: const Text('Retry')),
                  ],
                ),
              ),
            );
          }

          final items = snapshot.data ?? const [];
          if (items.isEmpty) {
            return const Center(
              child: Text(
                'No notifications yet.',
                style: TextStyle(color: AppColors.muted),
              ),
            );
          }

          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView.separated(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
              itemCount: items.length,
              separatorBuilder: (_, _) => const SizedBox(height: 8),
              itemBuilder: (context, index) {
                final item = items[index];
                final tone = switch (item.severity) {
                  'critical' => AppColors.danger,
                  'warning' => AppColors.warn,
                  _ => AppColors.primary,
                };
                return Material(
                  color: item.isUnread
                      ? tone.withValues(alpha: 0.06)
                      : Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(16),
                    onTap: () => _open(item),
                    child: Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(
                          color: item.isUnread
                              ? tone.withValues(alpha: 0.35)
                              : AppColors.border,
                        ),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: 40,
                            height: 40,
                            decoration: BoxDecoration(
                              color: tone.withValues(alpha: 0.12),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Icon(
                              item.severity == 'critical'
                                  ? Icons.warning_amber_rounded
                                  : item.type == 'care_message'
                                      ? Icons.chat_bubble_outline_rounded
                                      : Icons.notifications_outlined,
                              color: tone,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        item.title,
                                        style: TextStyle(
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.ink,
                                          fontSize: item.isUnread ? 15 : 14.5,
                                        ),
                                      ),
                                    ),
                                    if (item.isUnread)
                                      Container(
                                        width: 8,
                                        height: 8,
                                        decoration: BoxDecoration(
                                          color: tone,
                                          shape: BoxShape.circle,
                                        ),
                                      ),
                                  ],
                                ),
                                if (item.message != null &&
                                    item.message!.trim().isNotEmpty) ...[
                                  const SizedBox(height: 4),
                                  Text(
                                    item.message!,
                                    style: const TextStyle(
                                      color: AppColors.muted,
                                      height: 1.35,
                                    ),
                                  ),
                                ],
                                if (item.createdAt != null) ...[
                                  const SizedBox(height: 6),
                                  Text(
                                    item.createdAt!
                                        .split('.')
                                        .first
                                        .replaceFirst('T', ' '),
                                    style: const TextStyle(
                                      color: AppColors.muted,
                                      fontSize: 11.5,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          );
        },
      ),
    );
  }
}

Future<void> showSosConfirmDialog(BuildContext context) async {
  final prefs = context.read<AppPreferences>();
  final noteController = TextEditingController();
  var confirmed = !prefs.confirmSos;

  if (prefs.confirmSos) {
    confirmed = await showDialog<bool>(
          context: context,
          builder: (context) {
            return AlertDialog(
              title: const Text('Send SOS?'),
              content: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'This immediately alerts your linked caregiver and clinic nurses.',
                    style: TextStyle(height: 1.4),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: noteController,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      hintText: 'Optional note (location, what happened)',
                    ),
                  ),
                ],
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(context, false),
                  child: const Text('Cancel'),
                ),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(backgroundColor: AppColors.danger),
                  onPressed: () => Navigator.pop(context, true),
                  child: const Text('Send SOS'),
                ),
              ],
            );
          },
        ) ??
        false;
  }

  if (!confirmed || !context.mounted) {
    noteController.dispose();
    return;
  }

  try {
    final result = await context.read<ApiClient>().sendSos(
          note: noteController.text.trim().isEmpty
              ? null
              : noteController.text.trim(),
        );
    noteController.dispose();
    if (!context.mounted) return;
    final caregivers = result['caregiverAlerted'] ?? 0;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        backgroundColor: AppColors.danger,
        content: Text(
          'SOS sent. Care team alerted'
          '${caregivers is num && caregivers > 0 ? ' ($caregivers caregiver)' : ''}.',
        ),
      ),
    );
  } catch (err) {
    noteController.dispose();
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(err.toString())),
    );
  }
}

class SosButton extends StatelessWidget {
  const SosButton({super.key, this.compact = false});

  /// Narrow vertical layout for sitting beside another home card.
  final bool compact;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: () => showSosConfirmDialog(context),
        child: Ink(
          width: double.infinity,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            gradient: const LinearGradient(
              colors: [Color(0xFFDC2626), Color(0xFFB91C1C)],
            ),
            boxShadow: [
              BoxShadow(
                color: AppColors.danger.withValues(alpha: 0.35),
                blurRadius: 18,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          child: Padding(
            padding: EdgeInsets.symmetric(
              horizontal: compact ? 12 : 14,
              vertical: compact ? 12 : 14,
            ),
            child: compact
                ? const Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(
                        Icons.emergency_rounded,
                        color: Colors.white,
                        size: 26,
                      ),
                      SizedBox(height: 8),
                      Text(
                        'SOS',
                        style: TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w900,
                          fontSize: 13,
                        ),
                      ),
                    ],
                  )
                : const Row(
                    children: [
                      Icon(Icons.emergency_rounded, color: Colors.white, size: 28),
                      SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'SOS',
                          style: TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.w900,
                            fontSize: 14,
                          ),
                        ),
                      ),
                      Icon(Icons.chevron_right, color: Colors.white, size: 20),
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}

class NotificationBellButton extends StatelessWidget {
  const NotificationBellButton({super.key, this.unread});

  /// Optional override; defaults to shared inbox controller.
  final int? unread;

  @override
  Widget build(BuildContext context) {
    final enabled = context.watch<AppPreferences>().notificationsEnabled;
    final inboxUnread = context.watch<UnreadInboxController>().unread;
    final count = enabled ? (unread ?? inboxUnread) : 0;
    return IconButton(
      tooltip: 'Notifications',
      onPressed: () => context.push('/notifications'),
      icon: Badge(
        isLabelVisible: count > 0,
        label: Text(count > 9 ? '9+' : '$count'),
        child: const Icon(Icons.notifications_outlined),
      ),
    );
  }
}
