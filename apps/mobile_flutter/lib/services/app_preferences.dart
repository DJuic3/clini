import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

class AppPreferences extends ChangeNotifier {
  AppPreferences(this._prefs);

  final SharedPreferences _prefs;

  static const _notificationsKey = 'pref_notifications_enabled';
  static const _sosConfirmKey = 'pref_sos_confirm';
  static const _largeTextKey = 'pref_large_text';
  static const _hapticsKey = 'pref_haptics';
  static const _quickHintsKey = 'pref_quick_hints';

  static Future<AppPreferences> load() async {
    final prefs = await SharedPreferences.getInstance();
    return AppPreferences(prefs);
  }

  bool get notificationsEnabled =>
      _prefs.getBool(_notificationsKey) ?? true;

  bool get confirmSos => _prefs.getBool(_sosConfirmKey) ?? true;

  bool get largeText => _prefs.getBool(_largeTextKey) ?? false;

  bool get hapticsEnabled => _prefs.getBool(_hapticsKey) ?? true;

  bool get showQuickHints => _prefs.getBool(_quickHintsKey) ?? true;

  /// Normal UI is slightly compact; Large text stays readable without ballooning.
  double get textScale => largeText ? 1.06 : 0.94;

  Future<void> setNotificationsEnabled(bool value) async {
    await _prefs.setBool(_notificationsKey, value);
    notifyListeners();
  }

  Future<void> setConfirmSos(bool value) async {
    await _prefs.setBool(_sosConfirmKey, value);
    notifyListeners();
  }

  Future<void> setLargeText(bool value) async {
    await _prefs.setBool(_largeTextKey, value);
    notifyListeners();
  }

  Future<void> setHapticsEnabled(bool value) async {
    await _prefs.setBool(_hapticsKey, value);
    notifyListeners();
  }

  Future<void> setShowQuickHints(bool value) async {
    await _prefs.setBool(_quickHintsKey, value);
    notifyListeners();
  }
}
