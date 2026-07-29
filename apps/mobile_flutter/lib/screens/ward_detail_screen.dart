import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';
import 'shell_screen.dart';

class WardDetailScreen extends StatefulWidget {
  const WardDetailScreen({super.key});

  @override
  State<WardDetailScreen> createState() => _WardDetailScreenState();
}

class _WardDetailScreenState extends State<WardDetailScreen> {
  late Future<WardOverview> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<WardOverview> _load() {
    return context.read<ApiClient>().getMyWard();
  }

  Future<void> _reload() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    await next;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: brandAppBar(context, 'My ward'),
      body: RefreshIndicator(
        onRefresh: _reload,
        child: FutureBuilder<WardOverview>(
          future: _future,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snapshot.hasError) {
              return ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(24),
                children: [
                  Text(
                    snapshot.error.toString(),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: AppColors.danger,
                      fontWeight: FontWeight.w600,
                      height: 1.4,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Center(
                    child: OutlinedButton(
                      onPressed: _reload,
                      child: const Text('Retry'),
                    ),
                  ),
                ],
              );
            }

            final ward = snapshot.data!;
            final people = [
              ...ward.caregivers,
              ...ward.staff,
              ...ward.mothers,
            ];

            return ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
              children: [
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [Color(0xFF0F766E), Color(0xFF0B5F59)],
                    ),
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        ward.name,
                        style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w900,
                          fontSize: 18,
                        ),
                      ),
                      if (ward.facilityName != null) ...[
                        const SizedBox(height: 6),
                        Text(
                          ward.facilityName!,
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.9),
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                      if (ward.code != null && ward.code!.trim().isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(
                          'Code ${ward.code}',
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.75),
                          ),
                        ),
                      ],
                      if (ward.description != null &&
                          ward.description!.trim().isNotEmpty) ...[
                        const SizedBox(height: 10),
                        Text(
                          ward.description!,
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.92),
                            height: 1.35,
                          ),
                        ),
                      ],
                      const SizedBox(height: 14),
                      Row(
                        children: [
                          _CountChip(
                            label: 'Caregivers',
                            value: '${ward.caregivers.length}',
                          ),
                          const SizedBox(width: 8),
                          _CountChip(
                            label: 'Staff',
                            value: '${ward.staff.length}',
                          ),
                          const SizedBox(width: 8),
                          _CountChip(
                            label: 'Mothers',
                            value: '${ward.mothers.length}',
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 22),
                const Text(
                  'People in this ward',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 16,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 8),
                if (people.isEmpty)
                  const _EmptyBox(text: 'No people are assigned to this ward yet.')
                else
                  ...people.map((member) => _MemberTile(member: member)),
                const SizedBox(height: 22),
                const Text(
                  'Functions & activity',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 16,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Campaigns, clean-ups, conferences, and recent ward reports.',
                  style: TextStyle(color: AppColors.muted, height: 1.35),
                ),
                const SizedBox(height: 10),
                if (ward.activities.isEmpty)
                  const _EmptyBox(
                    text: 'No ward functions or recent activity right now.',
                  )
                else
                  ...ward.activities.map(
                    (activity) => _ActivityTile(activity: activity),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _CountChip extends StatelessWidget {
  const _CountChip({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 8),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.14),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Column(
          children: [
            Text(
              value,
              style: const TextStyle(
                color: Colors.white,
                fontWeight: FontWeight.w900,
              ),
            ),
            Text(
              label,
              style: TextStyle(
                color: Colors.white.withValues(alpha: 0.8),
                fontSize: 11,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _EmptyBox extends StatelessWidget {
  const _EmptyBox({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.border),
      ),
      child: Text(text, style: const TextStyle(color: AppColors.muted, height: 1.4)),
    );
  }
}

class _MemberTile extends StatelessWidget {
  const _MemberTile({required this.member});

  final WardMember member;

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: AppColors.primary.withValues(alpha: 0.12),
          child: const Icon(Icons.person_outline, color: AppColors.primary),
        ),
        title: Text(
          member.fullName,
          style: const TextStyle(fontWeight: FontWeight.w800),
        ),
        subtitle: Text(
          [
            member.roleLabel,
            if (member.phone != null && member.phone!.trim().isNotEmpty)
              member.phone!,
          ].join(' · '),
        ),
      ),
    );
  }
}

class _ActivityTile extends StatelessWidget {
  const _ActivityTile({required this.activity});

  final WardActivity activity;

  String get _typeLabel {
    return switch (activity.type) {
      'campaign' => 'Campaign',
      'incident' => 'Report',
      _ => 'Activity',
    };
  }

  Color get _tone {
    if (activity.type == 'incident') {
      return switch (activity.severity) {
        'critical' || 'high' => AppColors.danger,
        'medium' => AppColors.warn,
        _ => AppColors.primary,
      };
    }
    return switch (activity.category) {
      'cleanup' => const Color(0xFF047857),
      'conference' => const Color(0xFF7C3AED),
      _ => AppColors.primary,
    };
  }

  String? _when() {
    final raw = activity.startsAt ?? activity.createdAt;
    if (raw == null || raw.trim().isEmpty) return null;
    final parsed = DateTime.tryParse(raw);
    if (parsed == null) {
      return raw.split('.').first.replaceFirst('T', ' ');
    }
    final local = parsed.toLocal();
    final dd = local.day.toString().padLeft(2, '0');
    final mo = local.month.toString().padLeft(2, '0');
    final hh = local.hour.toString().padLeft(2, '0');
    final mm = local.minute.toString().padLeft(2, '0');
    return '$dd/$mo/${local.year} · $hh:$mm';
  }

  Future<void> _openLink() async {
    final raw = activity.linkUrl;
    if (raw == null || raw.trim().isEmpty) return;
    final uri = Uri.tryParse(raw.trim());
    if (uri == null) return;
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final when = _when();
    final hasLink =
        activity.linkUrl != null && activity.linkUrl!.trim().isNotEmpty;
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        onTap: hasLink ? _openLink : null,
        leading: CircleAvatar(
          backgroundColor: _tone.withValues(alpha: 0.12),
          child: Icon(
            activity.type == 'incident'
                ? Icons.report_outlined
                : Icons.campaign_outlined,
            color: _tone,
          ),
        ),
        title: Text(
          activity.title,
          style: const TextStyle(fontWeight: FontWeight.w800),
        ),
        subtitle: Text(
          [
            _typeLabel,
            if (activity.category != null) activity.category!.replaceAll('_', ' '),
            if (activity.location != null) activity.location!,
            if (activity.status != null) activity.status!,
            if (when != null) when,
          ].where((part) => part.trim().isNotEmpty).join(' · '),
        ),
        trailing: hasLink ? const Icon(Icons.open_in_new, size: 18) : null,
      ),
    );
  }
}
