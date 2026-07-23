import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../services/auth_controller.dart';
import '../theme/app_theme.dart';
import 'notifications_screen.dart';
import 'shell_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  late Future<_DashboardData> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<_DashboardData> _load() async {
    final api = context.read<ApiClient>();
    final user = context.read<AuthController>().user!;

    final childrenFuture = user.canViewChildren
        ? api.listMyChildren().then((v) => v, onError: (_) => <ChildSummary>[])
        : Future.value(<ChildSummary>[]);
    final encountersFuture = api
        .listEncounters()
        .then((v) => v, onError: (_) => <EncounterSummary>[]);
    final partnersFuture = user.canMessage
        ? api.listCarePartners().then((v) => v, onError: (_) => <CarePartner>[])
        : Future.value(<CarePartner>[]);
    final unreadFuture =
        api.unreadNotifications().then((v) => v, onError: (_) => 0);

    final results = await Future.wait([
      childrenFuture,
      encountersFuture,
      partnersFuture,
      unreadFuture,
    ]);

    return _DashboardData(
      children: results[0] as List<ChildSummary>,
      encounters: results[1] as List<EncounterSummary>,
      partners: results[2] as List<CarePartner>,
      unread: results[3] as int,
    );
  }

  Future<void> _reload() async {
    setState(() => _future = _load());
    await _future;
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    if (user == null) return const SizedBox.shrink();

    return Scaffold(
      appBar: brandAppBar(
        'CliniVoice AI',
        actions: [
          FutureBuilder<_DashboardData>(
            future: _future,
            builder: (context, snapshot) {
              return NotificationBellButton(
                unread: snapshot.data?.unread ?? 0,
              );
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _reload,
        child: FutureBuilder<_DashboardData>(
          future: _future,
          builder: (context, snapshot) {
            final data = snapshot.data;
            return ListView(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
              children: [
                Text(
                  'Hello, ${user.fullName.split(' ').first}',
                  style: const TextStyle(
                    fontSize: 26,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  user.roleLabel,
                  style: const TextStyle(
                    color: AppColors.primary,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  user.isMother
                      ? 'Your care hub for symptoms, your child, and caregiver support.'
                      : 'Support linked mothers, triage, and ward patients.',
                  style: const TextStyle(color: AppColors.muted, height: 1.4),
                ),
                if (user.isMother) ...[
                  const SizedBox(height: 16),
                  const SosButton(),
                ],
                const SizedBox(height: 18),
                if (snapshot.connectionState != ConnectionState.done)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 24),
                    child: Center(child: CircularProgressIndicator()),
                  )
                else ...[
                  _StatRow(
                    unread: data?.unread ?? 0,
                    childrenCount: data?.children.length ?? 0,
                    partnersCount: data?.partners.length ?? 0,
                    encountersCount: data?.encounters.length ?? 0,
                  ),
                  const SizedBox(height: 18),
                  const Text(
                    'Quick actions',
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 16,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 10),
                  _QuickActions(user: user),
                  if (user.isMother) ...[
                    const SizedBox(height: 22),
                    _SectionHeader(
                      title: 'My children',
                      actionLabel: 'See all',
                      onAction: () => context.go('/children'),
                    ),
                    const SizedBox(height: 8),
                    if ((data?.children ?? const []).isEmpty)
                      const _EmptyHint(
                        text:
                            'No child profile linked yet. Ask your clinic or caregiver to link your child.',
                      )
                    else
                      ...data!.children.take(2).map(
                            (child) => _ChildCard(
                              child: child,
                              onTap: () =>
                                  context.push('/children/${child.id}'),
                            ),
                          ),
                  ],
                  const SizedBox(height: 22),
                  const _SectionHeader(title: 'Recent assessments'),
                  const SizedBox(height: 8),
                  if ((data?.encounters ?? const []).isEmpty)
                    const _EmptyHint(
                      text: 'No triage assessments yet. Use Record sickness when you feel unwell.',
                    )
                  else
                    ...data!.encounters.take(4).map(_EncounterTile.new),
                ],
              ],
            );
          },
        ),
      ),
    );
  }
}

class _DashboardData {
  _DashboardData({
    required this.children,
    required this.encounters,
    required this.partners,
    required this.unread,
  });

  final List<ChildSummary> children;
  final List<EncounterSummary> encounters;
  final List<CarePartner> partners;
  final int unread;
}

class _StatRow extends StatelessWidget {
  const _StatRow({
    required this.unread,
    required this.childrenCount,
    required this.partnersCount,
    required this.encountersCount,
  });

  final int unread;
  final int childrenCount;
  final int partnersCount;
  final int encountersCount;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: _StatCard(label: 'Alerts', value: '$unread'),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _StatCard(label: 'Children', value: '$childrenCount'),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _StatCard(label: 'Care team', value: '$partnersCount'),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _StatCard(label: 'Checks', value: '$encountersCount'),
        ),
      ],
    );
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({required this.label, required this.value});

  final String label;
  final String value;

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
            style: const TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 18,
              color: AppColors.primary,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            style: const TextStyle(fontSize: 11, color: AppColors.muted),
          ),
        ],
      ),
    );
  }
}

class _QuickActions extends StatelessWidget {
  const _QuickActions({required this.user});

  final AuthUser user;

  @override
  Widget build(BuildContext context) {
    final showSickness = user.canCreateEncounter || user.isMother;
    final showHelp = user.canReportIncident || user.isMother;
    final showChat = user.canMessage || user.isMother || user.isCaregiver;
    final showSafety = user.canReportIncident || user.isMother;
    final showPatients = user.canReadPatients || user.isCaregiver;

    final secondary = <_ActionSpec>[
      if (user.isMother)
        _ActionSpec(
          icon: Icons.sos_rounded,
          title: 'SOS',
          subtitle: 'Emergency alert',
          color: AppColors.danger,
          onTap: () => showSosConfirmDialog(context),
        ),
      if (showHelp)
        _ActionSpec(
          icon: Icons.support_agent_rounded,
          title: 'Request help',
          subtitle: 'Alert your caregiver',
          color: AppColors.primary,
          onTap: () => context.push('/care/assistance'),
        ),
      if (showChat)
        _ActionSpec(
          icon: Icons.forum_rounded,
          title: 'Care chat',
          subtitle: 'Message your care team',
          color: const Color(0xFF0E7490),
          onTap: () => context.go('/chat'),
        ),
      _ActionSpec(
        icon: Icons.notifications_active_rounded,
        title: 'Alerts',
        subtitle: 'View notifications',
        color: AppColors.warn,
        onTap: () => context.push('/notifications'),
      ),
      if (showSafety)
        _ActionSpec(
          icon: Icons.shield_rounded,
          title: 'Safety report',
          subtitle: 'Confidential support',
          color: AppColors.danger,
          onTap: () => context.push('/care/abuse'),
        ),
      if (user.isMother)
        _ActionSpec(
          icon: Icons.child_care_rounded,
          title: 'My child',
          subtitle: 'View child records',
          color: const Color(0xFF047857),
          onTap: () => context.go('/children'),
        ),
      if (showSickness)
        _ActionSpec(
          icon: Icons.medical_services_rounded,
          title: 'Full triage',
          subtitle: 'Symptom checklist',
          color: AppColors.warn,
          onTap: () => context.push('/triage'),
        ),
      if (showPatients)
        _ActionSpec(
          icon: Icons.groups_rounded,
          title: 'Ward patients',
          subtitle: 'Mothers in your wards',
          color: AppColors.primaryDark,
          onTap: () => context.push('/patients'),
        ),
    ];

    return Column(
      children: [
        if (showSickness) ...[
          _FeaturedAction(
            icon: Icons.monitor_heart_rounded,
            title: 'Record sickness',
            subtitle: 'Log symptoms and get a quick risk check',
            onTap: () => context.push('/care/sickness'),
          ),
          const SizedBox(height: 10),
        ],
        if (secondary.isNotEmpty)
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: secondary.length,
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 1.35,
            ),
            itemBuilder: (context, index) {
              final action = secondary[index];
              return _ActionTile(action: action);
            },
          ),
      ],
    );
  }
}

class _ActionSpec {
  const _ActionSpec({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.color,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final Color color;
  final VoidCallback onTap;
}

class _FeaturedAction extends StatelessWidget {
  const _FeaturedAction({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: onTap,
        child: Ink(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFF0F766E), Color(0xFF0B5F59)],
            ),
            boxShadow: [
              BoxShadow(
                color: AppColors.primary.withValues(alpha: 0.28),
                blurRadius: 18,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 18, 16, 18),
            child: Row(
              children: [
                Container(
                  width: 52,
                  height: 52,
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.16),
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Icon(icon, color: Colors.white, size: 28),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w800,
                          fontSize: 17,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        subtitle,
                        style: TextStyle(
                          color: Colors.white.withValues(alpha: 0.88),
                          height: 1.3,
                          fontSize: 13,
                        ),
                      ),
                    ],
                  ),
                ),
                Icon(
                  Icons.arrow_forward_rounded,
                  color: Colors.white.withValues(alpha: 0.9),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ActionTile extends StatelessWidget {
  const _ActionTile({required this.action});

  final _ActionSpec action;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: action.onTap,
        child: Container(
          padding: const EdgeInsets.fromLTRB(14, 14, 12, 12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  color: action.color.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(action.icon, color: action.color, size: 20),
              ),
              const Spacer(),
              Text(
                action.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  color: AppColors.ink,
                  fontSize: 14,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                action.subtitle,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  color: AppColors.muted,
                  fontSize: 11.5,
                  height: 1.25,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SectionHeader extends StatelessWidget {
  const _SectionHeader({
    required this.title,
    this.actionLabel,
    this.onAction,
  });

  final String title;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: const TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 16,
              color: AppColors.ink,
            ),
          ),
        ),
        if (actionLabel != null && onAction != null)
          TextButton(onPressed: onAction, child: Text(actionLabel!)),
      ],
    );
  }
}

class _EmptyHint extends StatelessWidget {
  const _EmptyHint({required this.text});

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

class _ChildCard extends StatelessWidget {
  const _ChildCard({required this.child, required this.onTap});

  final ChildSummary child;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        onTap: onTap,
        leading: CircleAvatar(
          backgroundColor: AppColors.primary.withValues(alpha: 0.12),
          child: const Icon(Icons.child_care, color: AppColors.primary),
        ),
        title: Text(child.fullName, style: const TextStyle(fontWeight: FontWeight.w800)),
        subtitle: Text(
          [
            if (child.ageYears != null) '${child.ageYears} yrs',
            if (child.sex != null) child.sex!,
            if (child.facilityName != null) child.facilityName!,
          ].join(' · '),
        ),
        trailing: const Icon(Icons.chevron_right),
      ),
    );
  }
}

class _EncounterTile extends StatelessWidget {
  const _EncounterTile(this.encounter);

  final EncounterSummary encounter;

  @override
  Widget build(BuildContext context) {
    final risk = encounter.riskLevel ?? '—';
    final color = switch (risk) {
      'high' => AppColors.danger,
      'medium' => AppColors.warn,
      'low' => AppColors.ok,
      _ => AppColors.muted,
    };

    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        title: Text(
          '${encounter.encounterType} triage',
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
        subtitle: Text(
          [
            encounter.patientName,
            if (encounter.startedAt != null)
              encounter.startedAt!.split('.').first.replaceFirst('T', ' '),
          ].join(' · '),
        ),
        trailing: Text(
          risk.toUpperCase(),
          style: TextStyle(fontWeight: FontWeight.w800, color: color),
        ),
      ),
    );
  }
}
