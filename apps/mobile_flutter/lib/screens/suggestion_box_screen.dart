import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../services/api_client.dart';
import '../../services/app_preferences.dart';
import '../../theme/app_theme.dart';
import 'shell_screen.dart';

class SuggestionBoxScreen extends StatefulWidget {
  const SuggestionBoxScreen({super.key});

  @override
  State<SuggestionBoxScreen> createState() => _SuggestionBoxScreenState();
}

class _SuggestionBoxScreenState extends State<SuggestionBoxScreen> {
  final _message = TextEditingController();
  String _category = 'improvement';
  bool _loading = false;
  String? _error;
  String? _success;

  static const _categories = <({String value, String label, String hint})>[
    (
      value: 'improvement',
      label: 'Improvement',
      hint: 'Make something better',
    ),
    (value: 'bug', label: 'Bug', hint: 'Something is broken'),
    (value: 'feature', label: 'Feature', hint: 'A new idea'),
    (value: 'content', label: 'Content', hint: 'Guidance or wording'),
    (value: 'other', label: 'Other', hint: 'Anything else'),
  ];

  @override
  void dispose() {
    _message.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final text = _message.text.trim();
    if (text.length < 5) {
      setState(() => _error = 'Please write a little more detail.');
      return;
    }

    final prefs = context.read<AppPreferences>();
    if (prefs.hapticsEnabled) HapticFeedback.lightImpact();

    setState(() {
      _loading = true;
      _error = null;
      _success = null;
    });

    try {
      await context.read<ApiClient>().submitSuggestion(
            message: text,
            category: _category,
          );
      if (!mounted) return;
      setState(() {
        _loading = false;
        _success = 'Thank you. Your suggestion was sent to the CliniVoice team.';
        _message.clear();
        _category = 'improvement';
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
    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(context, 'Suggestion box'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
        children: [
          Container(
            padding: const EdgeInsets.fromLTRB(14, 14, 14, 14),
            decoration: BoxDecoration(
              color: AppColors.primary.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: AppColors.primary.withValues(alpha: 0.18),
              ),
            ),
            child: const Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(Icons.lightbulb_outline_rounded, color: AppColors.primary),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Tell us what to improve. Your idea goes to the CliniVoice team.',
                    style: TextStyle(
                      color: AppColors.ink,
                      height: 1.4,
                      fontSize: 13.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          const Text('What kind of suggestion?', style: AppText.section),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final item in _categories)
                ChoiceChip(
                  label: Text(item.label),
                  selected: _category == item.value,
                  onSelected: _loading
                      ? null
                      : (_) => setState(() => _category = item.value),
                ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            _categories
                .firstWhere((item) => item.value == _category)
                .hint,
            style: AppText.caption,
          ),
          const SizedBox(height: 18),
          const Text('Your suggestion', style: AppText.section),
          const SizedBox(height: 8),
          TextField(
            controller: _message,
            minLines: 5,
            maxLines: 8,
            enabled: !_loading,
            textCapitalization: TextCapitalization.sentences,
            decoration: InputDecoration(
              hintText: 'Describe your idea, problem, or request…',
              filled: true,
              fillColor: Colors.white,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
              ),
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: const TextStyle(color: AppColors.danger)),
          ],
          if (_success != null) ...[
            const SizedBox(height: 12),
            Text(
              _success!,
              style: const TextStyle(
                color: AppColors.ok,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
          const SizedBox(height: 18),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: _loading ? null : _submit,
              icon: _loading
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    )
                  : const Icon(Icons.send_rounded),
              label: Text(_loading ? 'Sending…' : 'Send suggestion'),
            ),
          ),
        ],
      ),
    );
  }
}
