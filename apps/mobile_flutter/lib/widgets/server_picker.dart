import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/app_config.dart';
import '../services/auth_controller.dart';
import '../services/offline_controller.dart';
import '../theme/app_theme.dart';

/// Lets the user pick Local / Cloud / Auto. Each server keeps its own session.
class ServerPicker extends StatelessWidget {
  const ServerPicker({
    super.key,
    this.compact = false,
    this.onChanged,
  });

  final bool compact;
  final Future<void> Function(String serverId)? onChanged;

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthController>();
    final options = AppConfig.serverOptions;
    final selected = AppConfig.selectedServerId;
    final busy = auth.switchingServer;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          compact ? 'Server' : 'Choose server',
          style: TextStyle(
            color: compact ? AppColors.muted : AppColors.ink,
            fontWeight: FontWeight.w800,
            fontSize: compact ? 12.5 : 14,
          ),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: options.map((option) {
            final isSelected = option.id == selected;
            return ChoiceChip(
              label: Text(option.label),
              selected: isSelected,
              onSelected: busy
                  ? null
                  : (_) async {
                      if (isSelected) return;
                      final ok = await auth.switchServer(option.id);
                      if (context.mounted) {
                        context.read<OfflineController>().onServerChanged();
                      }
                      if (onChanged != null) {
                        await onChanged!(option.id);
                      }
                      if (!context.mounted) return;
                      if (!ok && !auth.isAuthenticated) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text(
                              'Switched to ${option.label}. Sign in for this server.',
                            ),
                          ),
                        );
                      } else if (ok) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text(
                              'Using ${option.label}: ${AppConfig.apiBaseUrl}',
                            ),
                          ),
                        );
                      }
                    },
            );
          }).toList(),
        ),
        const SizedBox(height: 8),
        Text(
          busy
              ? 'Switching…'
              : '${AppConfig.selectedServer.description}\n${AppConfig.apiBaseUrl}',
          style: TextStyle(
            color: AppColors.muted,
            fontSize: 11.5,
            height: 1.35,
          ),
        ),
      ],
    );
  }
}
