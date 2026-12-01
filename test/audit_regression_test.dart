import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hagzy_app/features/merchant_portal/goal_gradient_onboarding_screen.dart';
import 'package:hagzy_app/models/models.dart';
import 'package:hagzy_app/screens/admin_workspace.dart';
import 'package:hagzy_app/screens/book_tab.dart';
import 'package:hagzy_app/services/social_auth_service_stub.dart';
import 'package:hagzy_app/theme/hagzy_theme.dart';
import 'package:hagzy_app/widgets/common_widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  group('Audit Regression Checks', () {
    test('friendlyError prioritizes TimeoutException over generic offline error',
        () {
      final err = TimeoutException('Socket timed out waiting for server');
      expect(isNetworkError(err), isFalse);
      expect(
        friendlyError(err, arabic: false),
        'The request timed out. Please try again.',
      );
      expect(
        friendlyError(err, arabic: true),
        'انتهت مهلة الطلب. حاول مرة أخرى.',
      );
    });

    test('VenueType.workspace parses cleanly and exposes subcategories', () {
      final wsVenue = Venue.fromJson({
        'id': 'ws-1',
        'name': 'Focus Hub Cairo',
        'location': 'Cairo',
        'type': 'coworking',
        'ownerPhone': '01099887766',
        'items': [
          {'id': 'desk-1', 'name': 'Quiet Desk', 'kind': 'Desk', 'hourlyRate': 80}
        ],
      });
      expect(wsVenue.type, VenueType.workspace);
      expect(wsVenue.type.label, 'Coworking / Study Workspace');
      expect(wsVenue.effectiveSubCategories, contains('workspace'));
      expect(subCategoriesForParent(VenueType.workspace).single.id, 'workspace');
    });

    test('kReviewerMode compile-time flag defaults to false in standard builds',
        () {
      expect(kReviewerMode, isFalse);
    });

    testWidgets('FloatingDock renders 5 items without overflow and exposes Semantics',
        (tester) async {
      final semHandle = tester.ensureSemantics();
      await tester.binding.setSurfaceSize(const Size(360, 700));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            bottomNavigationBar: FloatingDock(
              selectedIndex: 2,
              customerMode: false,
              previewMode: true,
              arabic: false,
              badgeCount: 3,
              onDestinationSelected: (_) {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(tester.getSemantics(find.text('Explore')), isNotNull);
      expect(find.bySemanticsLabel(RegExp(r'Explore')), findsWidgets);
      expect(find.bySemanticsLabel(RegExp(r'POS')), findsWidgets);
      expect(find.text('3'), findsOneWidget);
      semHandle.dispose();
    });

    testWidgets(
        'UsersCrmTab deduplicates server users with live bookings and retries on error',
        (tester) async {
      var calls = 0;
      final booking = Booking(
        id: 'bk-crm-1',
        venueId: 'v1',
        itemId: 'i1',
        customer: 'Karim Adel',
        phone: '01012349988',
        email: 'karim@example.com',
        startsAt: DateTime.now().add(const Duration(hours: 4)),
        durationMinutes: 60,
        price: 300,
        status: 'confirmed',
        paymentStatus: 'paid',
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: Scaffold(
            body: UsersCrmTab(
              venues: const [],
              bookings: [booking],
              onLoadUsers: () async {
                calls++;
                if (calls == 1) {
                  throw Exception('HTTP 500 Internal Error');
                }
                return [
                  {
                    'id': 'uuid-karim-1',
                    'name': 'Karim A.',
                    'phone': '+201012349988',
                    'email': 'karim@example.com',
                    'walletBalance': 150,
                    'bookings': const [],
                  },
                ];
              },
              onCancel: (_) {},
              onConfirm: (_) {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Retry'), findsOneWidget);
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      // Deduplicated into 1 merged user instead of 2 duplicates
      expect(find.textContaining('1 Users'), findsOneWidget);
      expect(find.text('Karim A.'), findsOneWidget);
    });

    testWidgets(
        'AnalyticsTab dismisses loss aversion banner cleanly and AdminManageWorkspace excludes blocked/expired from confirmedCount',
        (tester) async {
      final bookings = [
        Booking(
          id: 'bk-conf',
          venueId: 'v1',
          itemId: 'i1',
          customer: 'Confirmed User',
          startsAt: DateTime.now().add(const Duration(hours: 2)),
          durationMinutes: 60,
          price: 200,
          status: 'confirmed',
          paymentStatus: 'paid',
        ),
        Booking(
          id: 'bk-expired',
          venueId: 'v1',
          itemId: 'i1',
          customer: 'Expired Hold',
          startsAt: DateTime.now().add(const Duration(hours: 3)),
          durationMinutes: 60,
          price: 200,
          status: 'expired',
          paymentStatus: 'unpaid',
        ),
        Booking(
          id: 'bk-cancelled',
          venueId: 'v1',
          itemId: 'i1',
          customer: 'Cancelled Hold',
          startsAt: DateTime.now().add(const Duration(hours: 4)),
          durationMinutes: 60,
          price: 300,
          cancelled: true,
          status: 'cancelled',
        ),
      ];

      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: Scaffold(
            body: AdminManageWorkspace(
              venues: const [],
              bookings: bookings,
              onAddVenue: () {},
              onEditVenue: (_) {},
              onAddItem: (_) {},
              onAddService: (_) {},
              onRemoveService: (_, __) {},
              onDelete: (_) {},
              onRemoveItem: (_, __) {},
              onWalkIn: (_, __) {},
              onCancel: (_) {},
              onConfirm: (_) {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // KPI Confirmed tile must be '1', NOT counting expired hold!
      expect(find.text('Confirmed'), findsOneWidget);
      expect(find.text('1'), findsWidgets);

      // Navigate to Analytics and dismiss banner
      await tester.tap(find.text('Analytics'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Dismiss for now'));
      await tester.pumpAndSettle();
      expect(find.text('Dismiss for now'), findsOneWidget);
      await tester.tap(find.text('Dismiss for now'));
      await tester.pumpAndSettle();
      expect(find.text('Dismiss for now'), findsNothing);
    });

    testWidgets(
        'GoalGradientOnboardingScreen checklist uses dark legible text in Light Mode and city coordinates match selection',
        (tester) async {
      dynamic createdVenue;
      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: GoalGradientOnboardingScreen(
            ownerId: 'owner-1',
            onVenueCreated: (v) => createdVenue = v,
          ),
        ),
      );
      await tester.pumpAndSettle();

      final stepText =
          tester.widget<Text>(find.textContaining('Step 1: Venue Info').first);
      expect(stepText.style?.color, isNot(Colors.white));

      await tester.enterText(
          find.byType(TextField).at(0), 'Alexandria Padel Club');
      await tester.scrollUntilVisible(
        find.text('Kafr El Sheikh'),
        120,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Kafr El Sheikh'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Alexandria').last);
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Detailed Address'),
        120,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      await tester.enterText(
          find.byType(TextField).last, 'Corniche Road 44');
      await tester.scrollUntilVisible(
        find.textContaining('Continue to Final Step'),
        120,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      await tester.tap(find.textContaining('Continue to Final Step'));
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField).first, 'alexpadel@instapay');
      await tester.scrollUntilVisible(
        find.textContaining('Publish Venue'),
        120,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      await tester.tap(find.textContaining('Publish Venue'));
      await tester.pumpAndSettle();

      expect(createdVenue, isNotNull);
      expect(createdVenue.city, 'Alexandria');
      expect(createdVenue.lat, closeTo(31.2001, 0.01));
      expect(createdVenue.lng, closeTo(29.9187, 0.01));
    });

    test('ReviewModerationStore persists reported reviews and blocked authors',
        () async {
      SharedPreferences.setMockInitialValues({});
      expect(kGoogleServerClientId, contains('112586231867'));

      final reported = await ReviewModerationStore.reportReview('rev-spam-1');
      expect(reported, contains('rev-spam-1'));

      final blocked =
          await ReviewModerationStore.blockAuthor('Abusive User ');
      expect(blocked, contains('abusive user'));

      final loaded = await ReviewModerationStore.load();
      expect(loaded.reportedIds, contains('rev-spam-1'));
      expect(loaded.blockedAuthors, contains('abusive user'));

      await ReviewModerationStore.clearHidden();
      final cleared = await ReviewModerationStore.load();
      expect(cleared.reportedIds, isEmpty);
      expect(cleared.blockedAuthors, isEmpty);
    });

    testWidgets(
        'VenueReviewsSection filters hidden reviews, opens Report/Block menu, and restores',
        (tester) async {
      final reviews = [
        VenueReview(
          id: 'rev-1',
          author: 'Karim',
          rating: 5.0,
          comment: 'Great padel courts!',
        ),
        VenueReview(
          id: 'rev-2',
          author: 'SpamBot',
          rating: 1.0,
          comment: 'Buy followers',
        ),
      ];
      String? reportedId;
      String? blockedAuthor;
      var restored = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: HagzyTheme.lightTheme(),
          home: Scaffold(
            body: SingleChildScrollView(
              child: VenueReviewsSection(
                reviews: reviews,
                reportedReviewIds: const {'rev-2'},
                blockedAuthors: const {},
                arabic: false,
                onReportReview: (r) => reportedId = r.id,
                onBlockAuthor: (r) => blockedAuthor = r.author,
                onRestoreHidden: () => restored = true,
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Customer Reviews (1)'), findsOneWidget);
      expect(find.text('Karim'), findsOneWidget);
      expect(find.text('SpamBot'), findsNothing);
      expect(find.byKey(const Key('restore_hidden_reviews_button')),
          findsOneWidget);

      await tester.tap(find.byKey(const Key('review_moderation_menu_rev-1')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Report review'));
      await tester.pumpAndSettle();
      expect(reportedId, 'rev-1');

      await tester.tap(find.byKey(const Key('review_moderation_menu_rev-1')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Block user'));
      await tester.pumpAndSettle();
      expect(blockedAuthor, 'Karim');

      await tester.tap(find.byKey(const Key('restore_hidden_reviews_button')));
      await tester.pumpAndSettle();
      expect(restored, isTrue);
    });
  });
}
