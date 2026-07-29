import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../theme/app_theme.dart';
import '../../widgets/clini_voice_search_loader.dart';
import '../shell_screen.dart';

/// Internet search playground for signed-in mothers and caregivers.
class PlaygroundScreen extends StatefulWidget {
  const PlaygroundScreen({super.key});

  @override
  State<PlaygroundScreen> createState() => _PlaygroundScreenState();
}

class _PlaygroundScreenState extends State<PlaygroundScreen> {
  static const _samples = [
    'fever in children under 5',
    'dehydration in babies',
    'ORS sachets',
    'bleeding in pregnancy',
  ];

  final _query = TextEditingController();
  bool _loading = false;
  String? _error;
  PlaygroundSearchResult? _result;

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  Future<void> _search([String? preset]) async {
    final text = (preset ?? _query.text).trim();
    if (text.isEmpty) return;

    setState(() {
      _query.text = text;
      _loading = true;
      _error = null;
      _result = null;
    });

    try {
      final result = await context.read<ApiClient>().searchPlayground(text);
      if (!mounted) return;
      setState(() {
        _result = result;
        _loading = false;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = err.toString();
      });
    }
  }

  IconData _iconForSection(String key) {
    switch (key) {
      case 'causes':
        return Icons.biotech_outlined;
      case 'medications':
        return Icons.medication_outlined;
      case 'care':
        return Icons.home_outlined;
      case 'urgent':
        return Icons.emergency_outlined;
      default:
        return Icons.info_outline_rounded;
    }
  }

  Color _toneForSection(String key) {
    switch (key) {
      case 'causes':
        return const Color(0xFF0369A1);
      case 'medications':
        return const Color(0xFF0F766E);
      case 'care':
        return const Color(0xFF7C3AED);
      case 'urgent':
        return AppColors.danger;
      default:
        return AppColors.primary;
    }
  }

  @override
  Widget build(BuildContext context) {
    final result = _result;
    final sections = result?.sections ?? const <PlaygroundSection>[];

    return Scaffold(
      appBar: brandAppBar(context, 'Playground'),
      body: Stack(
        children: [
          ListView(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
            children: [
              const Text(
                'Search anything. CliniVoice looks across the internet and brings '
                'back a clear answer.',
                style: TextStyle(
                  color: AppColors.muted,
                  height: 1.4,
                  fontSize: 13.5,
                ),
              ),
              const SizedBox(height: 18),
              const Text(
                'Try these',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final sample in _samples)
                    ActionChip(
                      label: Text(sample, style: const TextStyle(fontSize: 12.5)),
                      onPressed: _loading ? null : () => _search(sample),
                    ),
                ],
              ),
              const SizedBox(height: 18),
              TextField(
                controller: _query,
                minLines: 2,
                maxLines: 4,
                enabled: !_loading,
                textInputAction: TextInputAction.search,
                onSubmitted: (_) => _search(),
                decoration: const InputDecoration(
                  labelText: 'Search the internet',
                  hintText:
                      'Ask about health, clinics, medicines, or anything else',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: _loading ? null : () => _search(),
                  icon: const Icon(Icons.search_rounded),
                  label: Text(_loading ? 'Searching…' : 'Search'),
                ),
              ),
              if (_error != null) ...[
                const SizedBox(height: 14),
                Text(_error!, style: const TextStyle(color: AppColors.danger)),
              ],
              if (result != null) ...[
                const SizedBox(height: 18),
                const Text(
                  'CliniVoice AI Says',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 15,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 10),
                if (sections.isEmpty)
                  _SectionCard(
                    title: 'About this',
                    body: result.answer,
                    icon: Icons.info_outline_rounded,
                    tone: AppColors.primary,
                  )
                else
                  for (final section in sections) ...[
                    _SectionCard(
                      title: section.title,
                      body: section.body,
                      icon: _iconForSection(section.key),
                      tone: _toneForSection(section.key),
                    ),
                    const SizedBox(height: 10),
                  ],
              ],
            ],
          ),
          if (_loading)
            const Positioned.fill(
              child: Center(
                child: CliniVoiceSearchLoader(size: 140),
              ),
            ),
        ],
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  const _SectionCard({
    required this.title,
    required this.body,
    required this.icon,
    required this.tone,
  });

  final String title;
  final String body;
  final IconData icon;
  final Color tone;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
      decoration: BoxDecoration(
        color: tone.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: tone.withValues(alpha: 0.22)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 18, color: tone),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  title,
                  style: TextStyle(
                    color: tone,
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(body, style: const TextStyle(height: 1.45, fontSize: 13.5)),
        ],
      ),
    );
  }
}
