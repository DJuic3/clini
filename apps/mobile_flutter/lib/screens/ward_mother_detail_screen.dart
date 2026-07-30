import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';
import 'shell_screen.dart';

class WardMotherDetailScreen extends StatefulWidget {
  const WardMotherDetailScreen({
    super.key,
    required this.patientUserId,
    this.seed,
  });

  final int patientUserId;
  final PatientSummary? seed;

  @override
  State<WardMotherDetailScreen> createState() => _WardMotherDetailScreenState();
}

class _WardMotherDetailScreenState extends State<WardMotherDetailScreen> {
  PatientSummary? _patient;
  PatientHealthSummary? _summary;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _patient = widget.seed;
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final api = context.read<ApiClient>();
      final results = await Future.wait([
        api.getPatient(widget.patientUserId),
        api.getPatientHealthSummary(widget.patientUserId),
      ]);
      if (!mounted) return;
      setState(() {
        _patient = results[0] as PatientSummary;
        _summary = results[1] as PatientHealthSummary;
        _loading = false;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = err.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  void _addSymptoms() {
    context.push('/triage?patientUserId=${widget.patientUserId}');
  }

  String _formatWhen(String? raw) {
    if (raw == null || raw.trim().isEmpty) return '';
    final parsed = DateTime.tryParse(raw);
    if (parsed == null) return raw.split('T').first;
    final local = parsed.toLocal();
    final dd = local.day.toString().padLeft(2, '0');
    final mo = local.month.toString().padLeft(2, '0');
    return '$dd/$mo/${local.year}';
  }

  Color _riskTone(String? level) {
    switch ((level ?? '').toLowerCase()) {
      case 'high':
      case 'emergency':
        return AppColors.danger;
      case 'medium':
      case 'moderate':
        return AppColors.warn;
      case 'low':
        return AppColors.ok;
      default:
        return AppColors.muted;
    }
  }

  @override
  Widget build(BuildContext context) {
    final patient = _patient;
    final summary = _summary;
    final records = summary?.healthRecords.take(5).toList() ?? const [];
    final children = summary?.children ?? const [];

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(
        context,
        patient?.fullName.isNotEmpty == true ? patient!.fullName : 'Mother details',
      ),
      bottomNavigationBar: patient == null
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                child: FilledButton.icon(
                  onPressed: _addSymptoms,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    minimumSize: const Size.fromHeight(48),
                  ),
                  icon: const Icon(Icons.monitor_heart_outlined, size: 20),
                  label: const Text(
                    'Add symptoms',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                  ),
                ),
              ),
            ),
      body: _loading && patient == null
          ? const Center(child: CircularProgressIndicator())
          : _error != null && patient == null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          _error!,
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: AppColors.danger),
                        ),
                        const SizedBox(height: 12),
                        OutlinedButton(
                          onPressed: _load,
                          child: const Text('Retry'),
                        ),
                      ],
                    ),
                  ),
                )
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                    children: [
                      if (_error != null) ...[
                        Text(
                          _error!,
                          style: const TextStyle(
                            color: AppColors.danger,
                            fontSize: 12.5,
                          ),
                        ),
                        const SizedBox(height: 10),
                      ],
                      _ProfileCard(patient: patient!),
                      const SizedBox(height: 14),
                      const Text(
                        'Linked children',
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 13,
                          color: AppColors.ink,
                        ),
                      ),
                      const SizedBox(height: 8),
                      if (_loading && summary == null)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 20),
                          child: Center(child: CircularProgressIndicator()),
                        )
                      else if (children.isEmpty)
                        const _EmptyNote(
                          text: 'No child profiles linked to this mother yet.',
                        )
                      else
                        Container(
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: AppColors.border),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: Column(
                            children: [
                              for (var i = 0; i < children.length; i++) ...[
                                if (i > 0)
                                  const Divider(
                                    height: 1,
                                    color: AppColors.border,
                                  ),
                                _ChildRow(
                                  child: children[i],
                                  onTap: children[i].profileId == null
                                      ? null
                                      : () => context.push(
                                            '/children/${children[i].profileId}',
                                          ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      const SizedBox(height: 16),
                      const Text(
                        'Recent assessments',
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 13,
                          color: AppColors.ink,
                        ),
                      ),
                      const SizedBox(height: 8),
                      if (records.isEmpty)
                        const _EmptyNote(
                          text: 'No symptom assessments recorded yet.',
                        )
                      else
                        Container(
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: AppColors.border),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: Column(
                            children: [
                              for (var i = 0; i < records.length; i++) ...[
                                if (i > 0)
                                  const Divider(
                                    height: 1,
                                    color: AppColors.border,
                                  ),
                                _RecordRow(
                                  record: records[i],
                                  when: _formatWhen(records[i].startedAt),
                                  tone: _riskTone(records[i].riskLevel),
                                ),
                              ],
                            ],
                          ),
                        ),
                      const SizedBox(height: 14),
                      const Text(
                        'If this mother has symptoms now, use Add symptoms to start triage for her or her under-5 child.',
                        style: TextStyle(
                          color: AppColors.muted,
                          fontSize: 12,
                          height: 1.35,
                        ),
                      ),
                    ],
                  ),
                ),
    );
  }
}

class _ProfileCard extends StatelessWidget {
  const _ProfileCard({required this.patient});

  final PatientSummary patient;

  @override
  Widget build(BuildContext context) {
    final initials = patient.fullName
        .trim()
        .split(RegExp(r'\s+'))
        .where((part) => part.isNotEmpty)
        .take(2)
        .map((part) => part[0].toUpperCase())
        .join();

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 46,
            height: 46,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: AppColors.primary.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(14),
            ),
            child: Text(
              initials.isEmpty ? 'M' : initials,
              style: const TextStyle(
                color: AppColors.primary,
                fontWeight: FontWeight.w800,
                fontSize: 15,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  patient.fullName,
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 15,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  [
                    if (patient.wardName != null && patient.wardName!.isNotEmpty)
                      patient.wardName!,
                    if (patient.facilityName != null &&
                        patient.facilityName!.isNotEmpty)
                      patient.facilityName!,
                  ].join(' · '),
                  style: const TextStyle(
                    color: AppColors.muted,
                    fontSize: 12,
                    height: 1.3,
                  ),
                ),
                if (patient.phone != null && patient.phone!.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(
                    patient.phone!,
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w600,
                      color: AppColors.ink,
                    ),
                  ),
                ],
                if (patient.email != null && patient.email!.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(
                    patient.email!,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.muted,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ChildRow extends StatelessWidget {
  const _ChildRow({required this.child, this.onTap});

  final PatientChildSummary child;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 10, 10),
          child: Row(
            children: [
              const Icon(Icons.child_care_outlined,
                  size: 18, color: AppColors.primary),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      child.displayName,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 13,
                        color: AppColors.ink,
                      ),
                    ),
                    if ((child.sex ?? '').isNotEmpty ||
                        (child.activeRiskFlags ?? '').isNotEmpty)
                      Text(
                        [
                          if ((child.sex ?? '').isNotEmpty) child.sex!,
                          if ((child.activeRiskFlags ?? '').isNotEmpty)
                            'Risk flags',
                        ].join(' · '),
                        style: TextStyle(
                          color: (child.activeRiskFlags ?? '').isNotEmpty
                              ? AppColors.warn
                              : AppColors.muted,
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                  ],
                ),
              ),
              if (onTap != null)
                const Icon(Icons.chevron_right_rounded,
                    size: 18, color: AppColors.muted),
            ],
          ),
        ),
      ),
    );
  }
}

class _RecordRow extends StatelessWidget {
  const _RecordRow({
    required this.record,
    required this.when,
    required this.tone,
  });

  final PatientHealthRecord record;
  final String when;
  final Color tone;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 8,
            height: 8,
            margin: const EdgeInsets.only(top: 4),
            decoration: BoxDecoration(color: tone, shape: BoxShape.circle),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  record.encounterType.replaceAll('_', ' '),
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 12.5,
                    color: AppColors.ink,
                  ),
                ),
                if ((record.symptomSummary ?? '').isNotEmpty)
                  Text(
                    record.symptomSummary!,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: AppColors.muted,
                      fontSize: 11.5,
                      height: 1.3,
                    ),
                  ),
                if ((record.riskLevel ?? '').isNotEmpty || when.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(
                      [
                        if ((record.riskLevel ?? '').isNotEmpty)
                          record.riskLevel!,
                        if (when.isNotEmpty) when,
                      ].join(' · '),
                      style: TextStyle(
                        color: tone,
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                      ),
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

class _EmptyNote extends StatelessWidget {
  const _EmptyNote({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.border),
      ),
      child: Text(
        text,
        style: const TextStyle(
          color: AppColors.muted,
          fontSize: 12,
          height: 1.35,
        ),
      ),
    );
  }
}
