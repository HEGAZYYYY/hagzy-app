import 'package:flutter/widgets.dart';

import 'social_auth_service_stub.dart'
    if (dart.library.js_interop) 'social_auth_service_web.dart';

class SocialAuthService {
  static Future<Map<String, dynamic>?> signInWithGoogle() => webGoogleSignIn();
  static Future<Map<String, dynamic>?> signInWithApple() => webAppleSignIn();
  static void signOut() => webSignOut();
  static void signOutWeb() => webSignOut();

  static Widget? buildWebGoogleSignInButton({
    required bool arabic,
    required bool darkMode,
    required ValueChanged<Map<String, dynamic>> onResult,
  }) =>
      buildWebGoogleButton(
        arabic: arabic,
        darkMode: darkMode,
        onResult: onResult,
      );
}
