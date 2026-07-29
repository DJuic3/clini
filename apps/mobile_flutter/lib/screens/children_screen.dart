import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';
import 'shell_screen.dart';

class ChildrenScreen extends StatefulWidget {
  const ChildrenScreen({super.key});

  @override
  State<ChildrenScreen> createState() => _ChildrenScreenState();
}

class _ChildrenScreenState extends State<ChildrenScreen>
    with WidgetsBindingObserver {
  late Future<List<ChildSummary>> _future;
  DateTime? _lastReloadAt;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _future = _loadWithRetry();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed || !mounted) return;
    final last = _lastReloadAt;
    if (last != null &&
        DateTime.now().difference(last) < const Duration(seconds: 12)) {
      return;
    }
    _reload();
  }

  Future<List<ChildSummary>> _loadWithRetry() async {
    final api = context.read<ApiClient>();
    Object? lastError;
    for (var attempt = 0; attempt < 3; attempt++) {
      try {
        final children = await api.listMyChildren();
        _lastReloadAt = DateTime.now();
        return children;
      } catch (err) {
        lastError = err;
        if (attempt < 2) {
          await Future<void>.delayed(const Duration(milliseconds: 700));
        }
      }
    }
    throw lastError ?? Exception('Could not load children');
  }

  Future<void> _reload() async {
    setState(() {
      _future = _loadWithRetry();
    });
    await _future;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: brandAppBar(context, 'My children'),
      body: FutureBuilder<List<ChildSummary>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.wifi_off_rounded, color: AppColors.danger, size: 36),
                    const SizedBox(height: 12),
                    Text(
                      snapshot.error.toString(),
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: AppColors.danger, height: 1.4),
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton(onPressed: _reload, child: const Text('Retry')),
                  ],
                ),
              ),
            );
          }

          final children = snapshot.data ?? const [];
          if (children.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(28),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 72,
                      height: 72,
                      decoration: BoxDecoration(
                        color: AppColors.primary.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(22),
                      ),
                      child: const Icon(
                        Icons.child_care_rounded,
                        color: AppColors.primary,
                        size: 36,
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'No child linked yet',
                      style: TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 15,
                        color: AppColors.ink,
                      ),
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Ask your caregiver or clinic to link your child’s health profile to this account.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: AppColors.muted, height: 1.45),
                    ),
                  ],
                ),
              ),
            );
          }

          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView.separated(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
              itemCount: children.length,
              separatorBuilder: (_, _) => const SizedBox(height: 10),
              itemBuilder: (context, index) {
                final child = children[index];
                final hasFlags = child.activeRiskFlags != null &&
                    child.activeRiskFlags!.trim().isNotEmpty;
                return Material(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(20),
                    onTap: () => context.push('/children/${child.id}'),
                    child: Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Row(
                        children: [
                          _ChildAvatar(name: child.fullName, size: 54),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  child.fullName,
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w800,
                                    fontSize: 16,
                                    color: AppColors.ink,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Wrap(
                                  spacing: 6,
                                  runSpacing: 6,
                                  children: [
                                    if (child.ageYears != null)
                                      _MetaChip(
                                        icon: Icons.cake_outlined,
                                        label: '${child.ageYears} yrs',
                                      ),
                                    if (child.sex != null)
                                      _MetaChip(
                                        icon: Icons.wc_outlined,
                                        label: _titleCase(child.sex!),
                                      ),
                                    if (hasFlags)
                                      const _MetaChip(
                                        icon: Icons.flag_outlined,
                                        label: 'Risk flags',
                                        tone: AppColors.warn,
                                      ),
                                  ],
                                ),
                                if (child.facilityName != null) ...[
                                  const SizedBox(height: 8),
                                  Text(
                                    child.facilityName!,
                                    style: const TextStyle(
                                      color: AppColors.muted,
                                      fontSize: 12.5,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                          const Icon(Icons.chevron_right_rounded, color: AppColors.muted),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          );
        },
      ),
    );
  }
}

class ChildDetailScreen extends StatefulWidget {
  const ChildDetailScreen({super.key, required this.childId});

  final int childId;

  @override
  State<ChildDetailScreen> createState() => _ChildDetailScreenState();
}

class _ChildDetailScreenState extends State<ChildDetailScreen> {
  late Future<ChildDetail> _future;

  @override
  void initState() {
    super.initState();
    _future = context.read<ApiClient>().getMyChild(widget.childId);
  }

  Future<void> _reload() async {
    setState(() {
      _future = context.read<ApiClient>().getMyChild(widget.childId);
    });
    await _future;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: FutureBuilder<ChildDetail>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError || snapshot.data == null) {
            return Scaffold(
              appBar: AppBar(title: const Text('Child profile')),
              body: Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        snapshot.error?.toString() ?? 'Unable to load child',
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: AppColors.danger),
                      ),
                      const SizedBox(height: 12),
                      OutlinedButton(onPressed: _reload, child: const Text('Retry')),
                    ],
                  ),
                ),
              ),
            );
          }

          final child = snapshot.data!;
          final dob = child.dateOfBirth?.split('T').first;
          final latestGrowth = child.growth.isNotEmpty ? child.growth.first : null;
          final weight = latestGrowth == null
              ? null
              : (latestGrowth['weight_kg'] ?? latestGrowth['weightKg'])?.toString();
          final height = latestGrowth == null
              ? null
              : (latestGrowth['height_cm'] ?? latestGrowth['heightCm'])?.toString();

          return RefreshIndicator(
            onRefresh: _reload,
            child: CustomScrollView(
              slivers: [
                SliverAppBar(
                  pinned: true,
                  expandedHeight: 210,
                  backgroundColor: AppColors.canvas,
                  leading: IconButton(
                    icon: const Icon(Icons.arrow_back_rounded),
                    color: Colors.white,
                    onPressed: () {
                      if (context.canPop()) {
                        context.pop();
                      } else {
                        context.go('/children');
                      }
                    },
                  ),
                  flexibleSpace: FlexibleSpaceBar(
                    background: Container(
                      decoration: const BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                          colors: [
                            Color(0xFF09403C),
                            Color(0xFF0F766E),
                            Color(0xFF147B72),
                          ],
                        ),
                      ),
                      child: SafeArea(
                        bottom: false,
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(20, 48, 20, 20),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  _ChildAvatar(
                                    name: child.fullName,
                                    size: 64,
                                    light: true,
                                  ),
                                  const SizedBox(width: 14),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          child.fullName,
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontWeight: FontWeight.w900,
                                            fontSize: 18,
                                            height: 1.15,
                                          ),
                                        ),
                                        const SizedBox(height: 8),
                                        Wrap(
                                          spacing: 6,
                                          runSpacing: 6,
                                          children: [
                                            if (child.ageYears != null)
                                              _HeroChip(label: '${child.ageYears} years'),
                                            if (child.sex != null)
                                              _HeroChip(label: _titleCase(child.sex!)),
                                            if (dob != null) _HeroChip(label: 'DOB $dob'),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                              const Spacer(),
                              if (child.facilityName != null)
                                Row(
                                  children: [
                                    Icon(
                                      Icons.local_hospital_outlined,
                                      size: 16,
                                      color: Colors.white.withValues(alpha: 0.85),
                                    ),
                                    const SizedBox(width: 6),
                                    Expanded(
                                      child: Text(
                                        child.facilityName!,
                                        style: TextStyle(
                                          color: Colors.white.withValues(alpha: 0.9),
                                          fontWeight: FontWeight.w600,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
                  sliver: SliverList(
                    delegate: SliverChildListDelegate([
                      Row(
                        children: [
                          Expanded(
                            child: _StatPill(
                              label: 'Vaccines',
                              value: '${child.immunizations.length}',
                              icon: Icons.vaccines_outlined,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: _StatPill(
                              label: 'Growth',
                              value: '${child.growth.length}',
                              icon: Icons.monitor_weight_outlined,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: _StatPill(
                              label: 'Visits',
                              value: '${child.appointments.length}',
                              icon: Icons.event_available_outlined,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: _StatPill(
                              label: 'Flags',
                              value: '${child.riskFlags.length}',
                              icon: Icons.flag_outlined,
                              tone: child.riskFlags.isEmpty
                                  ? AppColors.primary
                                  : AppColors.warn,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      OutlinedButton.icon(
                        onPressed: () => context.push('/care/sickness'),
                        icon: const Icon(Icons.monitor_heart_outlined),
                        label: const Text('Record child sickness'),
                      ),
                      if (child.currentAddress != null || child.notes != null) ...[
                        const SizedBox(height: 14),
                        _ProfileSection(
                          icon: Icons.home_outlined,
                          title: 'About',
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (child.currentAddress != null)
                                _InfoLine(
                                  label: 'Address',
                                  value: child.currentAddress!,
                                ),
                              if (child.notes != null)
                                _InfoLine(label: 'Notes', value: child.notes!),
                            ],
                          ),
                        ),
                      ],
                      const SizedBox(height: 12),
                      _ProfileSection(
                        icon: Icons.family_restroom_rounded,
                        title: 'Guardians',
                        emptyText: 'No guardians listed yet',
                        isEmpty: child.guardians.isEmpty,
                        child: Column(
                          children: child.guardians.map((g) {
                            final name = (g['fullName'] ?? 'Guardian').toString();
                            final relationship =
                                (g['relationship'] ?? 'guardian').toString();
                            final phone = g['phone']?.toString();
                            final primary = g['isPrimary'] == true;
                            return Container(
                              margin: const EdgeInsets.only(bottom: 8),
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: AppColors.canvas,
                                borderRadius: BorderRadius.circular(14),
                              ),
                              child: Row(
                                children: [
                                  CircleAvatar(
                                    backgroundColor:
                                        AppColors.primary.withValues(alpha: 0.12),
                                    child: Text(
                                      _initials(name),
                                      style: const TextStyle(
                                        color: AppColors.primary,
                                        fontWeight: FontWeight.w800,
                                        fontSize: 12,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Flexible(
                                              child: Text(
                                                name,
                                                style: const TextStyle(
                                                  fontWeight: FontWeight.w800,
                                                ),
                                              ),
                                            ),
                                            if (primary) ...[
                                              const SizedBox(width: 6),
                                              Container(
                                                padding: const EdgeInsets.symmetric(
                                                  horizontal: 8,
                                                  vertical: 2,
                                                ),
                                                decoration: BoxDecoration(
                                                  color: AppColors.primary
                                                      .withValues(alpha: 0.12),
                                                  borderRadius:
                                                      BorderRadius.circular(999),
                                                ),
                                                child: const Text(
                                                  'Primary',
                                                  style: TextStyle(
                                                    color: AppColors.primary,
                                                    fontSize: 10,
                                                    fontWeight: FontWeight.w800,
                                                  ),
                                                ),
                                              ),
                                            ],
                                          ],
                                        ),
                                        const SizedBox(height: 2),
                                        Text(
                                          [
                                            _titleCase(relationship),
                                            ?phone,
                                          ].join(' · '),
                                          style: const TextStyle(
                                            color: AppColors.muted,
                                            fontSize: 12.5,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            );
                          }).toList(),
                        ),
                      ),
                      const SizedBox(height: 12),
                      _ProfileSection(
                        icon: Icons.flag_outlined,
                        title: 'Risk flags',
                        emptyText: 'No active risk flags',
                        isEmpty: child.riskFlags.isEmpty,
                        child: Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: child.riskFlags.map((f) {
                            final label = (f['flag_label'] ??
                                    f['flagLabel'] ??
                                    f['title'] ??
                                    'Flag')
                                .toString();
                            return Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 8,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.warn.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(
                                  color: AppColors.warn.withValues(alpha: 0.35),
                                ),
                              ),
                              child: Text(
                                label,
                                style: const TextStyle(
                                  color: AppColors.warn,
                                  fontWeight: FontWeight.w700,
                                  fontSize: 12.5,
                                ),
                              ),
                            );
                          }).toList(),
                        ),
                      ),
                      const SizedBox(height: 12),
                      _ProfileSection(
                        icon: Icons.monitor_weight_outlined,
                        title: 'Latest growth',
                        emptyText: 'No growth records yet',
                        isEmpty: latestGrowth == null,
                        child: Row(
                          children: [
                            Expanded(
                              child: _MeasureCard(
                                label: 'Weight',
                                value: weight == null ? '—' : '$weight kg',
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: _MeasureCard(
                                label: 'Height',
                                value: height == null ? '—' : '$height cm',
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 12),
                      _ProfileSection(
                        icon: Icons.vaccines_outlined,
                        title: 'Immunizations',
                        emptyText: 'No immunizations recorded',
                        isEmpty: child.immunizations.isEmpty,
                        child: Column(
                          children: child.immunizations.take(6).map((row) {
                            final vaccine = (row['vaccine_name'] ??
                                    row['vaccineName'] ??
                                    row['vaccine_type'] ??
                                    'Vaccine')
                                .toString();
                            final date = (row['date_given'] ?? row['dateGiven'])
                                ?.toString()
                                .split('T')
                                .first;
                            return _TimelineRow(
                              title: vaccine,
                              subtitle: date != null ? 'Given $date' : 'Date not recorded',
                              icon: Icons.check_circle_outline,
                              tone: AppColors.ok,
                            );
                          }).toList(),
                        ),
                      ),
                      const SizedBox(height: 12),
                      _ProfileSection(
                        icon: Icons.event_available_outlined,
                        title: 'Appointments',
                        emptyText: 'No appointments listed',
                        isEmpty: child.appointments.isEmpty,
                        child: Column(
                          children: child.appointments.take(5).map((row) {
                            final reason = (row['reason'] ??
                                    row['appointment_type'] ??
                                    'Clinic visit')
                                .toString();
                            final when = (row['scheduled_at'] ?? row['scheduledAt'])
                                ?.toString()
                                .split('T')
                                .first;
                            return _TimelineRow(
                              title: reason,
                              subtitle: when ?? 'Schedule TBD',
                              icon: Icons.calendar_today_outlined,
                              tone: AppColors.primary,
                            );
                          }).toList(),
                        ),
                      ),
                    ]),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _ChildAvatar extends StatelessWidget {
  const _ChildAvatar({
    required this.name,
    required this.size,
    this.light = false,
  });

  final String name;
  final double size;
  final bool light;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(size * 0.28),
        color: light
            ? Colors.white.withValues(alpha: 0.18)
            : AppColors.primary.withValues(alpha: 0.12),
        border: light
            ? Border.all(color: Colors.white.withValues(alpha: 0.35))
            : null,
      ),
      child: Text(
        _initials(name),
        style: TextStyle(
          color: light ? Colors.white : AppColors.primary,
          fontWeight: FontWeight.w900,
          fontSize: size * 0.32,
        ),
      ),
    );
  }
}

class _MetaChip extends StatelessWidget {
  const _MetaChip({
    required this.icon,
    required this.label,
    this.tone = AppColors.primary,
  });

  final IconData icon;
  final String label;
  final Color tone;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: tone.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 12, color: tone),
          const SizedBox(width: 4),
          Text(
            label,
            style: TextStyle(
              color: tone,
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class _HeroChip extends StatelessWidget {
  const _HeroChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: Colors.white.withValues(alpha: 0.22)),
      ),
      child: Text(
        label,
        style: const TextStyle(
          color: Colors.white,
          fontWeight: FontWeight.w700,
          fontSize: 12,
        ),
      ),
    );
  }
}

class _StatPill extends StatelessWidget {
  const _StatPill({
    required this.label,
    required this.value,
    required this.icon,
    this.tone = AppColors.primary,
  });

  final String label;
  final String value;
  final IconData icon;
  final Color tone;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        children: [
          Icon(icon, size: 16, color: tone),
          const SizedBox(height: 4),
          Text(
            value,
            style: TextStyle(
              fontWeight: FontWeight.w900,
              fontSize: 16,
              color: tone,
            ),
          ),
          Text(
            label,
            style: const TextStyle(fontSize: 10.5, color: AppColors.muted),
          ),
        ],
      ),
    );
  }
}

class _ProfileSection extends StatelessWidget {
  const _ProfileSection({
    required this.icon,
    required this.title,
    required this.child,
    this.emptyText,
    this.isEmpty = false,
  });

  final IconData icon;
  final String title;
  final Widget child;
  final String? emptyText;
  final bool isEmpty;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(icon, size: 18, color: AppColors.primary),
              ),
              const SizedBox(width: 10),
              Text(
                title,
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 16,
                  color: AppColors.ink,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          if (isEmpty)
            Text(
              emptyText ?? 'Nothing here yet',
              style: const TextStyle(color: AppColors.muted, height: 1.4),
            )
          else
            child,
        ],
      ),
    );
  }
}

class _InfoLine extends StatelessWidget {
  const _InfoLine({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(
              color: AppColors.muted,
              fontWeight: FontWeight.w700,
              fontSize: 12,
            ),
          ),
          const SizedBox(height: 2),
          Text(value, style: const TextStyle(height: 1.35)),
        ],
      ),
    );
  }
}

class _MeasureCard extends StatelessWidget {
  const _MeasureCard({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.canvas,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(
              color: AppColors.muted,
              fontWeight: FontWeight.w700,
              fontSize: 12,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            value,
            style: const TextStyle(
              fontWeight: FontWeight.w900,
              fontSize: 15,
              color: AppColors.ink,
            ),
          ),
        ],
      ),
    );
  }
}

class _TimelineRow extends StatelessWidget {
  const _TimelineRow({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.tone,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final Color tone;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(
              color: tone.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 18, color: tone),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(fontWeight: FontWeight.w800),
                ),
                Text(
                  subtitle,
                  style: const TextStyle(color: AppColors.muted, fontSize: 12.5),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

String _initials(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty);
  if (parts.isEmpty) return '?';
  final list = parts.toList();
  if (list.length == 1) return list.first.substring(0, 1).toUpperCase();
  return (list.first.substring(0, 1) + list[1].substring(0, 1)).toUpperCase();
}

String _titleCase(String value) {
  if (value.isEmpty) return value;
  return value[0].toUpperCase() + value.substring(1);
}
