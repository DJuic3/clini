import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../models/models.dart';
import '../../services/api_client.dart';
import '../../services/auth_controller.dart';
import '../../theme/app_theme.dart';
import 'chat_avatar.dart';
import 'chat_format.dart';

class ChatListScreen extends StatefulWidget {
  const ChatListScreen({super.key});

  @override
  State<ChatListScreen> createState() => _ChatListScreenState();
}

class _ChatListScreenState extends State<ChatListScreen> {
  late Future<_ChatHomeData> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<_ChatHomeData> _load() async {
    final api = context.read<ApiClient>();
    final conversations = await api.listConversations();
    final partners = await api.listCarePartners();
    return _ChatHomeData(conversations: conversations, partners: partners);
  }

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    await next;
  }

  Future<void> _startChat(CarePartner partner) async {
    final api = context.read<ApiClient>();
    final id = await api.openConversation(partner.id);
    if (!mounted) return;
    context.push('/chat/$id', extra: partner.fullName);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: const Text(
          'Chats',
          style: TextStyle(
            fontWeight: FontWeight.w700,
            fontSize: 20,
            color: AppColors.ink,
          ),
        ),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: _reload,
            icon: const Icon(Icons.refresh_rounded, color: AppColors.muted),
          ),
        ],
      ),
      body: FutureBuilder<_ChatHomeData>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.wifi_off_rounded,
                        size: 40, color: AppColors.danger),
                    const SizedBox(height: 12),
                    Text(
                      snapshot.error.toString(),
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: AppColors.danger),
                    ),
                    const SizedBox(height: 16),
                    TextButton(onPressed: _reload, child: const Text('Retry')),
                  ],
                ),
              ),
            );
          }

          final data = snapshot.data!;
          final rows = <Widget>[];
          final user = context.watch<AuthController>().user;
          final isCaregiver =
              user?.isCaregiver == true && user?.isMother != true;

          if (data.conversations.isEmpty && data.partners.isEmpty) {
            rows.add(
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 48, 24, 24),
                child: Column(
                  children: [
                    const Icon(Icons.chat_bubble_outline_rounded,
                        size: 48, color: AppColors.muted),
                    const SizedBox(height: 12),
                    const Text(
                      'No chats yet',
                      style: TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 16,
                        color: AppColors.ink,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      isCaregiver
                          ? 'When mothers are linked to you by the clinic, you can message them here.'
                          : 'Ask your clinic to link a caregiver so you can message them here.',
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: AppColors.muted, height: 1.4),
                    ),
                  ],
                ),
              ),
            );
          }

          for (final conversation in data.conversations) {
            rows.add(
              _ChatRow(
                name: conversation.partnerName,
                subtitle: (conversation.lastBody ?? '').trim().isEmpty
                    ? 'Tap to open chat'
                    : conversation.lastBody!.trim(),
                time: formatChatTime(conversation.lastMessageAt),
                onTap: () => context.push(
                  '/chat/${conversation.id}',
                  extra: conversation.partnerName,
                ),
              ),
            );
          }

          // Partners not already in an open conversation.
          final openNames = data.conversations
              .map((c) => c.partnerName.toLowerCase())
              .toSet();
          final newPartners = data.partners
              .where((p) => !openNames.contains(p.fullName.toLowerCase()))
              .toList();

          if (newPartners.isNotEmpty) {
            rows.add(
              const Padding(
                padding: EdgeInsets.fromLTRB(16, 16, 16, 6),
                child: Text(
                  'Start a chat',
                  style: TextStyle(
                    color: AppColors.muted,
                    fontWeight: FontWeight.w700,
                    fontSize: 12.5,
                  ),
                ),
              ),
            );
            for (final partner in newPartners) {
              final role = partner.role.isEmpty
                  ? 'Care partner'
                  : '${partner.role[0].toUpperCase()}${partner.role.substring(1)}';
              rows.add(
                _ChatRow(
                  name: partner.fullName,
                  subtitle: partner.phone?.isNotEmpty == true
                      ? partner.phone!
                      : role,
                  time: '',
                  onTap: () => _startChat(partner),
                ),
              );
            }
          }

          return RefreshIndicator(
            color: AppColors.primary,
            onRefresh: _reload,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              children: rows,
            ),
          );
        },
      ),
    );
  }
}

class _ChatRow extends StatelessWidget {
  const _ChatRow({
    required this.name,
    required this.subtitle,
    required this.time,
    required this.onTap,
  });

  final String name;
  final String subtitle;
  final String time;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        child: Row(
          children: [
            ChatAvatar(name: name, size: 52),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 15.5,
                            color: AppColors.ink,
                          ),
                        ),
                      ),
                      if (time.isNotEmpty)
                        Text(
                          time,
                          style: const TextStyle(
                            color: AppColors.muted,
                            fontSize: 12,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 3),
                  Text(
                    subtitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: AppColors.muted,
                      fontSize: 13.5,
                      height: 1.3,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ChatHomeData {
  _ChatHomeData({required this.conversations, required this.partners});

  final List<CareConversation> conversations;
  final List<CarePartner> partners;
}
