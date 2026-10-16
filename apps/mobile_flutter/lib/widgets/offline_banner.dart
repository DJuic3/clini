import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../services/offline_controller.dart';
import '../theme/app_theme.dart';

/// Persistent top banner when the app is offline or serving cached data.
class OfflineBannerHost extends StatelessWidget {
  const OfflineBannerHost({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const OfflineBanner(),
        Expanded(child: child),
      ],
    );
  }
}

class OfflineBanner extends StatelessWidget {
  const OfflineBanner({super.key});

  @override
  Widget build(BuildContext context) {
    final offline = context.watch<OfflineController>();
    if (!offline.showBanner) return const SizedBox.shrink();

    final message = offline.statusMessage;
    if (message.isEmpty) return const SizedBox.shrink();

    final color = offline.isOffline || offline.servingCachedData
        ? const Color(0xFFB45309)
        : AppColors.primary;

    return Material(
      color: color,
      child: SafeArea(
        bottom: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
          child: Row(
            children: [
              Icon(
                offline.syncing
                    ? Icons.sync_rounded
                    : offline.isOffline
                        ? Icons.cloud_off_rounded
                        : Icons.cloud_queue_rounded,
                color: Colors.white,
                size: 18,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  message,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    height: 1.3,
                  ),
                ),
              ),
              if (offline.isOnline && offline.pendingCount > 0 && !offline.syncing)
                TextButton(
                  onPressed: () => offline.syncPending(),
                  style: TextButton.styleFrom(
                    foregroundColor: Colors.white,
                    visualDensity: VisualDensity.compact,
                  ),
                  child: const Text('Sync now'),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
