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
  const NotificationsScreen({super.key, this.focusCareAlerts = false});

  /// When true, show SOS / assistance / safety alerts for caregivers.
  final bool focusCareAlerts;

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  late Future<List<AppNotification>> _future;
  String _filter = 'all';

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

  Future<void> _deleteOne(AppNotification item) async {
    try {
      await context.read<UnreadInboxController>().deleteOne(item.id);
      await _reload();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Notification deleted', style: TextStyle(fontSize: 13)),
          duration: Duration(seconds: 2),
        ),
      );
    } catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(err.toString(), style: const TextStyle(fontSize: 13))),
      );
    }
  }

  Future<void> _clearAll() async {
    final confirmed = await showDialog<bool>(
          context: context,
          builder: (context) => AlertDialog(
            title: const Text('Clear all?', style: TextStyle(fontSize: 16)),
            content: const Text(
              'This removes all notifications from your inbox.',
              style: TextStyle(fontSize: 13.5, height: 1.35),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context, false),
                child: const Text('Cancel', style: TextStyle(fontSize: 13)),
              ),
              TextButton(
                onPressed: () => Navigator.pop(context, true),
                style: TextButton.styleFrom(foregroundColor: AppColors.danger),
                child: const Text('Clear all', style: TextStyle(fontSize: 13)),
              ),
            ],
          ),
        ) ??
        false;
    if (!confirmed || !mounted) return;
    try {
      await context.read<UnreadInboxController>().deleteAll();
      await _reload();
    } catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(err.toString(), style: const TextStyle(fontSize: 13))),
      );
    }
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
    if (resourceType == 'incident' && resourceId != null) {
      context.push('/incidents/$resourceId');
      return;
    }
    if (resourceType == 'care_conversation' && resourceId != null) {
      context.push('/chat/$resourceId');
      return;
    }
    if (resourceType == 'care_tip' && resourceId != null) {
      context.push('/care/healthy-child/$resourceId');
      return;
    }
    if ((resourceType == 'child_profile' ||
            resourceType == 'child_immunization' ||
            resourceType == 'child_appointment') &&
        resourceId != null) {
      context.push('/children/$resourceId');
      return;
    }
    // SOS / assistance alerts without resource still show inline detail sheet.
    if (_isCareAlert(notification)) {
      await showModalBottomSheet<void>(
        context: context,
        showDragHandle: true,
        builder: (context) => _CareAlertSheet(notification: notification),
      );
    }
  }

  bool _isCareAlert(AppNotification item) {
    final type = item.type.toLowerCase();
    final resource = (item.resourceType ?? '').toLowerCase();
    return resource == 'incident' ||
        type.contains('sos') ||
        type.contains('assistance') ||
        type.contains('safety') ||
        type.contains('incident');
  }

  List<AppNotification> _filtered(List<AppNotification> items) {
    var rows = items;
    if (widget.focusCareAlerts) {
      rows = rows.where(_isCareAlert).toList();
    }
    if (_filter == 'unread') {
      return rows.where((item) => item.isUnread).toList();
    }
    return rows;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(
        context,
        widget.focusCareAlerts ? 'Care alerts' : 'Notifications',
        actions: [
          PopupMenuButton<String>(
            tooltip: 'More',
            onSelected: (value) {
              if (value == 'mark_all') _markAll();
              if (value == 'clear_all') _clearAll();
            },
            itemBuilder: (context) => const [
              PopupMenuItem(
                value: 'mark_all',
                child: Text('Mark all read', style: TextStyle(fontSize: 13)),
              ),
              PopupMenuItem(
                value: 'clear_all',
                child: Text('Clear all', style: TextStyle(fontSize: 13)),
              ),
            ],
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
                      style: const TextStyle(
                        color: AppColors.danger,
                        fontSize: 13,
                        height: 1.35,
                      ),
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton(
                      onPressed: _reload,
                      child: const Text('Retry', style: TextStyle(fontSize: 13)),
                    ),
                  ],
                ),
              ),
            );
          }

          final allItems = snapshot.data ?? const [];
          final scoped = widget.focusCareAlerts
              ? allItems.where(_isCareAlert).toList()
              : allItems;
          final items = _filtered(allItems);
          final unreadCount = scoped.where((item) => item.isUnread).length;

          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
              children: [
                if (widget.focusCareAlerts) ...[
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFEF2F2),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: const Color(0xFFFECACA)),
                    ),
                    child: const Text(
                      'SOS, assistance, and safety alerts from mothers in your care. Tap an alert to see full details.',
                      style: TextStyle(
                        color: Color(0xFF991B1B),
                        fontSize: 12,
                        height: 1.35,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                ],
                Row(
                  children: [
                    _FilterChip(
                      label: 'All',
                      count: scoped.length,
                      selected: _filter == 'all',
                      onTap: () => setState(() => _filter = 'all'),
                    ),
                    const SizedBox(width: 8),
                    _FilterChip(
                      label: 'Unread',
                      count: unreadCount,
                      selected: _filter == 'unread',
                      onTap: () => setState(() => _filter = 'unread'),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (scoped.isEmpty)
                  _EmptyState(
                    title: widget.focusCareAlerts
                        ? 'No care alerts yet'
                        : 'No notifications yet',
                    body: widget.focusCareAlerts
                        ? 'When a mother sends SOS or requests assistance, the alert will appear here with full details.'
                        : 'Clinic alerts, chat messages, and visit reminders will show here.',
                  )
                else if (items.isEmpty)
                  const _EmptyState(
                    title: 'No unread alerts',
                    body: 'You are all caught up. Switch to All to see earlier notifications.',
                  )
                else
                  ...items.map((item) {
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Dismissible(
                        key: ValueKey(item.id),
                        direction: DismissDirection.endToStart,
                        background: Container(
                          alignment: Alignment.centerRight,
                          padding: const EdgeInsets.only(right: 18),
                          decoration: BoxDecoration(
                            color: AppColors.danger,
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: const Icon(
                            Icons.delete_outline_rounded,
                            color: Colors.white,
                            size: 22,
                          ),
                        ),
                        confirmDismiss: (_) async {
                          await _deleteOne(item);
                          return false;
                        },
                        child: _NotificationCard(
                          item: item,
                          onTap: () => _open(item),
                          onDelete: () => _deleteOne(item),
                        ),
                      ),
                    );
                  }),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  const _FilterChip({
    required this.label,
    required this.count,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final int count;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.primary : Colors.white,
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(999),
            border: Border.all(
              color: selected ? AppColors.primary : AppColors.border,
            ),
          ),
          child: Text(
            '$label · $count',
            style: TextStyle(
              color: selected ? Colors.white : AppColors.ink,
              fontWeight: FontWeight.w700,
              fontSize: 12,
            ),
          ),
        ),
      ),
    );
  }
}

class _NotificationCard extends StatelessWidget {
  const _NotificationCard({
    required this.item,
    required this.onTap,
    required this.onDelete,
  });

  final AppNotification item;
  final VoidCallback onTap;
  final VoidCallback onDelete;

  Color get _tone {
    return switch (item.severity) {
      'critical' => AppColors.danger,
      'warning' => AppColors.warn,
      _ => AppColors.primary,
    };
  }

  IconData get _icon {
    final type = item.type;
    if (item.severity == 'critical') return Icons.warning_amber_rounded;
    if (type.contains('immunization') || type.contains('vaccine')) {
      return Icons.vaccines_outlined;
    }
    if (type.contains('appointment') || type.contains('clinic_visit')) {
      return Icons.event_available_outlined;
    }
    if (type.contains('care_message') || type.contains('chat')) {
      return Icons.chat_bubble_outline_rounded;
    }
    if (type.contains('care_tip')) return Icons.menu_book_outlined;
    if (type.contains('sos') || type.contains('incident')) {
      return Icons.emergency_outlined;
    }
    return Icons.notifications_outlined;
  }

  String get _timeLabel {
    final raw = item.createdAt;
    if (raw == null || raw.isEmpty) return '';
    final parsed = DateTime.tryParse(raw);
    if (parsed == null) {
      return raw.split('.').first.replaceFirst('T', ' ');
    }
    final local = parsed.toLocal();
    final now = DateTime.now();
    final diff = now.difference(local);
    if (diff.inMinutes < 1) return 'Just now';
    if (diff.inMinutes < 60) return '${diff.inMinutes}m ago';
    if (diff.inHours < 24) return '${diff.inHours}h ago';
    if (diff.inDays < 7) return '${diff.inDays}d ago';
    final dd = local.day.toString().padLeft(2, '0');
    final mo = local.month.toString().padLeft(2, '0');
    return '$dd/$mo/${local.year}';
  }

  @override
  Widget build(BuildContext context) {
    final tone = _tone;

    return Material(
      color: item.isUnread ? tone.withValues(alpha: 0.05) : Colors.white,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.fromLTRB(12, 10, 6, 10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: item.isUnread
                  ? tone.withValues(alpha: 0.28)
                  : AppColors.border,
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: tone.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(_icon, color: tone, size: 18),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Text(
                            item.title,
                            style: TextStyle(
                              fontWeight:
                                  item.isUnread ? FontWeight.w700 : FontWeight.w600,
                              color: AppColors.ink,
                              fontSize: 13,
                              height: 1.25,
                            ),
                          ),
                        ),
                        if (item.isUnread)
                          Padding(
                            padding: const EdgeInsets.only(left: 6, top: 4),
                            child: Container(
                              width: 7,
                              height: 7,
                              decoration: BoxDecoration(
                                color: tone,
                                shape: BoxShape.circle,
                              ),
                            ),
                          ),
                      ],
                    ),
                    if ((item.message ?? '').trim().isNotEmpty) ...[
                      const SizedBox(height: 3),
                      Text(
                        item.message!,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: AppColors.muted,
                          fontSize: 12,
                          height: 1.35,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                    const SizedBox(height: 5),
                    if (_timeLabel.isNotEmpty)
                      Text(
                        _timeLabel,
                        style: const TextStyle(
                          color: AppColors.muted,
                          fontSize: 10.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                  ],
                ),
              ),
              IconButton(
                tooltip: 'Delete',
                visualDensity: VisualDensity.compact,
                constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                padding: EdgeInsets.zero,
                onPressed: onDelete,
                icon: const Icon(
                  Icons.close_rounded,
                  size: 18,
                  color: AppColors.muted,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 56),
      child: Column(
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              color: AppColors.primary.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(16),
            ),
            child: const Icon(
              Icons.notifications_none_rounded,
              color: AppColors.primary,
              size: 28,
            ),
          ),
          const SizedBox(height: 14),
          Text(
            title,
            style: const TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 14.5,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 6),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 28),
            child: Text(
              body,
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: AppColors.muted,
                fontSize: 12.5,
                height: 1.4,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _CareAlertSheet extends StatelessWidget {
  const _CareAlertSheet({required this.notification});

  final AppNotification notification;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            notification.title,
            style: const TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 15,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            (notification.message ?? '').trim().isEmpty
                ? 'No extra details were included with this alert.'
                : notification.message!.trim(),
            style: const TextStyle(
              color: AppColors.muted,
              fontSize: 13,
              height: 1.4,
            ),
          ),
          if (notification.resourceType == 'incident' &&
              notification.resourceId != null) ...[
            const SizedBox(height: 14),
            FilledButton(
              onPressed: () {
                Navigator.pop(context);
                context.push('/incidents/${notification.resourceId}');
              },
              style: FilledButton.styleFrom(
                backgroundColor: AppColors.danger,
                minimumSize: const Size.fromHeight(44),
              ),
              child: const Text('Open SOS / incident details'),
            ),
          ],
        ],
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
