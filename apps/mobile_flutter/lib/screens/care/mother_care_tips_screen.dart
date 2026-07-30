import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/app_preferences.dart';
import '../../services/auth_controller.dart';
import '../../theme/app_theme.dart';
import '../shell_screen.dart';

const _sectionTitle = 'Health and Child Care';
const _accent = Color(0xFF0F766E);

String careTipCategoryLabel(String category) {
  switch (category) {
    case 'nutrition':
      return 'Nutrition';
    case 'hygiene':
      return 'Hygiene';
    case 'growth':
      return 'Growth';
    case 'immunization':
      return 'Immunization';
    case 'breastfeeding':
      return 'Breastfeeding';
    case 'safety':
      return 'Safety';
    case 'fitness':
      return 'Fitness & play';
    default:
      return 'Care tip';
  }
}

IconData careTipCategoryIcon(String category) {
  switch (category) {
    case 'nutrition':
      return Icons.restaurant_outlined;
    case 'hygiene':
      return Icons.clean_hands_outlined;
    case 'growth':
      return Icons.monitor_heart_outlined;
    case 'immunization':
      return Icons.vaccines_outlined;
    case 'breastfeeding':
      return Icons.child_care_outlined;
    case 'safety':
      return Icons.health_and_safety_outlined;
    case 'fitness':
      return Icons.directions_run_rounded;
    default:
      return Icons.menu_book_outlined;
  }
}

Color careTipCategoryColor(String category) {
  switch (category) {
    case 'nutrition':
      return const Color(0xFFB54708);
    case 'hygiene':
      return const Color(0xFF0369A1);
    case 'growth':
      return const Color(0xFF7C3AED);
    case 'immunization':
      return const Color(0xFFBE123C);
    case 'breastfeeding':
      return const Color(0xFFDB2777);
    case 'safety':
      return const Color(0xFFB42318);
    case 'fitness':
      return const Color(0xFF15803D);
    default:
      return _accent;
  }
}

/// List of health and child care tips for mothers.
class MotherCareTipsScreen extends StatefulWidget {
  const MotherCareTipsScreen({super.key});

  @override
  State<MotherCareTipsScreen> createState() => _MotherCareTipsScreenState();
}

class _MotherCareTipsScreenState extends State<MotherCareTipsScreen> {
  bool _loading = true;
  String? _error;
  List<MotherCareTip> _tips = const [];
  String _category = 'all';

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
      final tips = await context.read<ApiClient>().listActiveCareTips();
      if (!mounted) return;
      setState(() {
        _tips = tips;
        _loading = false;
        if (_category != 'all' &&
            !tips.any((tip) => tip.category == _category)) {
          _category = 'all';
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

  List<String> get _categories {
    final values = _tips.map((tip) => tip.category).toSet().toList()
      ..sort((a, b) => careTipCategoryLabel(a).compareTo(careTipCategoryLabel(b)));
    return values;
  }

  List<MotherCareTip> get _filtered {
    if (_category == 'all') return _tips;
    return _tips.where((tip) => tip.category == _category).toList();
  }

  void _openTip(MotherCareTip tip) {
    final prefs = context.read<AppPreferences>();
    if (prefs.hapticsEnabled) HapticFeedback.selectionClick();
    context.push('/care/healthy-child/${tip.id}');
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _filtered;
    final user = context.watch<AuthController>().user;
    final isCaregiver =
        user?.isCaregiver == true && user?.isMother != true;

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(context, _sectionTitle),
      floatingActionButton: user?.canCreateCareTips == true
          ? FloatingActionButton.extended(
              onPressed: () async {
                final created = await context.push<bool>('/care/healthy-child/new');
                if (created == true && mounted) {
                  await _load();
                }
              },
              backgroundColor: _accent,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: const Text(
                'New tip',
                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
              ),
            )
          : null,
      body: RefreshIndicator(
        color: _accent,
        onRefresh: _load,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: EdgeInsets.fromLTRB(
            20,
            12,
            20,
            user?.canCreateCareTips == true ? 88 : 32,
          ),
          children: [
            _IntroBanner(isCaregiver: isCaregiver),
            const SizedBox(height: 18),
            if (_loading)
              const Padding(
                padding: EdgeInsets.only(top: 64),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_error != null)
              _MessageCard(
                title: 'Could not load tips',
                body: _error!,
                actionLabel: 'Try again',
                onAction: _load,
              )
            else if (_tips.isEmpty)
              _MessageCard(
                title: 'No tips yet',
                body: isCaregiver
                    ? 'Create the first tip for mothers using the button below.'
                    : 'Your clinic team has not published Health and Child Care tips yet. Check back soon.',
              )
            else ...[
              Text(
                isCaregiver
                    ? '${_tips.length} tip${_tips.length == 1 ? '' : 's'} for mothers'
                    : '${_tips.length} tip${_tips.length == 1 ? '' : 's'} for you',
                style: AppText.section.copyWith(fontSize: 15),
              ),
              const SizedBox(height: 4),
              Text(
                isCaregiver
                    ? 'Share practical guidance mothers can follow at home.'
                    : 'Tap a tip to read the full guidance.',
                style: AppText.bodyMuted.copyWith(fontSize: 13),
              ),
              if (_categories.length > 1) ...[
                const SizedBox(height: 14),
                SizedBox(
                  height: 42,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    children: [
                      _CategoryChip(
                        label: 'All',
                        selected: _category == 'all',
                        color: _accent,
                        onTap: () => setState(() => _category = 'all'),
                      ),
                      ..._categories.map((category) {
                        return Padding(
                          padding: const EdgeInsets.only(left: 8),
                          child: _CategoryChip(
                            label: careTipCategoryLabel(category),
                            selected: _category == category,
                            color: careTipCategoryColor(category),
                            icon: careTipCategoryIcon(category),
                            onTap: () => setState(() => _category = category),
                          ),
                        );
                      }),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 16),
              if (filtered.isEmpty)
                const _MessageCard(
                  title: 'Nothing in this category',
                  body: 'Try another category or pull down to refresh.',
                )
              else
                ...filtered.map((tip) {
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _TipCard(tip: tip, onTap: () => _openTip(tip)),
                  );
                }),
            ],
          ],
        ),
      ),
    );
  }
}

/// Detail view for one care tip.
class MotherCareTipDetailScreen extends StatefulWidget {
  const MotherCareTipDetailScreen({super.key, required this.tipId});

  final int tipId;

  @override
  State<MotherCareTipDetailScreen> createState() =>
      _MotherCareTipDetailScreenState();
}

class _MotherCareTipDetailScreenState extends State<MotherCareTipDetailScreen> {
  bool _loading = true;
  String? _error;
  MotherCareTip? _tip;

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
      final tip = await context.read<ApiClient>().getActiveCareTip(widget.tipId);
      if (!mounted) return;
      setState(() {
        _tip = tip;
        _loading = false;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = err.toString();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final tip = _tip;
    final tone = tip == null ? _accent : careTipCategoryColor(tip.category);

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(
        context,
        tip == null ? _sectionTitle : careTipCategoryLabel(tip.category),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    _MessageCard(
                      title: 'Could not open tip',
                      body: _error!,
                      actionLabel: 'Try again',
                      onAction: _load,
                    ),
                  ],
                )
              : tip == null
                  ? const SizedBox.shrink()
                  : ListView(
                      padding: const EdgeInsets.fromLTRB(20, 12, 20, 36),
                      children: [
                        Container(
                          padding: const EdgeInsets.fromLTRB(16, 16, 16, 18),
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              begin: Alignment.topLeft,
                              end: Alignment.bottomRight,
                              colors: [
                                tone.withValues(alpha: 0.14),
                                tone.withValues(alpha: 0.05),
                              ],
                            ),
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(
                              color: tone.withValues(alpha: 0.18),
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Container(
                                    width: 42,
                                    height: 42,
                                    decoration: BoxDecoration(
                                      color: Colors.white,
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    child: Icon(
                                      careTipCategoryIcon(tip.category),
                                      color: tone,
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 10,
                                      vertical: 5,
                                    ),
                                    decoration: BoxDecoration(
                                      color: Colors.white,
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Text(
                                      careTipCategoryLabel(tip.category),
                                      style: TextStyle(
                                        color: tone,
                                        fontSize: 14,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 14),
                              Text(
                                tip.title,
                                style: AppText.display.copyWith(fontSize: 26),
                              ),
                              if ((tip.summary ?? '').isNotEmpty) ...[
                                const SizedBox(height: 8),
                                Text(
                                  tip.summary!,
                                  style: AppText.bodyMuted.copyWith(
                                    fontSize: 16,
                                    height: 1.45,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                        if ((tip.imageUrl ?? '').isNotEmpty) ...[
                          const SizedBox(height: 16),
                          ClipRRect(
                            borderRadius: BorderRadius.circular(18),
                            child: AspectRatio(
                              aspectRatio: 16 / 10,
                              child: _CareTipImage(imageUrl: tip.imageUrl!),
                            ),
                          ),
                        ],
                        const SizedBox(height: 16),
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.fromLTRB(18, 18, 18, 20),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'How to care',
                                style: AppText.section.copyWith(fontSize: 17),
                              ),
                              const SizedBox(height: 10),
                              Text(
                                tip.body,
                                style: AppText.body.copyWith(
                                  fontSize: 17,
                                  height: 1.65,
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 14),
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFFF7ED),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: const Color(0xFFFDBA74)),
                          ),
                          child: const Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Icon(
                                Icons.info_outline_rounded,
                                color: Color(0xFFB54708),
                                size: 22,
                              ),
                              SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  'If your child looks very sick, has trouble breathing, or is not waking well, go to the clinic or hospital right away.',
                                  style: TextStyle(
                                    color: Color(0xFF9A3412),
                                    height: 1.45,
                                    fontSize: 15,
                                    fontWeight: FontWeight.w600,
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

class _IntroBanner extends StatelessWidget {
  const _IntroBanner({required this.isCaregiver});

  final bool isCaregiver;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF0F766E), Color(0xFF0B5F59)],
        ),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.16),
              borderRadius: BorderRadius.circular(14),
            ),
            child: const Icon(
              Icons.favorite_rounded,
              color: Colors.white,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Health and Child Care',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w800,
                    fontSize: 20,
                    height: 1.25,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  isCaregiver
                      ? 'Browse tips mothers see, and publish new guidance they can follow.'
                      : 'Simple daily tips to help your child stay healthy, clean, active, and well cared for.',
                  style: const TextStyle(
                    color: Color(0xFFD1FAE5),
                    height: 1.45,
                    fontSize: 10,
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

class _CategoryChip extends StatelessWidget {
  const _CategoryChip({
    required this.label,
    required this.selected,
    required this.color,
    required this.onTap,
    this.icon,
  });

  final String label;
  final bool selected;
  final Color color;
  final VoidCallback onTap;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? color : Colors.white,
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(999),
            border: Border.all(
              color: selected ? color : AppColors.border,
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) ...[
                Icon(
                  icon,
                  size: 15,
                  color: selected ? Colors.white : color,
                ),
                const SizedBox(width: 6),
              ],
              Text(
                label,
                style: TextStyle(
                  color: selected ? Colors.white : AppColors.ink,
                  fontWeight: FontWeight.w700,
                  fontSize: 10,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _TipCard extends StatelessWidget {
  const _TipCard({required this.tip, required this.onTap});

  final MotherCareTip tip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tone = careTipCategoryColor(tip.category);

    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Ink(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppColors.border),
          ),
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  width: 6,
                  decoration: BoxDecoration(
                    color: tone,
                    borderRadius: const BorderRadius.horizontal(
                      left: Radius.circular(18),
                    ),
                  ),
                ),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(14, 14, 12, 14),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          width: 48,
                          height: 48,
                          decoration: BoxDecoration(
                            color: tone.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Icon(
                            careTipCategoryIcon(tip.category),
                            color: tone,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                careTipCategoryLabel(tip.category),
                                style: TextStyle(
                                  color: tone,
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              const SizedBox(height: 3),
                              Text(
                                tip.title,
                                style: AppText.section.copyWith(fontSize: 15),
                              ),
                              if ((tip.summary ?? '').isNotEmpty) ...[
                                const SizedBox(height: 5),
                                Text(
                                  tip.summary!,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: AppText.bodyMuted.copyWith(
                                    fontSize: 12,
                                  ),
                                ),
                              ],
                              const SizedBox(height: 10),
                              Row(
                                children: [
                                  Text(
                                    'Read tip',
                                    style: TextStyle(
                                      color: tone,
                                      fontWeight: FontWeight.w800,
                                      fontSize: 14,
                                    ),
                                  ),
                                  const SizedBox(width: 2),
                                  Icon(
                                    Icons.arrow_forward_rounded,
                                    size: 18,
                                    color: tone,
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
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
          Text(title, style: AppText.section.copyWith(fontSize: 17)),
          const SizedBox(height: 6),
          Text(body, style: AppText.bodyMuted.copyWith(fontSize: 15)),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 12),
            TextButton(
              onPressed: () => onAction!(),
              child: Text(actionLabel!),
            ),
          ],
        ],
      ),
    );
  }
}

class _CareTipImage extends StatefulWidget {
  const _CareTipImage({required this.imageUrl});

  final String imageUrl;

  @override
  State<_CareTipImage> createState() => _CareTipImageState();
}

class _CareTipImageState extends State<_CareTipImage> {
  Uint8List? _bytes;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void didUpdateWidget(covariant _CareTipImage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.imageUrl != widget.imageUrl) {
      _bytes = null;
      _loading = true;
      _load();
    }
  }

  Future<void> _load() async {
    try {
      final bytes =
          await context.read<ApiClient>().fetchCareTipImageBytes(widget.imageUrl);
      if (!mounted) return;
      setState(() {
        _bytes = bytes;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _bytes = null;
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const ColoredBox(
        color: Color(0xFFE7EEF0),
        child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
      );
    }
    final bytes = _bytes;
    if (bytes == null) {
      return const ColoredBox(
        color: Color(0xFFE7EEF0),
        child: Center(
          child: Icon(Icons.image_not_supported_outlined, color: AppColors.muted),
        ),
      );
    }
    return Image.memory(
      bytes,
      fit: BoxFit.cover,
      width: double.infinity,
      height: double.infinity,
    );
  }
}
