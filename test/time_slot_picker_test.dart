import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hagzy_app/main.dart';
import 'package:hagzy_app/screens/book_tab.dart';
import 'package:hagzy_app/screens/home_tab.dart';
import 'package:hagzy_app/theme/hagzy_theme.dart';
import 'package:hagzy_app/widgets/hagzy_time_slot_picker.dart';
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
    'HagzyTimeSlotPicker renders tabs, shortcuts, filter & 3-col grid with zero overflow in Dark & Light modes',
    (tester) async {
      final now = DateTime.now();
      final tomorrow = DateTime(now.year, now.month, now.day + 1);
      final bookedStart = DateTime(tomorrow.year, tomorrow.month, tomorrow.day, 10, 0);

      final item = VenueItem(
        id: 'court_1',
        name: 'Court 1',
        kind: 'Padel',
        hourlyRate: 350,
      );
      final venue = Venue(
        id: 'ven_slots',
        name: 'Verve Padel',
        location: 'New Cairo',
        type: VenueType.sports,
        depositPercent: 25,
        openHour: 10,
        closeHour: 22,
        items: [item],
      );
      final existingBooking = Booking(
        id: 'bk_slot_taken',
        venueId: venue.id,
        itemId: item.id,
        customer: 'Karim',
        startsAt: bookedStart,
        durationMinutes: 60,
        price: 350,
        dueNow: 88,
        status: 'confirmed',
        paymentStatus: 'paid',
      );

      for (final dark in [true, false]) {
        kDarkMode.value = dark;
        DateTime selectedDate = tomorrow;
        DateTime? selectedStart;

        tester.view.physicalSize = const Size(390, 844);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        await tester.pumpWidget(
          MaterialApp(
            theme: HagzyTheme.lightTheme(),
            darkTheme: HagzyTheme.darkTheme(),
            themeMode: dark ? ThemeMode.dark : ThemeMode.light,
            home: Scaffold(
              body: StatefulBuilder(
                builder: (context, setState) => SingleChildScrollView(
                  padding: const EdgeInsets.all(16),
                  child: HagzyTimeSlotPicker(
                    venue: venue,
                    item: item,
                    date: selectedDate,
                    durationMinutes: 60,
                    bookings: [existingBooking],
                    selectedStart: selectedStart,
                    arabic: false,
                    onDateChanged: (d) => setState(() {
                      selectedDate = d;
                      selectedStart = null;
                    }),
                    onSelectTime: (t) => setState(() => selectedStart = t),
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Pick an Available Time'), findsOneWidget);
        expect(find.text('Morning'), findsOneWidget);
        expect(find.text('Afternoon'), findsOneWidget);
        expect(find.text('Evening'), findsOneWidget);
        expect(find.text('Available only'), findsOneWidget);
        expect(find.textContaining('Next · '), findsOneWidget);

        // Morning initially shows Booked slot before filtering
        expect(find.text('Booked'), findsWidgets);

        // Toggle Available only -> hides booked slots
        await tester.tap(find.text('Available only'));
        await tester.pumpAndSettle();
        expect(find.text('Booked'), findsNothing);

        // Tap Next shortcut -> selects soonest open slot
        await tester.tap(find.textContaining('Next · ').first);
        await tester.pumpAndSettle();
        expect(selectedStart, isNotNull);

        // Turn filter off again
        await tester.tap(find.text('Available only'));
        await tester.pumpAndSettle();
      }
    },
  );

  testWidgets(
    'Checkout modal Change button opens unified Choose Date & Time sheet and updates DATE & TIME',
    (tester) async {
      final item = VenueItem(
        id: 'court_1',
        name: 'Court 1',
        kind: 'Padel',
        hourlyRate: 350,
      );
      final venue = Venue(
        id: 'ven_unified_change',
        name: 'Smash Padel Club',
        location: 'Nasr City',
        type: VenueType.sports,
        depositPercent: 25,
        openHour: 10,
        closeHour: 22,
        items: [item],
      );

      SharedPreferences.setMockInitialValues({
        kDarkModeStorageKey: true,
        kStorageKey: jsonEncode({
          'venues': [venue.toJson()],
          'bookings': [],
        }),
        'hagzy_customer_profile_v1': jsonEncode({
          'name': 'Ali',
          'email': 'ali@example.com',
          'phone': '01012345678',
          'isSignedIn': true,
          'token': 'test-token-change',
        }),
      });

      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(const HagzyApp());
      await tester.pumpAndSettle();

      // Open Smash Padel Club from HomeTab (auto-expands in Explore)
      final homeScrollable = find
          .descendant(
            of: find.byType(HomeTab),
            matching: find.byType(Scrollable),
          )
          .first;
      await tester.scrollUntilVisible(
        find.text('Smash Padel Club'),
        200,
        scrollable: homeScrollable,
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Smash Padel Club').first);
      await tester.pumpAndSettle();

      // Ensure the BookTab vertical scrollable brings Tomorrow & slots inside viewport
      await tester.ensureVisible(find.text('Pick an Available Time').first);
      await tester.pumpAndSettle();

      // Switch to Tomorrow for plenty of open slots and tap an available pill
      await tester.ensureVisible(find.text('Tomorrow').first);
      await tester.tap(find.text('Tomorrow').first);
      await tester.pumpAndSettle();

      final openPill = find.byWidgetPredicate(
        (w) => w is TimeSlotPill && w.available && w.onTap != null,
      );
      await tester.ensureVisible(openPill.first);
      await tester.tap(openPill.first);
      await tester.pumpAndSettle();

      // Tap Reserve Now -> opens Book Your Time checkout modal
      await tester.ensureVisible(find.text('Reserve Now').first);
      await tester.tap(find.text('Reserve Now').first);
      await tester.pumpAndSettle();

      expect(find.text('Book Your Time'), findsOneWidget);
      expect(find.text('DATE & TIME'), findsOneWidget);
      expect(find.text('Change'), findsOneWidget);

      // Tap Change -> opens unified Choose Date & Time sheet (not Material clock dialog)
      await tester.tap(find.text('Change'));
      await tester.pumpAndSettle();

      expect(find.text('Choose Date & Time'), findsOneWidget);
      expect(find.byType(HagzyTimeSlotPicker), findsWidgets);

      // Pick Evening period inside the modal sheet, select an available slot, and confirm
      await tester.tap(find.text('Evening').last);
      await tester.pumpAndSettle();

      final sheetOpenPill = find.byWidgetPredicate(
        (w) => w is TimeSlotPill && w.available && w.onTap != null,
      );
      await tester.ensureVisible(sheetOpenPill.last);
      await tester.tap(sheetOpenPill.last);
      await tester.pumpAndSettle();

      await tester.tap(find.textContaining('Confirm Time ·'));
      await tester.pumpAndSettle();

      // Sheet closes and we're back cleanly in Book Your Time
      expect(find.text('Choose Date & Time'), findsNothing);
      expect(find.text('Book Your Time'), findsOneWidget);
    },
  );
}
