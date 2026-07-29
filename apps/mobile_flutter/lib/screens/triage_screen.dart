import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../services/api_client.dart';
import '../theme/app_theme.dart';

const _symptoms = <({String key, String label})>[
  (key: 'severeHeadache', label: 'Severe headache'),
  (key: 'blurredVision', label: 'Blurred vision'),
  (key: 'convulsions', label: 'Convulsions'),
  (key: 'vaginalBleeding', label: 'Vaginal bleeding'),
  (key: 'severeAbdominalPain', label: 'Severe abdominal pain'),
  (key: 'fever', label: 'Fever'),
  (key: 'reducedFetalMovement', label: 'Reduced fetal movement'),
  (key: 'unableToFeed', label: 'Under-5 unable to feed/breastfeed'),
  (key: 'vomitingEverything', label: 'Vomiting everything'),
  (key: 'lethargy', label: 'Lethargy / unconscious'),
  (key: 'chestIndrawing', label: 'Chest indrawing'),
  (key: 'rapidBreathing', label: 'Fast breathing'),
  (key: 'diarrhea', label: 'Diarrhoea / dehydration concern'),
];

class TriageScreen extends StatefulWidget {
  const TriageScreen({super.key, this.patientUserId});

  final int? patientUserId;

  @override
  State<TriageScreen> createState() => _TriageScreenState();
}

class _TriageScreenState extends State<TriageScreen> {
  String _encounterType = 'maternal';
  final _ageYears = TextEditingController();
  final _selected = <String, bool>{};
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _ageYears.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    if (_encounterType == 'child') {
      final age = double.tryParse(_ageYears.text.trim());
      if (age == null || age < 0 || age > 5) {
        setState(() {
          _loading = false;
          _error = 'Enter a child age from 0 to 5 years';
        });
        return;
      }
    }

    try {
      final api = context.read<ApiClient>();
      final symptoms = <String, dynamic>{
        for (final item in _symptoms) item.key: _selected[item.key] == true,
        if (_encounterType == 'maternal') 'isPregnant': true,
        if (_ageYears.text.trim().isNotEmpty)
          'ageYears': double.tryParse(_ageYears.text.trim()),
      };

      final result = await api.createEncounter(
        encounterType: _encounterType,
        symptoms: symptoms,
        patientUserId: widget.patientUserId,
      );

      if (!mounted) return;
      context.push('/result', extra: {
        'riskLevel': result.risk.riskLevel,
        'score': result.risk.score,
        'action': result.risk.recommendedAction,
        'rationale': result.risk.rationale,
        'protocols': result.risk.protocolSnippets,
        'encounterId': result.encounterId,
        'referralId': result.referralId,
      });
    } on ApiException catch (err) {
      setState(() => _error = err.message);
    } catch (_) {
      setState(() => _error = 'Triage failed. Check network and try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Triage')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 40),
        children: [
          const Text(
            'Select symptoms',
            style: TextStyle(
              fontSize: 17,
              fontWeight: FontWeight.w800,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            widget.patientUserId != null
                ? 'Triage for a linked patient. Tap all that apply, then assess risk.'
                : 'Large buttons for maternal and under-5 child triage. Tap all that apply, then assess risk.',
            style: const TextStyle(color: AppColors.muted, height: 1.4),
          ),
          const SizedBox(height: 18),
          Row(
            children: [
              Expanded(
                child: _TypeButton(
                  label: 'Maternal',
                  active: _encounterType == 'maternal',
                  onTap: () => setState(() => _encounterType = 'maternal'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _TypeButton(
                  label: 'Child under 5',
                  active: _encounterType == 'child',
                  onTap: () => setState(() => _encounterType = 'child'),
                ),
              ),
            ],
          ),
          if (_encounterType == 'child') ...[
            const SizedBox(height: 16),
            const Text(
              'Child age in years (0-5)',
              style: TextStyle(
                color: AppColors.muted,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 6),
            TextField(
              controller: _ageYears,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(hintText: 'Example: 2'),
            ),
          ],
          const SizedBox(height: 16),
          ..._symptoms.map((item) {
            final active = _selected[item.key] == true;
            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Material(
                color: active ? AppColors.primary : AppColors.card,
                borderRadius: BorderRadius.circular(16),
                child: InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: () => setState(
                    () => _selected[item.key] = !active,
                  ),
                  child: Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(
                      vertical: 18,
                      horizontal: 16,
                    ),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: active ? AppColors.primary : AppColors.border,
                        width: 2,
                      ),
                    ),
                    child: Text(
                      item.label,
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: active ? Colors.white : AppColors.ink,
                      ),
                    ),
                  ),
                ),
              ),
            );
          }),
          const SizedBox(height: 12),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.warn,
            ),
            onPressed: _loading ? null : _submit,
            child: _loading
                ? const SizedBox(
                    height: 22,
                    width: 22,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  )
                : const Text('Assess risk'),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: const TextStyle(color: AppColors.danger)),
          ],
        ],
      ),
    );
  }
}

class _TypeButton extends StatelessWidget {
  const _TypeButton({
    required this.label,
    required this.active,
    required this.onTap,
  });

  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: active ? AppColors.primary : AppColors.card,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 14),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: active ? AppColors.primary : AppColors.border,
              width: 2,
            ),
          ),
          child: Text(
            label,
            style: TextStyle(
              fontWeight: FontWeight.w800,
              color: active ? Colors.white : AppColors.ink,
            ),
          ),
        ),
      ),
    );
  }
}
