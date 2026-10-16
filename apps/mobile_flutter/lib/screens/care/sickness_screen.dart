import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../services/api_client.dart';
import '../../services/auth_controller.dart';
import '../../services/local_risk.dart';
import '../../services/offline_controller.dart';
import '../../theme/app_theme.dart';
import 'widgets/who_button.dart';

class SicknessScreen extends StatefulWidget {
  const SicknessScreen({super.key});

  @override
  State<SicknessScreen> createState() => _SicknessScreenState();
}

class _SicknessScreenState extends State<SicknessScreen> {
  final _notes = TextEditingController();
  final _childAge = TextEditingController();
  final _selected = <String>{};
  String _who = 'me';
  bool _isPregnant = true;
  bool _loading = false;
  String? _error;

  static const _maternalOptions = <({String key, String label})>[
    (key: 'fever', label: 'Fever'),
    (key: 'severeHeadache', label: 'Severe headache'),
    (key: 'blurredVision', label: 'Blurred vision'),
    (key: 'convulsions', label: 'Convulsions'),
    (key: 'severeAbdominalPain', label: 'Severe abdominal pain'),
    (key: 'vaginalBleeding', label: 'Vaginal bleeding'),
    (key: 'reducedFetalMovement', label: 'Reduced fetal movement'),
    (key: 'vomitingEverything', label: 'Vomiting everything'),
    (key: 'diarrhea', label: 'Diarrhoea / dehydration'),
    (key: 'rapidBreathing', label: 'Fast breathing'),
    (key: 'lethargy', label: 'Lethargy / weakness'),
  ];

  static const _childOptions = <({String key, String label})>[
    (key: 'fever', label: 'Fever'),
    (key: 'unableToFeed', label: 'Unable to feed / breastfeed'),
    (key: 'vomitingEverything', label: 'Vomiting everything'),
    (key: 'lethargy', label: 'Lethargy / unconscious'),
    (key: 'chestIndrawing', label: 'Chest indrawing'),
    (key: 'rapidBreathing', label: 'Fast breathing'),
    (key: 'diarrhea', label: 'Diarrhoea / dehydration'),
    (key: 'convulsions', label: 'Convulsions'),
  ];

  List<({String key, String label})> get _options =>
      _who == 'me' ? _maternalOptions : _childOptions;

  @override
  void dispose() {
    _notes.dispose();
    _childAge.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _error = null);

    if (_selected.isEmpty && _notes.text.trim().isEmpty) {
      setState(() => _error = 'Select at least one symptom or add a note.');
      return;
    }

    if (_who == 'child') {
      final age = double.tryParse(_childAge.text.trim());
      if (age == null || age < 0 || age > 5) {
        setState(() => _error = 'Enter your child’s age in years (0–5).');
        return;
      }
    }

    setState(() => _loading = true);
    try {
      final api = context.read<ApiClient>();
      final offline = context.read<OfflineController>();
      final options = _options;
      final symptoms = <String, dynamic>{
        for (final item in options) item.key: _selected.contains(item.key),
        if (_who == 'me') 'isPregnant': _isPregnant,
        if (_who == 'child') 'ageYears': double.tryParse(_childAge.text.trim()),
        if (_notes.text.trim().isNotEmpty) 'otherSymptoms': [_notes.text.trim()],
      };
      final labels = options
          .where((item) => _selected.contains(item.key))
          .map((item) => item.label)
          .toList();
      final notes = _notes.text.trim().isEmpty ? null : _notes.text.trim();
      final incidentTitle = _who == 'me'
          ? 'Mother reported feeling unwell'
          : 'Mother reported child sickness';
      final incidentDescription = [
        if (labels.isNotEmpty) 'Symptoms: ${labels.join(', ')}',
        ?notes,
      ].join('\n');

      // Offline path: queue for push on reconnect / next app load, still show guidance.
      if (offline.isOffline) {
        final local = assessRiskLocally(symptoms);
        await offline.enqueueWrite(
          method: 'POST',
          path: '/encounters',
          label: 'Sickness / triage record',
          body: {
            'encounterType': _who == 'me' ? 'maternal' : 'child',
            'inputMode': 'form',
            'symptoms': symptoms,
            'notes': ?notes,
          },
        );
        await offline.enqueueWrite(
          method: 'POST',
          path: '/incidents',
          label: 'Care-team alert',
          body: {
            'category': 'sickness',
            'title': incidentTitle,
            'description': incidentDescription,
            'severity': local.riskLevel,
          },
        );
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Saved on this phone. It will upload automatically when you have internet.',
            ),
          ),
        );
        context.push('/result', extra: {
          'riskLevel': local.riskLevel,
          'score': local.score,
          'action': local.recommendedAction,
          'rationale': local.rationale,
          'protocols': local.protocolSnippets,
          'encounterId': null,
          'referralId': null,
          'queuedOffline': true,
        });
        return;
      }

      final triage = await api.createEncounter(
        encounterType: _who == 'me' ? 'maternal' : 'child',
        symptoms: symptoms,
        notes: notes,
      );

      // Care-team alert is best-effort so assessment still completes.
      try {
        await api.createIncident(
          category: 'sickness',
          title: incidentTitle,
          description: incidentDescription,
          severity: triage.risk.riskLevel == 'high'
              ? 'high'
              : triage.risk.riskLevel == 'medium'
                  ? 'medium'
                  : 'low',
        );
      } on OfflineQueuedException {
        // Encounter may have queued; incident queued separately — fine.
      } catch (_) {}

      if (!mounted) return;
      context.push('/result', extra: {
        'riskLevel': triage.risk.riskLevel,
        'score': triage.risk.score,
        'action': triage.risk.recommendedAction,
        'rationale': triage.risk.rationale,
        'protocols': triage.risk.protocolSnippets,
        'encounterId': triage.encounterId,
        'referralId': triage.referralId,
      });
    } on OfflineQueuedException {
      // Request failed mid-flight and was queued by ApiClient.
      if (!mounted) return;
      final symptoms = <String, dynamic>{
        for (final item in _options) item.key: _selected.contains(item.key),
        if (_who == 'me') 'isPregnant': _isPregnant,
        if (_who == 'child') 'ageYears': double.tryParse(_childAge.text.trim()),
        if (_notes.text.trim().isNotEmpty) 'otherSymptoms': [_notes.text.trim()],
      };
      final local = assessRiskLocally(symptoms);
      final labels = _options
          .where((item) => _selected.contains(item.key))
          .map((item) => item.label)
          .toList();
      try {
        await context.read<ApiClient>().createIncident(
              category: 'sickness',
              title: _who == 'me'
                  ? 'Mother reported feeling unwell'
                  : 'Mother reported child sickness',
              description: [
                if (labels.isNotEmpty) 'Symptoms: ${labels.join(', ')}',
                if (_notes.text.trim().isNotEmpty) _notes.text.trim(),
              ].join('\n'),
              severity: local.riskLevel,
            );
      } catch (_) {}
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Saved on this phone. It will upload automatically when you have internet.',
          ),
        ),
      );
      context.push('/result', extra: {
        'riskLevel': local.riskLevel,
        'score': local.score,
        'action': local.recommendedAction,
        'rationale': local.rationale,
        'protocols': local.protocolSnippets,
        'encounterId': null,
        'referralId': null,
        'queuedOffline': true,
      });
    } on ApiException catch (err) {
      setState(() => _error = err.message);
    } catch (_) {
      setState(
        () => _error =
            'Could not save sickness report. Check your connection and try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    final isCaregiver = user?.isCaregiver == true && user?.isMother != true;

    return Scaffold(
      appBar: AppBar(title: const Text('Record sickness')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
        children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.primary.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: AppColors.primary.withValues(alpha: 0.16),
              ),
            ),
            child: Text(
              isCaregiver
                  ? 'Tap how you or the child feel. We will assess risk and alert the care team when needed.'
                  : 'Tap how you or your child feel. We will assess risk and alert your care team when needed.',
              style: const TextStyle(color: AppColors.ink, height: 1.4),
            ),
          ),
          const SizedBox(height: 18),
          const Text(
            'Who is unwell?',
            style: TextStyle(
              fontWeight: FontWeight.w800,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: WhoButton(
                  label: 'Me',
                  active: _who == 'me',
                  onTap: () => setState(() {
                    _who = 'me';
                    _selected.clear();
                  }),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: WhoButton(
                  label: isCaregiver ? 'Child' : 'My child',
                  active: _who == 'child',
                  onTap: () => setState(() {
                    _who = 'child';
                    _selected.clear();
                  }),
                ),
              ),
            ],
          ),
          if (_who == 'me') ...[
            const SizedBox(height: 8),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text(
                'I am pregnant',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
              value: _isPregnant,
              activeThumbColor: AppColors.primary,
              onChanged: (value) => setState(() => _isPregnant = value),
            ),
          ],
          if (_who == 'child') ...[
            const SizedBox(height: 14),
            const Text(
              'Child age in years (0–5)',
              style: TextStyle(
                color: AppColors.muted,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 6),
            TextField(
              controller: _childAge,
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(hintText: 'Example: 2'),
            ),
          ],
          const SizedBox(height: 16),
          const Text(
            'Symptoms',
            style: TextStyle(
              fontWeight: FontWeight.w800,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 8),
          ..._options.map((item) {
            final active = _selected.contains(item.key);
            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Material(
                color: active ? AppColors.primary : AppColors.card,
                borderRadius: BorderRadius.circular(16),
                child: InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: () {
                    setState(() {
                      if (active) {
                        _selected.remove(item.key);
                      } else {
                        _selected.add(item.key);
                      }
                    });
                  },
                  child: Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(
                      vertical: 16,
                      horizontal: 16,
                    ),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: active ? AppColors.primary : AppColors.border,
                        width: 2,
                      ),
                    ),
                    child: Row(
                      children: [
                        Icon(
                          active
                              ? Icons.check_circle_rounded
                              : Icons.circle_outlined,
                          color: active ? Colors.white : AppColors.muted,
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Text(
                            item.label,
                            style: TextStyle(
                              fontSize: 14.5,
                              fontWeight: FontWeight.w700,
                              color: active ? Colors.white : AppColors.ink,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            );
          }),
          const SizedBox(height: 8),
          const Text(
            'Notes (optional)',
            style: TextStyle(
              color: AppColors.muted,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 6),
          TextField(
            controller: _notes,
            minLines: 3,
            maxLines: 5,
            decoration: const InputDecoration(
              hintText: 'Anything else your caregiver should know?',
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFEE4E2),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                _error!,
                style: const TextStyle(
                  color: AppColors.danger,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
          const SizedBox(height: 20),
          ElevatedButton(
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
                : const Text('Save and assess'),
          ),
        ],
      ),
    );
  }
}
