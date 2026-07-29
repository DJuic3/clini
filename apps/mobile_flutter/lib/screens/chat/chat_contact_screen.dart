import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../models/models.dart';
import '../../theme/app_theme.dart';
import 'chat_avatar.dart';

/// WhatsApp-style contact info for the person you're chatting with.
class ChatContactScreen extends StatelessWidget {
  const ChatContactScreen({
    super.key,
    required this.info,
  });

  final CareThreadInfo info;

  Future<void> _call(BuildContext context) async {
    final phone = info.partnerPhone?.trim();
    if (phone == null || phone.isEmpty) return;
    final uri = Uri(scheme: 'tel', path: phone);
    if (!await launchUrl(uri)) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not open phone dialer')),
      );
    }
  }

  Future<void> _email(BuildContext context) async {
    final email = info.partnerEmail?.trim();
    if (email == null || email.isEmpty) return;
    final uri = Uri(scheme: 'mailto', path: email);
    if (!await launchUrl(uri)) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not open email app')),
      );
    }
  }

  Future<void> _copy(BuildContext context, String label, String value) async {
    await Clipboard.setData(ClipboardData(text: value));
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('$label copied')),
    );
  }

  @override
  Widget build(BuildContext context) {
    final phone = info.partnerPhone?.trim() ?? '';
    final email = info.partnerEmail?.trim() ?? '';
    final facility = info.partnerFacilityName?.trim() ?? '';
    final ward = info.partnerWardName?.trim() ?? '';
    final active = info.partnerIsActive == true;

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: const Text(
          'Contact info',
          style: TextStyle(
            fontWeight: FontWeight.w700,
            fontSize: 16,
            color: AppColors.ink,
          ),
        ),
      ),
      body: ListView(
        children: [
          const SizedBox(height: 28),
          Center(child: ChatAvatar(name: info.partnerName, size: 96)),
          const SizedBox(height: 16),
          Text(
            info.partnerName,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.w700,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            info.roleLabel,
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: AppColors.muted,
              fontSize: 14,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 24),
          if (phone.isNotEmpty || email.isNotEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 40),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  if (phone.isNotEmpty)
                    _QuickAction(
                      icon: Icons.call_rounded,
                      label: 'Call',
                      onTap: () => _call(context),
                    ),
                  if (phone.isNotEmpty && email.isNotEmpty)
                    const SizedBox(width: 28),
                  if (email.isNotEmpty)
                    _QuickAction(
                      icon: Icons.email_outlined,
                      label: 'Email',
                      onTap: () => _email(context),
                    ),
                ],
              ),
            ),
          const SizedBox(height: 28),
          const Divider(height: 1),
          if (phone.isNotEmpty)
            _InfoTile(
              icon: Icons.phone_outlined,
              title: phone,
              subtitle: 'Mobile',
              onTap: () => _call(context),
              onLongPress: () => _copy(context, 'Phone', phone),
            ),
          if (email.isNotEmpty)
            _InfoTile(
              icon: Icons.mail_outline_rounded,
              title: email,
              subtitle: 'Email',
              onTap: () => _email(context),
              onLongPress: () => _copy(context, 'Email', email),
            ),
          _InfoTile(
            icon: Icons.badge_outlined,
            title: info.roleLabel,
            subtitle: 'Role',
          ),
          _InfoTile(
            icon: active
                ? Icons.check_circle_outline_rounded
                : Icons.pause_circle_outline_rounded,
            title: info.statusLabel,
            subtitle: 'Status',
            titleColor: active ? AppColors.ok : AppColors.warn,
          ),
          if (facility.isNotEmpty)
            _InfoTile(
              icon: Icons.local_hospital_outlined,
              title: facility,
              subtitle: 'Facility',
            ),
          if (ward.isNotEmpty)
            _InfoTile(
              icon: Icons.map_outlined,
              title: ward,
              subtitle: 'Ward',
            ),
          _InfoTile(
            icon: Icons.language_rounded,
            title: info.languageLabel,
            subtitle: 'Language',
          ),
          if (phone.isEmpty && email.isEmpty)
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 20, 20, 0),
              child: Text(
                'No phone or email is saved for this contact yet.',
                style: TextStyle(color: AppColors.muted, height: 1.4),
              ),
            ),
        ],
      ),
    );
  }
}

class _QuickAction extends StatelessWidget {
  const _QuickAction({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        child: Column(
          children: [
            Container(
              width: 46,
              height: 46,
              decoration: BoxDecoration(
                color: AppColors.primary.withValues(alpha: 0.12),
                shape: BoxShape.circle,
              ),
              child: Icon(icon, color: AppColors.primary),
            ),
            const SizedBox(height: 6),
            Text(
              label,
              style: const TextStyle(
                color: AppColors.primary,
                fontWeight: FontWeight.w700,
                fontSize: 12.5,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _InfoTile extends StatelessWidget {
  const _InfoTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.onTap,
    this.onLongPress,
    this.titleColor,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final Color? titleColor;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      leading: Icon(icon, color: AppColors.primary),
      title: Text(
        title,
        style: TextStyle(
          fontWeight: FontWeight.w600,
          color: titleColor ?? AppColors.ink,
        ),
      ),
      subtitle: Text(subtitle),
      onTap: onTap,
      onLongPress: onLongPress,
    );
  }
}
