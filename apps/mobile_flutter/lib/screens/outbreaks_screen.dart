import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';
import 'shell_screen.dart';

class OutbreaksScreen extends StatefulWidget {
  const OutbreaksScreen({super.key});

  @override
  State<OutbreaksScreen> createState() => _OutbreaksScreenState();
}

class _OutbreaksScreenState extends State<OutbreaksScreen> {
  late Future<OutbreakSummary> _future;
  String _filter = 'all';

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<OutbreakSummary> _load() {
    return context.read<ApiClient>().getOutbreakSummary();
  }

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    await next;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(context, 'Outbreak early warning'),
      body: RefreshIndicator(
        color: AppColors.primary,
        onRefresh: _reload,
        child: FutureBuilder<OutbreakSummary>(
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
                  const SizedBox(height: 40),
                  const Icon(Icons.warning_amber_rounded,
                      size: 42, color: AppColors.danger),
                  const SizedBox(height: 12),
                  Text(
                    snapshot.error.toString(),
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: AppColors.danger),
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

            final summary = snapshot.data!;
            final items = () {
              if (_filter == 'all') return summary.signals;
              if (_filter == 'warnings') return summary.alerts;
              return summary.signals
                  .where((s) => s.level == _filter)
                  .toList();
            }();

            return ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
              children: [
                _HeroCard(summary: summary),
                const SizedBox(height: 14),
                _StatsRow(summary: summary),
                const SizedBox(height: 14),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final option in const [
                        ('all', 'All'),
                        ('warnings', 'Warnings'),
                        ('critical', 'Urgent'),
                        ('alert', 'Rising'),
                        ('watch', 'Watch'),
                      ]) ...[
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: ChoiceChip(
                            label: Text(option.$2),
                            selected: _filter == option.$1,
                            onSelected: (_) =>
                                setState(() => _filter = option.$1),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                if (items.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 40),
                    child: Center(
                      child: Text(
                        'No outbreak signals for this filter.',
                        style: TextStyle(color: AppColors.muted),
                      ),
                    ),
                  )
                else
                  ...items.map(
                    (signal) => Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: _SignalCard(signal: signal),
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _HeroCard extends StatelessWidget {
  const _HeroCard({required this.summary});

  final OutbreakSummary summary;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 14),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF0F766E), Color(0xFF134E4A)],
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Child illness early warning',
            style: TextStyle(
              color: Colors.white,
              fontWeight: FontWeight.w800,
              fontSize: 16,
            ),
          ),
          if ((summary.scopeLabel ?? '').trim().isNotEmpty) ...[
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                summary.scopeLabel!,
                style: const TextStyle(
                  color: Colors.white,
                  fontWeight: FontWeight.w700,
                  fontSize: 12,
                ),
              ),
            ),
          ],
          const SizedBox(height: 6),
          Text(
            summary.modelExplanation.isNotEmpty
                ? summary.modelExplanation
                : 'Tracks rising child illness patterns for your area.',
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.9),
              height: 1.35,
              fontSize: 13,
            ),
          ),
          if (summary.modelVersion.isNotEmpty) ...[
            const SizedBox(height: 10),
            Text(
              '${summary.modelName} · ${summary.modelVersion}',
              style: TextStyle(
                color: Colors.white.withValues(alpha: 0.7),
                fontSize: 11.5,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _StatsRow extends StatelessWidget {
  const _StatsRow({required this.summary});

  final OutbreakSummary summary;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: _StatTile(
            label: 'Urgent',
            value: '${summary.critical}',
            color: AppColors.danger,
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _StatTile(
            label: 'Rising',
            value: '${summary.alert}',
            color: AppColors.warn,
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _StatTile(
            label: 'Watch',
            value: '${summary.watch}',
            color: const Color(0xFF0369A1),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _StatTile(
            label: 'Cases',
            value: '${summary.assessmentsInWindow}',
            color: AppColors.primary,
          ),
        ),
      ],
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({
    required this.label,
    required this.value,
    required this.color,
  });

  final String label;
  final String value;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        children: [
          Text(
            value,
            style: TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 18,
              color: color,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            style: const TextStyle(
              color: AppColors.muted,
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

class _SignalCard extends StatelessWidget {
  const _SignalCard({required this.signal});

  final OutbreakSignal signal;

  Color get _levelColor {
    switch (signal.level) {
      case 'critical':
        return AppColors.danger;
      case 'alert':
        return AppColors.warn;
      case 'watch':
        return const Color(0xFF0369A1);
      default:
        return AppColors.muted;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () => _showDetails(context),
        child: Ink(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.border),
          ),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        signal.diseaseName,
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 15,
                          color: AppColors.ink,
                        ),
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: _levelColor.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        signal.levelLabel,
                        style: TextStyle(
                          color: _levelColor,
                          fontWeight: FontWeight.w800,
                          fontSize: 11.5,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  signal.locationLabel,
                  style: const TextStyle(
                    color: AppColors.muted,
                    fontSize: 12.5,
                  ),
                ),
                if (signal.plainReason.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Text(
                    signal.plainReason,
                    style: const TextStyle(
                      color: AppColors.ink,
                      height: 1.35,
                      fontSize: 13.5,
                    ),
                  ),
                ],
                const SizedBox(height: 8),
                Text(
                  '${signal.recentCases7d} cases · ${signal.recentChildren7d} children (7d)',
                  style: const TextStyle(
                    color: AppColors.muted,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _showDetails(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) {
        return Padding(
          padding: EdgeInsets.fromLTRB(
            20,
            0,
            20,
            20 + MediaQuery.of(context).padding.bottom,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                signal.diseaseName,
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 18,
                  color: AppColors.ink,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                '${signal.levelLabel} · ${signal.locationLabel}',
                style: const TextStyle(color: AppColors.muted),
              ),
              const SizedBox(height: 14),
              if (signal.plainReason.isNotEmpty) ...[
                const Text(
                  'Why this was flagged',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 4),
                Text(signal.plainReason, style: const TextStyle(height: 1.4)),
                const SizedBox(height: 12),
              ],
              if (signal.advice.isNotEmpty) ...[
                const Text(
                  'Advice',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 4),
                Text(signal.advice, style: const TextStyle(height: 1.4)),
                const SizedBox(height: 12),
              ],
              Text(
                'Last 3 days: ${signal.recentCases3d} cases\n'
                'Last 7 days: ${signal.recentCases7d} cases · ${signal.recentChildren7d} children\n'
                'Weekly baseline: ${signal.baselineWeekly}'
                '${signal.ratio != null ? '\nRatio vs baseline: ${signal.ratio!.toStringAsFixed(1)}×' : ''}',
                style: const TextStyle(
                  color: AppColors.muted,
                  height: 1.45,
                  fontSize: 13,
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
