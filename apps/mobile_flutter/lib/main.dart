import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:workmanager/workmanager.dart';

import 'app_router.dart';
import 'config/app_config.dart';
import 'services/api_client.dart';
import 'services/app_preferences.dart';
import 'services/auth_controller.dart';
import 'services/local_notification_service.dart';
import 'services/notification_delivery_controller.dart';
import 'services/notification_toast_controller.dart';
import 'services/offline_controller.dart';
import 'services/unread_inbox_controller.dart';
import 'theme/app_theme.dart';
import 'widgets/notification_toast_host.dart';
import 'widgets/offline_banner.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await AppConfig.init();
  await AppConfig.resolveApiBaseUrl();
  await ensureBackgroundSessionReadable();

  try {
    await Workmanager().initialize(notificationBackgroundDispatcher);
  } catch (error, stack) {
    debugPrint('Workmanager unavailable: $error');
    debugPrintStack(stackTrace: stack);
  }
  try {
    await LocalNotificationService.instance.init();
  } catch (error, stack) {
    debugPrint('Local notifications unavailable: $error');
    debugPrintStack(stackTrace: stack);
  }

  final session = SessionStore();
  final api = ApiClient(session);
  final offline = OfflineController(api: api);
  await offline.start();
  final auth = AuthController(api, session);
  final inbox = UnreadInboxController(api);
  final prefs = await AppPreferences.load();
  final toasts = NotificationToastController();
  await auth.bootstrap();
  if (auth.isAuthenticated) {
    await inbox.refresh();
  }

  final router = createRouter(auth);
  final delivery = NotificationDeliveryController(
    api: api,
    inbox: inbox,
    prefs: prefs,
    toasts: toasts,
    navigate: (location) => router.push(location),
  );

  LocalNotificationService.instance.onTap = delivery.openFromPayload;

  if (auth.isAuthenticated && prefs.notificationsEnabled) {
    await delivery.start();
  }

  runApp(
    MultiProvider(
      providers: [
        Provider.value(value: api),
        ChangeNotifierProvider.value(value: offline),
        ChangeNotifierProvider.value(value: auth),
        ChangeNotifierProvider.value(value: prefs),
        ChangeNotifierProvider.value(value: inbox),
        ChangeNotifierProvider.value(value: toasts),
        Provider.value(value: delivery),
      ],
      child: CliniVoiceApp(router: router, delivery: delivery),
    ),
  );
}

class CliniVoiceApp extends StatefulWidget {
  const CliniVoiceApp({
    super.key,
    required this.router,
    required this.delivery,
  });

  final GoRouter router;
  final NotificationDeliveryController delivery;

  @override
  State<CliniVoiceApp> createState() => _CliniVoiceAppState();
}

class _CliniVoiceAppState extends State<CliniVoiceApp>
    with WidgetsBindingObserver {
  AuthController? _auth;
  UnreadInboxController? _inbox;
  OfflineController? _offline;
  bool? _wasAuthenticated;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final payload =
          await LocalNotificationService.instance.takeLaunchPayload();
      if (payload == null || !mounted) return;
      if (context.read<AuthController>().isAuthenticated) {
        widget.delivery.openFromPayload(payload);
      }
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _offline?.syncIfNeeded();
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final auth = context.read<AuthController>();
    final inbox = context.read<UnreadInboxController>();
    _offline = context.read<OfflineController>();
    if (!identical(_auth, auth)) {
      _auth?.removeListener(_onAuthChanged);
      _auth = auth;
      _inbox = inbox;
      _wasAuthenticated = auth.isAuthenticated;
      _auth!.addListener(_onAuthChanged);
    }
  }

  void _onAuthChanged() {
    final auth = _auth;
    final inbox = _inbox;
    if (auth == null || inbox == null) return;
    final now = auth.isAuthenticated;
    if (now && _wasAuthenticated != true) {
      inbox.refresh();
      widget.delivery.onAuthenticated();
      widget.delivery.start();
      // After sign-in, push any sickness/edits saved while offline.
      _offline?.syncIfNeeded();
    } else if (!now && _wasAuthenticated == true) {
      inbox.clear();
      widget.delivery.onLoggedOut();
      widget.delivery.stop();
    }
    _wasAuthenticated = now;
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _auth?.removeListener(_onAuthChanged);
    widget.delivery.stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final prefs = context.watch<AppPreferences>();
    return MaterialApp.router(
      title: 'CliniVoice AI',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      routerConfig: widget.router,
      builder: (context, child) {
        return MediaQuery(
          data: MediaQuery.of(context).copyWith(
            textScaler: TextScaler.linear(prefs.textScale),
          ),
          child: OfflineBannerHost(
            child: NotificationToastHost(
              child: child ?? const SizedBox.shrink(),
            ),
          ),
        );
      },
    );
  }
}
