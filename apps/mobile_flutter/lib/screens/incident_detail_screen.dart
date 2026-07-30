import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';
import 'shell_screen.dart';

class IncidentDetailScreen extends StatefulWidget {
  const IncidentDetailScreen({super.key, required this.incidentId});

  final int incidentId;

  @override
  State<IncidentDetailScreen> createState() => _IncidentDetailScreenState();
}

class _IncidentDetailScreenState extends State<IncidentDetailScreen> {
  CareIncident? _incident;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final incident =
          await context.read<ApiClient>().getIncident(widget.incidentId);
      if (!mounted) return;
      setState(() {
        _incident = incident;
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

  String _formatWhen(String? raw) {
    if (raw == null || raw.isEmpty) return 'Unknown time';
    final parsed = DateTime.tryParse(raw);
    if (parsed == null) return raw.split('.').first.replaceFirst('T', ' ');
    final local = parsed.toLocal();
    final dd = local.day.toString().padLeft(2, '0');
    final mo = local.month.toString().padLeft(2, '0');
    final hh = local.hour.toString().padLeft(2, '0');
    final mm = local.minute.toString().padLeft(2, '0');
    return '$dd/$mo/${local.year} · $hh:$mm';
  }

  Color _severityTone(String severity) {
    switch (severity) {
      case 'critical':
        return AppColors.danger;
      case 'high':
        return AppColors.warn;
      default:
        return AppColors.primary;
    }
  }

  Future<void> _callMother(String? phone) async {
    final raw = (phone ?? '').trim();
    if (raw.isEmpty) return;
    final uri = Uri(scheme: 'tel', path: raw);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri);
    }
  }

  @override
  Widget build(BuildContext context) {
    final incident = _incident;
    final tone = incident == null
        ? AppColors.danger
        : _severityTone(incident.severity);

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(
        context,
        incident?.isSos == true ? 'SOS details' : 'Alert details',
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          _error!,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            color: AppColors.danger,
                            fontSize: 13,
                          ),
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
              : incident == null
                  ? const SizedBox.shrink()
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
                        children: [
                          Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                                colors: [
                                  tone.withValues(alpha: 0.16),
                                  tone.withValues(alpha: 0.05),
                                ],
                              ),
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(
                                color: tone.withValues(alpha: 0.28),
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Icon(
                                      incident.isSos
                                          ? Icons.sos_outlined
                                          : Icons.emergency_outlined,
                                      color: tone,
                                      size: 22,
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        incident.title,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w800,
                                          fontSize: 15,
                                          color: AppColors.ink,
                                          height: 1.25,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 10),
                                Wrap(
                                  spacing: 6,
                                  runSpacing: 6,
                                  children: [
                                    _Chip(
                                      label: incident.categoryLabel,
                                      tone: tone,
                                    ),
                                    _Chip(
                                      label: incident.severityLabel,
                                      tone: tone,
                                    ),
                                    _Chip(
                                      label: incident.statusLabel,
                                      tone: AppColors.muted,
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 10),
                                Text(
                                  _formatWhen(incident.occurredAt),
                                  style: const TextStyle(
                                    color: AppColors.muted,
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 14),
                          _SectionCard(
                            title: 'Mother',
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  incident.motherName ?? 'Unknown mother',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w700,
                                    fontSize: 13.5,
                                    color: AppColors.ink,
                                  ),
                                ),
                                if ((incident.motherPhone ?? '')
                                    .isNotEmpty) ...[
                                  const SizedBox(height: 4),
                                  Text(
                                    incident.motherPhone!,
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      color: AppColors.muted,
                                    ),
                                  ),
                                ],
                                if ((incident.facilityName ?? '')
                                    .isNotEmpty) ...[
                                  const SizedBox(height: 4),
                                  Text(
                                    incident.facilityName!,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AppColors.muted,
                                    ),
                                  ),
                                ],
                                const SizedBox(height: 10),
                                Row(
                                  children: [
                                    if ((incident.motherPhone ?? '')
                                        .isNotEmpty)
                                      Expanded(
                                        child: OutlinedButton.icon(
                                          onPressed: () =>
                                              _callMother(incident.motherPhone),
                                          icon: const Icon(Icons.call, size: 16),
                                          label: const Text(
                                            'Call',
                                            style: TextStyle(fontSize: 13),
                                          ),
                                        ),
                                      ),
                                    if ((incident.motherPhone ?? '')
                                            .isNotEmpty &&
                                        incident.motherUserId != null)
                                      const SizedBox(width: 8),
                                    if (incident.motherUserId != null)
                                      Expanded(
                                        child: FilledButton.icon(
                                          onPressed: () => context.push(
                                            '/patients/${incident.motherUserId}',
                                          ),
                                          style: FilledButton.styleFrom(
                                            backgroundColor: AppColors.primary,
                                          ),
                                          icon: const Icon(
                                            Icons.person_outline,
                                            size: 16,
                                          ),
                                          label: const Text(
                                            'Profile',
                                            style: TextStyle(fontSize: 13),
                                          ),
                                        ),
                                      ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 12),
                          _SectionCard(
                            title: 'What happened',
                            child: Text(
                              (incident.description ?? '').trim().isEmpty
                                  ? 'No extra details were shared with this alert.'
                                  : incident.description!.trim(),
                              style: const TextStyle(
                                fontSize: 13,
                                height: 1.4,
                                color: AppColors.ink,
                              ),
                            ),
                          ),
                          if ((incident.caregiverName ?? '').isNotEmpty ||
                              (incident.responseNotes ?? '').isNotEmpty) ...[
                            const SizedBox(height: 12),
                            _SectionCard(
                              title: 'Response',
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  if ((incident.caregiverName ?? '')
                                      .isNotEmpty)
                                    Text(
                                      'Assigned: ${incident.caregiverName}',
                                      style: const TextStyle(
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  if ((incident.responseNotes ?? '')
                                      .isNotEmpty) ...[
                                    const SizedBox(height: 4),
                                    Text(
                                      incident.responseNotes!,
                                      style: const TextStyle(
                                        fontSize: 12.5,
                                        color: AppColors.muted,
                                        height: 1.35,
                                      ),
                                    ),
                                  ],
                                  if (incident.ambulanceRequestedAt !=
                                      null) ...[
                                    const SizedBox(height: 6),
                                    Text(
                                      'Ambulance requested · ${_formatWhen(incident.ambulanceRequestedAt)}',
                                      style: const TextStyle(
                                        fontSize: 12,
                                        color: AppColors.danger,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  const _SectionCard({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 12.5,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 8),
          child,
        ],
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({required this.label, required this.tone});

  final String label;
  final Color tone;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: tone.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: tone,
          fontSize: 11,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
