import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hagzy_app/main.dart';
import 'package:hagzy_app/theme/hagzy_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

Map<String, dynamic> _venueJson({
  required String id,
  required String name,
  VenueType type = VenueType.sports,
}) =>
    Venue(
      id: id,
      name: name,
      location: 'Kafr El Sheikh, Egypt',
      type: type,
      depositPercent: 25,
      openHour: 10,
      closeHour: 24,
      amenities: const ['Parking'],
      items: [
        VenueItem(
          id: '${id}_unit_1',
          name: 'Court 1',
          kind: 'Padel court',
          hourlyRate: 250,
        ),
      ],
      services: const [],
    ).toJson();

void main() {
  testWidgets(
    'non-reviewer sessions purge retired demo and deleted venues from cache and Trash immediately',
    (tester) async {
      tester.view.physicalSize = const Size(430, 1400);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      HagzyHome.debugEnforceRetiredDemoFilter = true;
      addTearDown(() => HagzyHome.debugEnforceRetiredDemoFilter = false);

      SharedPreferences.setMockInitialValues({
        kCustomerProfileStorageKey: jsonEncode({
          'id': 'usr_real_1',
          'name': 'Mohamed Real',
          'email': 'mohamed@example.com',
          'phone': '01000000001',
          'token': 'tok_real_user',
          'isSignedIn': true,
        }),
        kStorageKey: jsonEncode({
          'venues': [
            _venueJson(id: 'smash-padel-tagamoa', name: 'Smash Padel Demo'),
            _venueJson(id: 'zayed-padel-park', name: 'Zayed Padel Demo'),
            _venueJson(id: 'hagzy-demo-5egp', name: 'Hagzy 5 EGP Demo'),
            _venueJson(id: 'ven_deleted_real', name: 'Deleted Real Venue'),
            _venueJson(id: 'ven_trashed_real', name: 'Trashed Real Venue'),
            _venueJson(id: 'ven_f7532590', name: 'CHILLOUT'),
          ],
          'bookings': [],
        }),
        kArchivedVenuesStorageKey: jsonEncode([
          _venueJson(id: 'smash-padel-tagamoa', name: 'Smash Padel Demo'),
          _venueJson(id: 'hagzy-demo-5egp', name: 'Hagzy 5 EGP Demo'),
          _venueJson(id: 'ven_trashed_real', name: 'Trashed Real Venue'),
        ]),
        kDeletedVenueIdsStorageKey: ['ven_deleted_real'],
      });

      await tester.pumpWidget(const HagzyApp());
      await tester.pumpAndSettle();

      // Switch to Explore tab to inspect the full active venue catalog.
      await tester.tap(find.text('Explore').first);
      await tester.pumpAndSettle();

      // Retired demo, deleted, and trashed venues must never appear.
      expect(find.textContaining('CHILLOUT'), findsWidgets);
      expect(find.textContaining('Smash Padel Demo'), findsNothing);
      expect(find.textContaining('Zayed Padel Demo'), findsNothing);
      expect(find.textContaining('Hagzy 5 EGP Demo'), findsNothing);
      expect(find.textContaining('Deleted Real Venue'), findsNothing);
      expect(find.textContaining('Trashed Real Venue'), findsNothing);

      // Trash cache must also be scrubbed of retired demo venues while keeping real trashed items.
      final prefs = await SharedPreferences.getInstance();
      final archivedRaw = prefs.getString(kArchivedVenuesStorageKey);
      expect(archivedRaw, isNotNull);
      final archivedIds = (jsonDecode(archivedRaw!) as List<dynamic>)
          .map((e) => (e as Map<String, dynamic>)['id'] as String)
          .toList();
      expect(archivedIds, equals(['ven_trashed_real']));

      // Active catalog cache must keep only the live non-deleted, non-demo venue.
      final catalogRaw = prefs.getString(kStorageKey);
      expect(catalogRaw, isNotNull);
      final activeIds =
          ((jsonDecode(catalogRaw!) as Map<String, dynamic>)['venues']
                  as List<dynamic>)
              .map((e) => (e as Map<String, dynamic>)['id'] as String)
              .toList();
      expect(activeIds, equals(['ven_f7532590']));
    },
  );
}
