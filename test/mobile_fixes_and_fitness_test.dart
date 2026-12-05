import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hagzy_app/features/merchant_portal/category_templates.dart';
import 'package:hagzy_app/hagzy_api.dart';
import 'package:hagzy_app/main.dart';
import 'package:hagzy_app/screens/book_tab.dart';
import 'package:hagzy_app/screens/home_tab.dart';
import 'package:hagzy_app/screens/smooth_venue_editor.dart';
import 'package:hagzy_app/screens/unified_payment_screen.dart';
import 'package:hagzy_app/theme/hagzy_theme.dart';
import 'package:hagzy_app/widgets/hagzy_brand.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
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
    'Mobile Bookings tab stays on Bookings and never redirects back to Explore/venue',
    (tester) async {
      final padelVenue = Venue(
        id: 'ven_mob_padel',
        name: 'Mobile Padel Arena',
        location: 'New Cairo',
        type: VenueType.sports,
        depositPercent: 25,
        openHour: 8,
        closeHour: 23,
        items: [
          VenueItem(
            id: 'unit_m1',
            name: 'Court 1',
            kind: 'Padel',
            hourlyRate: 300,
          ),
        ],
      );

      final booking = Booking(
        id: 'bk_mob_unique_1',
        venueId: padelVenue.id,
        itemId: padelVenue.items.first.id,
        customer: 'Mazen',
        startsAt: DateTime.now().add(const Duration(hours: 3)),
        durationMinutes: 60,
        price: 300,
        dueNow: 75,
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        holdExpiresAt: DateTime.now().add(const Duration(minutes: 14)),
      );

      SharedPreferences.setMockInitialValues({
        kStorageKey: jsonEncode({
          'venues': [padelVenue.toJson()],
          'bookings': [booking.toJson()],
        }),
        'hagzy_customer_profile_v1': jsonEncode({
          'name': 'Mazen',
          'email': 'mazen@example.com',
          'phone': '01011223344',
          'isSignedIn': true,
          'token': 'test-token-123',
        }),
        'hagzy_customer_wallet_balance': 500.0,
      });

      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(const HagzyApp());
      await tester.pumpAndSettle();

      // Zero Hagzy Wallet / concierge_wallet_pill on Home
      expect(find.byKey(const Key('concierge_wallet_pill')), findsNothing);
      expect(find.text('Hagzy Wallet'), findsNothing);

      // Scroll vertical HomeTab feed to venue -> tap jumps to Explore (tab 1) and expands venue
      final homeFeedFinder = find.descendant(
        of: find.byType(HomeTab),
        matching: find.byType(Scrollable),
      ).first;
      await tester.scrollUntilVisible(
        find.text('Mobile Padel Arena'),
        200,
        scrollable: homeFeedFinder,
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Mobile Padel Arena').first);
      await tester.pumpAndSettle();
      expect(find.byType(ReservationQuote), findsOneWidget);

      // Now tap Bookings tab on mobile FloatingDock -> MUST stay on Bookings (tab 2)
      await tester.tap(find.text('Bookings').last);
      await tester.pumpAndSettle();
      await tester.pump(const Duration(milliseconds: 400));
      await tester.pumpAndSettle();

      expect(find.text('Your Bookings'), findsOneWidget);
      expect(find.byType(ReservationQuote), findsNothing);
      expect(find.text('Hagzy Wallet'), findsNothing);
      expect(find.text('Booking Credits'), findsNothing);

      // Tap Home then Bookings across non-adjacent tab index (0 -> 2)
      await tester.tap(find.text('Home').last);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Bookings').last);
      await tester.pumpAndSettle();
      await tester.pump(const Duration(milliseconds: 400));
      await tester.pumpAndSettle();

      expect(find.text('Your Bookings'), findsOneWidget);
      expect(find.byType(ReservationQuote), findsNothing);
    },
  );

  testWidgets(
    'UnifiedPaymentScreen renders high-contrast spinning Volt HagzyBrandLoader in waiting state',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final mockApi = HagzyApi(
        baseUrl: 'https://api.example.com',
        client: MockClient((request) async {
          if (request.url.path.endsWith('/api/payments/intent')) {
            return http.Response(
              jsonEncode({
                'intentId': 'pi_spin_1',
                'booking_id': 'bk_spin_1',
                'user_id': 'usr_1',
                'payment_method': 'INSTAPAY',
                'receiver_wallet': 'club@instapay',
                'expected_sender_identifier': 'mazen@instapay',
                'expected_amount': 100.0,
                'status': 'AWAITING_TRANSFER',
                'expires_at': DateTime.now()
                    .add(const Duration(minutes: 14))
                    .toIso8601String(),
              }),
              200,
            );
          }
          return http.Response(jsonEncode({'status': 'AWAITING_TRANSFER'}), 200);
        }),
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: UnifiedPaymentScreen(
            bookingId: 'bk_spin_1',
            amount: 100,
            arabic: false,
            initialMethod: 'instapay',
            receiverIpa: 'club@instapay',
            receiverWallet: '01012345678',
            api: mockApi,
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextFormField).first, 'mazen');
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Create Payment Request'),
        150,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(find.text('Create Payment Request'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Create Payment Request'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 250));

      expect(find.text('Waiting for payment transfer...'), findsOneWidget);
      final loader = tester.widget<HagzyBrandLoader>(
        find.byKey(const ValueKey<String>('payment_wait_brand_loader')),
      );
      expect(loader.variant, HagzyBrandVariant.volt);

      // Unmount cleanly so internal 1s/2.5s timers cancel on dispose without pending errors
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpAndSettle();
    },
  );

  testWidgets(
    'Gym & Personal Trainers section renders across Home, BookTab, SmoothVenueEditor & templates',
    (tester) async {
      final gymVenue = Venue.fromJson({
        'id': 'ven_iron_gym',
        'name': 'Iron Peak Gym',
        'location': 'New Cairo',
        'type': 'gym',
        'depositPercent': 25,
        'openHour': 6,
        'closeHour': 23,
        'items': [
          {
            'id': 'unit_day',
            'name': 'Full Gym Day Pass',
            'kind': 'Gym Pass',
            'hourlyRate': 150,
          },
        ],
      });
      final ptVenue = Venue.fromJson({
        'id': 'ven_coach_ali',
        'name': 'Coach Ali Studio',
        'location': 'Maadi',
        'type': 'personal_trainer',
        'depositPercent': 30,
        'openHour': 7,
        'closeHour': 22,
        'items': [
          {
            'id': 'unit_pt',
            'name': '1-on-1 PT Session',
            'kind': 'Personal Trainer',
            'hourlyRate': 350,
          },
        ],
      });

      expect(gymVenue.type, VenueType.fitness);
      expect(gymVenue.effectiveSubCategories, contains('gym'));
      expect(ptVenue.type, VenueType.fitness);
      expect(ptVenue.effectiveSubCategories, contains('personal_trainer'));

      expect(
        CategoryTemplates.getTemplateUnitsForCategory(
          category: 'gym',
          venueId: 'v1',
        ),
        isNotEmpty,
      );
      expect(
        CategoryTemplates.getTemplateUnitsForCategory(
          category: 'personal_trainer',
          venueId: 'v2',
        ),
        isNotEmpty,
      );

      VenueType? clickedCategory;
      tester.view.physicalSize = const Size(430, 1200);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: Scaffold(
            body: HomeTab(
              venues: [gymVenue, ptVenue],
              bookings: const [],
              arabic: false,
              currentArea: kAllEgyptAreas,
              onChooseArea: () {},
              onExploreCategory: (t) => clickedCategory = t,
              onExploreAll: () {},
              onExploreSearch: () {},
              onExploreMap: () {},
              onSelectVenue: (_) {},
              onOpenBookings: () {},
              onOpenProfile: () {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(
        find.byKey(const Key('home_portal_fitness')),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.byKey(const Key('home_portal_fitness')), findsOneWidget);
      await tester.tap(find.byKey(const Key('home_portal_fitness')));
      await tester.pumpAndSettle();
      expect(clickedCategory, VenueType.fitness);

      // BookTab shows Gym & Personal Trainers category & subcategories
      tester.view.physicalSize = const Size(900, 1200);
      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: Scaffold(
            body: BookTab(
              venues: [gymVenue, ptVenue],
              bookings: const [],
              arabic: false,
              initialCategory: VenueType.fitness,
              embeddedInShell: true,
              onBook: (_, __, ___) {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Gym & Personal Trainers'), findsWidgets);
      expect(find.text('Gyms & Day Passes'), findsOneWidget);
      expect(find.text('Personal Trainers'), findsOneWidget);

      // SmoothVenueEditorDialog shows Gym & Fitness + Personal Trainer chips
      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: Scaffold(
            body: SmoothVenueEditorDialog(
              initialType: VenueType.fitness,
              isArabic: false,
              onSaved: (_) {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.textContaining('Gym & Fitness'), findsOneWidget);
      expect(find.textContaining('Personal Trainer'), findsOneWidget);
    },
  );
}
