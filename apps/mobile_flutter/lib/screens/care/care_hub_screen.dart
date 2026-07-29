import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../services/auth_controller.dart';
import '../../theme/app_theme.dart';
import '../notifications_screen.dart';
import '../shell_screen.dart';
import 'widgets/care_tile.dart';

class CareHubScreen extends StatelessWidget {
  const CareHubScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    return Scaffold(
      appBar: brandAppBar(context, 'Care & safety'),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Text(
            'Emergency help, safety support, and CliniVoice guidance.',
            style: TextStyle(color: AppColors.muted, height: 1.4),
          ),
          const SizedBox(height: 16),
          if (user?.isMother == true) ...[
            const SosButton(),
            const SizedBox(height: 10),
          ],
          CareTile(
            icon: Icons.smart_toy_outlined,
            title: 'CliniVoice Assistant',
            subtitle: 'Describe how you feel — get guidance on what to do',
            onTap: () => context.push('/care/assistant'),
          ),
          if (user?.canReportIncident == true) ...[
            CareTile(
              icon: Icons.support_agent,
              title: 'Request caregiver assistance',
              subtitle: 'Alert your linked caregiver and clinic team',
              onTap: () => context.push('/care/assistance'),
            ),
            CareTile(
              icon: Icons.shield_outlined,
              title: 'Report domestic abuse',
              subtitle: 'Confidential safety report for urgent support',
              tone: AppColors.danger,
              onTap: () => context.push('/care/abuse'),
            ),
          ],
          const SizedBox(height: 18),
          const Text(
            'Playground',
            style: TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 14.5,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 6),
          const Text(
            'Search the internet for health info and more.',
            style: TextStyle(color: AppColors.muted, fontSize: 12.5, height: 1.35),
          ),
          const SizedBox(height: 10),
          CareTile(
            icon: Icons.travel_explore_rounded,
            title: 'Open Playground',
            subtitle: 'Search anything online and get a clear answer',
            tone: const Color(0xFF0369A1),
            onTap: () => context.push('/care/playground'),
          ),
          const SizedBox(height: 18),
          const Text(
            'Feedback',
            style: TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 14.5,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 6),
          const Text(
            'Help improve CliniVoice for mothers and caregivers.',
            style: TextStyle(color: AppColors.muted, fontSize: 12.5, height: 1.35),
          ),
          const SizedBox(height: 10),
          CareTile(
            icon: Icons.lightbulb_outline_rounded,
            title: 'Suggestion box',
            subtitle: 'Share an idea, bug, or request with the team',
            tone: const Color(0xFFB54708),
            onTap: () => context.push('/suggestions'),
          ),
        ],
      ),
    );
  }
}
