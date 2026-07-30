import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/notification_delivery_controller.dart';
import '../services/notification_toast_controller.dart';
import '../theme/app_theme.dart';

/// Top-of-screen toast host for foreground notification alerts.
class NotificationToastHost extends StatelessWidget {
  const NotificationToastHost({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        child,
        const Positioned(
          top: 0,
          left: 0,
          right: 0,
          child: _ToastLayer(),
        ),
      ],
    );
  }
}

class _ToastLayer extends StatelessWidget {
  const _ToastLayer();

  @override
  Widget build(BuildContext context) {
    final toast = context.watch<NotificationToastController>().active;
    if (toast == null) return const SizedBox.shrink();

    return SafeArea(
      bottom: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
        child: _ToastCard(notification: toast),
      ),
    );
  }
}

class _ToastCard extends StatefulWidget {
  const _ToastCard({required this.notification});

  final AppNotification notification;

  @override
  State<_ToastCard> createState() => _ToastCardState();
}

class _ToastCardState extends State<_ToastCard>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 260),
  );
  late final Animation<Offset> _slide = Tween<Offset>(
    begin: const Offset(0, -1.1),
    end: Offset.zero,
  ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeOutCubic));

  Timer? _autoDismiss;

  @override
  void initState() {
    super.initState();
    _controller.forward();
    _armDismiss();
  }

  @override
  void didUpdateWidget(covariant _ToastCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.notification.id != widget.notification.id) {
      _controller.forward(from: 0);
      _armDismiss();
    }
  }

  void _armDismiss() {
    _autoDismiss?.cancel();
    _autoDismiss = Timer(const Duration(seconds: 5), () {
      if (mounted) _dismiss();
    });
  }

  Future<void> _dismiss() async {
    _autoDismiss?.cancel();
    await _controller.reverse();
    if (!mounted) return;
    context.read<NotificationToastController>().dismissActive();
  }

  void _open() {
    final delivery = context.read<NotificationDeliveryController>();
    final item = widget.notification;
    _dismiss();
    if (item.resourceType != null &&
        item.resourceType!.isNotEmpty &&
        item.resourceId != null) {
      delivery.openFromPayload(
        'id=${item.id};type=${item.resourceType};rid=${item.resourceId}',
      );
    } else {
      delivery.openFromPayload('id=${item.id};type=;rid=');
      // Care alerts without resource fall back to care-focused inbox.
    }
  }

  @override
  void dispose() {
    _autoDismiss?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final item = widget.notification;
    final tone = switch (item.severity) {
      'critical' => AppColors.danger,
      'warning' => AppColors.warn,
      _ => AppColors.primary,
    };

    return SlideTransition(
      position: _slide,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: _open,
          borderRadius: BorderRadius.circular(14),
          child: Ink(
            decoration: BoxDecoration(
              color: AppColors.card,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: tone.withValues(alpha: 0.35)),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.12),
                  blurRadius: 18,
                  offset: const Offset(0, 8),
                ),
              ],
            ),
            padding: const EdgeInsets.fromLTRB(14, 12, 8, 12),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 36,
                  height: 36,
                  decoration: BoxDecoration(
                    color: tone.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Icon(Icons.notifications_active_rounded, color: tone, size: 20),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        item.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: AppText.section.copyWith(fontSize: 14),
                      ),
                      if ((item.message ?? '').trim().isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(
                          item.message!.trim(),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: AppText.bodyMuted.copyWith(fontSize: 12.5),
                        ),
                      ],
                    ],
                  ),
                ),
                IconButton(
                  visualDensity: VisualDensity.compact,
                  onPressed: _dismiss,
                  icon: const Icon(Icons.close_rounded, size: 18),
                  color: AppColors.muted,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
