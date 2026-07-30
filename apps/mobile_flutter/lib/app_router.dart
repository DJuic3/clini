import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'services/auth_controller.dart';
import 'models/models.dart';
import 'screens/care/care_screens.dart';
import 'screens/campaigns_screen.dart';
import 'screens/chat/chat_screens.dart';
import 'screens/children_screen.dart';
import 'screens/home_screen.dart';
import 'screens/login_screen.dart';
import 'screens/incident_detail_screen.dart';
import 'screens/notifications_screen.dart';
import 'screens/outbreaks_screen.dart';
import 'screens/patients_screen.dart';
import 'screens/ward_mother_detail_screen.dart';
import 'screens/profile_screen.dart';
import 'screens/result_screen.dart';
import 'screens/suggestion_box_screen.dart';
import 'screens/shell_screen.dart';
import 'screens/triage_screen.dart';
import 'screens/ward_detail_screen.dart';
import 'theme/app_theme.dart';
import 'widgets/brand_logo.dart';

GoRouter createRouter(AuthController auth) {
  return GoRouter(
    initialLocation: '/home',
    refreshListenable: auth,
    redirect: (context, state) {
      final loc = state.matchedLocation;
      final loggingIn = loc == '/login';
      final atRoot = loc == '/' || loc.isEmpty;

      if (auth.bootstrapping) return null;

      if (!auth.isAuthenticated) {
        return loggingIn ? null : '/login';
      }

      if (loggingIn || atRoot) return '/home';
      return null;
    },
    errorBuilder: (context, state) {
      return _RouteErrorScreen(error: state.error);
    },
    routes: [
      GoRoute(
        path: '/',
        redirect: (context, state) =>
            auth.isAuthenticated ? '/home' : '/login',
      ),
      GoRoute(
        path: '/login',
        builder: (context, state) => const LoginScreen(),
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return AppShell(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/home',
                builder: (context, state) => const HomeScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/children',
                builder: (context, state) => const ChildrenScreen(),
                routes: [
                  GoRoute(
                    path: ':childId',
                    builder: (context, state) {
                      final id = int.tryParse(state.pathParameters['childId'] ?? '') ?? 0;
                      return ChildDetailScreen(childId: id);
                    },
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/chat',
                builder: (context, state) => const ChatListScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/care',
                builder: (context, state) => const CareHubScreen(),
                routes: [
                  GoRoute(
                    path: 'assistant',
                    builder: (context, state) => const AssistantScreen(),
                  ),
                  GoRoute(
                    path: 'assistance',
                    builder: (context, state) => const AssistanceScreen(),
                  ),
                  GoRoute(
                    path: 'abuse',
                    builder: (context, state) => const AbuseReportScreen(),
                  ),
                  GoRoute(
                    path: 'sickness',
                    builder: (context, state) => const SicknessScreen(),
                  ),
                  GoRoute(
                    path: 'playground',
                    builder: (context, state) => const PlaygroundScreen(),
                  ),
                  GoRoute(
                    path: 'healthy-child',
                    builder: (context, state) => const MotherCareTipsScreen(),
                    routes: [
                      GoRoute(
                        path: 'new',
                        builder: (context, state) => const CreateCareTipScreen(),
                      ),
                      GoRoute(
                        path: ':tipId',
                        builder: (context, state) {
                          final tipId =
                              int.tryParse(state.pathParameters['tipId'] ?? '') ??
                                  0;
                          return MotherCareTipDetailScreen(tipId: tipId);
                        },
                      ),
                    ],
                  ),
                  GoRoute(
                    path: 'visits-vaccines',
                    builder: (context, state) => const VisitsVaccinesScreen(),
                    routes: [
                      GoRoute(
                        path: 'new',
                        builder: (context, state) =>
                            const CreateScheduleItemScreen(),
                      ),
                      GoRoute(
                        path: ':itemId',
                        builder: (context, state) {
                          final itemId = Uri.decodeComponent(
                            state.pathParameters['itemId'] ?? '',
                          );
                          final extra = state.extra;
                          final seed = extra is ChildScheduleItem ? extra : null;
                          return VisitsVaccinesDetailScreen(
                            itemId: itemId,
                            initialItem: seed,
                          );
                        },
                      ),
                    ],
                  ),
                  GoRoute(
                    path: 'pregnancy-videos',
                    builder: (context, state) =>
                        const PregnancyCareVideosScreen(),
                    routes: [
                      GoRoute(
                        path: ':videoId',
                        builder: (context, state) {
                          final videoId =
                              state.pathParameters['videoId'] ?? '';
                          return PregnancyVideoPlayerScreen(videoId: videoId);
                        },
                      ),
                    ],
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/profile',
                builder: (context, state) => const ProfileScreen(),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/chat/:conversationId',
        builder: (context, state) {
          final id = int.tryParse(
                state.pathParameters['conversationId'] ?? '',
              ) ??
              0;
          return ChatThreadScreen(
            conversationId: id,
            partnerName: state.extra as String?,
          );
        },
      ),
      GoRoute(
        path: '/notifications',
        builder: (context, state) {
          final focus = state.uri.queryParameters['focus'];
          return NotificationsScreen(
            focusCareAlerts: focus == 'care',
          );
        },
      ),
      GoRoute(
        path: '/incidents/:incidentId',
        builder: (context, state) {
          final id = int.tryParse(state.pathParameters['incidentId'] ?? '') ?? 0;
          return IncidentDetailScreen(incidentId: id);
        },
      ),
      GoRoute(
        path: '/suggestions',
        builder: (context, state) => const SuggestionBoxScreen(),
      ),
      GoRoute(
        path: '/campaigns',
        builder: (context, state) => const CampaignsScreen(),
      ),
      GoRoute(
        path: '/outbreaks',
        builder: (context, state) => const OutbreaksScreen(),
      ),
      GoRoute(
        path: '/ward',
        builder: (context, state) => const WardDetailScreen(),
      ),
      GoRoute(
        path: '/triage',
        builder: (context, state) {
          final patientUserId = int.tryParse(
            state.uri.queryParameters['patientUserId'] ?? '',
          );
          return TriageScreen(patientUserId: patientUserId);
        },
      ),
      GoRoute(
        path: '/result',
        builder: (context, state) {
          final extra = state.extra as Map<String, dynamic>? ?? const {};
          return ResultScreen(data: extra);
        },
      ),
      GoRoute(
        path: '/patients',
        builder: (context, state) => const PatientsScreen(),
        routes: [
          GoRoute(
            path: ':patientUserId',
            builder: (context, state) {
              final id = int.tryParse(
                    state.pathParameters['patientUserId'] ?? '',
                  ) ??
                  0;
              final extra = state.extra;
              final seed = extra is PatientSummary ? extra : null;
              return WardMotherDetailScreen(
                patientUserId: id,
                seed: seed,
              );
            },
          ),
        ],
      ),
    ],
  );
}

class _RouteErrorScreen extends StatelessWidget {
  const _RouteErrorScreen({this.error});

  final Exception? error;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.canvas,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const BrandLogo(size: 72, showShadow: false),
              const SizedBox(height: 24),
              const Text(
                'Page not found',
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                  color: AppColors.ink,
                ),
              ),
              const SizedBox(height: 10),
              const Text(
                'That screen is unavailable. Head back home to continue.',
                textAlign: TextAlign.center,
                style: TextStyle(color: AppColors.muted, height: 1.4),
              ),
              const SizedBox(height: 24),
              ElevatedButton(
                onPressed: () => context.go('/home'),
                child: const Text('Back to home'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
