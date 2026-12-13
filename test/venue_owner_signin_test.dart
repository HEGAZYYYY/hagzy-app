import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hagzy_app/main.dart';
import 'package:hagzy_app/theme/hagzy_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() {
    kDarkMode.value = false;
    kAppLanguage.value = 'EN';
  });

  tearDown(() {
    kDarkMode.value = false;
    kAppLanguage.value = 'EN';
  });

  testWidgets(
    'Venue owner sign-in renders modern Warm Human UI, category tiles, validation & navigation in dark mode at 390x844',
    (tester) async {
      SharedPreferences.setMockInitialValues({
        kDarkModeStorageKey: true,
        'hagzy_customer_profile_v1': jsonEncode({
          'name': 'Mohamed Owner',
          'email': 'owner@example.com',
          'phone': '01012345678',
          'isSignedIn': true,
          'token': 'test-token-owner',
          'partnerStatus': 'none',
        }),
      });

      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(const HagzyApp(initialMode: 'adminLogin'));
      await tester.pumpAndSettle();

      // Header badge and Welcome step in dark mode
      expect(find.text('HAGZY PARTNERS'), findsOneWidget);
      expect(find.text('Become a Hagzy Venue Owner?'), findsOneWidget);
      expect(find.text('Yes, I want to be a Venue Owner'), findsOneWidget);
      expect(find.text('No, return to Customer App'), findsOneWidget);
      expect(
        find.text('Already an Owner? Sign in with Owner Password'),
        findsOneWidget,
      );

      // Ensure legacy Material DropdownButtonFormField is gone
      expect(find.byType(DropdownButtonFormField<String>), findsNothing);

      // Navigate into request form
      await tester.tap(find.text('Yes, I want to be a Venue Owner'));
      await tester.pumpAndSettle();

      expect(find.text('Request Your Venue Dashboard'), findsOneWidget);
      expect(find.text('Padel / Football'), findsOneWidget);
      expect(find.text('Salon / Barber'), findsOneWidget);
      expect(find.text('PlayStation / Lounge'), findsOneWidget);
      expect(find.text('Workspace / Studio'), findsOneWidget);
      expect(find.text('Gym & Fitness Club'), findsOneWidget);
      expect(find.text('Personal Trainer (PT)'), findsOneWidget);

      // Select Gym & Fitness Club then Personal Trainer (PT)
      await tester.ensureVisible(find.text('Gym & Fitness Club'));
      await tester.tap(find.text('Gym & Fitness Club'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Personal Trainer (PT)'));
      await tester.pumpAndSettle();

      // Enter 1-char venue name and verify client-side validation matches backend (>= 2 chars)
      final venueField = find.widgetWithText(TextField, 'Venue Name *');
      await tester.ensureVisible(venueField);
      await tester.enterText(venueField, 'A');
      await tester.pumpAndSettle();

      final submitBtn = find.text('Submit Request for Verification');
      await tester.ensureVisible(submitBtn);
      await tester.tap(submitBtn);
      await tester.pumpAndSettle();

      expect(
        find.text('Please enter a venue name (at least 2 characters).'),
        findsOneWidget,
      );

      // Tap Back button to return to Welcome step
      final backBtn = find.text('Back');
      await tester.ensureVisible(backBtn);
      await tester.tap(backBtn);
      await tester.pumpAndSettle();

      expect(find.text('Become a Hagzy Venue Owner?'), findsOneWidget);

      // Open Owner Password Sign In and navigate back
      await tester.ensureVisible(
        find.text('Already an Owner? Sign in with Owner Password'),
      );
      await tester.tap(
        find.text('Already an Owner? Sign in with Owner Password'),
      );
      await tester.pumpAndSettle();

      expect(find.text('Owner Password Sign In'), findsOneWidget);
      expect(find.text('Sign In to Owner Portal'), findsOneWidget);

      await tester.ensureVisible(find.text('← Other Sign-In Methods'));
      await tester.tap(find.text('← Other Sign-In Methods'));
      await tester.pumpAndSettle();

      expect(find.text('Become a Hagzy Venue Owner?'), findsOneWidget);
    },
  );

  testWidgets(
    'Signed-out venue owner sign-in renders OTP and Password options cleanly in light mode at 390x844',
    (tester) async {
      SharedPreferences.setMockInitialValues({
        kDarkModeStorageKey: false,
      });

      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(const HagzyApp(initialMode: 'adminLogin'));
      await tester.pumpAndSettle();

      expect(find.text('HAGZY PARTNERS'), findsOneWidget);
      expect(find.text('Continue with Email or Phone OTP'), findsOneWidget);
      expect(find.text('Sign in with Owner Password'), findsOneWidget);

      await tester.tap(find.text('Continue with Email or Phone OTP'));
      await tester.pumpAndSettle();

      expect(find.text('Email or Phone Login'), findsOneWidget);
      expect(find.text('Send Verification Code'), findsOneWidget);

      await tester.tap(find.byIcon(Icons.close_rounded));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Sign in with Owner Password'));
      await tester.pumpAndSettle();
      expect(find.text('Owner Password Sign In'), findsOneWidget);
      expect(find.text('Sign In to Owner Portal'), findsOneWidget);

      // App Store reviewer credentials (reviewer@hagzy.app / 123456) must unlock Owner Portal cleanly
      await tester.enterText(
        find.widgetWithText(TextField, 'Owner Email'),
        'reviewer@hagzy.app',
      );
      await tester.enterText(
        find.widgetWithText(TextField, 'Password'),
        '123456',
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Sign In to Owner Portal'));
      await tester.pumpAndSettle();

      expect(find.text('Invalid credentials'), findsNothing);
      expect(find.text('POS timeline'), findsWidgets);
    },
  );
}
