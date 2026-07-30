import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:youtube_player_flutter/youtube_player_flutter.dart';

import '../../services/app_preferences.dart';
import '../../theme/app_theme.dart';
import '../shell_screen.dart';

const _sectionTitle = 'Pregnancy care videos';
const _accent = Color(0xFF9D174D);

enum PregnancyVideoCategory {
  all,
  exercise,
  health,
  nutrition,
  labour,
}

class PregnancyVideo {
  const PregnancyVideo({
    required this.id,
    required this.title,
    required this.summary,
    required this.channel,
    required this.category,
    this.durationLabel,
  });

  final String id;
  final String title;
  final String summary;
  final String channel;
  final PregnancyVideoCategory category;
  final String? durationLabel;

  String get thumbnailUrl => 'https://img.youtube.com/vi/$id/hqdefault.jpg';
}

String pregnancyVideoCategoryLabel(PregnancyVideoCategory category) {
  switch (category) {
    case PregnancyVideoCategory.all:
      return 'All';
    case PregnancyVideoCategory.exercise:
      return 'Exercises';
    case PregnancyVideoCategory.health:
      return 'Health & care';
    case PregnancyVideoCategory.nutrition:
      return 'Nutrition';
    case PregnancyVideoCategory.labour:
      return 'Labour prep';
  }
}

IconData pregnancyVideoCategoryIcon(PregnancyVideoCategory category) {
  switch (category) {
    case PregnancyVideoCategory.all:
      return Icons.video_library_outlined;
    case PregnancyVideoCategory.exercise:
      return Icons.fitness_center_rounded;
    case PregnancyVideoCategory.health:
      return Icons.pregnant_woman_rounded;
    case PregnancyVideoCategory.nutrition:
      return Icons.restaurant_outlined;
    case PregnancyVideoCategory.labour:
      return Icons.favorite_outline_rounded;
  }
}

Color pregnancyVideoCategoryColor(PregnancyVideoCategory category) {
  switch (category) {
    case PregnancyVideoCategory.all:
      return _accent;
    case PregnancyVideoCategory.exercise:
      return const Color(0xFF15803D);
    case PregnancyVideoCategory.health:
      return const Color(0xFF9D174D);
    case PregnancyVideoCategory.nutrition:
      return const Color(0xFFB54708);
    case PregnancyVideoCategory.labour:
      return const Color(0xFF7C3AED);
  }
}

/// Curated educational pregnancy videos played in-app.
const pregnancyCareVideos = <PregnancyVideo>[
  PregnancyVideo(
    id: 'EtlxIhWOD9g',
    title: 'Keeping active in pregnancy',
    summary:
        'Safe activity tips, how much to move, and when to ask your midwife first.',
    channel: 'Strong Start Team',
    category: PregnancyVideoCategory.exercise,
    durationLabel: '5 min',
  ),
  PregnancyVideo(
    id: 'Ilg-gQY2Rxc',
    title: 'Pregnancy core & pelvic floor routine',
    summary:
        'Gentle daily core and pelvic floor moves to support pregnancy and recovery.',
    channel: 'Pregnancy and Postpartum TV',
    category: PregnancyVideoCategory.exercise,
    durationLabel: '12 min',
  ),
  PregnancyVideo(
    id: 'nBfbJ-3tUdc',
    title: 'Best positions for pregnancy Kegels',
    summary:
        'Physio guidance on pelvic floor positions as your baby grows.',
    channel: 'Pelvic Exercises',
    category: PregnancyVideoCategory.exercise,
    durationLabel: '8 min',
  ),
  PregnancyVideo(
    id: '5HfGShJOWFc',
    title: 'Prenatal yoga for pelvic floor',
    summary:
        'A calm prenatal yoga sequence to strengthen and relax the pelvic floor.',
    channel: 'Brett Larkin Yoga',
    category: PregnancyVideoCategory.exercise,
    durationLabel: '26 min',
  ),
  PregnancyVideo(
    id: 'VzyhI0lLsqI',
    title: 'Pelvic floor preparation for pregnancy',
    summary:
        'Why pelvic floor care matters in pregnancy, labour, and postpartum.',
    channel: 'Pelvic Health Education',
    category: PregnancyVideoCategory.health,
    durationLabel: '15 min',
  ),
  PregnancyVideo(
    id: 'eqRLzrD3zO0',
    title: 'Bladder leaks in pregnancy — what helps',
    summary:
        'Short practical tips to support your pelvic floor day to day.',
    channel: 'PregActive',
    category: PregnancyVideoCategory.health,
    durationLabel: '1 min',
  ),
  PregnancyVideo(
    id: 'pH7MT0y2ezA',
    title: 'Quick pregnancy core & pelvic floor',
    summary:
        'A short preview of core and pelvic floor work for an easier recovery.',
    channel: 'Pregnancy and Postpartum TV',
    category: PregnancyVideoCategory.exercise,
    durationLabel: '1 min',
  ),
  PregnancyVideo(
    id: '0BrxCY89_uQ',
    title: 'Nutrition during pregnancy',
    summary:
        'Everyday foods that help you and your baby stay strong — plus food hygiene tips.',
    channel: 'Grow Great',
    category: PregnancyVideoCategory.nutrition,
    durationLabel: '5 min',
  ),
  PregnancyVideo(
    id: 'KegyK09eG1Y',
    title: 'Pregnancy food safety',
    summary:
        'Foods to avoid, caffeine limits, and simple healthy eating habits.',
    channel: 'Pregnancy Education',
    category: PregnancyVideoCategory.nutrition,
    durationLabel: '8 min',
  ),
  PregnancyVideo(
    id: 'rravu1KT2xc',
    title: 'Nutrition in pregnancy webinar',
    summary:
        'Evidence-based guidance on balanced diet, supplements, and lifestyle in pregnancy.',
    channel: 'British Nutrition Foundation',
    category: PregnancyVideoCategory.nutrition,
    durationLabel: '45 min',
  ),
  PregnancyVideo(
    id: 'eK9BrVX8RhM',
    title: 'Breathing techniques for easier labour',
    summary:
        'Simple labour breathing patterns you can practise before birth.',
    channel: 'Bridget Teyler',
    category: PregnancyVideoCategory.labour,
    durationLabel: '10 min',
  ),
  PregnancyVideo(
    id: '2fIPRseZyJM',
    title: 'Hospital guide to labour breathing',
    summary:
        'Educational breathing techniques for labour and birth from a hospital team.',
    channel: 'Beaumont Health',
    category: PregnancyVideoCategory.labour,
    durationLabel: '6 min',
  ),
];

PregnancyVideo? findPregnancyVideo(String id) {
  for (final video in pregnancyCareVideos) {
    if (video.id == id) return video;
  }
  return null;
}

/// List of pregnancy health, care, and exercise videos.
class PregnancyCareVideosScreen extends StatefulWidget {
  const PregnancyCareVideosScreen({super.key});

  @override
  State<PregnancyCareVideosScreen> createState() =>
      _PregnancyCareVideosScreenState();
}

class _PregnancyCareVideosScreenState extends State<PregnancyCareVideosScreen> {
  PregnancyVideoCategory _category = PregnancyVideoCategory.all;

  List<PregnancyVideoCategory> get _availableCategories {
    final present = pregnancyCareVideos.map((video) => video.category).toSet();
    return [
      PregnancyVideoCategory.all,
      ...PregnancyVideoCategory.values.where(
        (category) =>
            category != PregnancyVideoCategory.all && present.contains(category),
      ),
    ];
  }

  List<PregnancyVideo> get _filtered {
    if (_category == PregnancyVideoCategory.all) return pregnancyCareVideos;
    return pregnancyCareVideos
        .where((video) => video.category == _category)
        .toList();
  }

  void _openVideo(PregnancyVideo video) {
    final prefs = context.read<AppPreferences>();
    if (prefs.hapticsEnabled) HapticFeedback.selectionClick();
    context.push('/care/pregnancy-videos/${video.id}');
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _filtered;

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: brandAppBar(context, _sectionTitle),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
        children: [
          const _IntroBanner(),
          const SizedBox(height: 14),
          const _SafetyNote(),
          const SizedBox(height: 18),
          Text(
            '${pregnancyCareVideos.length} videos for pregnancy',
            style: AppText.section,
          ),
          const SizedBox(height: 4),
          const Text(
            'Tap a video to play it in the app.',
            style: AppText.bodyMuted,
          ),
          const SizedBox(height: 14),
          SizedBox(
            height: 38,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                for (var i = 0; i < _availableCategories.length; i++) ...[
                  if (i > 0) const SizedBox(width: 8),
                  _CategoryChip(
                    label: pregnancyVideoCategoryLabel(_availableCategories[i]),
                    selected: _category == _availableCategories[i],
                    color: pregnancyVideoCategoryColor(_availableCategories[i]),
                    icon: pregnancyVideoCategoryIcon(_availableCategories[i]),
                    onTap: () =>
                        setState(() => _category = _availableCategories[i]),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 16),
          if (filtered.isEmpty)
            const _MessageCard(
              title: 'No videos in this category yet',
              body: 'Try another category.',
            )
          else
            ...filtered.map((video) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _VideoCard(
                  video: video,
                  onTap: () => _openVideo(video),
                ),
              );
            }),
        ],
      ),
    );
  }
}

/// In-app YouTube player for one pregnancy care video.
class PregnancyVideoPlayerScreen extends StatefulWidget {
  const PregnancyVideoPlayerScreen({super.key, required this.videoId});

  final String videoId;

  @override
  State<PregnancyVideoPlayerScreen> createState() =>
      _PregnancyVideoPlayerScreenState();
}

class _PregnancyVideoPlayerScreenState
    extends State<PregnancyVideoPlayerScreen> {
  YoutubePlayerController? _controller;
  PregnancyVideo? _video;

  @override
  void initState() {
    super.initState();
    final video = findPregnancyVideo(widget.videoId);
    _video = video;
    if (video != null) {
      _controller = YoutubePlayerController.fromVideoId(
        videoId: video.id,
        autoPlay: true,
        params: const YoutubePlayerParams(
          showControls: false,
          showFullscreenButton: true,
          strictRelatedVideos: true,
          playsInline: true,
          enableCaption: true,
          origin: 'https://www.youtube-nocookie.com',
        ),
      );
    }
  }

  @override
  void dispose() {
    _controller?.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final video = _video;
    final controller = _controller;

    if (video == null || controller == null) {
      return Scaffold(
        backgroundColor: AppColors.canvas,
        appBar: brandAppBar(context, _sectionTitle),
        body: const Padding(
          padding: EdgeInsets.all(20),
          child: _MessageCard(
            title: 'Video not found',
            body: 'This pregnancy care video is no longer available.',
          ),
        ),
      );
    }

    final tone = pregnancyVideoCategoryColor(video.category);

    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        elevation: 0,
        title: Text(
          video.title,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            color: Colors.white,
            fontWeight: FontWeight.w700,
            fontSize: 16,
          ),
        ),
      ),
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            YoutubePlayer(
              controller: controller,
              aspectRatio: 16 / 9,
              backgroundColor: Colors.black,
            ),
            Expanded(
              child: ColoredBox(
                color: AppColors.canvas,
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(20, 18, 20, 28),
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: tone.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        pregnancyVideoCategoryLabel(video.category),
                        style: TextStyle(
                          color: tone,
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      video.title,
                      style: AppText.display.copyWith(fontSize: 22),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Icon(
                          Icons.smart_display_rounded,
                          size: 18,
                          color: tone,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            video.channel,
                            style: TextStyle(
                              color: tone,
                              fontWeight: FontWeight.w700,
                              fontSize: 14,
                            ),
                          ),
                        ),
                        if (video.durationLabel != null)
                          Text(
                            video.durationLabel!,
                            style: AppText.bodyMuted,
                          ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    Text(
                      video.summary,
                      style: AppText.body.copyWith(
                        fontSize: 15.5,
                        height: 1.5,
                      ),
                    ),
                    const SizedBox(height: 18),
                    const _SafetyNote(),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _IntroBanner extends StatelessWidget {
  const _IntroBanner();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF9D174D), Color(0xFF831843)],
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
              Icons.play_circle_outline_rounded,
              color: Colors.white,
            ),
          ),
          const SizedBox(width: 12),
          const Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Pregnancy care videos',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w800,
                    fontSize: 17,
                    height: 1.25,
                  ),
                ),
                SizedBox(height: 4),
                Text(
                  'Watch pregnancy health, daily care, and safe exercise videos inside CliniVoice.',
                  style: TextStyle(
                    color: Color(0xFFFCE7F3),
                    height: 1.4,
                    fontSize: 13.5,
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

class _SafetyNote extends StatelessWidget {
  const _SafetyNote();

  @override
  Widget build(BuildContext context) {
    return Container(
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
            size: 20,
          ),
          SizedBox(width: 10),
          Expanded(
            child: Text(
              'These videos are educational only. Ask your midwife or clinic before starting new exercises, especially if you have a high-risk pregnancy.',
              style: TextStyle(
                color: Color(0xFF9A3412),
                height: 1.4,
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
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
                  fontSize: 12.5,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _VideoCard extends StatelessWidget {
  const _VideoCard({required this.video, required this.onTap});

  final PregnancyVideo video;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tone = pregnancyVideoCategoryColor(video.category);

    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Ink(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              AspectRatio(
                aspectRatio: 16 / 9,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    Image.network(
                      video.thumbnailUrl,
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) => ColoredBox(
                        color: tone.withValues(alpha: 0.12),
                        child: Icon(
                          Icons.ondemand_video_rounded,
                          color: tone,
                          size: 40,
                        ),
                      ),
                    ),
                    Container(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [
                            Colors.black.withValues(alpha: 0.05),
                            Colors.black.withValues(alpha: 0.45),
                          ],
                        ),
                      ),
                    ),
                    const Center(
                      child: Icon(
                        Icons.play_circle_filled_rounded,
                        color: Colors.white,
                        size: 56,
                      ),
                    ),
                    if (video.durationLabel != null)
                      Positioned(
                        right: 10,
                        bottom: 10,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.black.withValues(alpha: 0.72),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            video.durationLabel!,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: tone.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        pregnancyVideoCategoryLabel(video.category),
                        style: TextStyle(
                          color: tone,
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      video.title,
                      style: AppText.section.copyWith(fontSize: 15.5),
                    ),
                    const SizedBox(height: 5),
                    Text(
                      video.summary,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: AppText.bodyMuted,
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Icon(
                          Icons.play_arrow_rounded,
                          size: 18,
                          color: tone,
                        ),
                        const SizedBox(width: 4),
                        Expanded(
                          child: Text(
                            video.channel,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: tone,
                              fontWeight: FontWeight.w700,
                              fontSize: 12.5,
                            ),
                          ),
                        ),
                        Text(
                          'Play',
                          style: TextStyle(
                            color: tone,
                            fontWeight: FontWeight.w800,
                            fontSize: 12.5,
                          ),
                        ),
                        Icon(
                          Icons.arrow_forward_rounded,
                          size: 16,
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
    );
  }
}

class _MessageCard extends StatelessWidget {
  const _MessageCard({required this.title, required this.body});

  final String title;
  final String body;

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
          Text(title, style: AppText.section),
          const SizedBox(height: 6),
          Text(body, style: AppText.bodyMuted),
        ],
      ),
    );
  }
}
