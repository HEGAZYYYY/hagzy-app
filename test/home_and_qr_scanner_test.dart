import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hagzy_app/main.dart';
import 'package:hagzy_app/screens/admin_workspace.dart';
import 'package:hagzy_app/screens/book_tab.dart';
import 'package:hagzy_app/screens/home_tab.dart';
import 'package:hagzy_app/theme/hagzy_theme.dart';
import 'package:hagzy_app/widgets/common_widgets.dart';
import 'package:hagzy_app/widgets/partner_qr_scanner.dart';
import 'package:hagzy_app/widgets/qr_pass_modal.dart';
import 'package:qr_flutter/qr_flutter.dart';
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

  List<Venue> sampleVenues() => [
        Venue(
          id: 'v-sports-1',
          name: 'Smash Padel Tagamoa',
          location: 'Cairo',
          type: VenueType.sports,
          openHour: 0,
          closeHour: 24,
          depositPercent: 25,
          items: [
            VenueItem(
              id: 'court-1',
              name: 'Court 1',
              kind: 'Padel',
              hourlyRate: 400,
            ),
          ],
        ),
        Venue(
          id: 'v-salon-1',
          name: 'Gentleman Barber',
          location: 'Cairo',
          type: VenueType.salon,
          openHour: 0,
          closeHour: 24,
          depositPercent: 25,
          items: [
            VenueItem(
              id: 'chair-1',
              name: 'VIP Chair 1',
              kind: 'Barber Chair',
              hourlyRate: 200,
            ),
          ],
        ),
        Venue(
          id: 'v-lounge-1',
          name: 'Bunker PS5 Lounge',
          location: 'Cairo',
          type: VenueType.lounge,
          openHour: 0,
          closeHour: 24,
          depositPercent: 25,
          items: [
            VenueItem(
              id: 'room-1',
              name: 'PS5 Suite 1',
              kind: 'PS5 Room',
              hourlyRate: 180,
            ),
          ],
        ),
        Venue(
          id: 'v-ws-1',
          name: 'Hive Study Hub',
          location: 'Cairo',
          type: VenueType.workspace,
          openHour: 0,
          closeHour: 24,
          depositPercent: 25,
          items: [
            VenueItem(
              id: 'desk-1',
              name: 'Focus Desk',
              kind: 'Desk',
              hourlyRate: 100,
            ),
          ],
        ),
      ];

  testWidgets(
      'HomeTab renders greeting & 2x2 category portals and jumping lands on Explore pre-filtered',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final venues = sampleVenues();
    SharedPreferences.setMockInitialValues({
      'hagzy_customer_profile_v1': jsonEncode({
        'name': 'Mohamed Hegazy',
        'email': 'mohamed@hagzy.app',
        'phone': '01012345678',
        'isSignedIn': true,
        'token': 'tok-home-1',
      }),
      'hagzy_app_data_v1': jsonEncode({
        'venues': venues.map((v) => v.toJson()).toList(),
        'bookings': <dynamic>[],
      }),
      'hagzy_customer_area': 'Cairo',
    });

    await tester.pumpWidget(const HagzyApp());
    await tester.pumpAndSettle();

    // HomeTab is Tab 0
    expect(find.byType(HomeTab), findsOneWidget);
    expect(find.text('Welcome back, Mohamed'), findsOneWidget);
    expect(find.byKey(const Key('home_portal_sports')), findsOneWidget);
    expect(find.byKey(const Key('home_portal_salon')), findsOneWidget);
    expect(find.byKey(const Key('home_portal_lounge')), findsOneWidget);
    expect(find.byKey(const Key('home_portal_workspace')), findsOneWidget);
    expect(find.text('1/1'), findsNWidgets(4));

    // Verify Active Promo Codes rail renders on HomeTab and copies on tap
    final homeScrollable = find
        .descendant(
          of: find.byType(HomeTab),
          matching: find.byWidgetPredicate(
            (w) => w is Scrollable && w.axisDirection == AxisDirection.down,
          ),
        )
        .first;
    final promoCard = find.byKey(const Key('home_promo_card_HAGZY50'));
    await tester.scrollUntilVisible(
      promoCard,
      200,
      scrollable: homeScrollable,
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('home_promos_section')), findsOneWidget);
    expect(find.text('HAGZY50'), findsOneWidget);
    await tester.tap(promoCard);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));
    expect(
      find.text('Promo code HAGZY50 copied — apply it at checkout!'),
      findsOneWidget,
    );

    // Scroll back up and tap Grooming portal -> jumps to Tab 1 (Explore / BookTab) pre-filtered to salon
    await tester.scrollUntilVisible(
      find.byKey(const Key('home_portal_salon')),
      -200,
      scrollable: homeScrollable,
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('home_portal_salon')));
    await tester.pumpAndSettle();

    final dock = tester.widget<FloatingDock>(find.byType(FloatingDock));
    expect(dock.selectedIndex, 1);
    expect(find.byType(BookTab), findsOneWidget);
    expect(find.text('Gentleman Barber'), findsOneWidget);
    expect(find.text('Smash Padel Tagamoa'), findsNothing);
  });

  testWidgets(
      'HomeTab 1-tap Next-Up QR Pass opens HagzyQrPassDialog directly and syncs live check-in',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final venues = sampleVenues();
    final booking = Booking(
      id: 'bk_home_qr_1',
      venueId: venues.first.id,
      itemId: venues.first.items.first.id,
      customer: 'Mohamed Hegazy',
      startsAt: DateTime.now().add(const Duration(hours: 2)),
      durationMinutes: 60,
      price: 400,
      dueNow: 0,
      actualPaidAmount: 400,
      status: 'confirmed',
      paymentStatus: 'paid',
      qrSignature: 'sig_hmac_abc123',
      qrCheckInUrl:
          'https://hagzy.shop/partner?scanBooking=bk_home_qr_1&sig=sig_hmac_abc123',
    );
    final liveNotifier = ValueNotifier<List<Booking>>([booking]);
    addTearDown(liveNotifier.dispose);

    await tester.pumpWidget(
      MaterialApp(
        theme: HagzyTheme.lightTheme(),
        home: Scaffold(
          body: HomeTab(
            venues: venues,
            bookings: [booking],
            bookingsListenable: liveNotifier,
            arabic: false,
            currentArea: 'Cairo',
            isSignedIn: true,
            customerName: 'Mohamed Hegazy',
            walletBalance: 500,
            onChooseArea: () {},
            onExploreCategory: (_) {},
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

    final qrBtn = find.byKey(const Key('home_show_qr_btn'));
    expect(qrBtn, findsOneWidget);
    await tester.tap(qrBtn);
    await tester.pumpAndSettle();

    expect(find.byType(HagzyQrPassDialog), findsOneWidget);
    expect(find.byType(QrImageView), findsOneWidget);
    expect(find.text('VERIFIED PASS'), findsOneWidget);
    expect(find.text('Deposit Paid'), findsOneWidget);
    expect(find.text('Due at Venue'), findsOneWidget);
    expect(find.text('Paid in Full'), findsOneWidget);

    // Emit live checked_in update while modal is open
    liveNotifier.value = [
      booking.copyWith(
        checkedIn: true,
        status: 'checked_in',
        checkedInAt: DateTime.now(),
      ),
    ];
    await tester.pumpAndSettle();

    expect(find.byType(HagzyAnimatedCheckmark), findsOneWidget);
    expect(find.text('CHECKED IN ✓'), findsWidgets);
  });

  group('PartnerQrScannerSheet', () {
    Booking confirmedBooking({
      double paid = 400,
      bool checkedIn = false,
    }) =>
        Booking(
          id: 'bk_scan_1',
          venueId: 'v-sports-1',
          itemId: 'court-1',
          customer: 'Karim Adel',
          startsAt: DateTime.now().add(const Duration(hours: 1)),
          durationMinutes: 60,
          price: 400,
          dueNow: 400 - paid,
          actualPaidAmount: paid,
          status: checkedIn ? 'checked_in' : 'confirmed',
          paymentStatus: 'paid',
          checkedIn: checkedIn,
          checkedInAt: checkedIn ? DateTime.now() : null,
          qrSignature: 'valid_sig_123',
        );

    testWidgets(
        'Auto 1-step check-in succeeds immediately when remainingDue == 0 and resets on Scan Next Guest',
        (tester) async {
      void Function(String)? emitScan;
      String? checkedInId;
      String? checkedInSig;

      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: Scaffold(
            body: PartnerQrScannerSheet(
              arabic: false,
              isSheet: false,
              scannerWidgetBuilder: (context, onDetect) {
                emitScan = onDetect;
                return const SizedBox(key: Key('mock_camera_feed'));
              },
              onVerifyBookingQr: (id, sig) async => {
                'signatureVerified': true,
                'booking': {
                  ...confirmedBooking(paid: 400).toJson(),
                  'unitName': 'Court 1',
                },
                'financialSummary': {
                  'totalPrice': 400,
                  'paidAmount': 400,
                  'remainingDue': 0,
                },
              },
              onCheckInBooking: (id, sig) async {
                checkedInId = id;
                checkedInSig = sig;
              },
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('mock_camera_feed')), findsOneWidget);
      emitScan!('https://hagzy.shop/partner?scanBooking=bk_scan_1&sig=valid_sig_123');
      await tester.pumpAndSettle();

      expect(checkedInId, 'bk_scan_1');
      expect(checkedInSig, 'valid_sig_123');
      expect(find.byKey(const Key('partner_qr_checked_in_card')), findsOneWidget);
      expect(find.byType(HagzyAnimatedCheckmark), findsOneWidget);
      expect(find.text('VERIFIED HMAC PASS'), findsOneWidget);

      await tester.tap(find.text('Scan Next Guest'));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('mock_camera_feed')), findsOneWidget);
    });

    testWidgets(
        'Pauses on Collect Remaining Balance when remainingDue > 0 and checks in on confirmation tap',
        (tester) async {
      void Function(String)? emitScan;
      String? checkedInId;

      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: Scaffold(
            body: PartnerQrScannerSheet(
              arabic: false,
              isSheet: false,
              scannerWidgetBuilder: (context, onDetect) {
                emitScan = onDetect;
                return const SizedBox(key: Key('mock_camera_feed'));
              },
              onVerifyBookingQr: (id, sig) async => {
                'signatureVerified': true,
                'booking': confirmedBooking(paid: 100).toJson(),
                'financialSummary': {
                  'totalPrice': 400,
                  'paidAmount': 100,
                  'remainingDue': 300,
                },
              },
              onCheckInBooking: (id, sig) async {
                checkedInId = id;
              },
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      emitScan!('https://hagzy.shop/partner?scanBooking=bk_scan_1&sig=valid_sig_123');
      await tester.pumpAndSettle();

      expect(checkedInId, isNull);
      expect(find.byKey(const Key('partner_qr_collect_balance_card')),
          findsOneWidget);
      expect(find.text('300 EGP'), findsOneWidget);

      await tester.tap(find.byKey(const Key('partner_qr_collected_checkin_btn')));
      await tester.pumpAndSettle();

      expect(checkedInId, 'bk_scan_1');
      expect(find.byKey(const Key('partner_qr_checked_in_card')), findsOneWidget);
    });

    testWidgets('Shows Already Checked In info card for previously admitted booking',
        (tester) async {
      void Function(String)? emitScan;
      var checkInCalls = 0;

      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: Scaffold(
            body: PartnerQrScannerSheet(
              arabic: false,
              isSheet: false,
              scannerWidgetBuilder: (context, onDetect) {
                emitScan = onDetect;
                return const SizedBox();
              },
              onVerifyBookingQr: (id, sig) async => {
                'signatureVerified': true,
                'booking': confirmedBooking(paid: 400, checkedIn: true).toJson(),
                'financialSummary': {
                  'totalPrice': 400,
                  'paidAmount': 400,
                  'remainingDue': 0,
                },
              },
              onCheckInBooking: (_, __) async => checkInCalls++,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      emitScan!('bk_scan_1');
      await tester.pumpAndSettle();

      expect(checkInCalls, 0);
      expect(find.byKey(const Key('partner_qr_already_checked_in_card')),
          findsOneWidget);
      expect(find.text('Already Checked In'), findsOneWidget);
    });

    testWidgets('Shows tampered/403 verification error state and recovers on Try Again',
        (tester) async {
      void Function(String)? emitScan;

      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: Scaffold(
            body: PartnerQrScannerSheet(
              arabic: false,
              isSheet: false,
              scannerWidgetBuilder: (context, onDetect) {
                emitScan = onDetect;
                return const SizedBox(key: Key('mock_camera_feed'));
              },
              onVerifyBookingQr: (id, sig) async {
                throw Exception('Invalid or tampered QR check-in signature');
              },
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      emitScan!('https://hagzy.shop/partner?scanBooking=bk_scan_1&sig=bad');
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('partner_qr_error_card')), findsOneWidget);
      expect(find.textContaining('Invalid or tampered QR check-in signature'),
          findsOneWidget);

      await tester.tap(find.text('Try Again'));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('mock_camera_feed')), findsOneWidget);
    });

    testWidgets('Manual ID / URL lookup fallback verifies and checks in cleanly',
        (tester) async {
      String? checkedInId;

      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: Scaffold(
            body: PartnerQrScannerSheet(
              arabic: false,
              isSheet: false,
              startInManualMode: true,
              onVerifyBookingQr: (id, sig) async => {
                'signatureVerified': false,
                'booking': confirmedBooking(paid: 400).toJson(),
                'financialSummary': {
                  'totalPrice': 400,
                  'paidAmount': 400,
                  'remainingDue': 0,
                },
              },
              onCheckInBooking: (id, sig) async => checkedInId = id,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(
          find.byKey(const Key('partner_qr_manual_input')), 'bk_scan_1');
      await tester.tap(find.byKey(const Key('partner_qr_manual_submit')));
      await tester.pumpAndSettle();

      expect(checkedInId, 'bk_scan_1');
      expect(find.byKey(const Key('partner_qr_checked_in_card')), findsOneWidget);
    });
  });

  test('Color audit: zero legacy emerald or cool Tailwind slate colors in screens/features',
      () {
    final forbidden = RegExp(
      r'0xFF(059669|047857|10B981|064E3B|062E24|6EE7B7|0F172A|1E293B|334155|475569|64748B|94A3B8|CBD5E1|E2E8F0|F8FAFC|F1F5F9|26262F|2D2D38|1A1A24|0B131E)|Colors\.(indigoAccent|teal|purple|greenAccent|green\b)|kVolt|kEmeraldDeep|emeraldGlowShadow',
    );
    final violations = <String>[];
    for (final dirPath in ['lib/screens', 'lib/features']) {
      final dir = Directory(dirPath);
      if (!dir.existsSync()) continue;
      for (final entity in dir.listSync(recursive: true)) {
        if (entity is! File || !entity.path.endsWith('.dart')) continue;
        final lines = entity.readAsLinesSync();
        for (var i = 0; i < lines.length; i++) {
          if (forbidden.hasMatch(lines[i])) {
            violations.add('${entity.path}:${i + 1}: ${lines[i].trim()}');
          }
        }
      }
    }
    expect(violations, isEmpty,
        reason: 'Found off-palette legacy colors:\n${violations.join('\n')}');
  });

  testWidgets(
      'PosTab puts bookings on top and collapses Walk-in & Slot Blocker per venue',
      (tester) async {
    tester.view.physicalSize = const Size(420, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final venues = sampleVenues().take(2).toList();
    final bookings = [
      Booking(
        id: 'bk_pos_top_1',
        venueId: venues[0].id,
        itemId: venues[0].items.first.id,
        customer: 'Customer Booking Name',
        startsAt: DateTime.now().add(const Duration(hours: 2)),
        durationMinutes: 60,
        price: 400,
        dueNow: 100,
        actualPaidAmount: 100,
        status: 'confirmed',
        paymentStatus: 'paid',
      ),
    ];

    Venue? walkInVenue;
    VenueItem? walkInItem;

    await tester.pumpWidget(
      MaterialApp(
        theme: HagzyTheme.lightTheme(),
        home: Scaffold(
          body: PosTab(
            venues: venues,
            bookings: bookings,
            onWalkIn: (v, item) {
              walkInVenue = v;
              walkInItem = item;
            },
            onCancel: (_) {},
            onConfirm: (_) {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Bookings appear above Walk-in & Slot Blocker
    final bookingDy = tester.getTopLeft(find.text('Customer Booking Name')).dy;
    final walkInDy =
        tester.getTopLeft(find.byKey(const Key('pos_walkin_section'))).dy;
    expect(bookingDy, lessThan(walkInDy));

    // Each venue renders collapsed individually with units hidden initially
    expect(find.byKey(Key('pos_venue_tile_${venues[0].id}')), findsOneWidget);
    expect(find.byKey(Key('pos_venue_tile_${venues[1].id}')), findsOneWidget);
    expect(find.text('Court 1'), findsNothing);
    expect(find.text('VIP Chair 1'), findsNothing);

    // Tapping first venue expands only its units
    await tester.tap(find.byKey(Key('pos_venue_header_${venues[0].id}')));
    await tester.pumpAndSettle();
    expect(find.text('Court 1'), findsOneWidget);
    expect(find.text('VIP Chair 1'), findsNothing);

    // Clicking Add walk-in triggers callback for that venue/unit
    await tester.tap(find.byTooltip('Add walk-in'));
    await tester.pumpAndSettle();
    expect(walkInVenue?.id, venues[0].id);
    expect(walkInItem?.id, venues[0].items.first.id);

    // Tapping again collapses it
    await tester.tap(find.byKey(Key('pos_venue_header_${venues[0].id}')));
    await tester.pumpAndSettle();
    expect(find.text('Court 1'), findsNothing);
  });
}
