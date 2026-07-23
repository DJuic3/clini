import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'app_router.dart';
import 'services/api_client.dart';
import 'services/app_preferences.dart';
import 'services/auth_controller.dart';
import 'theme/app_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  final session = SessionStore();
  final api = ApiClient(session);
  final auth = AuthController(api, session);
  final prefs = await AppPreferences.load();
  await auth.bootstrap();

  final router = createRouter(auth);

  runApp(
    MultiProvider(
      providers: [
        Provider.value(value: api),
        ChangeNotifierProvider.value(value: auth),
        ChangeNotifierProvider.value(value: prefs),
      ],
      child: CliniVoiceApp(router: router),
    ),
  );
}

class CliniVoiceApp extends StatelessWidget {
  const CliniVoiceApp({super.key, required this.router});

  final GoRouter router;

  @override
  Widget build(BuildContext context) {
    final prefs = context.watch<AppPreferences>();
    return MaterialApp.router(
      title: 'CliniVoice AI',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      routerConfig: router,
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
