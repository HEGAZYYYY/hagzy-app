import 'package:flutter/material.dart';

import '../models/models.dart';
import '../theme/hagzy_theme.dart';
import 'hagzy_components.dart';
import 'hagzy_motion.dart';

class TimeSlot {
  const TimeSlot({
    required this.start,
    required this.label,
    required this.available,
    this.startLabel = '',
    this.endLabel = '',
    this.isBooked = false,
    this.isHold = false,
    this.isPast = false,
  });

  final DateTime start;
  final String label;
  final bool available;
  final String startLabel;
  final String endLabel;
  final bool isBooked;
  final bool isHold;
  final bool isPast;
}

class TimeSlotPill extends StatelessWidget {
  const TimeSlotPill({
    super.key,
    required this.label,
    required this.selected,
    required this.available,
    required this.onTap,
    this.subLabel,
    this.expandWidth = false,
  });

  final String label;
  final bool selected;
  final bool available;
  final VoidCallback? onTap;
  final String? subLabel;
  final bool expandWidth;

  @override
  Widget build(BuildContext context) {
    final selBg = kAccentSurface;
    final selFg = kAccentOnSurface;
    final hasSub = subLabel != null && subLabel!.trim().isNotEmpty;

    return HagzyInteractiveSurface(
      enabled: available,
      hoverLift: 1.0,
      pressScale: 0.96,
      haptic: HagzyHapticStyle.selection,
      onTap: onTap,
      builder: (context, hovered, _) => AnimatedContainer(
        duration: HagzyMotion.durationMicro,
        curve: HagzyMotion.curveSnappy,
        width: expandWidth ? double.infinity : null,
        constraints: const BoxConstraints(minHeight: 46),
        decoration: BoxDecoration(
          color: selected
              ? selBg
              : available
                  ? kPanel
                  : kSurfaceSubtle.withValues(alpha: 0.72),
          borderRadius: BorderRadius.circular(HagzyTokens.radiusSmall),
          border: Border.all(
            color: selected
                ? selBg
                : available
                    ? (hovered ? kBorderStrong : kBorder)
                    : kBorder.withValues(alpha: 0.50),
            width: selected ? 1.5 : 1.0,
          ),
        ),
        child: Padding(
          padding: EdgeInsets.symmetric(
            horizontal: expandWidth ? 8 : 13,
            vertical: hasSub ? 8 : 10,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Row(
                mainAxisSize: expandWidth ? MainAxisSize.max : MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  if (selected || (!available && !hasSub)) ...[
                    Icon(
                      selected
                          ? Icons.check_rounded
                          : Icons.lock_clock_outlined,
                      size: 13,
                      color:
                          selected ? selFg : kMuted.withValues(alpha: 0.65),
                    ),
                    const SizedBox(width: 4),
                  ],
                  Flexible(
                    child: Text(
                      label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.center,
                      style: hagzyMonoStyle(
                        color: selected
                            ? selFg
                            : available
                                ? kInk
                                : kMuted.withValues(alpha: 0.58),
                        fontSize: 12.2,
                        fontWeight:
                            selected ? FontWeight.w800 : FontWeight.w700,
                        arabic: isArabicMode,
                      ),
                    ),
                  ),
                ],
              ),
              if (hasSub) ...[
                const SizedBox(height: 2),
                Text(
                  subLabel!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: hagzyTextStyle(
                    arabic: isArabicMode,
                    fontSize: 10.5,
                    fontWeight: FontWeight.w600,
                    color: selected
                        ? selFg.withValues(alpha: 0.85)
                        : available
                            ? kMuted
                            : kMuted.withValues(alpha: 0.55),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Builds the 30-minute bookable slot list for a specific venue, unit, and day.
List<TimeSlot> buildVenueTimeSlots({
  required BuildContext context,
  required Venue venue,
  required VenueItem item,
  required DateTime date,
  required int durationMinutes,
  required List<Booking> bookings,
  required bool arabic,
}) {
  final slots = <TimeSlot>[];
  final day = DateTime(date.year, date.month, date.day);
  final openMin = (venue.openHour.clamp(6, 20)) * 60;
  final closeMin = (venue.closeHour.clamp(openMin ~/ 60 + 1, 23)) * 60;
  final now = DateTime.now();

  for (var minutes = openMin; minutes <= closeMin; minutes += 30) {
    final start = day.add(Duration(minutes: minutes));
    final end = start.add(Duration(minutes: durationMinutes));
    final isPast = !start.isAfter(now);
    final overlap = bookings
        .where((booking) =>
            booking.blocksAvailability &&
            booking.venueId == venue.id &&
            booking.itemId == item.id &&
            start.isBefore(booking.endsAt) &&
            end.isAfter(booking.startsAt))
        .firstOrNull;
    final isBooked = overlap != null;
    final isHold = overlap?.isPendingPayment ?? false;
    final startLabel = TimeOfDay.fromDateTime(start).format(context);
    final endLabel = TimeOfDay.fromDateTime(end).format(context);
    final statusSuffix = isBooked
        ? (isHold
            ? localized(arabic, ' · Held', ' · محجوز مؤقتاً')
            : localized(arabic, ' · Booked', ' · محجوز'))
        : '';

    slots.add(TimeSlot(
      start: start,
      label: '$startLabel$statusSuffix',
      startLabel: startLabel,
      endLabel: endLabel,
      available: !isPast && !isBooked,
      isBooked: isBooked,
      isHold: isHold,
      isPast: isPast,
    ));
  }
  return slots;
}

class HagzyTimeSlotPicker extends StatefulWidget {
  const HagzyTimeSlotPicker({
    super.key,
    required this.venue,
    required this.item,
    required this.date,
    required this.durationMinutes,
    required this.bookings,
    required this.selectedStart,
    required this.arabic,
    required this.onDateChanged,
    required this.onSelectTime,
    this.title,
  });

  final Venue venue;
  final VenueItem item;
  final DateTime date;
  final int durationMinutes;
  final List<Booking> bookings;
  final DateTime? selectedStart;
  final bool arabic;
  final ValueChanged<DateTime> onDateChanged;
  final ValueChanged<DateTime> onSelectTime;
  final String? title;

  @override
  State<HagzyTimeSlotPicker> createState() => _HagzyTimeSlotPickerState();
}

class _HagzyTimeSlotPickerState extends State<HagzyTimeSlotPicker> {
  int _selectedPeriod = 0; // 0: Morning, 1: Afternoon, 2: Evening
  bool _hideUnavailable = false;
  bool _initializedPeriod = false;

  int _periodForHour(int hour) {
    if (hour < 13) return 0;
    if (hour < 17) return 1;
    return 2;
  }

  void _pickBestPeriodForSlots(List<TimeSlot> allSlots, {DateTime? anchor}) {
    if (anchor != null) {
      _selectedPeriod = _periodForHour(anchor.hour);
      return;
    }
    final morningAvail =
        allSlots.any((s) => s.start.hour < 13 && s.available);
    final afternoonAvail = allSlots
        .any((s) => s.start.hour >= 13 && s.start.hour < 17 && s.available);
    final eveningAvail =
        allSlots.any((s) => s.start.hour >= 17 && s.available);
    if (morningAvail) {
      _selectedPeriod = 0;
    } else if (afternoonAvail) {
      _selectedPeriod = 1;
    } else if (eveningAvail) {
      _selectedPeriod = 2;
    } else {
      final hasEvening = allSlots.any((s) => s.start.hour >= 17);
      _selectedPeriod = hasEvening ? 2 : 0;
    }
  }

  @override
  void didUpdateWidget(covariant HagzyTimeSlotPicker oldWidget) {
    super.didUpdateWidget(oldWidget);
    final dateChanged = oldWidget.date.year != widget.date.year ||
        oldWidget.date.month != widget.date.month ||
        oldWidget.date.day != widget.date.day;
    final unitChanged = oldWidget.item.id != widget.item.id ||
        oldWidget.venue.id != widget.venue.id;
    if (dateChanged || unitChanged) {
      _initializedPeriod = false;
    } else if (widget.selectedStart != null &&
        widget.selectedStart != oldWidget.selectedStart) {
      _selectedPeriod = _periodForHour(widget.selectedStart!.hour);
    }
  }

  String _dayLabel(DateTime date, bool arabic) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final target = DateTime(date.year, date.month, date.day);
    final diff = target.difference(today).inDays;
    if (diff == 0) return localized(arabic, 'Today', 'اليوم');
    if (diff == 1) return localized(arabic, 'Tomorrow', 'غداً');
    const weekdaysEn = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weekdaysAr = [
      'الإثنين',
      'الثلاثاء',
      'الأربعاء',
      'الخميس',
      'الجمعة',
      'السبت',
      'الأحد',
    ];
    return localized(
        arabic, weekdaysEn[date.weekday - 1], weekdaysAr[date.weekday - 1]);
  }

  String _monthLabel(int month, bool arabic) {
    const monthsEn = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    const monthsAr = [
      'يناير',
      'فبراير',
      'مارس',
      'أبريل',
      'مايو',
      'يونيو',
      'يوليو',
      'أغسطس',
      'سبتمبر',
      'أكتوبر',
      'نوفمبر',
      'ديسمبر',
    ];
    return localized(arabic, monthsEn[month - 1], monthsAr[month - 1]);
  }

  @override
  Widget build(BuildContext context) {
    final ar = widget.arabic;
    final allSlots = buildVenueTimeSlots(
      context: context,
      venue: widget.venue,
      item: widget.item,
      date: widget.date,
      durationMinutes: widget.durationMinutes,
      bookings: widget.bookings,
      arabic: ar,
    );

    if (!_initializedPeriod) {
      _pickBestPeriodForSlots(allSlots, anchor: widget.selectedStart);
      _initializedPeriod = true;
    }

    final morningSlots = allSlots.where((s) => s.start.hour < 13).toList();
    final afternoonSlots = allSlots
        .where((s) => s.start.hour >= 13 && s.start.hour < 17)
        .toList();
    final eveningSlots = allSlots.where((s) => s.start.hour >= 17).toList();

    final periods = <(int, String, String, IconData, List<TimeSlot>)>[
      if (morningSlots.isNotEmpty)
        (
          0,
          localized(ar, 'Morning', 'الصباح'),
          localized(ar, 'Before 1 PM', 'قبل ١ م'),
          Icons.wb_sunny_rounded,
          morningSlots,
        ),
      if (afternoonSlots.isNotEmpty)
        (
          1,
          localized(ar, 'Afternoon', 'الظهر'),
          localized(ar, '1 - 5 PM', '١ - ٥ م'),
          Icons.wb_twilight_rounded,
          afternoonSlots,
        ),
      if (eveningSlots.isNotEmpty)
        (
          2,
          localized(ar, 'Evening', 'المساء'),
          localized(ar, '5 PM+', '٥ م+'),
          Icons.nightlight_round,
          eveningSlots,
        ),
    ];

    final activeEntry = periods.firstWhere(
      (p) => p.$1 == _selectedPeriod,
      orElse: () => periods.isNotEmpty
          ? periods.first
          : (0, '', '', Icons.schedule_rounded, allSlots),
    );
    final activeSlots = activeEntry.$5;
    final visibleSlots = _hideUnavailable
        ? activeSlots.where((s) => s.available).toList()
        : activeSlots;

    final nextAvailable = allSlots.where((s) => s.available).firstOrNull;
    final primeEvening = allSlots
        .where((s) => s.available && s.start.hour >= 18)
        .firstOrNull;
    final nextOtherPeriod = periods
        .where((p) => p.$1 != activeEntry.$1 && p.$5.any((s) => s.available))
        .firstOrNull;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        // Title & Full Calendar Picker Pill
        Row(
          children: [
            Expanded(
              child: Text(
                widget.title ??
                    localized(
                      ar,
                      'Pick an Available Time',
                      'اختر وقتاً متاحاً',
                    ),
                style: hagzyTextStyle(
                  arabic: ar,
                  fontSize: 15.5,
                  fontWeight: FontWeight.w900,
                  color: kInk,
                ),
              ),
            ),
            InkWell(
              borderRadius: BorderRadius.circular(999),
              onTap: () async {
                final now = DateTime.now();
                final today = DateTime(now.year, now.month, now.day);
                final selectedDate = await showDatePicker(
                  context: context,
                  initialDate:
                      widget.date.isBefore(today) ? today : widget.date,
                  firstDate: today,
                  lastDate: today.add(const Duration(days: 180)),
                );
                if (selectedDate != null) {
                  widget.onDateChanged(selectedDate);
                }
              },
              child: Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
                decoration: BoxDecoration(
                  color: kSurfaceSubtle,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: kBorder),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      Icons.calendar_month_rounded,
                      size: 15,
                      color: kBrandAccent,
                    ),
                    const SizedBox(width: 5),
                    Text(
                      '${widget.date.day}/${widget.date.month}/${widget.date.year}',
                      style: hagzyMonoStyle(
                        fontSize: 12.0,
                        fontWeight: FontWeight.w800,
                        color: kInk,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),

        // Horizontal 14-day Date Strip
        _buildDateStrip(ar),
        const SizedBox(height: 12),

        // Quick-Pick Shortcuts & Available-Only Filter
        Wrap(
          spacing: 8,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            if (nextAvailable != null)
              _buildShortcutChip(
                ar: ar,
                icon: Icons.bolt_rounded,
                label: localized(
                  ar,
                  'Next · ${nextAvailable.startLabel}',
                  'أقرب موعد · ${nextAvailable.startLabel}',
                ),
                selected: widget.selectedStart == nextAvailable.start,
                onTap: () {
                  setState(() {
                    _selectedPeriod = _periodForHour(nextAvailable.start.hour);
                  });
                  widget.onSelectTime(nextAvailable.start);
                },
              ),
            if (primeEvening != null &&
                primeEvening.start != nextAvailable?.start)
              _buildShortcutChip(
                ar: ar,
                icon: Icons.nightlight_round,
                label: localized(
                  ar,
                  'Prime · ${primeEvening.startLabel}',
                  'مسائي مميز · ${primeEvening.startLabel}',
                ),
                selected: widget.selectedStart == primeEvening.start,
                onTap: () {
                  setState(() {
                    _selectedPeriod = _periodForHour(primeEvening.start.hour);
                  });
                  widget.onSelectTime(primeEvening.start);
                },
              ),
            _buildFilterChip(
              ar: ar,
              active: _hideUnavailable,
              label: localized(ar, 'Available only', 'المتاح فقط'),
              onTap: () => setState(() => _hideUnavailable = !_hideUnavailable),
            ),
          ],
        ),

        // Period Switcher Tabs
        if (periods.isNotEmpty) ...[
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: kSurfaceSubtle,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: kBorder),
            ),
            child: Row(
              children: periods.map((p) {
                final isSel = p.$1 == activeEntry.$1;
                final openCount = p.$5.where((s) => s.available).length;
                return Expanded(
                  child: GestureDetector(
                    onTap: () => setState(() => _selectedPeriod = p.$1),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 160),
                      padding: const EdgeInsets.symmetric(
                          horizontal: 6, vertical: 8),
                      decoration: BoxDecoration(
                        color: isSel ? kPanel : Colors.transparent,
                        borderRadius: BorderRadius.circular(10),
                        border: isSel ? Border.all(color: kBorder) : null,
                        boxShadow: isSel ? HagzyTheme.subtleShadow : null,
                      ),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                p.$4,
                                size: 13.5,
                                color: isSel ? kBrandAccent : kMuted,
                              ),
                              const SizedBox(width: 4),
                              Flexible(
                                child: Text(
                                  p.$2,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: hagzyTextStyle(
                                    arabic: ar,
                                    fontSize: 12,
                                    fontWeight: isSel
                                        ? FontWeight.w800
                                        : FontWeight.w600,
                                    color: isSel ? kInk : kMuted,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 2),
                          Text(
                            openCount > 0
                                ? localized(
                                    ar, '$openCount open', '$openCount متاح')
                                : localized(ar, 'None', 'لا يوجد'),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: hagzyMonoStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w700,
                              color: openCount > 0 ? kBrandAccent : kMuted,
                              arabic: ar,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ),
        ],
        const SizedBox(height: 12),

        // Active Period 3-Column Time Grid or Helpful Empty State
        if (visibleSlots.isEmpty)
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: kSurfaceSubtle,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: kBorder),
            ),
            child: Column(
              children: [
                Icon(Icons.event_busy_rounded, size: 24, color: kMuted),
                const SizedBox(height: 6),
                Text(
                  localized(
                    ar,
                    'No available slots in ${activeEntry.$2.toLowerCase()}',
                    'لا توجد مواعيد متاحة في فترة ${activeEntry.$2}',
                  ),
                  textAlign: TextAlign.center,
                  style: hagzyTextStyle(
                    arabic: ar,
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: kInk,
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  alignment: WrapAlignment.center,
                  children: [
                    if (nextOtherPeriod != null)
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: kInk,
                          side: BorderSide(color: kBorderStrong),
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 8),
                          shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(10)),
                        ),
                        onPressed: () =>
                            setState(() => _selectedPeriod = nextOtherPeriod.$1),
                        icon: Icon(nextOtherPeriod.$4,
                            size: 15, color: kBrandAccent),
                        label: Text(
                          localized(
                            ar,
                            'Jump to ${nextOtherPeriod.$2}',
                            'انتقل إلى ${nextOtherPeriod.$2}',
                          ),
                          style: const TextStyle(
                              fontSize: 12.5, fontWeight: FontWeight.w700),
                        ),
                      )
                    else
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: kInk,
                          side: BorderSide(color: kBorderStrong),
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 8),
                          shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(10)),
                        ),
                        onPressed: () {
                          final nextDay = DateTime(
                            widget.date.year,
                            widget.date.month,
                            widget.date.day + 1,
                          );
                          widget.onDateChanged(nextDay);
                        },
                        icon: Icon(Icons.today_rounded,
                            size: 15, color: kBrandAccent),
                        label: Text(
                          localized(ar, 'Check Tomorrow', 'عرض مواعيد غداً'),
                          style: const TextStyle(
                              fontSize: 12.5, fontWeight: FontWeight.w700),
                        ),
                      ),
                  ],
                ),
              ],
            ),
          )
        else
          LayoutBuilder(
            builder: (context, constraints) {
              const spacing = 8.0;
              final cols = constraints.maxWidth >= 260 ? 3 : 2;
              final cellWidth =
                  (constraints.maxWidth - (spacing * (cols - 1))) / cols;

              return Wrap(
                spacing: spacing,
                runSpacing: spacing,
                children: visibleSlots.map((slot) {
                  final isSel = widget.selectedStart == slot.start;
                  final subLabel = slot.isBooked
                      ? (slot.isHold
                          ? localized(ar, 'Held', 'محجوز مؤقتاً')
                          : localized(ar, 'Booked', 'محجوز'))
                      : slot.isPast
                          ? localized(ar, 'Passed', 'انتهى')
                          : '→ ${slot.endLabel}';

                  return SizedBox(
                    width: cellWidth,
                    child: TimeSlotPill(
                      label: slot.startLabel.isNotEmpty
                          ? slot.startLabel
                          : slot.label,
                      subLabel: subLabel,
                      expandWidth: true,
                      selected: isSel,
                      available: slot.available,
                      onTap: slot.available
                          ? () => widget.onSelectTime(slot.start)
                          : null,
                    ),
                  );
                }).toList(),
              );
            },
          ),
      ],
    );
  }

  Widget _buildShortcutChip({
    required bool ar,
    required IconData icon,
    required String label,
    required bool selected,
    required VoidCallback onTap,
  }) {
    return InkWell(
      borderRadius: BorderRadius.circular(999),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
        decoration: BoxDecoration(
          color: selected
              ? kBrandAccent.withValues(alpha: 0.14)
              : kPanelElevated,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: selected ? kBrandAccent : kBorderStrong,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 14, color: kBrandAccent),
            const SizedBox(width: 5),
            Text(
              label,
              style: hagzyTextStyle(
                arabic: ar,
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: kInk,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFilterChip({
    required bool ar,
    required bool active,
    required String label,
    required VoidCallback onTap,
  }) {
    return InkWell(
      borderRadius: BorderRadius.circular(999),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
        decoration: BoxDecoration(
          color: active ? kAccentSurface : kSurfaceSubtle,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: active ? kAccentSurface : kBorder,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              active
                  ? Icons.check_circle_rounded
                  : Icons.filter_list_rounded,
              size: 14,
              color: active ? kAccentOnSurface : kMuted,
            ),
            const SizedBox(width: 5),
            Text(
              label,
              style: hagzyTextStyle(
                arabic: ar,
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: active ? kAccentOnSurface : kMuted,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildDateStrip(bool arabic) {
    final today = DateTime.now();
    final days = List.generate(
      14,
      (index) => DateTime(today.year, today.month, today.day + index),
    );
    return SizedBox(
      height: 86,
      child: ListView.builder(
        scrollDirection: Axis.horizontal,
        itemCount: days.length,
        itemBuilder: (context, index) {
          final d = days[index];
          final isSelected = d.year == widget.date.year &&
              d.month == widget.date.month &&
              d.day == widget.date.day;
          final selBg = kAccentSurface;
          final selFg = kAccentOnSurface;
          final selSub = selFg.withValues(alpha: 0.80);

          return Padding(
            padding: const EdgeInsetsDirectional.only(end: 8),
            child: HagzyInteractiveSurface(
              hoverLift: 1.5,
              pressScale: 0.94,
              onTap: () => widget.onDateChanged(d),
              builder: (context, hovered, _) => AnimatedContainer(
                duration: HagzyMotion.durationMicro,
                curve: HagzyMotion.curveSnappy,
                width: 68,
                padding: const EdgeInsets.symmetric(vertical: 6),
                decoration: BoxDecoration(
                  color: isSelected ? selBg : kPanel,
                  borderRadius: BorderRadius.circular(HagzyTokens.radiusSmall),
                  border: Border.all(
                    color: isSelected
                        ? selBg
                        : (hovered ? kBorderStrong : kBorder),
                    width: isSelected ? 1.5 : 1.1,
                  ),
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      _dayLabel(d, arabic),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 11.5,
                        height: 1.1,
                        fontWeight:
                            isSelected ? FontWeight.w800 : FontWeight.w600,
                        color: isSelected ? selSub : kMuted,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${d.day}'.padLeft(2, '0'),
                      style: hagzyMonoStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w900,
                        letterSpacing: -0.5,
                        color: isSelected ? selFg : kInk,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      _monthLabel(d.month, arabic),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 11.0,
                        height: 1.1,
                        fontWeight:
                            isSelected ? FontWeight.w700 : FontWeight.w500,
                        color: isSelected ? selSub : kMuted,
                      ),
                    ),
                    if (isSelected) ...[
                      const SizedBox(height: 4),
                      Container(
                        width: 16,
                        height: 2.5,
                        decoration: BoxDecoration(
                          color: selFg.withValues(alpha: 0.9),
                          borderRadius: BorderRadius.circular(99),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

/// Opens the unified time-choosing bottom sheet matching the inline venue booking experience.
Future<DateTime?> showHagzyTimePickerSheet({
  required BuildContext context,
  required Venue venue,
  required VenueItem item,
  required int durationMinutes,
  required List<Booking> bookings,
  required DateTime initialDate,
  DateTime? initialSelectedStart,
  required bool arabic,
}) {
  var sheetDate = DateTime(initialDate.year, initialDate.month, initialDate.day);
  DateTime? sheetSelected = initialSelectedStart;

  return showHagzySheet<DateTime>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setSheetState) {
        final formattedSelection = sheetSelected != null
            ? '${sheetSelected!.day}/${sheetSelected!.month} · ${TimeOfDay.fromDateTime(sheetSelected!).format(ctx)}'
            : null;
        return Directionality(
          textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
          child: HagzySheetShell(
            maxWidth: 520,
            maxHeightFactor: 0.90,
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(9),
                      decoration: BoxDecoration(
                        color: kBrandAccent.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Icon(
                        Icons.schedule_rounded,
                        size: 20,
                        color: kBrandAccent,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            localized(
                              arabic,
                              'Choose Date & Time',
                              'اختر التاريخ والوقت',
                            ),
                            style: hagzyTextStyle(
                              arabic: arabic,
                              fontSize: 17,
                              fontWeight: FontWeight.w900,
                              color: kInk,
                            ),
                          ),
                          Text(
                            '${displayLocalizedTitle(venue.name, arabic)} · ${item.name}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: hagzyTextStyle(
                              arabic: arabic,
                              fontSize: 12.5,
                              fontWeight: FontWeight.w600,
                              color: kMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.pop(ctx),
                      icon: Icon(Icons.close_rounded, color: kMuted),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Flexible(
                  child: SingleChildScrollView(
                    child: HagzyTimeSlotPicker(
                      venue: venue,
                      item: item,
                      date: sheetDate,
                      durationMinutes: durationMinutes,
                      bookings: bookings,
                      selectedStart: sheetSelected,
                      arabic: arabic,
                      onDateChanged: (newDate) {
                        setSheetState(() {
                          sheetDate = newDate;
                          if (sheetSelected != null &&
                              (sheetSelected!.year != newDate.year ||
                                  sheetSelected!.month != newDate.month ||
                                  sheetSelected!.day != newDate.day)) {
                            sheetSelected = null;
                          }
                        });
                      },
                      onSelectTime: (picked) {
                        setSheetState(() => sheetSelected = picked);
                      },
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: kAccentSurface,
                    foregroundColor: kAccentOnSurface,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  onPressed: sheetSelected == null
                      ? null
                      : () => Navigator.pop(ctx, sheetSelected),
                  child: Text(
                    formattedSelection != null
                        ? localized(
                            arabic,
                            'Confirm Time · $formattedSelection',
                            'تأكيد الموعد · $formattedSelection',
                          )
                        : localized(
                            arabic,
                            'Select an available slot',
                            'اختر موعداً متاحاً',
                          ),
                    style: const TextStyle(
                      fontSize: 14.5,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    ),
  );
}
