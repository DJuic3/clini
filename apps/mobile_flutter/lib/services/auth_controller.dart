import 'package:flutter/foundation.dart';

import '../config/app_config.dart';
import '../models/models.dart';
import 'api_client.dart';

class AuthController extends ChangeNotifier {
  AuthController(this._api, this._session) {
    _api.onUnauthorized = _handleUnauthorized;
  }

  final ApiClient _api;
  final SessionStore _session;

  AuthUser? user;
  bool bootstrapping = true;
  bool switchingServer = false;
  String? error;

  bool get isAuthenticated => user != null;

  Future<void> _handleUnauthorized() async {
    await _session.clear();
    user = null;
    error =
        'Session for this server expired. Sign in again (each server keeps its own login).';
    notifyListeners();
  }

  Future<void> bootstrap() async {
    bootstrapping = true;
    error = null;
    notifyListeners();
    try {
      await _session.migrateLegacySessionIfNeeded();
      await _loadSessionForCurrentServer();
    } finally {
      bootstrapping = false;
      notifyListeners();
    }
  }

  Future<void> _loadSessionForCurrentServer() async {
    final stored = await _session.getUser();
    if (stored == null) {
      user = null;
      return;
    }

    Future<AuthUser?> fetchMe() async {
      try {
        return await _api.me();
      } on AuthException {
        rethrow;
      } on ApiException catch (err) {
        final message = err.message.toLowerCase();
        if (message.contains('token') ||
            message.contains('unauthorized') ||
            message.contains('sign in')) {
          rethrow;
        }
        return null;
      } catch (_) {
        return null;
      }
    }

    try {
      final fresh = await fetchMe();
      if (fresh != null) {
        user = fresh;
        error = null;
        final token = await _session.getToken();
        if (token != null && token.isNotEmpty) {
          await _session.saveSession(token, fresh);
        }
        return;
      }

      // Brief network blip on cold start — retry once before using cache.
      await Future<void>.delayed(const Duration(milliseconds: 600));
      final retry = await fetchMe();
      if (retry != null) {
        user = retry;
        error = null;
        final token = await _session.getToken();
        if (token != null && token.isNotEmpty) {
          await _session.saveSession(token, retry);
        }
        return;
      }

      user = stored;
      final token = await _session.getToken();
      if (token != null && token.isNotEmpty) {
        await _session.saveSession(token, stored);
      }
    } on AuthException catch (err) {
      await _session.clear();
      user = null;
      error = err.message;
    } on ApiException catch (err) {
      await _session.clear();
      user = null;
      error = err.message;
    }
  }

  /// Switch API server. Restores that server's saved session if present.
  Future<bool> switchServer(String serverId) async {
    if (AppConfig.apiBaseUrlOverride.isNotEmpty) return false;
    if (serverId == AppConfig.selectedServerId && !switchingServer) {
      return isAuthenticated;
    }

    switchingServer = true;
    error = null;
    notifyListeners();
    try {
      await AppConfig.switchServer(serverId);
      await _loadSessionForCurrentServer();
      notifyListeners();
      return isAuthenticated;
    } catch (err) {
      error = 'Could not switch server: $err';
      notifyListeners();
      return false;
    } finally {
      switchingServer = false;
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
      // Re-resolve in case local API just came online.
      AppConfig.resetResolvedApiBaseUrl();
      await AppConfig.resolveApiBaseUrl();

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
          'Unable to reach ${AppConfig.selectedServer.label} at ${AppConfig.apiBaseUrl}.';
      notifyListeners();
      return false;
    }
  }

  Future<void> logout() async {
    await _session.clear();
    user = null;
    error = null;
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
      final token = await _session.getToken();
      if (token != null && user != null) {
        await _session.saveSession(token, user!);
      }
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

  Future<bool> uploadAvatar(String filePath) async {
    error = null;
    try {
      user = await _api.uploadAvatar(filePath);
      notifyListeners();
      return true;
    } on ApiException catch (err) {
      error = err.message;
      notifyListeners();
      return false;
    } catch (_) {
      error = 'Unable to upload photo. Check your connection.';
      notifyListeners();
      return false;
    }
  }

  Future<bool> removeAvatar() async {
    error = null;
    try {
      user = await _api.removeAvatar();
      notifyListeners();
      return true;
    } on ApiException catch (err) {
      error = err.message;
      notifyListeners();
      return false;
    } catch (_) {
      error = 'Unable to remove photo. Check your connection.';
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
