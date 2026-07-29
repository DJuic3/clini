import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../services/care_media_download.dart';
import '../theme/app_theme.dart';
import 'voice_note_player.dart';

class CareAttachmentView extends StatefulWidget {
  const CareAttachmentView({
    super.key,
    required this.message,
  });

  final CareMessage message;

  @override
  State<CareAttachmentView> createState() => _CareAttachmentViewState();
}

class _CareAttachmentViewState extends State<CareAttachmentView> {
  bool _loading = false;
  bool _downloading = false;
  String? _error;
  Uint8List? _imageBytes;
  String? _localPath;

  @override
  void initState() {
    super.initState();
    if (widget.message.isImage) {
      _loadImage();
    }
  }

  Future<void> _loadImage() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final bytes =
          await context.read<ApiClient>().downloadCareMedia(widget.message.id);
      if (!mounted) return;
      setState(() => _imageBytes = Uint8List.fromList(bytes));
    } catch (err) {
      if (!mounted) return;
      setState(() => _error = err.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<List<int>> _ensureBytes() async {
    if (widget.message.isImage && _imageBytes != null) {
      return _imageBytes!;
    }
    if (_localPath != null && File(_localPath!).existsSync()) {
      return File(_localPath!).readAsBytes();
    }
    final bytes =
        await context.read<ApiClient>().downloadCareMedia(widget.message.id);
    final file = await writeCareMediaTempFile(
      message: widget.message,
      bytes: bytes,
    );
    _localPath = file.path;
    return bytes;
  }

  Future<void> _openFile() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      if (_localPath == null || !File(_localPath!).existsSync()) {
        final bytes = await context
            .read<ApiClient>()
            .downloadCareMedia(widget.message.id);
        final file = await writeCareMediaTempFile(
          message: widget.message,
          bytes: bytes,
        );
        _localPath = file.path;
      }
      await OpenFilex.open(_localPath!);
    } catch (err) {
      if (!mounted) return;
      setState(() => _error = err.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _downloadToPhone() async {
    if (_downloading) return;
    setState(() {
      _downloading = true;
      _error = null;
    });
    try {
      final bytes = await _ensureBytes();
      final result = await saveCareMediaToDevice(
        message: widget.message,
        bytes: bytes,
      );
      if (!mounted) return;
      final message = switch (result) {
        CareMediaSaveResult.gallery => 'Saved to your photo gallery',
        CareMediaSaveResult.downloads => 'Saved to Downloads',
        CareMediaSaveResult.shared =>
          'Use Save / Files in the share sheet to keep this on your phone',
      };
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(message)),
      );
    } catch (err) {
      if (!mounted) return;
      setState(() => _error = err.toString());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Download failed: $err')),
      );
    } finally {
      if (mounted) setState(() => _downloading = false);
    }
  }

  Widget _downloadButton({required Color color}) {
    return IconButton(
      tooltip: 'Download',
      visualDensity: VisualDensity.compact,
      padding: EdgeInsets.zero,
      constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
      onPressed: _downloading || _loading ? null : _downloadToPhone,
      icon: _downloading
          ? SizedBox(
              width: 16,
              height: 16,
              child: CircularProgressIndicator(strokeWidth: 2, color: color),
            )
          : Icon(Icons.download_rounded, color: color, size: 20),
    );
  }

  @override
  Widget build(BuildContext context) {
    final fg = AppColors.ink;

    if (widget.message.isVoice) {
      return Row(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Flexible(
            child: VoiceNotePlayer(
              messageId: widget.message.id,
              mine: widget.message.mine,
              durationMs: widget.message.durationMs,
            ),
          ),
          _downloadButton(color: fg),
        ],
      );
    }

    if (widget.message.isImage) {
      if (_loading && _imageBytes == null) {
        return SizedBox(
          height: 40,
          child: Center(
            child: CircularProgressIndicator(strokeWidth: 2, color: fg),
          ),
        );
      }
      if (_error != null && _imageBytes == null) {
        return Text(_error!, style: TextStyle(color: fg, fontSize: 12));
      }
      if (_imageBytes == null) {
        return Text('Photo', style: TextStyle(color: fg));
      }
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: Image.memory(
              _imageBytes!,
              width: 220,
              fit: BoxFit.cover,
            ),
          ),
          const SizedBox(height: 4),
          TextButton.icon(
            onPressed: _downloading ? null : _downloadToPhone,
            style: TextButton.styleFrom(
              foregroundColor: fg,
              padding: const EdgeInsets.symmetric(horizontal: 4),
              minimumSize: const Size(0, 32),
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
            ),
            icon: _downloading
                ? SizedBox(
                    width: 14,
                    height: 14,
                    child: CircularProgressIndicator(strokeWidth: 2, color: fg),
                  )
                : Icon(Icons.download_rounded, size: 18, color: fg),
            label: Text(
              'Download',
              style: TextStyle(color: fg, fontWeight: FontWeight.w700),
            ),
          ),
          if (_error != null)
            Text(_error!, style: TextStyle(color: fg, fontSize: 11)),
        ],
      );
    }

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Flexible(
          child: InkWell(
            onTap: _loading ? null : _openFile,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.attach_file_rounded, color: fg, size: 18),
                const SizedBox(width: 6),
                Flexible(
                  child: Text(
                    widget.message.mediaName ?? widget.message.body,
                    style: TextStyle(
                      color: fg,
                      fontWeight: FontWeight.w700,
                      decoration: TextDecoration.underline,
                    ),
                  ),
                ),
                if (_loading) ...[
                  const SizedBox(width: 8),
                  SizedBox(
                    width: 14,
                    height: 14,
                    child: CircularProgressIndicator(strokeWidth: 2, color: fg),
                  ),
                ],
              ],
            ),
          ),
        ),
        _downloadButton(color: fg),
      ],
    );
  }
}
