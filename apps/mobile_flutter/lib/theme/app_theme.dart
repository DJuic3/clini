import 'package:flutter/material.dart';

class AppColors {
  static const ink = Color(0xFF102A43);
  static const muted = Color(0xFF627D98);
  static const primary = Color(0xFF0F766E);
  static const primaryDark = Color(0xFF0B5F59);
  static const card = Color(0xFFFFFFFF);
  static const border = Color(0xFFD9E2EC);
  static const danger = Color(0xFFB42318);
  static const warn = Color(0xFFB54708);
  static const ok = Color(0xFF027A48);
  static const canvas = Color(0xFFF5FAF8);
}

/// Shared type scale — keep screen copy on these sizes for consistency.
class AppText {
  static const display = TextStyle(
    fontSize: 22,
    fontWeight: FontWeight.w800,
    height: 1.2,
    color: AppColors.ink,
  );
  static const title = TextStyle(
    fontSize: 18,
    fontWeight: FontWeight.w800,
    height: 1.25,
    color: AppColors.ink,
  );
  static const section = TextStyle(
    fontSize: 15,
    fontWeight: FontWeight.w800,
    height: 1.3,
    color: AppColors.ink,
  );
  static const body = TextStyle(
    fontSize: 14,
    fontWeight: FontWeight.w500,
    height: 1.4,
    color: AppColors.ink,
  );
  static const bodyMuted = TextStyle(
    fontSize: 13,
    fontWeight: FontWeight.w500,
    height: 1.4,
    color: AppColors.muted,
  );
  static const caption = TextStyle(
    fontSize: 12,
    fontWeight: FontWeight.w600,
    height: 1.35,
    color: AppColors.muted,
  );
  static const label = TextStyle(
    fontSize: 12.5,
    fontWeight: FontWeight.w700,
    height: 1.3,
    color: AppColors.muted,
  );
}

class AppTheme {
  static ThemeData light() {
    final base = ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: AppColors.primary,
        primary: AppColors.primary,
        surface: AppColors.canvas,
      ),
      scaffoldBackgroundColor: AppColors.canvas,
    );

    final textTheme = base.textTheme
        .copyWith(
          displayLarge: AppText.display.copyWith(fontSize: 24),
          displayMedium: AppText.display,
          displaySmall: AppText.title,
          headlineLarge: AppText.display,
          headlineMedium: AppText.title,
          headlineSmall: AppText.section,
          titleLarge: AppText.title,
          titleMedium: AppText.section,
          titleSmall: AppText.label.copyWith(color: AppColors.ink),
          bodyLarge: AppText.body.copyWith(fontSize: 15),
          bodyMedium: AppText.body,
          bodySmall: AppText.caption,
          labelLarge: AppText.section.copyWith(fontSize: 14),
          labelMedium: AppText.label,
          labelSmall: AppText.caption.copyWith(fontSize: 11),
        )
        .apply(
          bodyColor: AppColors.ink,
          displayColor: AppColors.ink,
        );

    return base.copyWith(
      textTheme: textTheme,
      primaryTextTheme: textTheme,
      appBarTheme: AppBarTheme(
        backgroundColor: AppColors.canvas,
        foregroundColor: AppColors.ink,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: AppText.section.copyWith(fontSize: 16),
        toolbarTextStyle: AppText.body,
      ),
      listTileTheme: const ListTileThemeData(
        titleTextStyle: TextStyle(
          fontSize: 14.5,
          fontWeight: FontWeight.w700,
          color: AppColors.ink,
        ),
        subtitleTextStyle: TextStyle(
          fontSize: 12.5,
          height: 1.35,
          color: AppColors.muted,
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: AppColors.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: AppColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: AppColors.primary, width: 1.5),
        ),
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        hintStyle: AppText.bodyMuted,
        labelStyle: AppText.label,
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: AppColors.primary,
          foregroundColor: Colors.white,
          minimumSize: const Size.fromHeight(46),
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.ink,
          minimumSize: const Size.fromHeight(46),
          side: const BorderSide(color: AppColors.border),
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            fontSize: 11.5,
            fontWeight: selected ? FontWeight.w700 : FontWeight.w600,
          );
        }),
      ),
      cardTheme: CardThemeData(
        color: AppColors.card,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: const BorderSide(color: AppColors.border),
        ),
      ),
    );
  }
}
