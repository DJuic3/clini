import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../services/auth_controller.dart';
import '../services/unread_inbox_controller.dart';
import '../theme/app_theme.dart';
import 'campaigns_screen.dart';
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
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<UnreadInboxController>().refresh();
    });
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
    final bannersFuture = api
        .listActiveBanners(placement: 'home')
        .then((v) => v, onError: (_) => <AdBanner>[]);
    final campaignsFuture = api
        .listActiveCampaigns()
        .then((v) => v, onError: (_) => <Campaign>[]);

    final results = await Future.wait([
      childrenFuture,
      encountersFuture,
      partnersFuture,
      unreadFuture,
      bannersFuture,
      campaignsFuture,
    ]);

    return _DashboardData(
      children: results[0] as List<ChildSummary>,
      encounters: results[1] as List<EncounterSummary>,
      partners: results[2] as List<CarePartner>,
      unread: results[3] as int,
      banners: results[4] as List<AdBanner>,
      campaigns: results[5] as List<Campaign>,
    );
  }

  Future<void> _reload() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    await Future.wait([
      next,
      context.read<UnreadInboxController>().refresh(),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    final inbox = context.watch<UnreadInboxController>();
    if (user == null) return const SizedBox.shrink();

    return Scaffold(
      appBar: brandAppBar(
        'CliniVoice AI',
        actions: const [
          NotificationBellButton(),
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
                if (user.facilityName != null || user.wardLabel.isNotEmpty) ...[
                  const SizedBox(height: 16),
                  _ClinicInfoCard(user: user),
                ],
                const SizedBox(height: 18),
                if (snapshot.connectionState != ConnectionState.done)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 24),
                    child: Center(child: CircularProgressIndicator()),
                  )
                else ...[
                  if ((data?.banners ?? const []).isNotEmpty) ...[
                    _AdBannerCarousel(banners: data!.banners),
                    const SizedBox(height: 18),
                  ],
                  _StatRow(
                    unread: inbox.unread,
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
                  if ((data?.campaigns ?? const []).isNotEmpty) ...[
                    const SizedBox(height: 22),
                    _CampaignSection(campaigns: data!.campaigns),
                  ],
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
    required this.banners,
    required this.campaigns,
  });

  final List<ChildSummary> children;
  final List<EncounterSummary> encounters;
  final List<CarePartner> partners;
  final int unread;
  final List<AdBanner> banners;
  final List<Campaign> campaigns;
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

class _ClinicInfoCard extends StatelessWidget {
  const _ClinicInfoCard({required this.user});

  final AuthUser user;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Your clinic',
            style: TextStyle(
              fontWeight: FontWeight.w800,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 10),
          if (user.facilityName != null && user.facilityName!.trim().isNotEmpty)
            _ClinicInfoRow(
              icon: Icons.local_hospital_outlined,
              label: 'Facility',
              value: user.facilityName!,
            ),
          if (user.wardLabel.isNotEmpty) ...[
            if (user.facilityName != null) const SizedBox(height: 8),
            _ClinicInfoRow(
              icon: Icons.map_outlined,
              label: user.wardNames.length > 1 ? 'Wards' : 'Ward',
              value: user.wardLabel,
            ),
          ],
        ],
      ),
    );
  }
}

class _ClinicInfoRow extends StatelessWidget {
  const _ClinicInfoRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 18, color: AppColors.primary),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: const TextStyle(
                  color: AppColors.muted,
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                value,
                style: const TextStyle(
                  color: AppColors.ink,
                  fontWeight: FontWeight.w700,
                  height: 1.3,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _AdBannerCarousel extends StatefulWidget {
  const _AdBannerCarousel({required this.banners});

  final List<AdBanner> banners;

  @override
  State<_AdBannerCarousel> createState() => _AdBannerCarouselState();
}

class _AdBannerCarouselState extends State<_AdBannerCarousel> {
  final _controller = PageController();
  Timer? _autoPlay;
  int _page = 0;

  List<AdBanner> get _imageBanners => widget.banners
      .where((b) => b.imageUrl != null && b.imageUrl!.trim().isNotEmpty)
      .toList();

  bool get _canSlide => _imageBanners.length > 1;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _startAutoPlay());
  }

  @override
  void didUpdateWidget(covariant _AdBannerCarousel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.banners != widget.banners) {
      _page = 0;
      if (_controller.hasClients) {
        _controller.jumpToPage(0);
      }
      _startAutoPlay();
    }
  }

  @override
  void dispose() {
    _autoPlay?.cancel();
    _controller.dispose();
    super.dispose();
  }

  void _startAutoPlay() {
    _autoPlay?.cancel();
    if (!_canSlide || !mounted) return;
    _autoPlay = Timer.periodic(const Duration(seconds: 3), (_) => _goNext());
  }

  void _goNext() {
    final banners = _imageBanners;
    if (!mounted || !_controller.hasClients || banners.length < 2) return;
    final next = (_page + 1) % banners.length;
    _controller.animateToPage(
      next,
      duration: const Duration(milliseconds: 450),
      curve: Curves.easeInOut,
    );
  }

  Future<void> _openLink(String? raw) async {
    if (raw == null || raw.trim().isEmpty) return;
    final uri = Uri.tryParse(raw.trim());
    if (uri == null) return;
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final banners = _imageBanners;
    if (banners.isEmpty) return const SizedBox.shrink();

    final canSlide = banners.length > 1;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const Expanded(
              child: Text(
                'For you',
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 16,
                  color: AppColors.ink,
                ),
              ),
            ),
            if (canSlide)
              Text(
                '${_page + 1}/${banners.length}',
                style: const TextStyle(
                  color: AppColors.muted,
                  fontWeight: FontWeight.w600,
                  fontSize: 12,
                ),
              ),
          ],
        ),
        const SizedBox(height: 10),
        AspectRatio(
          aspectRatio: 16 / 7.2,
          child: PageView.builder(
            controller: _controller,
            itemCount: banners.length,
            physics: canSlide
                ? const PageScrollPhysics()
                : const NeverScrollableScrollPhysics(),
            onPageChanged: (index) {
              setState(() => _page = index);
              _startAutoPlay();
            },
            itemBuilder: (context, index) {
              final banner = banners[index];
              final hasLink =
                  banner.linkUrl != null && banner.linkUrl!.trim().isNotEmpty;
              return Padding(
                padding: const EdgeInsets.symmetric(horizontal: 1),
                child: Material(
                  color: const Color(0xFFE2E8F0),
                  borderRadius: BorderRadius.circular(18),
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: hasLink ? () => _openLink(banner.linkUrl) : null,
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        Image.network(
                          banner.imageUrl!,
                          fit: BoxFit.cover,
                          alignment: Alignment.center,
                          loadingBuilder: (context, child, progress) {
                            if (progress == null) return child;
                            return Container(
                              color: const Color(0xFFE2E8F0),
                              alignment: Alignment.center,
                              child: const SizedBox(
                                width: 22,
                                height: 22,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              ),
                            );
                          },
                          errorBuilder: (_, _, _) => Container(
                            color: AppColors.primaryDark,
                            alignment: Alignment.center,
                            padding: const EdgeInsets.all(16),
                            child: Text(
                              banner.title,
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                        ),
                        if (hasLink || banner.title.trim().isNotEmpty)
                          Positioned(
                            left: 0,
                            right: 0,
                            bottom: 0,
                            child: Container(
                              padding: const EdgeInsets.fromLTRB(14, 28, 14, 12),
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  begin: Alignment.topCenter,
                                  end: Alignment.bottomCenter,
                                  colors: [
                                    Colors.transparent,
                                    Colors.black.withValues(alpha: 0.55),
                                  ],
                                ),
                              ),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      banner.title,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontWeight: FontWeight.w700,
                                        fontSize: 13,
                                      ),
                                    ),
                                  ),
                                  if (hasLink) ...[
                                    const SizedBox(width: 8),
                                    Text(
                                      banner.ctaLabel?.trim().isNotEmpty == true
                                          ? banner.ctaLabel!
                                          : 'Open',
                                      style: const TextStyle(
                                        color: Color(0xFF99F6E4),
                                        fontWeight: FontWeight.w800,
                                        fontSize: 12,
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        ),
        if (canSlide) ...[
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: List.generate(banners.length, (index) {
              final active = index == _page;
              return AnimatedContainer(
                duration: const Duration(milliseconds: 220),
                margin: const EdgeInsets.symmetric(horizontal: 3),
                width: active ? 18 : 7,
                height: 7,
                decoration: BoxDecoration(
                  color: active
                      ? AppColors.primary
                      : AppColors.primary.withValues(alpha: 0.25),
                  borderRadius: BorderRadius.circular(99),
                ),
              );
            }),
          ),
        ],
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
    final actions = <_IconAction>[
      if (user.canCreateEncounter || user.isMother)
        _IconAction(
          icon: Icons.monitor_heart_rounded,
          label: 'Sickness',
          color: AppColors.primary,
          onTap: () => context.push('/care/sickness'),
        ),
      if (user.canMessage || user.isMother || user.isCaregiver)
        _IconAction(
          icon: Icons.forum_rounded,
          label: 'Chat',
          color: const Color(0xFF0E7490),
          onTap: () => context.go('/chat'),
        ),
      _IconAction(
        icon: Icons.notifications_active_rounded,
        label: 'Alerts',
        color: AppColors.warn,
        onTap: () => context.push('/notifications'),
      ),
      if (user.isMother)
        _IconAction(
          icon: Icons.map_outlined,
          label: 'Ward',
          color: const Color(0xFF047857),
          onTap: () => context.push('/ward'),
        )
      else if (user.canReadPatients || user.isCaregiver)
        _IconAction(
          icon: Icons.groups_rounded,
          label: 'Patients',
          color: AppColors.primaryDark,
          onTap: () => context.push('/patients'),
        )
      else if (user.canReportIncident)
        _IconAction(
          icon: Icons.support_agent_rounded,
          label: 'Help',
          color: AppColors.primaryDark,
          onTap: () => context.push('/care/assistance'),
        ),
    ].take(4).toList();

    if (actions.isEmpty) return const SizedBox.shrink();

    return Row(
      children: [
        for (var i = 0; i < actions.length; i++) ...[
          if (i > 0) const SizedBox(width: 8),
          Expanded(child: _QuickIconButton(action: actions[i])),
        ],
      ],
    );
  }
}

class _IconAction {
  const _IconAction({
    required this.icon,
    required this.label,
    required this.color,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;
}

class _QuickIconButton extends StatelessWidget {
  const _QuickIconButton({required this.action});

  final _IconAction action;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: action.onTap,
      borderRadius: BorderRadius.circular(16),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                color: action.color.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: action.color.withValues(alpha: 0.18),
                ),
              ),
              child: Icon(action.icon, color: action.color, size: 22),
            ),
            const SizedBox(height: 6),
            Text(
              action.label,
              textAlign: TextAlign.center,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                color: AppColors.ink,
              ),
            ),
          ],
        ),
      ),
    );
  }
}



class _CampaignSection extends StatelessWidget {
  const _CampaignSection({required this.campaigns});

  final List<Campaign> campaigns;

  @override
  Widget build(BuildContext context) {
    final preview = campaigns.take(2).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const Expanded(
              child: Text(
                'Campaigns',
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 16,
                  color: AppColors.ink,
                ),
              ),
            ),
            TextButton(
              onPressed: () => context.push('/campaigns'),
              child: const Text('View all'),
            ),
          ],
        ),
        const Text(
          'Clean-ups, conferences, and community events near you.',
          style: TextStyle(color: AppColors.muted, height: 1.35),
        ),
        const SizedBox(height: 12),
        ...preview.map((campaign) => CampaignCard(campaign: campaign)),
      ],
    );
  }
}
