import 'package:flutter/foundation.dart';

import '../config/app_config.dart';
import '../models/models.dart';
import 'api_client.dart';

class AuthController extends ChangeNotifier {
  AuthController(this._api, this._session);

  final ApiClient _api;
  final SessionStore _session;

  AuthUser? user;
  bool bootstrapping = true;
  String? error;

  bool get isAuthenticated => user != null;

  Future<void> bootstrap() async {
    bootstrapping = true;
    error = null;
    notifyListeners();
    try {
      final stored = await _session.getUser();
      if (stored == null) {
        user = null;
      } else {
        try {
          user = await _api.me();
      // Token refresh handled inside ApiClient.me()
        } catch (_) {
          user = stored;
        }
      }
    } finally {
      bootstrapping = false;
      notifyListeners();
    }
  }

  Future<bool> login({
    required String identifier,
    String? pin,
    String? password,
  }) async {
    error = null;
    notifyListeners();
    try {
      final result = await _api.login(
        identifier: identifier.trim(),
        pin: pin?.trim(),
        password: password?.trim(),
      );
      await _session.saveSession(result.token, result.user);
      user = result.user;
      notifyListeners();
      return true;
    } on ApiException catch (err) {
      error = err.message;
      notifyListeners();
      return false;
    } catch (_) {
      error =
          'Unable to reach the API at ${AppConfig.apiBaseUrl}. '
          'Check that the server is online and port ${AppConfig.serverPort} is reachable.';
      notifyListeners();
      return false;
    }
  }

  Future<void> logout() async {
    await _session.clear();
    user = null;
    notifyListeners();
  }

  Future<bool> updateProfile({
    required String fullName,
    String? phone,
    String? email,
    required String languagePref,
  }) async {
    error = null;
    try {
      user = await _api.updateProfile(
        fullName: fullName,
        phone: phone,
        email: email,
        languagePref: languagePref,
      );
      notifyListeners();
      return true;
    } on ApiException catch (err) {
      error = err.message;
      notifyListeners();
      return false;
    } catch (_) {
      error = 'Unable to update profile. Check your connection.';
      notifyListeners();
      return false;
    }
  }

  Future<bool> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    error = null;
    try {
      await _api.changePassword(
        currentPassword: currentPassword,
        newPassword: newPassword,
      );
      user = await _api.me();
      notifyListeners();
      return true;
    } on ApiException catch (err) {
      error = err.message;
      notifyListeners();
      return false;
    } catch (_) {
      error = 'Unable to change password. Check your connection.';
      notifyListeners();
      return false;
    }
  }

  Future<bool> changePin({
    required String currentPin,
    required String newPin,
  }) async {
    error = null;
    try {
      await _api.changePin(currentPin: currentPin, newPin: newPin);
      notifyListeners();
      return true;
    } on ApiException catch (err) {
      error = err.message;
      notifyListeners();
      return false;
    } catch (_) {
      error = 'Unable to change PIN. Check your connection.';
      notifyListeners();
      return false;
    }
  }
}
