import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../services/api_client.dart';
import '../../services/app_preferences.dart';
import '../../theme/app_theme.dart';
import '../shell_screen.dart';

class AbuseReportScreen extends StatefulWidget {
  const AbuseReportScreen({super.key});

  @override
  State<AbuseReportScreen> createState() => _AbuseReportScreenState();
}

class _AbuseReportScreenState extends State<AbuseReportScreen> {
  final _details = TextEditingController();
  String _severity = 'high';
  bool _loading = false;
  bool _safeToContact = true;

  @override
  void dispose() {
    _details.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_details.text.trim().length < 3) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please share a short description')),
      );
      return;
    }

    final prefs = context.read<AppPreferences>();
    if (prefs.hapticsEnabled) HapticFeedback.lightImpact();

    setState(() => _loading = true);
    try {
      await context.read<ApiClient>().createIncident(
            category: 'domestic_abuse',
            title: 'Confidential domestic abuse report',
            description:
                '${_details.text.trim()}\n\nSafe to contact: ${_safeToContact ? 'yes' : 'no — use discreet channels'}',
            severity: _severity,
          );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Report received. Support teams have been notified discreetly.',
          ),
        ),
      );
      context.pop();
    } catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(err.toString())),
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(context, 'Safety report'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
        children: [
          const _PrivacyBanner(),
          const SizedBox(height: 16),
          const Text('What happened?', style: AppText.section),
          const SizedBox(height: 4),
          const Text(
            'Share only what you are comfortable sharing. You can keep it short.',
            style: AppText.bodyMuted,
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _details,
            minLines: 5,
            maxLines: 8,
            textCapitalization: TextCapitalization.sentences,
            decoration: InputDecoration(
              hintText: 'What do you need help with right now?',
              filled: true,
              fillColor: Colors.white,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
                borderSide: const BorderSide(color: AppColors.border),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
                borderSide: const BorderSide(color: AppColors.border),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
                borderSide: const BorderSide(color: AppColors.primary, width: 1.4),
              ),
              contentPadding: const EdgeInsets.fromLTRB(14, 14, 14, 14),
            ),
          ),
          const SizedBox(height: 20),
          const Text('How urgent is this?', style: AppText.section),
          const SizedBox(height: 4),
          const Text(
            'This helps your care team respond at the right speed.',
            style: AppText.bodyMuted,
          ),
          const SizedBox(height: 10),
          _UrgencyPicker(
            value: _severity,
            onChanged: (value) => setState(() => _severity = value),
          ),
          const SizedBox(height: 20),
          const Text('How should we reach you?', style: AppText.section),
          const SizedBox(height: 4),
          const Text(
            'Choose the safer option for your situation.',
            style: AppText.bodyMuted,
          ),
          const SizedBox(height: 10),
          _ContactChoice(
            selected: _safeToContact,
            title: 'Safe to contact me',
            subtitle: 'Your care team may call or message you directly.',
            icon: Icons.call_outlined,
            onTap: () => setState(() => _safeToContact = true),
          ),
          const SizedBox(height: 8),
          _ContactChoice(
            selected: !_safeToContact,
            title: 'Use discreet contact only',
            subtitle: 'Do not call or text me. Use clinic channels carefully.',
            icon: Icons.visibility_off_outlined,
            tone: AppColors.warn,
            onTap: () => setState(() => _safeToContact = false),
          ),
          const SizedBox(height: 22),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              style: FilledButton.styleFrom(
                backgroundColor: AppColors.danger,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              onPressed: _loading ? null : _submit,
              child: _loading
                  ? const SizedBox(
                      width: 22,
                      height: 22,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    )
                  : const Text(
                      'Submit confidential report',
                      style: TextStyle(fontWeight: FontWeight.w800),
                    ),
            ),
          ),
          const SizedBox(height: 10),
          const Text(
            'Your report is handled privately by clinic staff and linked caregivers who can help.',
            textAlign: TextAlign.center,
            style: AppText.caption,
          ),
        ],
      ),
    );
  }
}

class _PrivacyBanner extends StatelessWidget {
  const _PrivacyBanner();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(14, 14, 14, 14),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF7F1D1D), Color(0xFFB42318)],
        ),
        borderRadius: BorderRadius.circular(18),
      ),
      child: const Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.shield_outlined, color: Colors.white, size: 22),
          SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Confidential & protected',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w800,
                    fontSize: 14,
                  ),
                ),
                SizedBox(height: 4),
                Text(
                  'Clinic staff and your linked caregiver are notified so they can support you safely. Share only what feels safe.',
                  style: TextStyle(
                    color: Color(0xFFFFE4E6),
                    height: 1.4,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _UrgencyPicker extends StatelessWidget {
  const _UrgencyPicker({
    required this.value,
    required this.onChanged,
  });

  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    const options = [
      (value: 'medium', label: 'Soon', hint: 'Support today'),
      (value: 'high', label: 'Urgent', hint: 'Need help fast'),
      (value: 'critical', label: 'Now', hint: 'Immediate danger'),
    ];

    return Row(
      children: [
        for (var i = 0; i < options.length; i++) ...[
          if (i > 0) const SizedBox(width: 8),
          Expanded(
            child: _UrgencyChip(
              label: options[i].label,
              hint: options[i].hint,
              selected: value == options[i].value,
              emphasis: options[i].value,
              onTap: () => onChanged(options[i].value),
            ),
          ),
        ],
      ],
    );
  }
}

class _UrgencyChip extends StatelessWidget {
  const _UrgencyChip({
    required this.label,
    required this.hint,
    required this.selected,
    required this.emphasis,
    required this.onTap,
  });

  final String label;
  final String hint;
  final bool selected;
  final String emphasis;
  final VoidCallback onTap;

  Color get _tone {
    switch (emphasis) {
      case 'critical':
        return AppColors.danger;
      case 'high':
        return AppColors.warn;
      default:
        return AppColors.primary;
    }
  }

  @override
  Widget build(BuildContext context) {
    final tone = _tone;
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Ink(
          padding: const EdgeInsets.fromLTRB(10, 12, 10, 12),
          decoration: BoxDecoration(
            color: selected ? tone.withValues(alpha: 0.12) : Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: selected ? tone : AppColors.border,
              width: selected ? 1.5 : 1,
            ),
          ),
          child: Column(
            children: [
              Text(
                label,
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 13,
                  color: selected ? tone : AppColors.ink,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                hint,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 10.5,
                  height: 1.2,
                  fontWeight: FontWeight.w600,
                  color: selected ? tone.withValues(alpha: 0.9) : AppColors.muted,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ContactChoice extends StatelessWidget {
  const _ContactChoice({
    required this.selected,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.onTap,
    this.tone = AppColors.primary,
  });

  final bool selected;
  final String title;
  final String subtitle;
  final IconData icon;
  final VoidCallback onTap;
  final Color tone;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Ink(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
          decoration: BoxDecoration(
            color: selected ? tone.withValues(alpha: 0.08) : Colors.white,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: selected ? tone : AppColors.border,
              width: selected ? 1.5 : 1,
            ),
          ),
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
                child: Icon(icon, color: tone, size: 18),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 13.5,
                        color: selected ? tone : AppColors.ink,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      style: const TextStyle(
                        color: AppColors.muted,
                        fontSize: 12.5,
                        height: 1.35,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(
                selected ? Icons.check_circle_rounded : Icons.circle_outlined,
                color: selected ? tone : AppColors.border,
                size: 22,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
