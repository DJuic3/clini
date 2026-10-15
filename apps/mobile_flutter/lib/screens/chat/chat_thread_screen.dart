import 'dart:async';
import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:provider/provider.dart';
import 'package:record/record.dart';

import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/auth_controller.dart';
import '../../services/unread_inbox_controller.dart';
import '../../theme/app_theme.dart';
import '../../widgets/care_attachment_view.dart';
import 'chat_avatar.dart';
import 'chat_contact_screen.dart';
import 'chat_format.dart';

class ChatThreadScreen extends StatefulWidget {
  const ChatThreadScreen({
    super.key,
    required this.conversationId,
    this.partnerName,
  });

  final int conversationId;
  final String? partnerName;

  @override
  State<ChatThreadScreen> createState() => _ChatThreadScreenState();
}

class _ChatThreadScreenState extends State<ChatThreadScreen> {
  final _controller = TextEditingController();
  final _scroll = ScrollController();
  final _focus = FocusNode();
  final _recorder = AudioRecorder();
  List<CareMessage> _messages = [];
  CareThreadInfo? _conversation;
  bool _loading = true;
  bool _sending = false;
  bool _recording = false;
  DateTime? _recordingStartedAt;
  Timer? _poll;
  Timer? _recordTicker;
  String? _error;
  int _recordElapsedMs = 0;
  bool _hasText = false;

  @override
  void initState() {
    super.initState();
    _controller.addListener(() {
      final next = _controller.text.trim().isNotEmpty;
      if (next != _hasText && mounted) setState(() => _hasText = next);
    });
    _load(initial: true);
    _poll = Timer.periodic(const Duration(seconds: 8), (_) {
      if (!_sending && !_recording && mounted) _load(silent: true);
    });
  }

  @override
  void dispose() {
    _poll?.cancel();
    _recordTicker?.cancel();
    _recorder.dispose();
    _controller.dispose();
    _scroll.dispose();
    _focus.dispose();
    super.dispose();
  }

  Future<void> _load({bool initial = false, bool silent = false}) async {
    if (initial) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final result =
          await context.read<ApiClient>().listMessages(widget.conversationId);
      if (!mounted) return;
      final messages = result.messages;
      final previousLastId = _messages.isEmpty ? null : _messages.last.id;
      final nextLastId = messages.isEmpty ? null : messages.last.id;
      final shouldStick =
          !silent || previousLastId == null || previousLastId != nextLastId;
      setState(() {
        _messages = messages;
        if (result.conversation != null) {
          final userId = context.read<AuthController>().user?.id ?? 0;
          _conversation = result.conversation!.forViewer(userId);
        }
        _error = null;
      });
      // Keep contact profile fresh whenever messages reload.
      if (result.conversation != null) {
        unawaited(_enrichConversationProfile());
      }
      if (initial) {
        unawaited(
          context
              .read<UnreadInboxController>()
              .markCareConversationOpened(widget.conversationId),
        );
      }
      if (shouldStick) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (_scroll.hasClients) {
            _scroll.jumpTo(_scroll.position.maxScrollExtent);
          }
        });
      }
    } catch (err) {
      if (!silent && mounted) {
        setState(() => _error = err.toString());
      }
    } finally {
      if (mounted && (initial || _loading)) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _send() async {
    final body = _controller.text.trim();
    if (body.isEmpty || _sending || _recording) return;
    setState(() => _sending = true);
    try {
      await context.read<ApiClient>().sendMessage(widget.conversationId, body);
      _controller.clear();
      await _load();
    } catch (err) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(err.toString())),
        );
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _startRecording() async {
    if (_sending || _recording) return;

    var status = await Permission.microphone.status;
    if (!status.isGranted) {
      status = await Permission.microphone.request();
    }
    if (!status.isGranted) {
      if (!mounted) return;
      final permanentlyDenied = status.isPermanentlyDenied;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            permanentlyDenied
                ? 'Microphone is blocked. Enable it in phone Settings → Apps → CliniVoice AI → Permissions.'
                : 'Microphone permission is required for voice notes.',
          ),
          action: permanentlyDenied
              ? SnackBarAction(
                  label: 'Settings',
                  onPressed: openAppSettings,
                )
              : null,
        ),
      );
      return;
    }

    final allowed = await _recorder.hasPermission();
    if (!allowed) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Microphone permission is required for voice notes.'),
        ),
      );
      return;
    }

    final dir = await getTemporaryDirectory();
    final path =
        '${dir.path}/care_voice_${widget.conversationId}_${DateTime.now().millisecondsSinceEpoch}.m4a';
    await _recorder.start(
      const RecordConfig(
        encoder: AudioEncoder.aacLc,
        bitRate: 128000,
        sampleRate: 44100,
      ),
      path: path,
    );
    _recordTicker?.cancel();
    _recordingStartedAt = DateTime.now();
    _recordElapsedMs = 0;
    _recordTicker = Timer.periodic(const Duration(milliseconds: 250), (_) {
      final started = _recordingStartedAt;
      if (started == null || !mounted) return;
      setState(() {
        _recordElapsedMs = DateTime.now().difference(started).inMilliseconds;
      });
    });
    if (!mounted) return;
    setState(() => _recording = true);
  }

  Future<void> _cancelRecording() async {
    _recordTicker?.cancel();
    try {
      await _recorder.cancel();
    } catch (_) {}
    if (!mounted) return;
    setState(() {
      _recording = false;
      _recordElapsedMs = 0;
      _recordingStartedAt = null;
    });
  }

  Future<void> _stopAndSendRecording() async {
    if (!_recording || _sending) return;
    _recordTicker?.cancel();
    final elapsed = _recordElapsedMs;
    setState(() {
      _recording = false;
      _sending = true;
    });
    try {
      final path = await _recorder.stop();
      if (path == null || path.isEmpty || !File(path).existsSync()) {
        throw ApiException('Recording failed. Please try again.');
      }
      if (elapsed < 700) {
        await File(path).delete();
        throw ApiException('Hold a bit longer — voice note was too short.');
      }
      await context.read<ApiClient>().sendVoiceNote(
            widget.conversationId,
            path,
            durationMs: elapsed,
          );
      try {
        await File(path).delete();
      } catch (_) {}
      await _load();
    } catch (err) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(err.toString())),
        );
      }
    } finally {
      if (mounted) {
        setState(() {
          _sending = false;
          _recordElapsedMs = 0;
          _recordingStartedAt = null;
        });
      }
    }
  }

  Future<void> _pickAndSendAttachment() async {
    if (_sending || _recording) return;
    final result = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: const [
        'jpg',
        'jpeg',
        'png',
        'gif',
        'webp',
        'pdf',
        'doc',
        'docx',
        'txt',
        'csv',
        'xls',
        'xlsx',
        'mp3',
        'm4a',
        'wav',
        'zip',
      ],
      withData: false,
    );
    if (result == null || result.files.isEmpty) return;
    final file = result.files.first;
    final path = file.path;
    if (path == null || path.isEmpty) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not read that file.')),
      );
      return;
    }

    setState(() => _sending = true);
    try {
      await context.read<ApiClient>().sendCareMedia(
            widget.conversationId,
            path,
            fileName: file.name,
          );
      await _load();
    } catch (err) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(err.toString())),
        );
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  List<_ThreadItem> _buildItems() {
    final items = <_ThreadItem>[];
    String? lastDay;
    for (final message in _messages) {
      final day = formatDayLabel(message.createdAt);
      if (day.isNotEmpty && day != lastDay) {
        items.add(_ThreadItem.day(day));
        lastDay = day;
      }
      items.add(_ThreadItem.message(message));
    }
    return items;
  }

  String _formatElapsed(int ms) {
    final total = (ms / 1000).floor();
    final m = total ~/ 60;
    final s = (total % 60).toString().padLeft(2, '0');
    return '$m:$s';
  }

  Future<void> _enrichConversationProfile() async {
    final current = _conversation;
    if (current == null) return;
    try {
      final partner = await context.read<ApiClient>().findCarePartner(
            userId: current.partnerUserId > 0 ? current.partnerUserId : null,
            fullName: current.partnerName,
          );
      if (partner == null || !mounted) return;
      setState(() {
        _conversation = current.withPartnerDetails(
          userId: partner.id,
          name: partner.fullName,
          phone: partner.phone,
          email: partner.email,
          role: partner.role,
          facilityName: partner.facilityName,
          wardName: partner.wardName,
          languagePref: partner.languagePref,
          isActive: partner.isActive,
        );
      });
    } catch (_) {}
  }

  Future<void> _openContactInfo() async {
    var info = _conversation ??
        CareThreadInfo(
          id: widget.conversationId,
          partnerUserId: 0,
          partnerName: widget.partnerName?.trim().isNotEmpty == true
              ? widget.partnerName!.trim()
              : 'Care partner',
          partnerRole: '',
        );

    final userId = context.read<AuthController>().user?.id ?? 0;
    info = info.forViewer(userId);

    // Always enrich from /care/partners so status / language / ward fill in
    // even when phone/email already came from the conversation payload.
    try {
      final partner = await context.read<ApiClient>().findCarePartner(
            userId: info.partnerUserId > 0 ? info.partnerUserId : null,
            fullName: info.partnerName,
          );
      if (partner != null) {
        info = info.withPartnerDetails(
          userId: partner.id,
          name: partner.fullName,
          phone: partner.phone,
          email: partner.email,
          role: partner.role,
          facilityName: partner.facilityName,
          wardName: partner.wardName,
          languagePref: partner.languagePref,
          isActive: partner.isActive,
        );
      }
    } catch (_) {}

    if (!mounted) return;
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ChatContactScreen(info: info),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final title = _conversation?.partnerName.trim().isNotEmpty == true
        ? _conversation!.partnerName.trim()
        : (widget.partnerName?.trim().isNotEmpty == true
            ? widget.partnerName!.trim()
            : 'Chat');
    final subtitle = _conversation?.roleLabel;

    return Scaffold(
      backgroundColor: ChatColors.wallpaper,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        elevation: 0.5,
        shadowColor: Colors.black26,
        titleSpacing: 0,
        leadingWidth: 40,
        title: InkWell(
          onTap: _openContactInfo,
          borderRadius: BorderRadius.circular(8),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 4, horizontal: 2),
            child: Row(
              children: [
                ChatAvatar(name: title, size: 36),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 16,
                          color: AppColors.ink,
                        ),
                      ),
                      Text(
                        subtitle ?? 'Tap for contact info',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: AppColors.muted,
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
      body: Column(
        children: [
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? Center(
                        child: Padding(
                          padding: const EdgeInsets.all(24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                _error!,
                                textAlign: TextAlign.center,
                                style:
                                    const TextStyle(color: AppColors.danger),
                              ),
                              const SizedBox(height: 12),
                              TextButton(
                                onPressed: () => _load(initial: true),
                                child: const Text('Retry'),
                              ),
                            ],
                          ),
                        ),
                      )
                    : _messages.isEmpty
                        ? const _EmptyThread()
                        : Builder(
                            builder: (context) {
                              final items = _buildItems();
                              final viewerId =
                                  context.read<AuthController>().user?.id ?? 0;
                              final motherUserId =
                                  _conversation?.motherUserId;
                              return ListView.builder(
                                controller: _scroll,
                                padding:
                                    const EdgeInsets.fromLTRB(10, 10, 10, 12),
                                itemCount: items.length,
                                itemBuilder: (context, index) {
                                  final item = items[index];
                                  if (item.dayLabel != null) {
                                    return _DayChip(label: item.dayLabel!);
                                  }
                                  final message = item.message!;
                                  return _Bubble(
                                    message: message,
                                    mine: message.isOnViewerSide(
                                      viewerId: viewerId,
                                      motherUserId: motherUserId,
                                    ),
                                    showSenderName: message.senderName
                                            .isNotEmpty &&
                                        message.senderUserId != viewerId &&
                                        !message.mine,
                                  );
                                },
                              );
                            },
                          ),
          ),
          _Composer(
            controller: _controller,
            focusNode: _focus,
            sending: _sending,
            recording: _recording,
            hasText: _hasText,
            recordLabel: _formatElapsed(_recordElapsedMs),
            onSend: _send,
            onStartRecording: _startRecording,
            onCancelRecording: _cancelRecording,
            onSendRecording: _stopAndSendRecording,
            onAttach: _pickAndSendAttachment,
          ),
        ],
      ),
    );
  }
}

class _ThreadItem {
  _ThreadItem.day(this.dayLabel) : message = null;
  _ThreadItem.message(this.message) : dayLabel = null;

  final String? dayLabel;
  final CareMessage? message;
}

class _DayChip extends StatelessWidget {
  const _DayChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Center(
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
          decoration: BoxDecoration(
            color: ChatColors.dayChip.withValues(alpha: 0.85),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Text(
            label,
            style: const TextStyle(
              color: AppColors.ink,
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ),
    );
  }
}

class _EmptyThread extends StatelessWidget {
  const _EmptyThread();

  @override
  Widget build(BuildContext context) {
    return const Center(
      child: Padding(
        padding: EdgeInsets.all(32),
        child: Text(
          'No messages yet.\nSay hello below.',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: AppColors.muted,
            height: 1.45,
            fontSize: 14,
          ),
        ),
      ),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({
    required this.message,
    required this.mine,
    required this.showSenderName,
  });

  final CareMessage message;
  final bool mine;
  final bool showSenderName;

  @override
  Widget build(BuildContext context) {
    final timeLabel = formatMessageClock(message.createdAt);
    final maxWidth = MediaQuery.of(context).size.width * 0.78;
    final hasMedia = message.isVoice || message.isImage || message.isFile;

    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: maxWidth),
        child: Container(
          margin: EdgeInsets.only(
            bottom: 4,
            left: mine ? 40 : 0,
            right: mine ? 0 : 40,
          ),
          padding: EdgeInsets.fromLTRB(
            hasMedia ? 6 : 10,
            hasMedia ? 6 : 7,
            hasMedia ? 6 : 10,
            5,
          ),
          decoration: BoxDecoration(
            color: mine ? ChatColors.bubbleMine : ChatColors.bubbleTheirs,
            borderRadius: BorderRadius.only(
              topLeft: const Radius.circular(14),
              topRight: const Radius.circular(14),
              bottomLeft: Radius.circular(mine ? 14 : 4),
              bottomRight: Radius.circular(mine ? 4 : 14),
            ),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.04),
                blurRadius: 2,
                offset: const Offset(0, 1),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              if (showSenderName) ...[
                Align(
                  alignment: Alignment.centerLeft,
                  child: Padding(
                    padding: const EdgeInsets.only(left: 4, top: 2, bottom: 2),
                    child: Text(
                      message.senderName,
                      style: const TextStyle(
                        color: AppColors.primary,
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
              ],
              if (hasMedia)
                CareAttachmentView(message: message)
              else
                Align(
                  alignment: Alignment.centerLeft,
                  child: Text(
                    message.body,
                    style: const TextStyle(
                      color: AppColors.ink,
                      height: 1.35,
                      fontSize: 15,
                    ),
                  ),
                ),
              if (timeLabel.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 2, right: 2),
                  child: Text(
                    timeLabel,
                    style: TextStyle(
                      color: AppColors.muted.withValues(alpha: 0.9),
                      fontSize: 10.5,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Composer extends StatelessWidget {
  const _Composer({
    required this.controller,
    required this.focusNode,
    required this.sending,
    required this.recording,
    required this.hasText,
    required this.recordLabel,
    required this.onSend,
    required this.onStartRecording,
    required this.onCancelRecording,
    required this.onSendRecording,
    required this.onAttach,
  });

  final TextEditingController controller;
  final FocusNode focusNode;
  final bool sending;
  final bool recording;
  final bool hasText;
  final String recordLabel;
  final VoidCallback onSend;
  final VoidCallback onStartRecording;
  final VoidCallback onCancelRecording;
  final VoidCallback onSendRecording;
  final VoidCallback onAttach;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: ChatColors.composerBg,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(6, 6, 6, 6),
          child: recording ? _recordingRow() : _composeRow(),
        ),
      ),
    );
  }

  Widget _recordingRow() {
    return Row(
      children: [
        IconButton(
          onPressed: sending ? null : onCancelRecording,
          icon: const Icon(Icons.delete_outline_rounded),
          color: AppColors.danger,
        ),
        Expanded(
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: BoxDecoration(
              color: AppColors.danger.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(24),
            ),
            child: Row(
              children: [
                Container(
                  width: 8,
                  height: 8,
                  decoration: const BoxDecoration(
                    color: AppColors.danger,
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 10),
                Text(
                  'Recording $recordLabel',
                  style: const TextStyle(
                    color: AppColors.danger,
                    fontWeight: FontWeight.w700,
                    fontSize: 14,
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(width: 4),
        _RoundAction(
          onPressed: sending ? null : onSendRecording,
          icon: sending ? null : Icons.send_rounded,
          loading: sending,
        ),
      ],
    );
  }

  Widget _composeRow() {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Expanded(
          child: Container(
            decoration: BoxDecoration(
              color: const Color(0xFFF3F4F6),
              borderRadius: BorderRadius.circular(24),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                IconButton(
                  onPressed: sending ? null : onAttach,
                  icon: const Icon(Icons.attach_file_rounded),
                  color: AppColors.muted,
                  visualDensity: VisualDensity.compact,
                ),
                Expanded(
                  child: TextField(
                    controller: controller,
                    focusNode: focusNode,
                    minLines: 1,
                    maxLines: 5,
                    enabled: !sending,
                    textCapitalization: TextCapitalization.sentences,
                    style: const TextStyle(fontSize: 15, height: 1.35),
                    decoration: const InputDecoration(
                      hintText: 'Message',
                      hintStyle: TextStyle(color: AppColors.muted),
                      border: InputBorder.none,
                      enabledBorder: InputBorder.none,
                      focusedBorder: InputBorder.none,
                      filled: false,
                      isDense: true,
                      contentPadding: EdgeInsets.symmetric(vertical: 12),
                    ),
                    onSubmitted: (_) => onSend(),
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(width: 6),
        _RoundAction(
          onPressed: sending
              ? null
              : (hasText ? onSend : onStartRecording),
          icon: sending
              ? null
              : (hasText ? Icons.send_rounded : Icons.mic_rounded),
          loading: sending,
        ),
      ],
    );
  }
}

class _RoundAction extends StatelessWidget {
  const _RoundAction({
    required this.onPressed,
    required this.icon,
    this.loading = false,
  });

  final VoidCallback? onPressed;
  final IconData? icon;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.primary,
      shape: const CircleBorder(),
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: onPressed,
        child: SizedBox(
          width: 44,
          height: 44,
          child: Center(
            child: loading
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2.2,
                      color: Colors.white,
                    ),
                  )
                : Icon(icon, color: Colors.white, size: 20),
          ),
        ),
      ),
    );
  }
}
