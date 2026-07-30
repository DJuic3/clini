import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/auth_controller.dart';
import '../../theme/app_theme.dart';
import '../shell_screen.dart';

const _accent = Color(0xFF0369A1);

/// List of upcoming / overdue clinic visits and immunizations for linked children.
class VisitsVaccinesScreen extends StatefulWidget {
  const VisitsVaccinesScreen({super.key});

  @override
  State<VisitsVaccinesScreen> createState() => _VisitsVaccinesScreenState();
}

class _VisitsVaccinesScreenState extends State<VisitsVaccinesScreen> {
  bool _loading = true;
  String? _error;
  List<ChildScheduleItem> _items = const [];
  String _filter = 'attention'; // attention | upcoming | all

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
      final items = await context.read<ApiClient>().listMyChildSchedule();
      if (!mounted) return;
      setState(() {
        _items = items;
        _loading = false;
        if (_filter == 'attention' && items.every((item) => !item.overdue)) {
          _filter = items.isEmpty ? 'all' : 'upcoming';
        }
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = err.toString();
      });
    }
  }

  List<ChildScheduleItem> get _overdue =>
      _items.where((item) => item.overdue).toList();

  List<ChildScheduleItem> get _upcoming =>
      _items.where((item) => !item.overdue).toList();

  List<ChildScheduleItem> get _visible {
    switch (_filter) {
      case 'attention':
        return _overdue;
      case 'upcoming':
        return _upcoming;
      default:
        return _items;
    }
  }

  @override
  Widget build(BuildContext context) {
    final visible = _visible;
    final user = context.watch<AuthController>().user;
    final isCaregiver =
        user?.isCaregiver == true && user?.isMother != true;

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(context, 'Visits & vaccines'),
      floatingActionButton: isCaregiver
          ? FloatingActionButton.extended(
              onPressed: () async {
                final created =
                    await context.push<bool>('/care/visits-vaccines/new');
                if (created == true && mounted) {
                  await _load();
                }
              },
              backgroundColor: _accent,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: const Text(
                'Schedule',
                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
              ),
            )
          : null,
      body: RefreshIndicator(
        color: _accent,
        onRefresh: _load,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: EdgeInsets.fromLTRB(20, 12, 20, isCaregiver ? 88 : 32),
          children: [
            _IntroBanner(isCaregiver: isCaregiver),
            const SizedBox(height: 14),
            const _ReminderNote(),
            const SizedBox(height: 18),
            if (_loading)
              const Padding(
                padding: EdgeInsets.only(top: 64),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_error != null)
              _MessageCard(
                title: 'Could not load schedule',
                body: _error!,
                actionLabel: 'Try again',
                onAction: _load,
              )
            else if (_items.isEmpty)
              _MessageCard(
                title: 'Nothing scheduled yet',
                body: isCaregiver
                    ? 'Schedule vaccines or clinic visits for children in your wards using the button below.'
                    : 'When the clinic books immunizations or visits for your children, they will show here and you will get reminders.',
              )
            else ...[
              Row(
                children: [
                  _FilterPill(
                    label: 'Overdue',
                    count: _overdue.length,
                    selected: _filter == 'attention',
                    tone: AppColors.danger,
                    onTap: () => setState(() => _filter = 'attention'),
                  ),
                  const SizedBox(width: 8),
                  _FilterPill(
                    label: 'Coming up',
                    count: _upcoming.length,
                    selected: _filter == 'upcoming',
                    tone: _accent,
                    onTap: () => setState(() => _filter = 'upcoming'),
                  ),
                  const SizedBox(width: 8),
                  _FilterPill(
                    label: 'All',
                    count: _items.length,
                    selected: _filter == 'all',
                    tone: AppColors.ink,
                    onTap: () => setState(() => _filter = 'all'),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              if (_filter == 'attention')
                const _SectionHint(
                  text: 'Overdue visits and vaccines. Take your child to the clinic soon.',
                  tone: AppColors.danger,
                )
              else if (_filter == 'upcoming')
                const _SectionHint(
                  text: 'Scheduled soon. You will get reminders before these dates.',
                  tone: _accent,
                )
              else
                const _SectionHint(
                  text: 'All scheduled and overdue items for your children.',
                  tone: AppColors.muted,
                ),
              const SizedBox(height: 12),
              if (visible.isEmpty)
                _MessageCard(
                  title: _filter == 'attention'
                      ? 'Nothing needs attention'
                      : _filter == 'upcoming'
                          ? 'Nothing coming up'
                          : 'No schedule items',
                  body: _filter == 'attention'
                      ? 'Great — no overdue visits or vaccines right now.'
                      : 'Check back after your next clinic visit.',
                )
              else
                Container(
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.border),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: Column(
                    children: [
                      for (var i = 0; i < visible.length; i++) ...[
                        if (i > 0)
                          const Divider(height: 1, color: AppColors.border),
                        _ScheduleRow(item: visible[i]),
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

class _IntroBanner extends StatelessWidget {
  const _IntroBanner({required this.isCaregiver});

  final bool isCaregiver;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 14, 14, 14),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF0369A1), Color(0xFF0C4A6E)],
        ),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.16),
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Icon(
              Icons.event_available_rounded,
              color: Colors.white,
              size: 22,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Visits & vaccines',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w800,
                    fontSize: 14.5,
                    height: 1.25,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  isCaregiver
                      ? 'Track and schedule clinic visits and immunizations for children in your wards.'
                      : 'See scheduled clinic visits and immunizations for your children, and get reminders before they are due.',
                  style: const TextStyle(
                    color: Color(0xFFBAE6FD),
                    height: 1.35,
                    fontSize: 12,
                    fontWeight: FontWeight.w500,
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

class _ReminderNote extends StatelessWidget {
  const _ReminderNote();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFEFF6FF),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFF93C5FD)),
      ),
      child: const Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.notifications_active_outlined, color: Color(0xFF1D4ED8), size: 18),
          SizedBox(width: 8),
          Expanded(
            child: Text(
              'Reminders appear in Alerts for visits and vaccines due in the next 14 days, and for anything overdue.',
              style: TextStyle(
                color: Color(0xFF1E3A8A),
                height: 1.35,
                fontSize: 11.5,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FilterPill extends StatelessWidget {
  const _FilterPill({
    required this.label,
    required this.count,
    required this.selected,
    required this.tone,
    required this.onTap,
  });

  final String label;
  final int count;
  final bool selected;
  final Color tone;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Material(
        color: selected ? tone : Colors.white,
        borderRadius: BorderRadius.circular(12),
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: onTap,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: selected ? tone : AppColors.border,
              ),
            ),
            child: Column(
              children: [
                Text(
                  '$count',
                  style: TextStyle(
                    color: selected ? Colors.white : tone,
                    fontWeight: FontWeight.w800,
                    fontSize: 15,
                    height: 1.1,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  label,
                  textAlign: TextAlign.center,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: selected ? Colors.white : AppColors.ink,
                    fontWeight: FontWeight.w700,
                    fontSize: 10.5,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SectionHint extends StatelessWidget {
  const _SectionHint({required this.text, required this.tone});

  final String text;
  final Color tone;

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      style: TextStyle(
        color: tone,
        fontSize: 12,
        height: 1.35,
        fontWeight: FontWeight.w600,
      ),
    );
  }
}

class _ScheduleRow extends StatelessWidget {
  const _ScheduleRow({required this.item});

  final ChildScheduleItem item;

  Color get _tone {
    if (item.overdue) return AppColors.danger;
    if (item.kind == 'immunization') return const Color(0xFFBE123C);
    return _accent;
  }

  IconData get _icon {
    return item.kind == 'immunization'
        ? Icons.vaccines_outlined
        : Icons.event_available_outlined;
  }

  ({String day, String month}) get _dateParts {
    final parsed = DateTime.tryParse(item.dueAt);
    if (parsed == null) {
      final raw = item.dueLabel;
      return (day: raw.length >= 2 ? raw.substring(0, 2) : '--', month: '');
    }
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    final local = parsed.toLocal();
    return (
      day: local.day.toString().padLeft(2, '0'),
      month: months[local.month - 1],
    );
  }

  @override
  Widget build(BuildContext context) {
    final tone = _tone;
    final date = _dateParts;

    return Material(
      color: Colors.white,
      child: InkWell(
        onTap: () => context.push(
          '/care/visits-vaccines/${Uri.encodeComponent(item.id)}',
          extra: item,
        ),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 10, 12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 46,
                padding: const EdgeInsets.symmetric(vertical: 8),
                decoration: BoxDecoration(
                  color: tone.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Column(
                  children: [
                    Text(
                      date.day,
                      style: TextStyle(
                        color: tone,
                        fontWeight: FontWeight.w900,
                        fontSize: 16,
                        height: 1,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      date.month,
                      style: TextStyle(
                        color: tone,
                        fontWeight: FontWeight.w700,
                        fontSize: 10.5,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(_icon, size: 14, color: tone),
                        const SizedBox(width: 4),
                        Text(
                          item.kindLabel,
                          style: TextStyle(
                            color: tone,
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const Spacer(),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 7,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: item.overdue
                                ? AppColors.danger.withValues(alpha: 0.1)
                                : const Color(0xFFECFDF3),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            item.overdue ? 'Overdue' : 'Scheduled',
                            style: TextStyle(
                              color: item.overdue
                                  ? AppColors.danger
                                  : AppColors.ok,
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 5),
                    Text(
                      item.title,
                      style: const TextStyle(
                        color: AppColors.ink,
                        fontWeight: FontWeight.w800,
                        fontSize: 13.5,
                        height: 1.25,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      item.childName,
                      style: const TextStyle(
                        color: AppColors.muted,
                        fontWeight: FontWeight.w600,
                        fontSize: 11.5,
                      ),
                    ),
                    if ((item.facilityName ?? '').isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        item.facilityName!,
                        style: const TextStyle(
                          color: AppColors.muted,
                          fontSize: 11,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(width: 4),
              const Padding(
                padding: EdgeInsets.only(top: 18),
                child: Icon(
                  Icons.chevron_right_rounded,
                  color: AppColors.muted,
                  size: 20,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _MessageCard extends StatelessWidget {
  const _MessageCard({
    required this.title,
    required this.body,
    this.actionLabel,
    this.onAction,
  });

  final String title;
  final String body;
  final String? actionLabel;
  final Future<void> Function()? onAction;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: AppText.section.copyWith(fontSize: 13.5)),
          const SizedBox(height: 4),
          Text(body, style: AppText.bodyMuted.copyWith(fontSize: 12)),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 10),
            TextButton(
              onPressed: () => onAction!(),
              style: TextButton.styleFrom(
                textStyle: const TextStyle(fontSize: 13),
              ),
              child: Text(actionLabel!),
            ),
          ],
        ],
      ),
    );
  }
}

/// Detail page for one visit / vaccine schedule item.
class VisitsVaccinesDetailScreen extends StatefulWidget {
  const VisitsVaccinesDetailScreen({
    super.key,
    required this.itemId,
    this.initialItem,
  });

  final String itemId;
  final ChildScheduleItem? initialItem;

  @override
  State<VisitsVaccinesDetailScreen> createState() =>
      _VisitsVaccinesDetailScreenState();
}

class _VisitsVaccinesDetailScreenState extends State<VisitsVaccinesDetailScreen> {
  bool _loading = true;
  String? _error;
  ChildScheduleItem? _item;

  @override
  void initState() {
    super.initState();
    _item = widget.initialItem;
    _loading = widget.initialItem == null;
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    setState(() {
      if (_item == null) _loading = true;
      _error = null;
    });
    try {
      final item =
          await context.read<ApiClient>().getMyChildScheduleItem(widget.itemId);
      if (!mounted) return;
      setState(() {
        _item = item;
        _loading = false;
        _error = null;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        // Keep seeded item visible if API refresh fails.
        if (_item == null) {
          _error = err.toString().replaceFirst('Exception: ', '');
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final item = _item;
    final tone = item == null
        ? _accent
        : item.overdue
            ? AppColors.danger
            : item.kind == 'immunization'
                ? const Color(0xFFBE123C)
                : _accent;
    final icon = item?.kind == 'immunization'
        ? Icons.vaccines_outlined
        : Icons.event_available_outlined;

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(
        context,
        item?.kindLabel ?? 'Schedule details',
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    _MessageCard(
                      title: 'Could not open details',
                      body: _error!,
                      actionLabel: 'Try again',
                      onAction: _load,
                    ),
                  ],
                )
              : item == null
                  ? const SizedBox.shrink()
                  : ListView(
                      padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
                      children: [
                        Container(
                          padding: const EdgeInsets.fromLTRB(14, 14, 14, 16),
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              begin: Alignment.topLeft,
                              end: Alignment.bottomRight,
                              colors: [
                                tone.withValues(alpha: 0.14),
                                tone.withValues(alpha: 0.05),
                              ],
                            ),
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(color: tone.withValues(alpha: 0.2)),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Container(
                                    width: 40,
                                    height: 40,
                                    decoration: BoxDecoration(
                                      color: Colors.white,
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    child: Icon(icon, color: tone, size: 22),
                                  ),
                                  const SizedBox(width: 10),
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 9,
                                      vertical: 4,
                                    ),
                                    decoration: BoxDecoration(
                                      color: Colors.white,
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Text(
                                      item.statusLabel,
                                      style: TextStyle(
                                        color: tone,
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 12),
                              Text(
                                item.title,
                                style: AppText.display.copyWith(fontSize: 20),
                              ),
                              if ((item.subtitle ?? '').isNotEmpty) ...[
                                const SizedBox(height: 6),
                                Text(
                                  item.subtitle!,
                                  style: AppText.bodyMuted.copyWith(fontSize: 13),
                                ),
                              ],
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),
                        _DetailCard(
                          children: [
                            _DetailRow(
                              label: 'Type',
                              value: item.kindLabel,
                            ),
                            _DetailRow(
                              label: 'Due date',
                              value: item.dueLabel,
                              valueColor: tone,
                            ),
                            _DetailRow(
                              label: 'Child',
                              value: item.childName,
                            ),
                            if ((item.facilityName ?? '').isNotEmpty)
                              _DetailRow(
                                label: 'Clinic',
                                value: item.facilityName!,
                              ),
                            if ((item.detailLabel ?? '').isNotEmpty)
                              _DetailRow(
                                label: item.kind == 'immunization'
                                    ? 'Dose'
                                    : 'Visit type',
                                value: item.detailLabel!,
                              ),
                            _DetailRow(
                              label: 'Status',
                              value: item.statusLabel,
                              valueColor: tone,
                            ),
                          ],
                        ),
                        if ((item.notes ?? '').trim().isNotEmpty) ...[
                          const SizedBox(height: 12),
                          _DetailCard(
                            children: [
                              const Text(
                                'Clinic notes',
                                style: TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 13,
                                  color: AppColors.ink,
                                ),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                item.notes!,
                                style: AppText.bodyMuted.copyWith(
                                  fontSize: 12.5,
                                  height: 1.45,
                                ),
                              ),
                            ],
                          ),
                        ],
                        const SizedBox(height: 12),
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: item.overdue
                                ? const Color(0xFFFFF7ED)
                                : const Color(0xFFEFF6FF),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: item.overdue
                                  ? const Color(0xFFFDBA74)
                                  : const Color(0xFF93C5FD),
                            ),
                          ),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Icon(
                                Icons.info_outline_rounded,
                                color: item.overdue
                                    ? const Color(0xFFB54708)
                                    : const Color(0xFF1D4ED8),
                                size: 18,
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  item.defaultGuidance,
                                  style: TextStyle(
                                    color: item.overdue
                                        ? const Color(0xFF9A3412)
                                        : const Color(0xFF1E3A8A),
                                    height: 1.4,
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 16),
                        OutlinedButton.icon(
                          onPressed: () =>
                              context.push('/children/${item.childId}'),
                          icon: const Icon(Icons.child_care_outlined, size: 18),
                          label: const Text(
                            'Open child profile',
                            style: TextStyle(fontSize: 13),
                          ),
                        ),
                      ],
                    ),
    );
  }
}

class _DetailCard extends StatelessWidget {
  const _DetailCard({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const SizedBox(height: 10),
            children[i],
          ],
        ],
      ),
    );
  }
}

class _DetailRow extends StatelessWidget {
  const _DetailRow({
    required this.label,
    required this.value,
    this.valueColor,
  });

  final String label;
  final String value;
  final Color? valueColor;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 88,
          child: Text(
            label,
            style: const TextStyle(
              color: AppColors.muted,
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
        Expanded(
          child: Text(
            value,
            style: TextStyle(
              color: valueColor ?? AppColors.ink,
              fontSize: 13,
              fontWeight: FontWeight.w700,
              height: 1.3,
            ),
          ),
        ),
      ],
    );
  }
}
