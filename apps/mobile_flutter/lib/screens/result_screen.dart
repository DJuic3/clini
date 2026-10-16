import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../theme/app_theme.dart';

class ResultScreen extends StatelessWidget {
  const ResultScreen({super.key, required this.data});

  final Map<String, dynamic> data;

  @override
  Widget build(BuildContext context) {
    final riskLevel = (data['riskLevel'] as String?) ?? 'low';
    final score = (data['score'] as num?) ?? 0;
    final action = (data['action'] as String?) ?? '';
    final rationale = (data['rationale'] as String?) ?? '';
    final protocols = (data['protocols'] as List<dynamic>? ?? const [])
        .map((value) => value.toString())
        .toList();
    final encounterId = data['encounterId'];
    final referralId = data['referralId'];
    final queuedOffline = data['queuedOffline'] == true;

    final bannerColor = switch (riskLevel) {
      'high' => const Color(0xFFFEE4E2),
      'medium' => const Color(0xFFFFEAD5),
      _ => const Color(0xFFD1FADF),
    };

    return Scaffold(
      appBar: AppBar(title: const Text('Assessment result')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          if (queuedOffline) ...[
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
                  Icon(Icons.cloud_upload_outlined, color: Color(0xFFB45309)),
                  SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Saved on this phone while offline. It will upload automatically when you have internet (or next time you open the app online).',
                      style: TextStyle(
                        color: Color(0xFF9A3412),
                        fontWeight: FontWeight.w600,
                        height: 1.35,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
          ],
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: bannerColor,
              borderRadius: BorderRadius.circular(18),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Risk level',
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    color: AppColors.muted,
                  ),
                ),
                Text(
                  riskLevel.toUpperCase(),
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w900,
                    color: AppColors.ink,
                  ),
                ),
                Text(
                  'Score ${score.toStringAsFixed(2)} · Action: ${action.replaceAll('_', ' ')}',
                  style: const TextStyle(
                    color: AppColors.ink,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Recommendation',
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(rationale, style: const TextStyle(height: 1.4)),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Protocol guidance',
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 8),
                  ...protocols.map(
                    (snippet) => Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Text('• $snippet', style: const TextStyle(height: 1.4)),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          Text(
            'Encounter #$encounterId${referralId != null ? ' · Referral #$referralId' : ''}',
            style: const TextStyle(color: AppColors.muted),
          ),
          const SizedBox(height: 20),
          ElevatedButton(
            onPressed: () => context.go('/home'),
            child: const Text('Back to home'),
          ),
        ],
      ),
    );
  }
}
