import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../models/auth/auth_user.dart';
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
    final isCaregiver = user?.isCaregiver == true;
    final isMother = user?.isMother == true;

    return Scaffold(
      appBar: brandAppBar(
        context,
        isCaregiver && !isMother ? 'Care toolkit' : 'Care & safety',
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text(
            _introCopy(user),
            style: const TextStyle(color: AppColors.muted, height: 1.4),
          ),
          const SizedBox(height: 16),
          if (isMother) ...[
            const SosButton(),
            const SizedBox(height: 10),
            CareTile(
              icon: Icons.favorite_rounded,
              title: 'Health and Child Care',
              subtitle: 'Tips to keep your child healthy, clean, and fit',
              tone: const Color(0xFF0F766E),
              onTap: () => context.push('/care/healthy-child'),
            ),
            CareTile(
              icon: Icons.event_available_rounded,
              title: 'Visits & vaccines',
              subtitle: 'Scheduled clinic visits, immunizations, and reminders',
              tone: const Color(0xFF0369A1),
              onTap: () => context.push('/care/visits-vaccines'),
            ),
            CareTile(
              icon: Icons.play_circle_outline_rounded,
              title: 'Pregnancy care videos',
              subtitle: 'Watch pregnancy health, care, and exercise videos',
              tone: const Color(0xFF9D174D),
              onTap: () => context.push('/care/pregnancy-videos'),
            ),
          ],
          if (isCaregiver && !isMother) ...[
            CareTile(
              icon: Icons.favorite_rounded,
              title: 'Health and Child Care',
              subtitle: 'Browse tips and publish guidance for mothers',
              tone: const Color(0xFF0F766E),
              onTap: () => context.push('/care/healthy-child'),
            ),
            CareTile(
              icon: Icons.event_available_rounded,
              title: 'Visits & vaccines',
              subtitle: 'View and schedule visits for children in your wards',
              tone: const Color(0xFF0369A1),
              onTap: () => context.push('/care/visits-vaccines'),
            ),
            if (user?.canReadPatients == true)
              CareTile(
                icon: Icons.groups_rounded,
                title: 'Ward mothers',
                subtitle: 'Open linked patients and start triage',
                tone: AppColors.primaryDark,
                onTap: () => context.push('/patients'),
              ),
            CareTile(
              icon: Icons.notifications_active_rounded,
              title: 'Care alerts',
              subtitle: 'SOS, assistance requests, and clinic reminders',
              tone: AppColors.warn,
              onTap: () => context.push('/notifications?focus=care'),
            ),
          ],
          CareTile(
            icon: Icons.smart_toy_outlined,
            title: 'CliniVoice Assistant',
            subtitle: isCaregiver && !isMother
                ? 'Get guidance while supporting mothers and children'
                : 'Describe how you feel — get guidance on what to do',
            onTap: () => context.push('/care/assistant'),
          ),
          if (isMother && user?.canReportIncident == true) ...[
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

  String _introCopy(AuthUser? user) {
    if (user?.isCaregiver == true && user?.isMother != true) {
      return 'Support linked mothers and children — tips, schedules, alerts, and guidance.';
    }
    return 'Emergency help, safety support, and CliniVoice guidance.';
  }
}
