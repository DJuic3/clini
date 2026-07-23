import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../services/api_client.dart';
import '../services/auth_controller.dart';
import '../theme/app_theme.dart';
import 'notifications_screen.dart';
import 'shell_screen.dart';

class CareHubScreen extends StatelessWidget {
  const CareHubScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    return Scaffold(
      appBar: brandAppBar('Care & safety'),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Text(
            'Get help quickly, report how you feel, or make a confidential safety report.',
            style: TextStyle(color: AppColors.muted, height: 1.4),
          ),
          const SizedBox(height: 16),
          if (user?.isMother == true) ...[
            const SosButton(),
            const SizedBox(height: 10),
          ],
          if (user?.canCreateEncounter == true)
            _CareTile(
              icon: Icons.monitor_heart_outlined,
              title: 'Record sickness',
              subtitle: 'Log symptoms and get a risk assessment',
              onTap: () => context.push('/care/sickness'),
            ),
          _CareTile(
            icon: Icons.notifications_outlined,
            title: 'Notifications',
            subtitle: 'Alerts from caregivers and clinic',
            onTap: () => context.push('/notifications'),
          ),
          if (user?.canReportIncident == true) ...[
            _CareTile(
              icon: Icons.support_agent,
              title: 'Request caregiver assistance',
              subtitle: 'Alert your linked caregiver and clinic team',
              onTap: () => context.push('/care/assistance'),
            ),
            _CareTile(
              icon: Icons.shield_outlined,
              title: 'Report domestic abuse',
              subtitle: 'Confidential safety report for urgent support',
              tone: AppColors.danger,
              onTap: () => context.push('/care/abuse'),
            ),
          ],
          if (user?.canCreateEncounter == true)
            _CareTile(
              icon: Icons.medical_services_outlined,
              title: 'Full triage assessment',
              subtitle: 'Maternal or under-5 symptom checklist',
              onTap: () => context.push('/triage'),
            ),
        ],
      ),
    );
  }
}

class _CareTile extends StatelessWidget {
  const _CareTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
    this.tone = AppColors.primary,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  final Color tone;

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
        leading: CircleAvatar(
          backgroundColor: tone.withValues(alpha: 0.12),
          child: Icon(icon, color: tone),
        ),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
        subtitle: Text(subtitle),
        trailing: const Icon(Icons.chevron_right),
        onTap: onTap,
      ),
    );
  }
}

class AssistanceScreen extends StatefulWidget {
  const AssistanceScreen({super.key});

  @override
  State<AssistanceScreen> createState() => _AssistanceScreenState();
}

class _AssistanceScreenState extends State<AssistanceScreen> {
  final _notes = TextEditingController();
  bool _loading = false;

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _loading = true);
    try {
      await context.read<ApiClient>().createIncident(
            category: 'assistance_request',
            title: 'Mother requested caregiver assistance',
            description: _notes.text.trim().isEmpty ? null : _notes.text.trim(),
            severity: 'high',
          );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Assistance request sent to your care team')),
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
      appBar: AppBar(title: const Text('Request assistance')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Text(
            'This alerts your linked caregiver and clinic nurses that you need support.',
            style: TextStyle(color: AppColors.muted, height: 1.4),
          ),
          const SizedBox(height: 16),
          const Text(
            'What do you need help with?',
            style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.muted),
          ),
          const SizedBox(height: 6),
          TextField(
            controller: _notes,
            minLines: 4,
            maxLines: 6,
            decoration: const InputDecoration(
              hintText: 'Optional details for your caregiver',
            ),
          ),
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
                : const Text('Send request'),
          ),
        ],
      ),
    );
  }
}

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
      appBar: AppBar(title: const Text('Safety report')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xFFFEE4E2),
              borderRadius: BorderRadius.circular(14),
            ),
            child: const Text(
              'This report is confidential. Clinic staff and your linked caregiver are notified so they can support you safely.',
              style: TextStyle(height: 1.4, color: AppColors.danger),
            ),
          ),
          const SizedBox(height: 16),
          const Text(
            'What happened / what do you need?',
            style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.muted),
          ),
          const SizedBox(height: 6),
          TextField(
            controller: _details,
            minLines: 5,
            maxLines: 8,
            decoration: const InputDecoration(
              hintText: 'Share only what you are comfortable sharing',
            ),
          ),
          const SizedBox(height: 14),
          const Text(
            'Urgency',
            style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.muted),
          ),
          const SizedBox(height: 6),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'medium', label: Text('Soon')),
              ButtonSegment(value: 'high', label: Text('Urgent')),
              ButtonSegment(value: 'critical', label: Text('Now')),
            ],
            selected: {_severity},
            onSelectionChanged: (value) =>
                setState(() => _severity = value.first),
          ),
          const SizedBox(height: 8),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('It is safe to contact me directly'),
            value: _safeToContact,
            onChanged: (value) => setState(() => _safeToContact = value),
          ),
          const SizedBox(height: 12),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.danger),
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
                : const Text('Submit confidential report'),
          ),
        ],
      ),
    );
  }
}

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
      final options = _options;
      final symptoms = <String, dynamic>{
        for (final item in options) item.key: _selected.contains(item.key),
        if (_who == 'me') 'isPregnant': _isPregnant,
        if (_who == 'child')
          'ageYears': double.tryParse(_childAge.text.trim()),
        if (_notes.text.trim().isNotEmpty)
          'otherSymptoms': [_notes.text.trim()],
      };

      final triage = await api.createEncounter(
        encounterType: _who == 'me' ? 'maternal' : 'child',
        symptoms: symptoms,
        notes: _notes.text.trim().isEmpty ? null : _notes.text.trim(),
      );

      // Care-team alert is best-effort so assessment still completes.
      try {
        final labels = options
            .where((item) => _selected.contains(item.key))
            .map((item) => item.label)
            .toList();
        await api.createIncident(
          category: 'sickness',
          title: _who == 'me'
              ? 'Mother reported feeling unwell'
              : 'Mother reported child sickness',
          description: [
            if (labels.isNotEmpty) 'Symptoms: ${labels.join(', ')}',
            if (_notes.text.trim().isNotEmpty) _notes.text.trim(),
          ].join('\n'),
          severity: triage.risk.riskLevel == 'high'
              ? 'high'
              : triage.risk.riskLevel == 'medium'
                  ? 'medium'
                  : 'low',
        );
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
            child: const Text(
              'Tap how you or your child feel. We will assess risk and alert your care team when needed.',
              style: TextStyle(color: AppColors.ink, height: 1.4),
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
                child: _WhoButton(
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
                child: _WhoButton(
                  label: 'My child',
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
                              fontSize: 16,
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

class _WhoButton extends StatelessWidget {
  const _WhoButton({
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
