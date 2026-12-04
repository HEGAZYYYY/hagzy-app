import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../models/models.dart';
import '../theme/hagzy_theme.dart';
import 'hagzy_brand.dart';
import 'hagzy_components.dart';
import 'hagzy_motion.dart';

/// Opens the upgraded Hagzy QR Check-In Pass modal from Home or Bookings.
Future<void> showHagzyQrPassModal({
  required BuildContext context,
  required Booking booking,
  Venue? venue,
  VenueItem? space,
  required bool arabic,
  ValueListenable<List<Booking>>? bookingsListenable,
  VoidCallback? onDirections,
  VoidCallback? onReminderTap,
}) async {
  await showHagzyDialog<void>(
    context: context,
    builder: (ctx) => HagzyQrPassDialog(
      booking: booking,
      venue: venue,
      space: space,
      arabic: arabic,
      bookingsListenable: bookingsListenable,
      onDirections: onDirections,
      onReminderTap: onReminderTap,
    ),
  );
}

class HagzyQrPassDialog extends StatefulWidget {
  const HagzyQrPassDialog({
    super.key,
    required this.booking,
    this.venue,
    this.space,
    required this.arabic,
    this.bookingsListenable,
    this.onDirections,
    this.onReminderTap,
  });

  final Booking booking;
  final Venue? venue;
  final VenueItem? space;
  final bool arabic;
  final ValueListenable<List<Booking>>? bookingsListenable;
  final VoidCallback? onDirections;
  final VoidCallback? onReminderTap;

  @override
  State<HagzyQrPassDialog> createState() => _HagzyQrPassDialogState();
}

class _HagzyQrPassDialogState extends State<HagzyQrPassDialog>
    with SingleTickerProviderStateMixin {
  late Booking _liveBooking;
  AnimationController? _pulseCtrl;
  Timer? _copiedTimer;
  bool _copiedRef = false;

  @override
  void initState() {
    super.initState();
    _liveBooking = widget.booking;
    widget.bookingsListenable?.addListener(_handleBookingsChanged);
    if (!isHagzyTestRuntime) {
      _pulseCtrl = AnimationController(
        vsync: this,
        duration: const Duration(milliseconds: 2200),
      )..repeat(reverse: true);
    }
  }

  @override
  void didUpdateWidget(covariant HagzyQrPassDialog oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.bookingsListenable != widget.bookingsListenable) {
      oldWidget.bookingsListenable?.removeListener(_handleBookingsChanged);
      widget.bookingsListenable?.addListener(_handleBookingsChanged);
    }
  }

  @override
  void dispose() {
    widget.bookingsListenable?.removeListener(_handleBookingsChanged);
    _copiedTimer?.cancel();
    _pulseCtrl?.dispose();
    super.dispose();
  }

  void _handleBookingsChanged() {
    final list = widget.bookingsListenable?.value;
    if (list == null || !mounted) return;
    final updated = list.where((b) => b.id == _liveBooking.id).firstOrNull;
    if (updated == null) return;
    final wasCheckedIn =
        _liveBooking.checkedIn || _liveBooking.status == 'checked_in';
    final isNowCheckedIn = updated.checkedIn || updated.status == 'checked_in';
    if (updated != _liveBooking) {
      setState(() => _liveBooking = updated);
      if (!wasCheckedIn && isNowCheckedIn) {
        HagzyHaptics.medium();
      }
    }
  }

  String _reminderLabel(int offsetMinutes, bool arabic) {
    if (offsetMinutes >= 360) {
      return localized(arabic, '6h before', 'قبل ٦ ساعات');
    }
    if (offsetMinutes >= 120) {
      return localized(arabic, '2h before', 'قبل ساعتين');
    }
    return localized(arabic, '1h before', 'قبل ساعة');
  }

  Future<void> _copyPassRef(String qrPayload) async {
    final arabic = widget.arabic;
    final venueName = widget.venue?.name ?? _liveBooking.venueId;
    final spaceName = widget.space?.name ?? _liveBooking.itemId;
    final summary = arabic
        ? 'بطاقة دخول حجزي — $venueName ($spaceName)\nالموعد: ${formatDateTime(_liveBooking.startsAt)}\nالمرجع: ${_liveBooking.id}\n$qrPayload'
        : 'Hagzy Check-In Pass — $venueName ($spaceName)\nTime: ${formatDateTime(_liveBooking.startsAt)}\nRef: ${_liveBooking.id}\n$qrPayload';
    await Clipboard.setData(ClipboardData(text: summary));
    HagzyHaptics.selection();
    if (!mounted) return;
    setState(() => _copiedRef = true);
    _copiedTimer?.cancel();
    _copiedTimer = Timer(const Duration(seconds: 2), () {
      if (mounted) setState(() => _copiedRef = false);
    });
  }

  @override
  Widget build(BuildContext context) {
    final arabic = widget.arabic;
    final reduced = HagzyMotion.reduced(context);
    final booking = _liveBooking;
    final venue = widget.venue;
    final space = widget.space;

    final qrPayload = booking.qrCheckInUrl.isNotEmpty
        ? booking.qrCheckInUrl
        : 'https://hagzy.shop/partner?scanBooking=${Uri.encodeComponent(booking.id)}'
            '${booking.qrSignature.isNotEmpty ? '&sig=${Uri.encodeComponent(booking.qrSignature)}' : ''}';

    final paidAmount = booking.actualPaidAmount ??
        (booking.isConfirmed
            ? (booking.dueNow != null && booking.dueNow! > 0
                ? booking.dueNow!
                : (venue != null
                    ? booking.price * venue.depositPercent / 100
                    : booking.price * 0.25))
            : 0.0);
    final remainingDue = (booking.price - paidAmount).clamp(0.0, booking.price);
    final isCheckedIn = booking.checkedIn || booking.status == 'checked_in';
    final isVerifiedPass = booking.qrSignature.isNotEmpty;

    const passBg = Color(0xFF171614);
    const passSurface = Color(0xFF1C1A18);
    const passBorder = Color(0xFF2E2A25);
    const paperInk = Color(0xFFFAF8F4);
    const warmMuted = Color(0xFFB7B0A4);
    const sageSuccess = Color(0xFF4ADE80);

    return Dialog(
      backgroundColor: passBg,
      surfaceTintColor: Colors.transparent,
      insetPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 20),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(24),
        side: BorderSide(
          color: isCheckedIn
              ? sageSuccess.withValues(alpha: 0.55)
              : kVermilionBright.withValues(alpha: 0.40),
          width: 1.2,
        ),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 384),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Warm Espresso Boarding Pass Header
              Container(
                padding: const EdgeInsets.fromLTRB(20, 18, 12, 16),
                decoration: const BoxDecoration(
                  color: passSurface,
                  borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
                  border: Border(
                    bottom: BorderSide(color: passBorder),
                  ),
                ),
                child: Row(
                  children: [
                    const HagzyBrandSymbol(
                      size: 36,
                      variant: HagzyBrandVariant.volt,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Flexible(
                                child: Text(
                                  localized(arabic, 'HAGZY CHECK-IN PASS',
                                      'بطاقة دخول حجزي'),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: hagzyMonoStyle(
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w800,
                                    color: kVermilionBright,
                                    letterSpacing: 0.9,
                                    arabic: arabic,
                                  ),
                                ),
                              ),
                              if (isVerifiedPass) ...[
                                const SizedBox(width: 6),
                                const Icon(
                                  Icons.verified_rounded,
                                  size: 14,
                                  color: sageSuccess,
                                ),
                              ],
                            ],
                          ),
                          const SizedBox(height: 2),
                          Text(
                            venue?.name ?? booking.venueId,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w900,
                              color: paperInk,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: MaterialLocalizations.of(context).closeButtonTooltip,
                      style: IconButton.styleFrom(
                        minimumSize: const Size(44, 44),
                        fixedSize: const Size(44, 44),
                        backgroundColor: Colors.white.withValues(alpha: 0.08),
                        shape: const CircleBorder(),
                      ),
                      onPressed: () => Navigator.pop(context),
                      icon: const Icon(Icons.close_rounded,
                          size: 19, color: paperInk),
                    ),
                  ],
                ),
              ),

              Padding(
                padding: const EdgeInsets.fromLTRB(22, 20, 22, 20),
                child: Column(
                  children: [
                    // Live Check-In or Scannable QR Chamber
                    AnimatedSwitcher(
                      duration: reduced
                          ? Duration.zero
                          : const Duration(milliseconds: 280),
                      switchInCurve: HagzyMotion.curveDialogEnter,
                      child: isCheckedIn
                          ? Container(
                              key: const ValueKey('qr_checked_in_state'),
                              width: double.infinity,
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 20, vertical: 26),
                              decoration: BoxDecoration(
                                color: passSurface,
                                borderRadius: BorderRadius.circular(
                                    HagzyTokens.radiusLarge),
                                border: Border.all(
                                  color: sageSuccess.withValues(alpha: 0.50),
                                  width: 1.5,
                                ),
                              ),
                              child: Column(
                                children: [
                                  const HagzyAnimatedCheckmark(
                                    size: 72,
                                    backgroundColor: Color(0xFF1D6F48),
                                  ),
                                  const SizedBox(height: 16),
                                  Text(
                                    localized(arabic, 'CHECKED IN ✓',
                                        'تم تسجيل الحضور ✓'),
                                    style: hagzyDisplayStyle(
                                      arabic: arabic,
                                      fontSize: 20,
                                      color: sageSuccess,
                                    ),
                                  ),
                                  const SizedBox(height: 6),
                                  Text(
                                    localized(
                                      arabic,
                                      'Your pass was verified at the venue counter. Enjoy your session!',
                                      'تم تأكيد دخولك من موظف المكان بنجاح. استمتع بوقتك!',
                                    ),
                                    textAlign: TextAlign.center,
                                    style: const TextStyle(
                                      color: warmMuted,
                                      fontSize: 12.5,
                                      height: 1.4,
                                    ),
                                  ),
                                ],
                              ),
                            )
                          : _buildQrChamber(
                              qrPayload: qrPayload,
                              reduced: reduced,
                              isConfirmed: booking.isConfirmed,
                            ),
                    ),
                    const SizedBox(height: 16),

                    // Unit & Slot Summary
                    Wrap(
                      alignment: WrapAlignment.center,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 6,
                      runSpacing: 2,
                      children: [
                        Text(
                          space?.name ?? booking.itemId,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                            color: paperInk,
                          ),
                        ),
                        Text(
                          '·',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                            color: paperInk.withValues(alpha: 0.55),
                          ),
                        ),
                        Directionality(
                          textDirection: TextDirection.ltr,
                          child: Text(
                            formatDateTime(booking.startsAt),
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 14,
                              color: paperInk,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'REF: ${booking.id}',
                      style: hagzyMonoStyle(
                        fontSize: 11.5,
                        color: warmMuted,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 12),

                    // Status + Verified Pass Badges
                    Wrap(
                      alignment: WrapAlignment.center,
                      spacing: 8,
                      runSpacing: 6,
                      children: [
                        HagzyMonoTag(
                          label: isCheckedIn
                              ? localized(
                                  arabic, 'CHECKED IN ✓', 'تم تسجيل الحضور ✓')
                              : (booking.isConfirmed
                                  ? localized(
                                      arabic, 'CONFIRMED PASS', 'حجز مؤكد')
                                  : localized(arabic, 'HOLD · AWAITING DEPOSIT',
                                      'حجز مؤقت')),
                          backgroundColor: isCheckedIn
                              ? const Color(0xFF1D6F48)
                              : (booking.isConfirmed
                                  ? kVermilion
                                  : const Color(0xFF292112)),
                          foregroundColor: isCheckedIn || booking.isConfirmed
                              ? Colors.white
                              : const Color(0xFFFBBF24),
                          borderColor: isCheckedIn
                              ? sageSuccess.withValues(alpha: 0.5)
                              : (booking.isConfirmed
                                  ? kVermilion
                                  : const Color(0xFFFBBF24)
                                      .withValues(alpha: 0.45)),
                          dotColor: isCheckedIn || booking.isConfirmed
                              ? Colors.white
                              : const Color(0xFFFBBF24),
                        ),
                        if (isVerifiedPass)
                          HagzyMonoTag(
                            label: localized(
                                arabic, 'VERIFIED PASS', 'تذكرة موثقة'),
                            backgroundColor:
                                sageSuccess.withValues(alpha: 0.14),
                            foregroundColor: sageSuccess,
                            borderColor: sageSuccess.withValues(alpha: 0.40),
                          ),
                      ],
                    ),
                    const SizedBox(height: 16),

                    // Financial Breakdown Box
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: passSurface,
                        borderRadius:
                            BorderRadius.circular(HagzyTokens.radiusSmall),
                        border: Border.all(color: passBorder),
                      ),
                      child: Column(
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                localized(
                                    arabic, 'Deposit Paid', 'العربون المدفوع'),
                                style: const TextStyle(
                                    fontSize: 12, color: warmMuted),
                              ),
                              Text(
                                '${formatMoney(paidAmount)} EGP',
                                style: hagzyMonoStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 12.5,
                                  color: kVermilionBright,
                                  arabic: arabic,
                                ),
                              ),
                            ],
                          ),
                          const Padding(
                            padding: EdgeInsets.symmetric(vertical: 8),
                            child: Divider(height: 1, color: passBorder),
                          ),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            crossAxisAlignment: CrossAxisAlignment.center,
                            children: [
                              Flexible(
                                child: Text(
                                  localized(arabic, 'Due at Venue',
                                      'المتبقي عند الوصول'),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                      fontSize: 12, color: warmMuted),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Flexible(
                                child: Wrap(
                                  alignment: WrapAlignment.end,
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  spacing: 6,
                                  runSpacing: 4,
                                  children: [
                                    if (remainingDue <= 0)
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                            horizontal: 7, vertical: 2),
                                        decoration: BoxDecoration(
                                          color: sageSuccess.withValues(
                                              alpha: 0.14),
                                          borderRadius:
                                              BorderRadius.circular(6),
                                        ),
                                        child: Text(
                                          localized(arabic, 'Paid in Full',
                                              'مدفوع بالكامل'),
                                          style: const TextStyle(
                                            color: sageSuccess,
                                            fontSize: 10.5,
                                            fontWeight: FontWeight.w800,
                                          ),
                                        ),
                                      ),
                                    Text(
                                      '${formatMoney(remainingDue)} EGP',
                                      style: hagzyMonoStyle(
                                        fontWeight: FontWeight.w800,
                                        fontSize: 12.5,
                                        color: paperInk,
                                        arabic: arabic,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),

                    // Copy Reference / Share + Directions Row
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(
                              foregroundColor: paperInk,
                              side: const BorderSide(color: passBorder),
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 10, vertical: 12),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(
                                    HagzyTokens.radiusSmall),
                              ),
                            ),
                            onPressed: () => _copyPassRef(qrPayload),
                            icon: Icon(
                              _copiedRef
                                  ? Icons.check_rounded
                                  : Icons.copy_rounded,
                              size: 16,
                              color:
                                  _copiedRef ? sageSuccess : kVermilionBright,
                            ),
                            label: Text(
                              _copiedRef
                                  ? localized(arabic, 'Copied ✓', 'تم النسخ ✓')
                                  : localized(arabic, 'Copy Pass', 'نسخ التذكرة'),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                        ),
                        if (widget.onDirections != null) ...[
                          const SizedBox(width: 8),
                          Expanded(
                            child: FilledButton.icon(
                              style: FilledButton.styleFrom(
                                backgroundColor: kVermilion,
                                foregroundColor: Colors.white,
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 10, vertical: 12),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(
                                      HagzyTokens.radiusSmall),
                                ),
                              ),
                              onPressed: () {
                                Navigator.pop(context);
                                widget.onDirections!();
                              },
                              icon: const Icon(Icons.directions_outlined,
                                  size: 16, color: Colors.white),
                              label: Text(
                                localized(arabic, 'Directions', 'الاتجاهات'),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                    if (widget.onReminderTap != null &&
                        !booking.cancelled &&
                        !isCheckedIn) ...[
                      const SizedBox(height: 8),
                      SizedBox(
                        width: double.infinity,
                        child: OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(
                            foregroundColor: paperInk,
                            side: const BorderSide(color: passBorder),
                            visualDensity: VisualDensity.compact,
                            padding: const EdgeInsets.symmetric(
                                horizontal: 10, vertical: 10),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(
                                  HagzyTokens.radiusMedium),
                            ),
                          ),
                          onPressed: () {
                            Navigator.pop(context);
                            widget.onReminderTap!();
                          },
                          icon: const Icon(Icons.notifications_active_outlined,
                              size: 15, color: kVermilionBright),
                          label: Text(
                            '${localized(arabic, "WhatsApp Reminder:", "تذكير واتساب:")} ${_reminderLabel(booking.reminderOffsetMinutes, arabic)}',
                            style: const TextStyle(
                                fontSize: 12.0, fontWeight: FontWeight.w700),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildQrChamber({
    required String qrPayload,
    required bool reduced,
    required bool isConfirmed,
  }) {
    final qrFrame = Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
        border: Border.all(
          color: kVermilionBright.withValues(alpha: 0.85),
          width: 2.0,
        ),
        boxShadow: [
          BoxShadow(
            color: kVermilionBright.withValues(alpha: 0.16),
            blurRadius: 22,
            spreadRadius: -4,
          ),
        ],
      ),
      child: QrImageView(
        data: qrPayload,
        version: QrVersions.auto,
        size: 204,
        gapless: false,
        errorCorrectionLevel: QrErrorCorrectLevel.M,
        backgroundColor: Colors.white,
        eyeStyle: const QrEyeStyle(
          eyeShape: QrEyeShape.square,
          color: kObsidian,
        ),
        dataModuleStyle: const QrDataModuleStyle(
          dataModuleShape: QrDataModuleShape.square,
          color: kObsidian,
        ),
      ),
    );

    if (reduced || !isConfirmed || _pulseCtrl == null) {
      return KeyedSubtree(
        key: const ValueKey('qr_chamber_static'),
        child: qrFrame,
      );
    }

    return AnimatedBuilder(
      key: const ValueKey('qr_chamber_pulsing'),
      animation: _pulseCtrl!,
      builder: (context, child) {
        final t = Curves.easeInOut.transform(_pulseCtrl!.value);
        return Container(
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge + 4),
            border: Border.all(
              color: kVermilionBright.withValues(alpha: 0.12 + 0.24 * t),
              width: 1.5,
            ),
          ),
          child: child,
        );
      },
      child: qrFrame,
    );
  }
}
