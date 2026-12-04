import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../models/models.dart';
import '../theme/hagzy_theme.dart';
import '../widgets/common_widgets.dart';
import '../widgets/qr_pass_modal.dart';
import '../widgets/smart_image.dart';

/// Calm, editorial Warm Alabaster / Warm Charcoal Home Launchpad (Customer Tab 0).
class HomeTab extends StatelessWidget {
  const HomeTab({
    super.key,
    required this.venues,
    required this.bookings,
    required this.arabic,
    required this.currentArea,
    required this.onChooseArea,
    required this.onExploreCategory,
    required this.onExploreAll,
    required this.onExploreSearch,
    required this.onExploreMap,
    required this.onSelectVenue,
    required this.onOpenBookings,
    required this.onOpenProfile,
    this.onChoosePayment,
    this.onRefresh,
    this.onShowQrPass,
    this.bookingsListenable,
    this.customerName = '',
    this.isSignedIn = false,
    this.walletBalance,
    this.isLoading = false,
  });

  final List<Venue> venues;
  final List<Booking> bookings;
  final bool arabic;
  final String currentArea;
  final VoidCallback onChooseArea;
  final ValueChanged<VenueType> onExploreCategory;
  final VoidCallback onExploreAll;
  final VoidCallback onExploreSearch;
  final VoidCallback onExploreMap;
  final ValueChanged<Venue> onSelectVenue;
  final VoidCallback onOpenBookings;
  final VoidCallback onOpenProfile;
  final Future<void> Function(Booking booking)? onChoosePayment;
  final Future<void> Function()? onRefresh;
  final Future<void> Function(Booking booking, Venue? venue, VenueItem? space)?
      onShowQrPass;
  final ValueListenable<List<Booking>>? bookingsListenable;
  final String customerName;
  final bool isSignedIn;
  final double? walletBalance;
  final bool isLoading;

  String _firstName() {
    final trimmed = customerName.trim();
    if (trimmed.isEmpty) return '';
    return trimmed.split(RegExp(r'\s+')).first;
  }

  List<Venue> _areaVenues() {
    if (currentArea == kAllEgyptAreas || currentArea.isEmpty) {
      return venues;
    }
    final gov = egyptGovernorates
        .where((g) => g.$1 == currentArea)
        .firstOrNull;
    final enLower = currentArea.toLowerCase();
    final arLower = gov?.$2.toLowerCase() ?? '';
    final filtered = venues.where((v) {
      final loc = v.location.toLowerCase();
      return loc.contains(enLower) ||
          (arLower.isNotEmpty && loc.contains(arLower));
    }).toList();
    return filtered.isNotEmpty ? filtered : venues;
  }

  bool _isVenueOpenNow(Venue v) {
    final hour = DateTime.now().hour;
    if (v.closeHour > v.openHour) {
      return hour >= v.openHour && hour < v.closeHour;
    }
    if (v.closeHour < v.openHour) {
      return hour >= v.openHour || hour < v.closeHour;
    }
    return true;
  }

  (Booking?, bool) _resolvePriorityBooking() {
    final now = DateTime.now();
    final pendingHolds = bookings
        .where((b) =>
            !b.cancelled &&
            !b.isConfirmed &&
            b.status == 'pending_payment' &&
            (b.holdExpiresAt == null || b.holdExpiresAt!.isAfter(now)))
        .toList()
      ..sort((a, b) => a.startsAt.compareTo(b.startsAt));
    if (pendingHolds.isNotEmpty) {
      return (pendingHolds.first, true);
    }
    final upcomingConfirmed = bookings
        .where((b) =>
            !b.cancelled &&
            b.isConfirmed &&
            b.startsAt.isAfter(now.subtract(const Duration(minutes: 45))))
        .toList()
      ..sort((a, b) => a.startsAt.compareTo(b.startsAt));
    if (upcomingConfirmed.isNotEmpty) {
      return (upcomingConfirmed.first, false);
    }
    return (null, false);
  }

  List<Venue> _tonightVenues(List<Venue> areaVenues) {
    final bookedIds = bookings
        .where((b) => !b.cancelled)
        .map((b) => b.venueId)
        .toList();
    final prioritized = <Venue>[];
    final seen = <String>{};

    for (final id in bookedIds) {
      final v = areaVenues.where((item) => item.id == id).firstOrNull ??
          venues.where((item) => item.id == id).firstOrNull;
      if (v != null && seen.add(v.id)) {
        prioritized.add(v);
      }
    }

    final remaining = areaVenues.where((v) => !seen.contains(v.id)).toList()
      ..sort((a, b) {
        final openCmp =
            (_isVenueOpenNow(b) ? 1 : 0).compareTo(_isVenueOpenNow(a) ? 1 : 0);
        if (openCmp != 0) return openCmp;
        return b.rating.compareTo(a.rating);
      });

    return [...prioritized, ...remaining].take(10).toList();
  }

  double _computeReliabilityScore() {
    if (bookings.isEmpty) return 100.0;
    final cancelledLate = bookings.where((b) => b.cancelled).length;
    final completed = bookings.where((b) => b.isConfirmed).length;
    final raw = 100.0 - (cancelledLate * 6.0) + (completed * 1.5);
    return raw.clamp(65.0, 100.0);
  }

  @override
  Widget build(BuildContext context) {
    final isWide =
        MediaQuery.sizeOf(context).width >= HagzyTokens.breakpointTablet;
    final areaVenues = _areaVenues();
    final tonight = _tonightVenues(areaVenues);
    final (priorityBooking, isPendingHold) = _resolvePriorityBooking();
    final priorityVenue = priorityBooking == null
        ? null
        : venues.where((v) => v.id == priorityBooking.venueId).firstOrNull;
    final prioritySpace = (priorityBooking == null || priorityVenue == null)
        ? null
        : priorityVenue.items
            .where((i) => i.id == priorityBooking.itemId)
            .firstOrNull;

    final listContent = ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: EdgeInsets.fromLTRB(
        isWide ? 24 : 16,
        isWide ? 12 : 8,
        isWide ? 24 : 16,
        isWide ? 48 : 104,
      ),
      children: [
        // 1. Concierge Top Header
        HagzyReveal(
          index: 0,
          child: _buildHeader(context, isWide),
        ),
        const SizedBox(height: 14),

        // 2. Live Context Strip (Hold Countdown or Confirmed Next-Up QR Pass)
        if (priorityBooking != null) ...[
          HagzyReveal(
            index: 1,
            child: _HomeLiveContextCard(
              booking: priorityBooking,
              venue: priorityVenue,
              space: prioritySpace,
              isPendingHold: isPendingHold,
              arabic: arabic,
              onResumePayment: () => onChoosePayment?.call(priorityBooking),
              onShowQrPass: () async {
                if (onShowQrPass != null) {
                  await onShowQrPass!(
                      priorityBooking, priorityVenue, prioritySpace);
                } else {
                  await showHagzyQrPassModal(
                    context: context,
                    booking: priorityBooking,
                    venue: priorityVenue,
                    space: prioritySpace,
                    arabic: arabic,
                    bookingsListenable: bookingsListenable,
                  );
                }
              },
              onViewAllBookings: onOpenBookings,
            ),
          ),
          const SizedBox(height: 14),
        ],

        // 3. Search & Jump Command Bar
        HagzyReveal(
          index: 2,
          child: _buildCommandBar(context),
        ),
        const SizedBox(height: 18),

        // 4. 2x2 Visual Vertical Portal Grid + Explore All Venues CTA
        HagzyReveal(
          index: 3,
          child: _buildCategoryPortalSection(context, areaVenues, isWide),
        ),
        const SizedBox(height: 20),

        // 5. Horizontal "Available Tonight" / "Book Again" Rail
        HagzyReveal(
          index: 4,
          child: _buildTonightRail(context, tonight),
        ),
        const SizedBox(height: 20),

        // 6. Active Promo Codes Rail
        HagzyReveal(
          index: 5,
          child: _buildPromoCodesSection(context),
        ),
        const SizedBox(height: 20),

        // 7. Hagzy Lifestyle Passport Card
        HagzyReveal(
          index: 6,
          child: _buildPassportSection(context),
        ),
      ],
    );

    if (onRefresh == null) return listContent;
    return RefreshIndicator(
      color: kBrandAccent,
      backgroundColor: kPanel,
      onRefresh: onRefresh!,
      child: listContent,
    );
  }

  Widget _buildHeader(BuildContext context, bool isWide) {
    final first = _firstName();
    final greeting = isSignedIn && first.isNotEmpty
        ? localized(arabic, 'Welcome back, $first', 'أهلاً بك، $first')
        : localized(arabic, 'Welcome to Hagzy', 'أهلاً بك في حجزي');
    final subtitle = localized(
      arabic,
      'Book courts, salons, gaming lounges & workspaces in seconds.',
      'احجز ملاعب، صالونات، ألعاب ومساحات عمل في ثوانٍ.',
    );
    final areaLabel = governorateName(currentArea, arabic);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            HagzyTap(
              key: const Key('home_area_chip'),
              scaleDown: 0.96,
              haptic: HagzyHapticStyle.selection,
              onTap: onChooseArea,
              child: Container(
                constraints: const BoxConstraints(minHeight: 36),
                padding:
                    const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
                decoration: BoxDecoration(
                  color: kPanel,
                  borderRadius: BorderRadius.circular(HagzyTokens.radiusFull),
                  border: Border.all(color: kBorder),
                  boxShadow: HagzyTheme.subtleShadow,
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.location_on_rounded,
                        size: 15, color: kBrandAccent),
                    const SizedBox(width: 5),
                    Text(
                      areaLabel,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: kInk,
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(width: 3),
                    Icon(Icons.keyboard_arrow_down_rounded,
                        size: 16, color: kMuted),
                  ],
                ),
              ),
            ),
            const Spacer(),
            if (isSignedIn && walletBalance != null)
              HagzyTap(
                key: const Key('concierge_wallet_pill'),
                scaleDown: 0.95,
                haptic: HagzyHapticStyle.selection,
                onTap: onOpenBookings,
                child: Container(
                  constraints: const BoxConstraints(minHeight: 36),
                  padding:
                      const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
                  decoration: BoxDecoration(
                    color: kPanel,
                    borderRadius:
                        BorderRadius.circular(HagzyTokens.radiusFull),
                    border: Border.all(color: kBorder),
                    boxShadow: HagzyTheme.subtleShadow,
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.account_balance_wallet_rounded,
                        size: 15,
                        color: kBrandAccent,
                      ),
                      const SizedBox(width: 6),
                      Text(
                        '${formatMoney(walletBalance!)} ${localized(arabic, 'EGP', 'ج.م')}',
                        style: hagzyMonoStyle(
                          color: kInk,
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          arabic: arabic,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 12),
        Text(
          greeting,
          style: hagzyDisplayStyle(
            arabic: arabic,
            fontSize: isWide ? 26 : 22,
            color: kInk,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          subtitle,
          style: TextStyle(
            color: kMuted,
            fontSize: 13.5,
            fontWeight: FontWeight.w500,
            height: 1.35,
          ),
        ),
      ],
    );
  }

  Widget _buildCommandBar(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: HagzyTap(
            key: const Key('home_search_bar'),
            scaleDown: 0.985,
            haptic: HagzyHapticStyle.selection,
            onTap: onExploreSearch,
            child: Container(
              height: 48,
              padding: const EdgeInsets.symmetric(horizontal: 14),
              decoration: BoxDecoration(
                color: kPanel,
                borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
                border: Border.all(color: kBorder),
                boxShadow: HagzyTheme.subtleShadow,
              ),
              child: Row(
                children: [
                  Icon(Icons.search_rounded, size: 20, color: kBrandAccent),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      localized(
                        arabic,
                        'Search padel, salons, gaming, study...',
                        'ابحث عن ملاعب، صالونات، ألعاب، مذاكرة...',
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: kMuted,
                        fontSize: 13.5,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(width: 10),
        Tooltip(
          message: localized(arabic, 'Near Me Map', 'خريطة الأماكن القريبة'),
          child: HagzyTap(
            key: const Key('home_map_button'),
            scaleDown: 0.95,
            haptic: HagzyHapticStyle.selection,
            onTap: onExploreMap,
            child: Container(
              height: 48,
              constraints: const BoxConstraints(minWidth: 48),
              padding: const EdgeInsets.symmetric(horizontal: 13),
              decoration: BoxDecoration(
                color: kAccentSurface,
                borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
                boxShadow: HagzyTheme.subtleShadow,
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.map_outlined,
                      size: 19, color: Colors.white),
                  const SizedBox(width: 6),
                  Text(
                    localized(arabic, 'Map', 'الخريطة'),
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 12.5,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildCategoryPortalSection(
    BuildContext context,
    List<Venue> areaVenues,
    bool isWide,
  ) {
    final portals = [
      (
        key: const Key('home_portal_sports'),
        type: VenueType.sports,
        title: localized(arabic, 'Sports', 'ملاعب ورياضة'),
        subtitle: localized(arabic, 'Padel & Football', 'بادل وكرة قدم'),
        icon: Icons.sports_tennis_rounded,
      ),
      (
        key: const Key('home_portal_salon'),
        type: VenueType.salon,
        title: localized(arabic, 'Grooming', 'حلاقة وعناية'),
        subtitle: localized(arabic, 'Salons & Barbers', 'صالونات وحلاقة'),
        icon: Icons.content_cut_rounded,
      ),
      (
        key: const Key('home_portal_lounge'),
        type: VenueType.lounge,
        title: localized(arabic, 'Gaming & Escape', 'ألعاب وغرف هروب'),
        subtitle: localized(arabic, 'Lounges & Rooms', 'بلايستيشن وهروب'),
        icon: Icons.sports_esports_rounded,
      ),
      (
        key: const Key('home_portal_workspace'),
        type: VenueType.workspace,
        title: localized(arabic, 'Workspaces', 'مساحات عمل'),
        subtitle: localized(arabic, 'Study & Studios', 'مذاكرة واستوديوهات'),
        icon: Icons.workspaces_rounded,
      ),
    ];

    Widget buildCard(({
      Key key,
      VenueType type,
      String title,
      String subtitle,
      IconData icon,
    }) p) {
      final matching =
          areaVenues.where((v) => v.type == p.type).toList();
      final openCount = matching.where(_isVenueOpenNow).length;
      final totalCount = matching.length;

      return HagzyTap(
        key: p.key,
        scaleDown: 0.965,
        haptic: HagzyHapticStyle.selection,
        onTap: () => onExploreCategory(p.type),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: kPanel,
            borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
            border: Border.all(color: kBorder),
            boxShadow: HagzyTheme.subtleShadow,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Container(
                    width: 38,
                    height: 38,
                    decoration: BoxDecoration(
                      color: kSurfaceTint,
                      borderRadius:
                          BorderRadius.circular(HagzyTokens.radiusMedium),
                    ),
                    child: Icon(p.icon, size: 20, color: kBrandAccent),
                  ),
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                    decoration: BoxDecoration(
                      color: kSurfaceSubtle,
                      borderRadius:
                          BorderRadius.circular(HagzyTokens.radiusFull),
                    ),
                    child: Text(
                      '$openCount/$totalCount',
                      style: hagzyMonoStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        color: openCount > 0 ? kSuccess : kMuted,
                        arabic: arabic,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                p.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: kInk,
                  fontSize: 14.5,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                p.subtitle,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: kMuted,
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
          ),
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionHeading(
          title: localized(arabic, 'Pick a Category', 'اختر القسم'),
          subtitle: localized(
            arabic,
            'Live open / total spots in ${governorateName(currentArea, arabic)}',
            'الأماكن المفتوحة حالياً في ${governorateName(currentArea, arabic)}',
          ),
        ),
        const SizedBox(height: 10),
        if (isWide)
          Row(
            children: [
              for (var i = 0; i < portals.length; i++) ...[
                if (i > 0) const SizedBox(width: 10),
                Expanded(child: buildCard(portals[i])),
              ],
            ],
          )
        else ...[
          Row(
            children: [
              Expanded(child: buildCard(portals[0])),
              const SizedBox(width: 10),
              Expanded(child: buildCard(portals[1])),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(child: buildCard(portals[2])),
              const SizedBox(width: 10),
              Expanded(child: buildCard(portals[3])),
            ],
          ),
        ],
        const SizedBox(height: 12),
        SizedBox(
          width: double.infinity,
          child: OutlinedButton.icon(
            key: const Key('home_explore_all_btn'),
            onPressed: onExploreAll,
            icon: Icon(Icons.explore_rounded, size: 18, color: kBrandAccent),
            label: Text(
              localized(arabic, 'Explore All Venues', 'استكشف كل الأماكن'),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildTonightRail(BuildContext context, List<Venue> tonight) {
    final hasPastBooking = bookings.any((b) => !b.cancelled);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeading(
          title: hasPastBooking
              ? localized(arabic, 'Book Again & Tonight', 'احجز مجدداً والليلة')
              : localized(arabic, 'Available Tonight', 'متاح الليلة'),
          subtitle: localized(
            arabic,
            'Jump straight into instant slot booking',
            'ادخل مباشرة على اختيار الموعد',
          ),
          trailing: TextButton(
            onPressed: onExploreAll,
            child: Text(localized(arabic, 'See All', 'عرض الكل')),
          ),
        ),
        const SizedBox(height: 10),
        SizedBox(
          height: 158,
          child: isLoading && venues.isEmpty
              ? ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: 3,
                  separatorBuilder: (_, __) => const SizedBox(width: 10),
                  itemBuilder: (_, __) =>
                      const HagzyVenueSkeletonCard(compact: true),
                )
              : ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: tonight.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 10),
                  itemBuilder: (context, idx) {
                    final v = tonight[idx];
                    final isOpen = _isVenueOpenNow(v);
                    final minRate = v.items.isNotEmpty
                        ? v.items
                            .map((i) => i.hourlyRate)
                            .reduce((a, b) => a < b ? a : b)
                        : 0.0;
                    return HagzyTap(
                      scaleDown: 0.965,
                      haptic: HagzyHapticStyle.selection,
                      onTap: () => onSelectVenue(v),
                      child: Container(
                        width: 220,
                        decoration: BoxDecoration(
                          color: kPanel,
                          borderRadius:
                              BorderRadius.circular(HagzyTokens.radiusLarge),
                          border: Border.all(color: kBorder),
                          boxShadow: HagzyTheme.subtleShadow,
                        ),
                        clipBehavior: Clip.antiAlias,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            SizedBox(
                              height: 82,
                              width: double.infinity,
                              child: Stack(
                                fit: StackFit.expand,
                                children: [
                                  if (v.imageUrl != null &&
                                      v.imageUrl!.isNotEmpty)
                                    HagzySmartImage(
                                      imageUrl: v.imageUrl!,
                                      fit: BoxFit.cover,
                                      errorWidget: Container(
                                        color: kSurfaceSubtle,
                                        alignment: Alignment.center,
                                        child: Icon(v.type.icon,
                                            color: kBrandAccent, size: 26),
                                      ),
                                    )
                                  else
                                    Container(
                                      color: kSurfaceSubtle,
                                      alignment: Alignment.center,
                                      child: Icon(v.type.icon,
                                          color: kBrandAccent, size: 26),
                                    ),
                                  PositionedDirectional(
                                    top: 8,
                                    start: 8,
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                          horizontal: 7, vertical: 3),
                                      decoration: BoxDecoration(
                                        color: kObsidian.withValues(alpha: 0.8),
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                      child: Text(
                                        isOpen
                                            ? localized(
                                                arabic, 'Open Now', 'مفتوح')
                                            : localized(
                                                arabic, 'Upcoming', 'قريباً'),
                                        style: TextStyle(
                                          color: isOpen
                                              ? const Color(0xFF4ADE80)
                                              : Colors.white,
                                          fontSize: 10.5,
                                          fontWeight: FontWeight.w800,
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            Padding(
                              padding:
                                  const EdgeInsets.fromLTRB(11, 8, 11, 8),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    displayLocalizedTitle(v.name, arabic),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      color: kInk,
                                      fontSize: 13.5,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                  const SizedBox(height: 3),
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          displayLocalizedLocation(
                                              v.location, arabic),
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(
                                            color: kMuted,
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w500,
                                          ),
                                        ),
                                      ),
                                      if (minRate > 0) ...[
                                        const SizedBox(width: 6),
                                        Text(
                                          '${formatMoney(minRate)} ${localized(arabic, 'EGP', 'ج.م')}',
                                          style: hagzyMonoStyle(
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w800,
                                            color: kBrandAccent,
                                            arabic: arabic,
                                          ),
                                        ),
                                      ],
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }

  Widget _buildPromoCodesSection(BuildContext context) {
    return Column(
      key: const Key('home_promos_section'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeading(
          title: localized(arabic, 'Active Promo Codes', 'أكواد الخصم المتاحة'),
          subtitle: localized(
            arabic,
            'Tap any code to copy and apply at checkout',
            'اضغط على أي كود لنسخه واستخدامه عند الدفع',
          ),
        ),
        const SizedBox(height: 10),
        SizedBox(
          height: 112,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: kAvailablePromos.length,
            separatorBuilder: (_, __) => const SizedBox(width: 10),
            itemBuilder: (context, idx) {
              final offer = kAvailablePromos[idx];
              final badgeLabel = offer.discountType == 'percent'
                  ? '${offer.value.toStringAsFixed(0)}% ${localized(arabic, 'OFF', 'خصم')}'
                  : '${formatMoney(offer.value)} ${localized(arabic, 'EGP OFF', 'ج.م خصم')}';
              final description = arabic
                  ? offer.arabicDescription
                  : offer.englishDescription;
              return HagzyTap(
                key: Key('home_promo_card_${offer.code}'),
                scaleDown: 0.965,
                haptic: HagzyHapticStyle.selection,
                onTap: () {
                  Clipboard.setData(ClipboardData(text: offer.code));
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      behavior: SnackBarBehavior.floating,
                      backgroundColor: kSnackBarBg,
                      content: Text(
                        localized(
                          arabic,
                          'Promo code ${offer.code} copied — apply it at checkout!',
                          'تم نسخ الكود ${offer.code} — استخدمه عند الدفع!',
                        ),
                      ),
                    ),
                  );
                },
                child: Container(
                  width: 214,
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: kPanel,
                    borderRadius:
                        BorderRadius.circular(HagzyTokens.radiusLarge),
                    border: Border.all(color: kBorder),
                    boxShadow: HagzyTheme.subtleShadow,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: kSurfaceTint,
                              borderRadius:
                                  BorderRadius.circular(HagzyTokens.radiusXs),
                              border: Border.all(
                                color: kBrandAccent.withValues(alpha: 0.35),
                              ),
                            ),
                            child: Text(
                              offer.code,
                              style: hagzyMonoStyle(
                                color: kBrandAccent,
                                fontSize: 12,
                                fontWeight: FontWeight.w900,
                                arabic: false,
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                          Flexible(
                            child: Text(
                              badgeLabel,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: hagzyMonoStyle(
                                color: kInk,
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                arabic: arabic,
                              ),
                            ),
                          ),
                          const SizedBox(width: 4),
                          Icon(Icons.copy_rounded, size: 14, color: kMuted),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Expanded(
                        child: Text(
                          description,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: kInk,
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            height: 1.3,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _buildPassportSection(BuildContext context) {
    final score = _computeReliabilityScore();
    final progress = (score / 100.0).clamp(0.0, 1.0);
    final unlockedZeroDeposit = score >= 95.0;

    return HagzyTap(
      key: const Key('home_passport_card'),
      scaleDown: 0.97,
      haptic: HagzyHapticStyle.selection,
      onTap: onOpenProfile,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: kPanel,
          borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
          border: Border.all(color: kBorder),
          boxShadow: HagzyTheme.subtleShadow,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.verified_user_rounded,
                    size: 18,
                    color: unlockedZeroDeposit ? kSuccess : kBrandAccent),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    localized(
                        arabic, 'Hagzy Lifestyle Passport', 'باسبور حجزي'),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: kInk,
                      fontSize: 13.5,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                Text(
                  '${score.toStringAsFixed(0)}%',
                  style: hagzyMonoStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w900,
                    color: unlockedZeroDeposit ? kSuccess : kBrandAccent,
                    arabic: arabic,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: LinearProgressIndicator(
                value: progress,
                minHeight: 6,
                backgroundColor: kSurfaceSubtle,
                valueColor: AlwaysStoppedAnimation<Color>(
                  unlockedZeroDeposit ? kSuccess : kBrandAccent,
                ),
              ),
            ),
            const SizedBox(height: 6),
            Text(
              unlockedZeroDeposit
                  ? localized(
                      arabic,
                      '0%-deposit weekday holds unlocked ✓',
                      'ميزة الحجز بدون عربون أيام الأسبوع مفعلة ✓',
                    )
                  : localized(
                      arabic,
                      'Reach 95% score for 0%-deposit weekday bookings',
                      'اوصل ٩٥٪ لحجز أيام الأسبوع بدون عربون',
                    ),
              style: TextStyle(
                color: kMuted,
                fontSize: 11.5,
                fontWeight: FontWeight.w500,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _HomeLiveContextCard extends StatelessWidget {
  const _HomeLiveContextCard({
    required this.booking,
    required this.venue,
    required this.space,
    required this.isPendingHold,
    required this.arabic,
    required this.onResumePayment,
    required this.onShowQrPass,
    required this.onViewAllBookings,
  });

  final Booking booking;
  final Venue? venue;
  final VenueItem? space;
  final bool isPendingHold;
  final bool arabic;
  final VoidCallback onResumePayment;
  final VoidCallback onShowQrPass;
  final VoidCallback onViewAllBookings;

  String _holdRemainingText() {
    final exp = booking.holdExpiresAt;
    if (exp == null) {
      return localized(arabic, '15m hold active', 'الحجز المؤقت ساري');
    }
    final mins = exp.difference(DateTime.now()).inMinutes.clamp(1, 90);
    return localized(arabic, '${mins}m left to pay', 'باقي $mins دقيقة للدفع');
  }

  @override
  Widget build(BuildContext context) {
    final isDark = kDarkMode.value;
    final bgColor = isPendingHold
        ? (isDark ? const Color(0xFF261A16) : const Color(0xFFFFF7F4))
        : (isDark ? const Color(0xFF1F1D1A) : kObsidian);
    final borderColor = isPendingHold
        ? kBrandAccent.withValues(alpha: isDark ? 0.55 : 0.35)
        : (isDark ? kBorder : kObsidian);
    final titleColor = isPendingHold ? kInk : Colors.white;
    final subColor =
        isPendingHold ? kMuted : Colors.white.withValues(alpha: 0.72);
    final eyebrowColor = kBrandAccent;

    final venueTitle = venue?.name ??
        localized(arabic, 'Your Reservation', 'حجزك');
    final spaceLabel = space?.name ?? booking.itemId;

    return HagzyTap(
      key: const Key('concierge_booking_banner'),
      scaleDown: 0.985,
      haptic: HagzyHapticStyle.selection,
      onTap: isPendingHold ? onResumePayment : onViewAllBookings,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: bgColor,
          borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
          border: Border.all(color: borderColor, width: 1.0),
          boxShadow: HagzyTheme.subtleShadow,
        ),
        child: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: isPendingHold
                    ? kBrandAccent.withValues(alpha: 0.14)
                    : Colors.white.withValues(alpha: 0.10),
                borderRadius: BorderRadius.circular(HagzyTokens.radiusMedium),
              ),
              child: Icon(
                isPendingHold
                    ? Icons.schedule_rounded
                    : Icons.qr_code_2_rounded,
                size: 20,
                color: eyebrowColor,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      LivePulseDot(color: eyebrowColor, size: 6),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          isPendingHold
                              ? _holdRemainingText()
                              : localized(arabic, 'NEXT UP · CONFIRMED',
                                  'حجزك القادم · مؤكد'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: hagzyMonoStyle(
                            color: eyebrowColor,
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                            arabic: arabic,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 2),
                  Text(
                    '$venueTitle · $spaceLabel',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: titleColor,
                      fontSize: 14,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 1),
                  Directionality(
                    textDirection: TextDirection.ltr,
                    child: Text(
                      formatDateTime(booking.startsAt),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: hagzyMonoStyle(
                        color: subColor,
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 10),
            FilledButton(
              key: Key(isPendingHold
                  ? 'home_resume_payment_btn'
                  : 'home_show_qr_btn'),
              style: FilledButton.styleFrom(
                backgroundColor: kBrandAccent,
                foregroundColor: Colors.white,
                minimumSize: const Size(0, 40),
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                shape: RoundedRectangleBorder(
                  borderRadius:
                      BorderRadius.circular(HagzyTokens.radiusMedium),
                ),
              ),
              onPressed: isPendingHold ? onResumePayment : onShowQrPass,
              child: Text(
                isPendingHold
                    ? localized(arabic, 'Resume Payment', 'أكمل الدفع')
                    : localized(arabic, 'Show QR Pass', 'عرض التذكرة'),
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
