import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hagzy_app/models/models.dart';
import 'package:hagzy_app/screens/book_tab.dart';
import 'package:hagzy_app/theme/hagzy_theme.dart';

void main() {
  setUp(() {
    kDarkMode.value = false;
    kAppLanguage.value = 'EN';
  });

  tearDown(() {
    kDarkMode.value = false;
    kAppLanguage.value = 'EN';
  });

  final sampleVenue = adrenalineEscapeRoomSample();

  testWidgets('Guest sees clean BookTab header without wallet pill or booking banner',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        theme: HagzyTheme.lightTheme(),
        home: Scaffold(
          body: BookTab(
            venues: [sampleVenue],
            bookings: const [],
            arabic: false,
            isSignedIn: false,
            onBook: (_, __, ___) {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Book your next spot'), findsOneWidget);
    expect(find.byKey(const Key('concierge_wallet_pill')), findsNothing);
    expect(find.byKey(const Key('concierge_booking_banner')), findsNothing);
  });

  testWidgets(
      'Signed-in user sees personalized greeting, live wallet pill, and Next Up QR pass banner',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    var openedBookings = 0;
    final upcomingBooking = Booking(
      id: 'bk_confirmed_1',
      venueId: sampleVenue.id,
      itemId: sampleVenue.items.first.id,
      customer: 'Mohamed Hegazy',
      startsAt: DateTime.now().add(const Duration(hours: 2)),
      durationMinutes: 60,
      price: 350,
      status: 'confirmed',
      paymentStatus: 'paid',
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: HagzyTheme.lightTheme(),
        home: Scaffold(
          body: BookTab(
            venues: [sampleVenue],
            bookings: [upcomingBooking],
            arabic: false,
            isSignedIn: true,
            customerName: 'Mohamed Hegazy',
            walletBalance: 250,
            onOpenBookings: () => openedBookings++,
            onBook: (_, __, ___) {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    // First-name personalized greeting
    expect(find.textContaining('Mohamed'), findsOneWidget);
    // Wallet pill shows live balance and navigates to Bookings on tap
    final walletPill = find.byKey(const Key('concierge_wallet_pill'));
    expect(walletPill, findsOneWidget);
    expect(find.textContaining('250 EGP'), findsOneWidget);

    await tester.tap(walletPill);
    await tester.pumpAndSettle();
    expect(openedBookings, 1);

    // Next Up confirmed pass banner renders and navigates to Bookings on tap
    final banner = find.byKey(const Key('concierge_booking_banner'));
    expect(banner, findsOneWidget);
    expect(find.text('QR Pass'), findsOneWidget);

    await tester.tap(banner);
    await tester.pumpAndSettle();
    expect(openedBookings, 2);
  });

  testWidgets(
      'Pending payment hold takes priority over confirmed bookings and opens payment flow',
      (tester) async {
    tester.view.physicalSize = const Size(375, 812);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    Booking? paidBooking;
    final pendingBooking = Booking(
      id: 'bk_pending_1',
      venueId: sampleVenue.id,
      itemId: sampleVenue.items.first.id,
      customer: 'Mohamed Hegazy',
      startsAt: DateTime.now().add(const Duration(hours: 3)),
      durationMinutes: 60,
      price: 400,
      dueNow: 100,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      holdExpiresAt: DateTime.now().add(const Duration(minutes: 12)),
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: HagzyTheme.darkTheme(),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            body: BookTab(
              venues: [sampleVenue],
              bookings: [pendingBooking],
              arabic: true,
              isSignedIn: true,
              customerName: 'محمد حجازي',
              walletBalance: 150,
              onChoosePayment: (b) async => paidBooking = b,
              onBook: (_, __, ___) {},
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.textContaining('محمد'), findsOneWidget);
    expect(find.byKey(const Key('concierge_wallet_pill')), findsOneWidget);
    expect(find.byKey(const Key('concierge_booking_banner')), findsOneWidget);
    expect(find.text('ادفع'), findsOneWidget);

    await tester.tap(find.byKey(const Key('concierge_booking_banner')));
    await tester.pumpAndSettle();
    expect(paidBooking?.id, 'bk_pending_1');
  });
}
