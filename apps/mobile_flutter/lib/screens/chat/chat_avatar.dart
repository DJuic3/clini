import 'package:flutter/material.dart';

import '../../theme/app_theme.dart';
import 'chat_format.dart';

/// Circular avatar like WhatsApp / Telegram / Instagram DMs.
class ChatAvatar extends StatelessWidget {
  const ChatAvatar({
    super.key,
    required this.name,
    this.size = 48,
  });

  final String name;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: AppColors.primary.withValues(alpha: 0.14),
      ),
      alignment: Alignment.center,
      child: Text(
        chatInitials(name),
        style: TextStyle(
          color: AppColors.primaryDark,
          fontWeight: FontWeight.w700,
          fontSize: size * 0.34,
        ),
      ),
    );
  }
}

/// Soft chat wallpaper (WhatsApp-style).
class ChatColors {
  static const wallpaper = Color(0xFFE8EFEC);
  static const bubbleMine = Color(0xFFD1FAE5);
  static const bubbleTheirs = Colors.white;
  static const composerBg = Colors.white;
  static const dayChip = Color(0xFFE2E8F0);
}
