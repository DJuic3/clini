import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:speech_to_text/speech_to_text.dart';

import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/auth_controller.dart';
import '../../theme/app_theme.dart';

class AssistantScreen extends StatefulWidget {
  const AssistantScreen({super.key});

  @override
  State<AssistantScreen> createState() => _AssistantScreenState();
}

class _AssistantScreenState extends State<AssistantScreen> {
  /// One auto-greeting per app session (not every time the screen opens).
  static bool _greetedThisSession = false;

  final _question = TextEditingController();
  final _scroll = ScrollController();
  final _speech = SpeechToText();
  final _messages = <_ChatTurn>[];

  bool _loading = false;
  bool _speechReady = false;
  bool _listening = false;
  String? _error;
  String _interim = '';

  @override
  void initState() {
    super.initState();
    if (!_greetedThisSession) {
      _greetedThisSession = true;
      _messages.add(
        _ChatTurn.greeting(
          'Hello — I am CliniVoice Assistant. Tell me how you or your child '
          'are feeling by typing or tapping the mic, and I will suggest what '
          'might be wrong and what to do next.',
        ),
      );
    }
    _initSpeech();
  }

  Future<void> _initSpeech() async {
    final ready = await _speech.initialize(
      onError: (error) {
        if (!mounted) return;
        setState(() {
          _listening = false;
          _error = error.errorMsg.isEmpty
              ? 'Voice input failed. Please try again.'
              : error.errorMsg;
        });
      },
      onStatus: (status) {
        if (!mounted) return;
        if (status == 'done' || status == 'notListening') {
          setState(() => _listening = false);
        }
      },
    );
    if (!mounted) return;
    setState(() => _speechReady = ready);
  }

  @override
  void dispose() {
    if (_listening) {
      _speech.stop();
    }
    _question.dispose();
    _scroll.dispose();
    super.dispose();
  }

  String _localeId() {
    final pref =
        context.read<AuthController>().user?.languagePref.toLowerCase() ?? 'en';
    switch (pref) {
      case 'sn':
        return 'en_ZW';
      case 'nd':
        return 'en_ZW';
      default:
        return 'en_US';
    }
  }

  Future<void> _toggleListening() async {
    if (_loading) return;
    final localeId = _localeId();

    if (_listening) {
      await _speech.stop();
      if (!mounted) return;
      setState(() => _listening = false);
      final spoken = '${_question.text} $_interim'.trim().replaceAll(RegExp(r'\s+'), ' ');
      if (spoken.length >= 2) {
        _question.text = spoken;
        _interim = '';
        await _ask(inputSource: 'voice');
      }
      return;
    }

    if (!_speechReady) {
      await _initSpeech();
      if (!mounted) return;
      if (!_speechReady) {
        setState(() {
          _error =
              'Voice input is not available on this device. Please type instead.';
        });
        return;
      }
    }

    setState(() {
      _error = null;
      _interim = '';
      _listening = true;
    });

    await _speech.listen(
      onResult: (result) {
        if (!mounted) return;
        setState(() {
          if (result.finalResult) {
            _question.text = result.recognizedWords;
            _question.selection = TextSelection.collapsed(
              offset: _question.text.length,
            );
            _interim = '';
          } else {
            _interim = result.recognizedWords;
          }
        });
      },
      listenOptions: SpeechListenOptions(
        partialResults: true,
        cancelOnError: true,
        listenMode: ListenMode.confirmation,
        listenFor: const Duration(seconds: 45),
        pauseFor: const Duration(seconds: 3),
        localeId: localeId,
      ),
    );
  }

  Future<void> _ask({String inputSource = 'typed'}) async {
    final text = '${_question.text} $_interim'.trim().replaceAll(RegExp(r'\s+'), ' ');
    if (text.length < 2 || _loading) return;
    final api = context.read<ApiClient>();

    if (_listening) {
      await _speech.stop();
    }
    if (!mounted) return;

    setState(() {
      _loading = true;
      _listening = false;
      _error = null;
      _interim = '';
      _messages.add(_ChatTurn.user(text));
      _question.clear();
    });
    _scrollToBottom();

    try {
      final reply = await api.askAssistant(
        text,
        inputSource: inputSource,
      );
      if (!mounted) return;
      setState(() {
        _messages.add(_ChatTurn.assistant(reply));
      });
      _scrollToBottom();
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _error = err.toString();
        _messages.add(
          _ChatTurn.assistantError(
            'I could not assess that right now. Please try again.',
          ),
        );
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scroll.hasClients) return;
      _scroll.animateTo(
        _scroll.position.maxScrollExtent,
        duration: const Duration(milliseconds: 280),
        curve: Curves.easeOut,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    final displayText = _interim.isEmpty
        ? null
        : (_question.text.trim().isEmpty
            ? _interim
            : '${_question.text.trim()} $_interim');

    return Scaffold(
      appBar: AppBar(title: const Text('CliniVoice Assistant')),
      body: Column(
        children: [
          Expanded(
            child: ListView(
              controller: _scroll,
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
              children: [
                const Text(
                  'Describe how you or your child are feeling by typing or speaking. CliniVoice suggests what might be wrong and what to do next.',
                  style: TextStyle(color: AppColors.muted, height: 1.4),
                ),
                const SizedBox(height: 14),
                for (final turn in _messages) ...[
                  _MessageBubble(turn: turn),
                  const SizedBox(height: 10),
                ],
                if (_listening)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 8),
                    child: Row(
                      children: [
                        Icon(Icons.mic, color: AppColors.danger, size: 18),
                        SizedBox(width: 8),
                        Text(
                          'Listening… tap the mic again when finished',
                          style: TextStyle(color: AppColors.muted),
                        ),
                      ],
                    ),
                  ),
                if (_loading)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 8),
                    child: Row(
                      children: [
                        SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        ),
                        SizedBox(width: 10),
                        Text(
                          'Assessing…',
                          style: TextStyle(color: AppColors.muted),
                        ),
                      ],
                    ),
                  ),
                if (_error != null)
                  Text(_error!, style: const TextStyle(color: AppColors.danger)),
              ],
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
              child: Row(
                children: [
                  IconButton.filled(
                    onPressed: _loading ? null : _toggleListening,
                    style: IconButton.styleFrom(
                      backgroundColor:
                          _listening ? AppColors.danger : AppColors.primaryDark,
                      foregroundColor: Colors.white,
                    ),
                    icon: Icon(_listening ? Icons.stop_rounded : Icons.mic_rounded),
                    tooltip: _listening ? 'Stop and send' : 'Speak',
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: _question,
                      minLines: 1,
                      maxLines: 4,
                      enabled: !_listening && !_loading,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _ask(),
                      decoration: InputDecoration(
                        hintText: _listening
                            ? 'Listening…'
                            : 'How are you feeling?',
                        helperText: displayText,
                        helperMaxLines: 3,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    onPressed: _loading || _listening
                        ? null
                        : () => _ask(),
                    style: IconButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: Colors.white,
                    ),
                    icon: const Icon(Icons.send_rounded),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ChatTurn {
  _ChatTurn._({
    required this.isUser,
    required this.text,
    this.reply,
  });

  factory _ChatTurn.user(String text) =>
      _ChatTurn._(isUser: true, text: text);

  factory _ChatTurn.greeting(String text) =>
      _ChatTurn._(isUser: false, text: text);

  factory _ChatTurn.assistant(AssistantReply reply) => _ChatTurn._(
        isUser: false,
        text: reply.answer,
        reply: reply,
      );

  factory _ChatTurn.assistantError(String text) =>
      _ChatTurn._(isUser: false, text: text);

  final bool isUser;
  final String text;
  final AssistantReply? reply;
}

class _MessageBubble extends StatelessWidget {
  const _MessageBubble({required this.turn});

  final _ChatTurn turn;

  Color _urgencyColor(String? urgency) {
    switch (urgency) {
      case 'high':
        return AppColors.danger;
      case 'medium':
        return AppColors.warn;
      default:
        return AppColors.primary;
    }
  }

  @override
  Widget build(BuildContext context) {
    final align =
        turn.isUser ? CrossAxisAlignment.end : CrossAxisAlignment.start;
    final reply = turn.reply;
    final maxWidth = MediaQuery.sizeOf(context).width * 0.92;

    if (turn.isUser) {
      return Column(
        crossAxisAlignment: align,
        children: [
          Container(
            constraints: BoxConstraints(maxWidth: maxWidth),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: BoxDecoration(
              color: AppColors.primary,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Text(
              turn.text,
              style: const TextStyle(color: Colors.white, height: 1.4),
            ),
          ),
        ],
      );
    }

    if (reply == null) {
      return Column(
        crossAxisAlignment: align,
        children: [
          Container(
            constraints: BoxConstraints(maxWidth: maxWidth),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.border),
            ),
            child: Text(
              turn.text,
              style: const TextStyle(color: AppColors.ink, height: 1.4),
            ),
          ),
        ],
      );
    }

    final urgency = reply.urgency ?? 'low';
    final urgencyColor = _urgencyColor(urgency);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: double.infinity,
          constraints: BoxConstraints(maxWidth: maxWidth),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: urgencyColor.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      '${urgency[0].toUpperCase()}${urgency.substring(1)} urgency',
                      style: TextStyle(
                        color: urgencyColor,
                        fontWeight: FontWeight.w800,
                        fontSize: 12,
                      ),
                    ),
                  ),
                ],
              ),
              if ((reply.possibleProblem ?? '').trim().isNotEmpty) ...[
                const SizedBox(height: 12),
                const Text(
                  'Possible problem',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  reply.possibleProblem!,
                  style: const TextStyle(color: AppColors.ink, height: 1.4),
                ),
              ],
              const SizedBox(height: 12),
              const Text(
                'Guidance',
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  color: AppColors.ink,
                  fontSize: 13,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                reply.answer,
                style: const TextStyle(color: AppColors.ink, height: 1.4),
              ),
              if (reply.detectedSymptoms.isNotEmpty) ...[
                const SizedBox(height: 12),
                const Text(
                  'Symptoms noticed',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  reply.detectedSymptoms.join(', '),
                  style: const TextStyle(color: AppColors.muted, height: 1.35),
                ),
              ],
            ],
          ),
        ),
        if (reply.nextAction.trim().isNotEmpty) ...[
          const SizedBox(height: 8),
          Container(
            width: double.infinity,
            constraints: BoxConstraints(maxWidth: maxWidth),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: BoxDecoration(
              color: AppColors.primary.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(14),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'What you should do',
                  style: TextStyle(
                    color: AppColors.primaryDark,
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  reply.nextAction,
                  style: const TextStyle(
                    color: AppColors.primaryDark,
                    height: 1.35,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        ],
        if (reply.redFlags.isNotEmpty) ...[
          const SizedBox(height: 8),
          Container(
            width: double.infinity,
            constraints: BoxConstraints(maxWidth: maxWidth),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: BoxDecoration(
              color: AppColors.danger.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(14),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Watch for',
                  style: TextStyle(
                    color: AppColors.danger,
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  reply.redFlags.join(', '),
                  style: const TextStyle(
                    color: AppColors.danger,
                    height: 1.35,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        ],
        if ((reply.disclaimer ?? '').trim().isNotEmpty) ...[
          const SizedBox(height: 8),
          Text(
            reply.disclaimer!,
            style: const TextStyle(
              color: AppColors.muted,
              fontSize: 11.5,
              height: 1.35,
            ),
          ),
        ],
      ],
    );
  }
}
