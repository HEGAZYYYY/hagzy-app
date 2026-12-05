import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hagzy_app/hagzy_api.dart';
import 'package:hagzy_app/models/models.dart';
import 'package:hagzy_app/screens/book_tab.dart';
import 'package:hagzy_app/screens/my_bookings_tab.dart';
import 'package:hagzy_app/screens/profile_tab.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  testWidgets(
    'MyBookingsTab and CustomerProfileTab have zero Top Up wallet triggers',
    (tester) async {
      SharedPreferences.setMockInitialValues({});
      final api = HagzyApi(baseUrl: '');

      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.light(useMaterial3: true),
          home: Scaffold(
            body: MyBookingsTab(
              venues: const [],
              bookings: const [],
              arabic: false,
              onChoosePayment: (_) async {},
              api: api,
              apiConfigured: false,
              isSignedIn: true,
              walletBalance: 150,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Top Up'), findsNothing);
      expect(find.text('شحن'), findsNothing);
      expect(find.text('Booking Credits'), findsNothing);
      expect(find.text('Hagzy Wallet'), findsNothing);

      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.light(useMaterial3: true),
          home: Scaffold(
            body: CustomerProfileTab(
              arabic: false,
              customerName: 'Karim',
              customerEmail: 'karim@hagzy.app',
              customerPhone: '01012345678',
              isSignedIn: true,
              bookingCount: 1,
              walletBalance: 150,
              currentArea: 'All Egypt',
              api: api,
              apiConfigured: false,
              onSignIn: ({
                required String name,
                required String email,
                required String phone,
                String? token,
                double? walletBalance,
              }) async {},
              onSignOut: () async {},
              onUpdateProfile: ({
                required String name,
                required String email,
                required String phone,
                String? token,
                double? walletBalance,
              }) async {},
              onChangeLanguage: () {},
              onViewBookings: () {},
              onSelectArea: () {},
              onAutoAssignGps: () async {},
              onSwitchToAdmin: () {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Top Up'), findsNothing);
      expect(find.text('شحن'), findsNothing);
      expect(find.text('Credits'), findsNothing);
      expect(find.text('Booking Credits'), findsNothing);
      expect(find.text('Language'), findsWidgets);
      expect(find.text('Hagzy Wallet'), findsNothing);
    },
  );

  testWidgets(
    'one customer can switch between two separate venues (including 0-unit venue) and book both at the same time',
    (tester) async {
      SharedPreferences.setMockInitialValues({});
      tester.view.physicalSize = const Size(900, 2600);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final x3Venue = Venue(
        id: 'v_1796245410021',
        name: 'X3 Padel Club',
        location: 'Kafr El Sheikh',
        type: VenueType.sports,
        depositPercent: 25,
        openHour: 6,
        closeHour: 23,
        amenities: const ['Parking'],
        items: [
          VenueItem(
            id: 'unit_x3_1',
            name: 'Court 1',
            kind: 'Padel',
            hourlyRate: 250,
          ),
        ],
        services: const [],
      );

      final zeroUnitSalon = Venue(
        id: 'ven_4244e7a4',
        name: 'alkasas',
        location: 'Kafr El Sheikh',
        type: VenueType.salon,
        depositPercent: 25,
        openHour: 6,
        closeHour: 23,
        amenities: const ['AC'],
        items: const [],
        services: [
          SalonService(
            id: 'srv_hair',
            name: 'Haircut',
            price: 120,
            minutes: 30,
          ),
        ],
      );

      final bookings = <Booking>[];
      final recordedRequests = <(String venueId, String itemId, DateTime startsAt)>[];

      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.light(useMaterial3: true),
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) {
                return BookTab(
                  venues: [x3Venue, zeroUnitSalon],
                  bookings: bookings,
                  arabic: false,
                  embeddedInShell: true,
                  onBook: (Venue venue, VenueItem item, DateTime startsAt, [int? headcount, int? dur]) {
                    recordedRequests.add((venue.id, item.id, startsAt));
                    setState(() {
                      bookings.add(
                        Booking(
                          id: 'bk_${recordedRequests.length}',
                          venueId: venue.id,
                          itemId: item.id,
                          customer: 'Karim',
                          startsAt: startsAt,
                          durationMinutes: dur ?? 60,
                          price: 250,
                          dueNow: 65,
                          status: 'confirmed',
                          paymentStatus: 'paid',
                        ),
                      );
                    });
                  },
                );
              },
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // 1. Expand X3 Padel Club, verify booking drawer mounts without error, then pick first available slot and reserve.
      await tester.tap(find.text('X3 Padel Club').first);
      await tester.pumpAndSettle();

      expect(find.byType(ReservationQuote), findsOneWidget);
      final slotButton1 = find.byWidgetPredicate(
        (w) => w is TimeSlotPill && w.available && w.onTap != null,
      ).first;
      await tester.ensureVisible(slotButton1);
      await tester.tap(slotButton1);
      await tester.pumpAndSettle();

      final reserveBtn1 = find.descendant(
        of: find.byType(ReservationQuote),
        matching: find.byWidgetPredicate((w) => w is ButtonStyleButton),
      ).first;
      await tester.ensureVisible(reserveBtn1);
      await tester.tap(reserveBtn1);
      await tester.pumpAndSettle();

      expect(recordedRequests.length, equals(1));
      expect(recordedRequests.first.$1, equals('v_1796245410021'));

      // 2. Immediately select second separate 0-unit venue (alkasas) during transition — must NOT throw duplicate GlobalKey!
      await tester.ensureVisible(find.text('alkasas').first);
      await tester.tap(find.text('alkasas').first);
      await tester.pump(const Duration(milliseconds: 50));
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.text('This venue has no bookable spaces yet.'), findsNothing);
      expect(find.byType(ReservationQuote), findsOneWidget);

      // Even though X3 Padel Club is already booked at the first slot, alkasas MUST still allow booking at that same time!
      final slotButton2 = find.byWidgetPredicate(
        (w) => w is TimeSlotPill && w.available && w.onTap != null,
      ).first;
      await tester.ensureVisible(slotButton2);
      await tester.tap(slotButton2);
      await tester.pumpAndSettle();

      final reserveBtn2 = find.descendant(
        of: find.byType(ReservationQuote),
        matching: find.byWidgetPredicate((w) => w is ButtonStyleButton),
      ).first;
      await tester.ensureVisible(reserveBtn2);
      await tester.tap(reserveBtn2);
      await tester.pumpAndSettle();

      expect(recordedRequests.length, equals(2));
      expect(recordedRequests[1].$1, equals('ven_4244e7a4'));
      expect(recordedRequests[1].$2, equals('ven_4244e7a4_default'));
    },
  );
}
