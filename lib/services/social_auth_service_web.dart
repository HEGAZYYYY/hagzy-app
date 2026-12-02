import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:google_sign_in_platform_interface/google_sign_in_platform_interface.dart';
import 'package:google_sign_in_web/google_sign_in_web.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'supabase_config.dart';

const String kGoogleWebClientId = String.fromEnvironment(
  'GOOGLE_WEB_CLIENT_ID',
  defaultValue:
      '112586231867-1h3nmb49t5f0m970vt8mna0bfn9kvl9r.apps.googleusercontent.com',
);

Future<void>? _webGoogleInitFuture;

Future<void> _ensureWebGoogleInitialized() {
  return _webGoogleInitFuture ??= _initWebGoogle();
}

Future<void> _initWebGoogle() async {
  try {
    await GoogleSignIn.instance.initialize(
      clientId: kGoogleWebClientId,
    );
  } catch (e) {
    _webGoogleInitFuture = null;
    if (kDebugMode) debugPrint('GoogleSignIn web initialize note: $e');
  }
}

Map<String, dynamic> _accountToResult(GoogleSignInAccount account) {
  final idToken = account.authentication.idToken ?? '';
  return {
    'name': account.displayName ?? 'Hagzy Member',
    'email': account.email,
    'avatar': account.photoUrl ?? '',
    'token': idToken,
    'idToken': idToken,
    'providerId': account.id,
  };
}

Widget? buildWebGoogleButton({
  required bool arabic,
  required bool darkMode,
  required ValueChanged<Map<String, dynamic>> onResult,
}) {
  return _WebGoogleSignInButton(
    arabic: arabic,
    darkMode: darkMode,
    onResult: onResult,
  );
}

class _WebGoogleSignInButton extends StatefulWidget {
  const _WebGoogleSignInButton({
    required this.arabic,
    required this.darkMode,
    required this.onResult,
  });

  final bool arabic;
  final bool darkMode;
  final ValueChanged<Map<String, dynamic>> onResult;

  @override
  State<_WebGoogleSignInButton> createState() => _WebGoogleSignInButtonState();
}

class _WebGoogleSignInButtonState extends State<_WebGoogleSignInButton> {
  StreamSubscription<GoogleSignInAuthenticationEvent>? _authSub;

  @override
  void initState() {
    super.initState();
    unawaited(_ensureWebGoogleInitialized());
    _authSub = GoogleSignIn.instance.authenticationEvents.listen(
      (event) {
        if (!mounted) return;
        if (event is GoogleSignInAuthenticationEventSignIn) {
          widget.onResult(_accountToResult(event.user));
        }
      },
      onError: (Object error) {
        if (!mounted) return;
        if (error is GoogleSignInException &&
            error.code == GoogleSignInExceptionCode.canceled) {
          return;
        }
        widget.onResult({'error': error.toString()});
      },
    );
  }

  @override
  void dispose() {
    _authSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final platform = GoogleSignInPlatform.instance;
    if (platform is! GoogleSignInPlugin) {
      return const SizedBox.shrink();
    }
    return LayoutBuilder(
      builder: (context, constraints) {
        final rawWidth = constraints.maxWidth.isFinite && constraints.maxWidth > 0
            ? constraints.maxWidth
            : 360.0;
        final buttonWidth = rawWidth.clamp(220.0, 400.0).floorToDouble();
        final gsiButton = platform.renderButton(
          configuration: GSIButtonConfiguration(
            type: GSIButtonType.standard,
            theme: widget.darkMode
                ? GSIButtonTheme.filledBlack
                : GSIButtonTheme.outline,
            size: GSIButtonSize.large,
            text: GSIButtonText.continueWith,
            shape: GSIButtonShape.pill,
            logoAlignment: GSIButtonLogoAlignment.center,
            minimumWidth: buttonWidth,
            locale: widget.arabic ? 'ar' : 'en',
          ),
        );

        if (widget.darkMode) {
          return Container(
            height: 48,
            width: double.infinity,
            decoration: BoxDecoration(
              color: const Color(0xFF202124),
              borderRadius: BorderRadius.circular(24),
              border: Border.all(
                color: const Color(0xFF38342F),
                width: 1,
              ),
            ),
            clipBehavior: Clip.antiAlias,
            alignment: Alignment.center,
            child: gsiButton,
          );
        }

        return SizedBox(
          height: 44,
          width: double.infinity,
          child: Center(child: gsiButton),
        );
      },
    );
  }
}

Future<Map<String, dynamic>?> webGoogleSignIn() async {
  try {
    await _ensureWebGoogleInitialized();
    final future = GoogleSignIn.instance.attemptLightweightAuthentication();
    final account = future != null ? await future : null;
    if (account != null) {
      return _accountToResult(account);
    }
  } catch (e) {
    if (kDebugMode) debugPrint('Google GIS lightweight auth note: $e');
  }
  return {
    'error': 'Please click the Continue with Google button to sign in.',
  };
}

Future<Map<String, dynamic>?> webAppleSignIn() async {
  final client = supabaseClientOrNull;
  if (client == null) {
    return {'error': 'Supabase Auth is still initializing. Please tap again.'};
  }
  try {
    await client.auth.signInWithOAuth(
      OAuthProvider.apple,
      redirectTo: Uri.base.origin,
    );
    return {'redirecting': true};
  } catch (e) {
    if (kDebugMode) debugPrint('Supabase Apple OAuth error: $e');
    return {'error': e.toString()};
  }
}

void webSignOut() {
  try {
    GoogleSignIn.instance.signOut();
  } catch (_) {}
  try {
    supabaseClientOrNull?.auth.signOut();
  } catch (_) {}
}
