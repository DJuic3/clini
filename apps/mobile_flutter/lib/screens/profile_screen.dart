import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/app_preferences.dart';
import '../services/auth_controller.dart';
import '../services/notification_delivery_controller.dart';
import '../theme/app_theme.dart';
import '../widgets/brand_logo.dart';
import '../widgets/profile_avatar.dart';
import '../widgets/server_picker.dart';
import 'shell_screen.dart';

const _languageOptions = <({String code, String label})>[
  (code: 'en', label: 'English'),
  (code: 'sn', label: 'Shona'),
  (code: 'nd', label: 'Ndebele'),
];

String _languageLabel(String code) {
  return _languageOptions
      .firstWhere(
        (item) => item.code == code,
        orElse: () => (code: code, label: code.toUpperCase()),
      )
      .label;
}

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthController>();
    final prefs = context.watch<AppPreferences>();
    final user = auth.user;
    if (user == null) return const SizedBox.shrink();

    return Scaffold(
      appBar: brandAppBar(context, 'Profile & settings'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
        children: [
          _ProfileHeader(user: user),
          const SizedBox(height: 16),
          if (user.facilityName != null || user.wardLabel.isNotEmpty) ...[
            _SettingsSection(
              title: 'Clinic details',
              children: [
                if (user.facilityName != null && user.facilityName!.trim().isNotEmpty)
                  _SettingsTile(
                    icon: Icons.local_hospital_outlined,
                    title: 'Facility',
                    subtitle: user.facilityName!,
                  ),
                if (user.wardLabel.isNotEmpty)
                  _SettingsTile(
                    icon: Icons.map_outlined,
                    title: user.wardNames.length > 1 ? 'Wards' : 'Ward',
                    subtitle: user.wardLabel,
                  ),
              ],
            ),
            const SizedBox(height: 14),
          ],
          _SettingsSection(
            title: 'Account',
            children: [
              _SettingsTile(
                icon: Icons.badge_outlined,
                title: 'Edit profile',
                subtitle: 'Name, phone, email, language',
                onTap: () => _openEditProfile(context, user),
              ),
              _SettingsTile(
                icon: Icons.pin_outlined,
                title: 'Change PIN',
                subtitle: 'Update your mobile sign-in PIN',
                onTap: () => _openChangePin(context),
              ),
              _SettingsTile(
                icon: Icons.lock_outline_rounded,
                title: 'Change password',
                subtitle: 'For web / admin password access',
                onTap: () => _openChangePassword(context),
              ),
              _SettingsTile(
                icon: Icons.lightbulb_outline_rounded,
                title: 'Suggestion box',
                subtitle: 'Send ideas or report problems',
                onTap: () => context.push('/suggestions'),
              ),
            ],
          ),
          const SizedBox(height: 14),
          _SettingsSection(
            title: 'App preferences',
            children: [
              SwitchListTile.adaptive(
                dense: true,
                visualDensity: VisualDensity.compact,
                contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                secondary: const Icon(Icons.notifications_active_outlined, size: 20),
                title: const Text(
                  'Alerts & notifications',
                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                ),
                subtitle: const Text(
                  'Top toast in-app, and system alerts when the app is closed',
                  style: TextStyle(fontSize: 12, height: 1.3),
                ),
                value: prefs.notificationsEnabled,
                activeThumbColor: AppColors.primary,
                onChanged: (value) async {
                  final delivery =
                      context.read<NotificationDeliveryController>();
                  await prefs.setNotificationsEnabled(value);
                  if (value) {
                    await delivery.start();
                    await delivery.onAuthenticated();
                  } else {
                    await delivery.onLoggedOut();
                    delivery.stop();
                  }
                  if (prefs.hapticsEnabled) HapticFeedback.selectionClick();
                },
              ),
              SwitchListTile.adaptive(
                dense: true,
                visualDensity: VisualDensity.compact,
                contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                secondary: const Icon(Icons.sos_outlined, size: 20),
                title: const Text(
                  'Confirm before SOS',
                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                ),
                subtitle: const Text(
                  'Ask for confirmation when sending an emergency alert',
                  style: TextStyle(fontSize: 12, height: 1.3),
                ),
                value: prefs.confirmSos,
                activeThumbColor: AppColors.primary,
                onChanged: (value) async {
                  await prefs.setConfirmSos(value);
                  if (prefs.hapticsEnabled) HapticFeedback.selectionClick();
                },
              ),
              SwitchListTile.adaptive(
                dense: true,
                visualDensity: VisualDensity.compact,
                contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                secondary: const Icon(Icons.text_fields_rounded, size: 20),
                title: const Text(
                  'Larger text',
                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                ),
                subtitle: const Text(
                  'Increase text size across the app',
                  style: TextStyle(fontSize: 12, height: 1.3),
                ),
                value: prefs.largeText,
                activeThumbColor: AppColors.primary,
                onChanged: (value) async {
                  await prefs.setLargeText(value);
                  if (prefs.hapticsEnabled) HapticFeedback.selectionClick();
                },
              ),
              SwitchListTile.adaptive(
                dense: true,
                visualDensity: VisualDensity.compact,
                contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                secondary: const Icon(Icons.vibration_rounded, size: 20),
                title: const Text(
                  'Haptic feedback',
                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                ),
                subtitle: const Text(
                  'Light vibration on toggles and actions',
                  style: TextStyle(fontSize: 12, height: 1.3),
                ),
                value: prefs.hapticsEnabled,
                activeThumbColor: AppColors.primary,
                onChanged: (value) async {
                  await prefs.setHapticsEnabled(value);
                  if (value) HapticFeedback.selectionClick();
                },
              ),
              SwitchListTile.adaptive(
                dense: true,
                visualDensity: VisualDensity.compact,
                contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                secondary: const Icon(Icons.lightbulb_outline, size: 20),
                title: const Text(
                  'Quick tips',
                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                ),
                subtitle: const Text(
                  'Show helpful hints on home and care screens',
                  style: TextStyle(fontSize: 12, height: 1.3),
                ),
                value: prefs.showQuickHints,
                activeThumbColor: AppColors.primary,
                onChanged: (value) async {
                  await prefs.setShowQuickHints(value);
                  if (prefs.hapticsEnabled) HapticFeedback.selectionClick();
                },
              ),
              _SettingsTile(
                icon: Icons.translate_rounded,
                title: 'Language',
                subtitle: _languageLabel(user.languagePref),
                onTap: () => _openLanguagePicker(context, user),
              ),
            ],
          ),
          const SizedBox(height: 14),
          _SettingsSection(
            title: 'Shortcuts',
            children: [
              if (prefs.notificationsEnabled)
                _SettingsTile(
                  icon: Icons.notifications_outlined,
                  title: 'Notifications',
                  subtitle: 'View your personal alerts',
                  onTap: () => context.push('/notifications'),
                ),
              if (user.canMessage)
                _SettingsTile(
                  icon: Icons.forum_outlined,
                  title: 'Care chat',
                  subtitle: 'Message your care team',
                  onTap: () => context.go('/chat'),
                ),
              if (user.isMother || user.isCaregiver)
                _SettingsTile(
                  icon: Icons.child_care_outlined,
                  title: user.isCaregiver && !user.isMother
                      ? 'Linked children'
                      : 'My children',
                  subtitle: user.isCaregiver && !user.isMother
                      ? 'Children in your wards and facility'
                      : 'Open child health profiles',
                  onTap: () => context.go('/children'),
                ),
              if (user.canCreateEncounter)
                _SettingsTile(
                  icon: Icons.monitor_heart_outlined,
                  title: 'Record sickness',
                  subtitle: 'Log symptoms and assess risk',
                  onTap: () => context.push('/care/sickness'),
                ),
              if (user.canViewOutbreaks)
                _SettingsTile(
                  icon: Icons.coronavirus_outlined,
                  title: 'Outbreak early warning',
                  subtitle: 'Rising child illness signals',
                  onTap: () => context.push('/outbreaks'),
                ),
            ],
          ),
          const SizedBox(height: 14),
          _SettingsSection(
            title: 'Connection',
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
                child: ServerPicker(
                  onChanged: (_) async {
                    // Session for the other server is restored automatically.
                  },
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          _SettingsSection(
            title: 'About',
            children: [
              const _SettingsTile(
                icon: Icons.info_outline,
                title: 'App version',
                subtitle: 'CliniVoice AI Mobile 0.1.0',
              ),
              _SettingsTile(
                icon: Icons.privacy_tip_outlined,
                title: 'Privacy note',
                subtitle: 'Health data is shared only with your linked care team',
                onTap: () => _showPrivacyNote(context),
              ),
            ],
          ),
          const SizedBox(height: 20),
          OutlinedButton.icon(
            onPressed: () async {
              await auth.logout();
            },
            icon: const Icon(Icons.logout_rounded),
            label: const Text('Sign out'),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.danger,
              side: const BorderSide(color: Color(0xFFFECACA)),
            ),
          ),
        ],
      ),
    );
  }
}

class _ProfileHeader extends StatelessWidget {
  const _ProfileHeader({required this.user});

  final AuthUser user;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(22),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF09403C), Color(0xFF0F766E)],
        ),
      ),
      child: Row(
        children: [
          ProfileAvatar(
            userId: user.id,
            name: user.fullName,
            avatarUrl: user.avatarUrl,
            size: 64,
            showCameraBadge: true,
            onTap: () => _openAvatarActions(context, user),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  user.fullName,
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w900,
                    fontSize: 14.5,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  user.roleLabel,
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.9),
                    fontWeight: FontWeight.w700,
                    fontSize: 12.5,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Tap photo to upload',
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.75),
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    _HeaderChip(label: _languageLabel(user.languagePref)),
                    if (user.phone != null) _HeaderChip(label: user.phone!),
                    if (user.facilityName != null &&
                        user.facilityName!.trim().isNotEmpty)
                      _HeaderChip(label: user.facilityName!),
                    if (user.wardLabel.isNotEmpty)
                      _HeaderChip(label: user.wardLabel),
                  ],
                ),
              ],
            ),
          ),
          const BrandLogo(size: 42, showShadow: false, padding: 4),
        ],
      ),
    );
  }
}

Future<void> _openAvatarActions(BuildContext context, AuthUser user) async {
  final prefs = context.read<AppPreferences>();
  final choice = await showModalBottomSheet<String>(
    context: context,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
    ),
    builder: (context) {
      return SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(8, 12, 8, 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'Profile photo',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5),
              ),
              const SizedBox(height: 8),
              ListTile(
                leading: const Icon(Icons.photo_library_outlined),
                title: const Text('Choose from gallery'),
                onTap: () => Navigator.pop(context, 'gallery'),
              ),
              ListTile(
                leading: const Icon(Icons.photo_camera_outlined),
                title: const Text('Take a photo'),
                onTap: () => Navigator.pop(context, 'camera'),
              ),
              if ((user.avatarUrl ?? '').isNotEmpty)
                ListTile(
                  leading: const Icon(Icons.delete_outline, color: AppColors.danger),
                  title: const Text(
                    'Remove photo',
                    style: TextStyle(color: AppColors.danger),
                  ),
                  onTap: () => Navigator.pop(context, 'remove'),
                ),
            ],
          ),
        ),
      );
    },
  );

  if (choice == null || !context.mounted) return;
  if (prefs.hapticsEnabled) HapticFeedback.selectionClick();

  if (choice == 'remove') {
    final ok = await context.read<AuthController>().removeAvatar();
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          ok
              ? 'Profile photo removed'
              : (context.read<AuthController>().error ?? 'Could not remove photo'),
        ),
      ),
    );
    return;
  }

  final picker = ImagePicker();
  final source =
      choice == 'camera' ? ImageSource.camera : ImageSource.gallery;
  final file = await picker.pickImage(
    source: source,
    maxWidth: 1200,
    maxHeight: 1200,
    imageQuality: 85,
  );
  if (file == null || !context.mounted) return;

  // Dialog is pushed on the root navigator; dismiss with rootNavigator so we
  // don't pop the Profile route off go_router's shell stack.
  showDialog<void>(
    context: context,
    barrierDismissible: false,
    useRootNavigator: true,
    builder: (_) => const PopScope(
      canPop: false,
      child: Center(child: CircularProgressIndicator()),
    ),
  );

  final ok = await context.read<AuthController>().uploadAvatar(file.path);
  if (!context.mounted) return;
  Navigator.of(context, rootNavigator: true).pop();

  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      content: Text(
        ok
            ? 'Profile photo updated'
            : (context.read<AuthController>().error ?? 'Could not upload photo'),
      ),
    ),
  );
}

class _HeaderChip extends StatelessWidget {
  const _HeaderChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 10.5,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}

class _SettingsSection extends StatelessWidget {
  const _SettingsSection({required this.title, required this.children});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
            child: Text(
              title,
              style: const TextStyle(
                fontWeight: FontWeight.w800,
                fontSize: 12.5,
                color: AppColors.ink,
              ),
            ),
          ),
          ...children,
          const SizedBox(height: 4),
        ],
      ),
    );
  }
}

class _SettingsTile extends StatelessWidget {
  const _SettingsTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      dense: true,
      visualDensity: VisualDensity.compact,
      onTap: onTap,
      leading: Container(
        width: 34,
        height: 34,
        decoration: BoxDecoration(
          color: AppColors.primary.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Icon(icon, color: AppColors.primary, size: 18),
      ),
      title: Text(
        title,
        style: const TextStyle(
          fontWeight: FontWeight.w800,
          fontSize: 13.5,
        ),
      ),
      subtitle: Text(
        subtitle,
        style: const TextStyle(
          color: AppColors.muted,
          fontSize: 12,
          height: 1.3,
        ),
      ),
      trailing: onTap == null
          ? null
          : const Icon(Icons.chevron_right_rounded, color: AppColors.muted),
    );
  }
}

Future<void> _openEditProfile(BuildContext context, AuthUser user) async {
  final name = TextEditingController(text: user.fullName);
  final phone = TextEditingController(text: user.phone ?? '');
  final email = TextEditingController(text: user.email ?? '');
  var language = user.languagePref;
  var saving = false;

  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (context) {
      return StatefulBuilder(
        builder: (context, setModalState) {
          return Padding(
            padding: EdgeInsets.fromLTRB(
              20,
              20,
              20,
              20 + MediaQuery.of(context).viewInsets.bottom,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Edit profile',
                  style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: name,
                  decoration: const InputDecoration(labelText: 'Full name'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: phone,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(labelText: 'Phone'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: email,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(labelText: 'Email'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: language,
                  decoration: const InputDecoration(labelText: 'Language'),
                  items: _languageOptions
                      .map(
                        (item) => DropdownMenuItem(
                          value: item.code,
                          child: Text(item.label),
                        ),
                      )
                      .toList(),
                  onChanged: (value) {
                    if (value != null) setModalState(() => language = value);
                  },
                ),
                const SizedBox(height: 16),
                ElevatedButton(
                  onPressed: saving
                      ? null
                      : () async {
                          setModalState(() => saving = true);
                          final ok = await context.read<AuthController>().updateProfile(
                                fullName: name.text.trim(),
                                phone: phone.text.trim().isEmpty
                                    ? null
                                    : phone.text.trim(),
                                email: email.text.trim().isEmpty
                                    ? null
                                    : email.text.trim(),
                                languagePref: language,
                              );
                          if (!context.mounted) return;
                          setModalState(() => saving = false);
                          if (ok) {
                            Navigator.pop(context);
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Profile updated')),
                            );
                          } else {
                            final err = context.read<AuthController>().error;
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(content: Text(err ?? 'Update failed')),
                            );
                          }
                        },
                  child: saving
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Text('Save changes'),
                ),
              ],
            ),
          );
        },
      );
    },
  );

  name.dispose();
  phone.dispose();
  email.dispose();
}

Future<void> _openLanguagePicker(BuildContext context, AuthUser user) async {
  final selected = await showModalBottomSheet<String>(
    context: context,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (context) {
      return SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 18, 20, 8),
              child: Align(
                alignment: Alignment.centerLeft,
                child: Text(
                  'Preferred language',
                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
                ),
              ),
            ),
            ..._languageOptions.map(
              (item) => ListTile(
                title: Text(item.label),
                trailing: item.code == user.languagePref
                    ? const Icon(Icons.check_rounded, color: AppColors.primary)
                    : null,
                onTap: () => Navigator.pop(context, item.code),
              ),
            ),
            const SizedBox(height: 8),
          ],
        ),
      );
    },
  );

  if (selected == null || selected == user.languagePref || !context.mounted) {
    return;
  }

  final ok = await context.read<AuthController>().updateProfile(
        fullName: user.fullName,
        phone: user.phone,
        email: user.email,
        languagePref: selected,
      );
  if (!context.mounted) return;
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      content: Text(
        ok
            ? 'Language set to ${_languageLabel(selected)}'
            : (context.read<AuthController>().error ?? 'Update failed'),
      ),
    ),
  );
}

Future<void> _openChangePin(BuildContext context) async {
  final current = TextEditingController();
  final next = TextEditingController();
  final confirm = TextEditingController();
  var saving = false;

  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (context) {
      return StatefulBuilder(
        builder: (context, setModalState) {
          return Padding(
            padding: EdgeInsets.fromLTRB(
              20,
              20,
              20,
              20 + MediaQuery.of(context).viewInsets.bottom,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Change PIN',
                  style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: current,
                  obscureText: true,
                  keyboardType: TextInputType.number,
                  maxLength: 6,
                  decoration: const InputDecoration(
                    labelText: 'Current PIN',
                    counterText: '',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: next,
                  obscureText: true,
                  keyboardType: TextInputType.number,
                  maxLength: 6,
                  decoration: const InputDecoration(
                    labelText: 'New PIN',
                    counterText: '',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: confirm,
                  obscureText: true,
                  keyboardType: TextInputType.number,
                  maxLength: 6,
                  decoration: const InputDecoration(
                    labelText: 'Confirm new PIN',
                    counterText: '',
                  ),
                ),
                const SizedBox(height: 16),
                ElevatedButton(
                  onPressed: saving
                      ? null
                      : () async {
                          if (next.text.trim() != confirm.text.trim()) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('New PINs do not match')),
                            );
                            return;
                          }
                          setModalState(() => saving = true);
                          final ok = await context.read<AuthController>().changePin(
                                currentPin: current.text.trim(),
                                newPin: next.text.trim(),
                              );
                          if (!context.mounted) return;
                          setModalState(() => saving = false);
                          if (ok) {
                            Navigator.pop(context);
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('PIN updated')),
                            );
                          } else {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(
                                  context.read<AuthController>().error ??
                                      'PIN update failed',
                                ),
                              ),
                            );
                          }
                        },
                  child: saving
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Text('Update PIN'),
                ),
              ],
            ),
          );
        },
      );
    },
  );

  current.dispose();
  next.dispose();
  confirm.dispose();
}

Future<void> _openChangePassword(BuildContext context) async {
  final current = TextEditingController();
  final next = TextEditingController();
  final confirm = TextEditingController();
  var saving = false;

  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (context) {
      return StatefulBuilder(
        builder: (context, setModalState) {
          return Padding(
            padding: EdgeInsets.fromLTRB(
              20,
              20,
              20,
              20 + MediaQuery.of(context).viewInsets.bottom,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Change password',
                  style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: current,
                  obscureText: true,
                  decoration: const InputDecoration(labelText: 'Current password'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: next,
                  obscureText: true,
                  decoration: const InputDecoration(labelText: 'New password'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: confirm,
                  obscureText: true,
                  decoration:
                      const InputDecoration(labelText: 'Confirm new password'),
                ),
                const SizedBox(height: 16),
                ElevatedButton(
                  onPressed: saving
                      ? null
                      : () async {
                          if (next.text != confirm.text) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text('New passwords do not match'),
                              ),
                            );
                            return;
                          }
                          setModalState(() => saving = true);
                          final ok =
                              await context.read<AuthController>().changePassword(
                                    currentPassword: current.text,
                                    newPassword: next.text,
                                  );
                          if (!context.mounted) return;
                          setModalState(() => saving = false);
                          if (ok) {
                            Navigator.pop(context);
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Password updated')),
                            );
                          } else {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(
                                  context.read<AuthController>().error ??
                                      'Password update failed',
                                ),
                              ),
                            );
                          }
                        },
                  child: saving
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Text('Update password'),
                ),
              ],
            ),
          );
        },
      );
    },
  );

  current.dispose();
  next.dispose();
  confirm.dispose();
}

void _showPrivacyNote(BuildContext context) {
  showDialog<void>(
    context: context,
    builder: (context) {
      return AlertDialog(
        title: const Text('Privacy'),
        content: const Text(
          'Your triage, sickness, chat, and SOS reports are visible to your linked caregiver and authorized clinic staff so they can support you. '
          'Do not share your PIN with anyone.',
          style: TextStyle(height: 1.4),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('OK'),
          ),
        ],
      );
    },
  );
}
