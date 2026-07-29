import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../services/api_client.dart';
import '../theme/app_theme.dart';

/// Loads a signed-in user's avatar with Authorization header.
class ProfileAvatar extends StatefulWidget {
  const ProfileAvatar({
    super.key,
    required this.userId,
    required this.name,
    this.avatarUrl,
    this.size = 64,
    this.onTap,
    this.showCameraBadge = false,
  });

  final int userId;
  final String name;
  final String? avatarUrl;
  final double size;
  final VoidCallback? onTap;
  final bool showCameraBadge;

  @override
  State<ProfileAvatar> createState() => _ProfileAvatarState();
}

class _ProfileAvatarState extends State<ProfileAvatar> {
  Uint8List? _bytes;
  bool _loading = false;
  String? _loadedUrl;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _maybeLoad();
  }

  @override
  void didUpdateWidget(covariant ProfileAvatar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.avatarUrl != widget.avatarUrl ||
        oldWidget.userId != widget.userId) {
      _bytes = null;
      _loadedUrl = null;
      _maybeLoad();
    }
  }

  Future<void> _maybeLoad() async {
    final url = widget.avatarUrl;
    if (url == null || url.isEmpty) {
      if (_bytes != null && mounted) {
        setState(() => _bytes = null);
      }
      return;
    }
    if (_loading || _loadedUrl == url) return;
    _loading = true;
    try {
      final bytes = await context.read<ApiClient>().fetchAvatarBytes(widget.userId);
      if (!mounted) return;
      setState(() {
        _bytes = bytes;
        _loadedUrl = url;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _bytes = null;
        _loadedUrl = url;
      });
    } finally {
      _loading = false;
    }
  }

  String get _initials {
    final parts = widget.name
        .trim()
        .split(RegExp(r'\s+'))
        .where((part) => part.isNotEmpty)
        .take(2)
        .map((part) => part[0].toUpperCase())
        .join();
    return parts.isEmpty ? '?' : parts;
  }

  @override
  Widget build(BuildContext context) {
    final avatar = Container(
      width: widget.size,
      height: widget.size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: Colors.white.withValues(alpha: 0.16),
        border: Border.all(color: Colors.white.withValues(alpha: 0.28)),
        image: _bytes == null
            ? null
            : DecorationImage(image: MemoryImage(_bytes!), fit: BoxFit.cover),
      ),
      alignment: Alignment.center,
      child: _bytes == null
          ? Text(
              _initials,
              style: TextStyle(
                color: Colors.white,
                fontWeight: FontWeight.w900,
                fontSize: widget.size * 0.28,
              ),
            )
          : null,
    );

    if (widget.onTap == null && !widget.showCameraBadge) return avatar;

    return GestureDetector(
      onTap: widget.onTap,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          avatar,
          if (widget.showCameraBadge)
            Positioned(
              right: -2,
              bottom: -2,
              child: Container(
                width: widget.size * 0.34,
                height: widget.size * 0.34,
                decoration: BoxDecoration(
                  color: AppColors.primary,
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white, width: 2),
                ),
                child: Icon(
                  Icons.camera_alt_rounded,
                  size: widget.size * 0.18,
                  color: Colors.white,
                ),
              ),
            ),
        ],
      ),
    );
  }
}
