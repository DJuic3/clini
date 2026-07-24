import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'app_router.dart';
import 'config/app_config.dart';
import 'services/api_client.dart';
import 'services/app_preferences.dart';
import 'services/auth_controller.dart';
import 'services/unread_inbox_controller.dart';
import 'theme/app_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await AppConfig.init();
  await AppConfig.resolveApiBaseUrl();

  final session = SessionStore();
  final api = ApiClient(session);
  final auth = AuthController(api, session);
  final inbox = UnreadInboxController(api);
  final prefs = await AppPreferences.load();
  await auth.bootstrap();
  if (auth.isAuthenticated) {
    await inbox.refresh();
  }

  final router = createRouter(auth);

  runApp(
    MultiProvider(
      providers: [
        Provider.value(value: api),
        ChangeNotifierProvider.value(value: auth),
        ChangeNotifierProvider.value(value: prefs),
        ChangeNotifierProvider.value(value: inbox),
      ],
      child: CliniVoiceApp(router: router),
    ),
  );
}

class CliniVoiceApp extends StatefulWidget {
  const CliniVoiceApp({super.key, required this.router});

  final GoRouter router;

  @override
  State<CliniVoiceApp> createState() => _CliniVoiceAppState();
}

class _CliniVoiceAppState extends State<CliniVoiceApp> {
  AuthController? _auth;
  UnreadInboxController? _inbox;
  bool? _wasAuthenticated;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final auth = context.read<AuthController>();
    final inbox = context.read<UnreadInboxController>();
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
    } else if (!now && _wasAuthenticated == true) {
      inbox.clear();
    }
    _wasAuthenticated = now;
  }

  @override
  void dispose() {
    _auth?.removeListener(_onAuthChanged);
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
          child: child ?? const SizedBox.shrink(),
        );
      },
    );
  }
}
