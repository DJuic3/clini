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
    'What causes fever in children under 5?',
    'How to store ORS sachets safely',
    'Signs of dehydration in babies',
    'When should a pregnant woman go to clinic?',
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

  @override
  Widget build(BuildContext context) {
    final result = _result;

    return Scaffold(
      appBar: brandAppBar('Playground'),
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
                _ResultCard(body: result.answer),
              ],
            ],
          ),
          if (_loading)
            const Positioned(
              top: 8,
              right: 12,
              child: CliniVoiceSearchLoader(size: 108),
            ),
        ],
      ),
    );
  }
}

class _ResultCard extends StatelessWidget {
  const _ResultCard({required this.body});

  final String body;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
      decoration: BoxDecoration(
        color: AppColors.primary.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.primary.withValues(alpha: 0.22)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'CliniVoice AI Says',
            style: TextStyle(
              color: AppColors.primary,
              fontWeight: FontWeight.w800,
              fontSize: 12.5,
            ),
          ),
          const SizedBox(height: 6),
          Text(body, style: const TextStyle(height: 1.45, fontSize: 13.5)),
        ],
      ),
    );
  }
}
