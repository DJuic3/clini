import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/api_client.dart';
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
        final dir = await getTemporaryDirectory();
        final name = (widget.message.mediaName ?? 'attachment')
            .replaceAll(RegExp(r'[^\w.\-]+'), '_');
        final file = File('${dir.path}/care_file_${widget.message.id}_$name');
        await file.writeAsBytes(bytes, flush: true);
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

  @override
  Widget build(BuildContext context) {
    final mine = widget.message.mine;
    final fg = mine ? Colors.white : AppColors.ink;

    if (widget.message.isVoice) {
      return VoiceNotePlayer(
        messageId: widget.message.id,
        mine: mine,
        durationMs: widget.message.durationMs,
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
      if (_error != null) {
        return Text(_error!, style: TextStyle(color: fg, fontSize: 12));
      }
      if (_imageBytes == null) {
        return Text('Photo', style: TextStyle(color: fg));
      }
      return ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: Image.memory(
          _imageBytes!,
          width: 220,
          fit: BoxFit.cover,
        ),
      );
    }

    return InkWell(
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
    );
  }
}
