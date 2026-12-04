import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hagzy_app/main.dart';
import 'package:hagzy_app/theme/hagzy_theme.dart';
import 'package:hagzy_app/widgets/common_widgets.dart';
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

  Future<void> pumpMobileGuestApp(
    WidgetTester tester, {
    String language = 'EN',
  }) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    SharedPreferences.setMockInitialValues({
      kLanguageStorageKey: language,
    });
    await tester.pumpWidget(const HagzyApp());
    await tester.pumpAndSettle();

    final guestBtn = find.text(
      language == 'AR' ? 'تصفح الأماكن أولاً كضيف' : 'Explore Venues as Guest',
    );
    expect(guestBtn, findsOneWidget);
    await tester.tap(guestBtn);
    await tester.pumpAndSettle();
  }

  FloatingDock currentDock(WidgetTester tester) =>
      tester.widget<FloatingDock>(find.byType(FloatingDock));

  testWidgets(
      'Customer mobile shell supports left/right swipe navigation synced with FloatingDock',
      (tester) async {
    await pumpMobileGuestApp(tester);

    expect(find.byType(HagzySwipeTabView), findsOneWidget);
    expect(currentDock(tester).selectedIndex, 0);

    // Swipe left: Home (0) -> Explore (1)
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(-300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 1);

    // Swipe left: Explore (1) -> Bookings (2)
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(-300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 2);

    // Swipe left: Bookings (2) -> Profile (3)
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(-300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 3);

    // Swipe left at end boundary stays safely on Profile (3)
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(-300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 3);

    // Swipe right: Profile (3) -> Bookings (2)
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 2);

    // Swipe right: Bookings (2) -> Explore (1)
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 1);

    // Swipe right: Explore (1) -> Home (0)
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 0);

    // Tap non-adjacent tab (Profile) in FloatingDock -> jumps cleanly to index 3
    await tester.tap(find.descendant(
      of: find.byType(FloatingDock),
      matching: find.text('Profile'),
    ));
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 3);

    // Swiping right from Profile lands on Bookings (2)
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 2);
  });

  testWidgets('Arabic RTL mode reverses swipe direction naturally',
      (tester) async {
    await pumpMobileGuestApp(tester, language: 'AR');
    expect(currentDock(tester).selectedIndex, 0);

    // In RTL, tab 0 (Home) is on the right and tab 1 (Explore) is to its left,
    // so dragging right (positive dx) advances 0 -> 1.
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 1);

    // Dragging right again advances 1 -> 2 (Bookings).
    // Start in the vertical content area below the horizontal filter chips rail.
    await tester.flingFrom(
      const Offset(195, 640),
      const Offset(300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 2);

    // Dragging right again advances 2 -> 3 (Profile).
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 3);

    // Dragging left returns 3 -> 2.
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(-300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 2);
  });

  testWidgets('Tab state is preserved when swiping away and back',
      (tester) async {
    await pumpMobileGuestApp(tester);

    // Navigate to Explore (1) and enter a search query in BookTab
    await tester.tap(find.descendant(
      of: find.byType(FloatingDock),
      matching: find.text('Explore'),
    ));
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 1);

    final searchField = find.byType(TextField).first;
    await tester.enterText(searchField, 'Padel');
    await tester.pumpAndSettle();
    expect(find.text('Padel'), findsWidgets);

    // Swipe to Bookings (2) and Profile (3)
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(-300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 2);

    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(-300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 3);

    // Swipe back to Explore (1)
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 1);

    // Search field text is preserved!
    final preservedField = tester.widget<TextField>(find.byType(TextField).first);
    expect(preservedField.controller?.text, 'Padel');
  });

  testWidgets(
      'Small horizontal nudges and vertical scrolling do not trigger accidental tab switches',
      (tester) async {
    await pumpMobileGuestApp(tester);
    expect(currentDock(tester).selectedIndex, 0);

    // Gentle horizontal nudge snaps back to tab 0
    await tester.drag(find.byType(HagzySwipeTabView), const Offset(-45, 0));
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 0);

    // Vertical scroll does not switch tabs
    await tester.drag(find.byType(HagzySwipeTabView), const Offset(0, -300));
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 0);
  });

  testWidgets(
      'Interactive Map View locks horizontal tab swiping until closed',
      (tester) async {
    await pumpMobileGuestApp(tester);
    expect(currentDock(tester).selectedIndex, 0);

    // Navigate to Explore (1)
    await tester.tap(find.descendant(
      of: find.byType(FloatingDock),
      matching: find.text('Explore'),
    ));
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 1);

    // Open Map & Near Me
    final mapPill = find.text('Map & Near Me');
    await tester.ensureVisible(mapPill);
    await tester.tap(mapPill);
    await tester.pumpAndSettle();

    // Horizontal swipe while map is active must NOT switch tabs
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(-300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 1);

    // Close Map View -> swipe navigation re-enables immediately
    await tester.tap(mapPill);
    await tester.pumpAndSettle();

    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(-300, 0),
      1000,
    );
    await tester.pumpAndSettle();
    expect(currentDock(tester).selectedIndex, 2);
  });

  testWidgets(
      'Login screen respects hierarchy (no swipe tabs) and desktop disables touch-swipe',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const HagzyApp());
    await tester.pumpAndSettle();

    // Login screen must not mount HagzySwipeTabView
    expect(find.byType(HagzySwipeTabView), findsNothing);
    await tester.fling(find.byType(Scaffold).first, const Offset(-300, 0), 1000);
    await tester.pumpAndSettle();
    expect(find.text('Explore Venues as Guest'), findsOneWidget);

    // Switch to Desktop viewport (>= 900px) and enter guest mode
    tester.view.physicalSize = const Size(1280, 800);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Explore Venues as Guest'));
    await tester.pumpAndSettle();

    expect(find.byType(FloatingDock), findsNothing);
    expect(find.byType(HagzySwipeTabView), findsOneWidget);

    // Horizontal fling on desktop must not switch tabs (click-driven nav)
    await tester.fling(
      find.byType(HagzySwipeTabView),
      const Offset(-400, 0),
      1000,
    );
    await tester.pumpAndSettle();
    final swipeView =
        tester.widget<HagzySwipeTabView>(find.byType(HagzySwipeTabView));
    expect(swipeView.swipeEnabled, isFalse);
    expect(swipeView.selectedIndex, 0);
  });

  testWidgets(
      'HagzySwipeTabView isolates nested horizontal carousels and emits live drag progress',
      (tester) async {
    int selected = 0;
    final liveProgress = ValueNotifier<double?>(null);
    final recordedLiveValues = <double>[];
    liveProgress.addListener(() {
      final v = liveProgress.value;
      if (v != null) recordedLiveValues.add(v);
    });
    addTearDown(liveProgress.dispose);

    final carouselController = ScrollController();
    addTearDown(carouselController.dispose);

    await tester.pumpWidget(
      MaterialApp(
        theme: HagzyTheme.lightTheme(),
        home: StatefulBuilder(
          builder: (context, setState) => Scaffold(
            body: HagzySwipeTabView(
              selectedIndex: selected,
              livePositionNotifier: liveProgress,
              onPageChanged: (i) => setState(() => selected = i),
              children: [
                Column(
                  children: [
                    SizedBox(
                      height: 80,
                      child: ListView.builder(
                        key: const Key('inner_carousel'),
                        controller: carouselController,
                        scrollDirection: Axis.horizontal,
                        itemCount: 15,
                        itemBuilder: (_, i) => Container(
                          width: 120,
                          margin: const EdgeInsets.all(6),
                          color: Colors.amber,
                          child: Center(child: Text('Card $i')),
                        ),
                      ),
                    ),
                    const Expanded(
                      child: Center(child: Text('Tab 0 Body')),
                    ),
                  ],
                ),
                const Center(child: Text('Tab 1 Body')),
                const Center(child: Text('Tab 2 Body')),
              ],
            ),
            bottomNavigationBar: HagzySlidingSelector(
              height: 56,
              itemCount: 3,
              selectedIndex: selected,
              livePosition: liveProgress,
              indicatorDecoration: BoxDecoration(
                color: Colors.black12,
                borderRadius: BorderRadius.circular(12),
              ),
              itemBuilder: (_, i, isSel) => Center(child: Text('Nav $i')),
            ),
          ),
        ),
      ),
    );

    // Dragging the inner horizontal carousel scrolls the carousel, NOT the outer tabs!
    await tester.drag(find.byKey(const Key('inner_carousel')), const Offset(-200, 0));
    await tester.pumpAndSettle();
    expect(selected, 0);
    expect(carouselController.offset, greaterThan(50));
    expect(recordedLiveValues, isEmpty);

    // Dragging the outer tab body emits live fractional progress and switches to Tab 1
    await tester.fling(find.text('Tab 0 Body'), const Offset(-300, 0), 1000);
    await tester.pumpAndSettle();
    expect(selected, 1);
    expect(recordedLiveValues, isNotEmpty);
    expect(liveProgress.value, isNull);
  });
}
