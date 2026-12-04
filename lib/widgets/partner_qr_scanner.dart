import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../models/models.dart';
import '../theme/hagzy_theme.dart';
import 'hagzy_brand.dart';
import 'hagzy_components.dart';
import 'hagzy_motion.dart';

/// Parsed booking QR payload from a scanned QR URL, deep link, JSON, or raw ID.
class ParsedBookingQr {
  const ParsedBookingQr({required this.bookingId, this.sig});

  final String bookingId;
  final String? sig;
}

/// Parses `https://hagzy.shop/partner?scanBooking=<id>&sig=<sig>`,
/// `hagzy://checkin/<id>?sig=<sig>`, JSON payloads, or raw booking IDs.
ParsedBookingQr parsePartnerQrPayload(String raw) {
  final clean = raw.trim();
  if (clean.isEmpty) return const ParsedBookingQr(bookingId: '');

  if (clean.startsWith('{') && clean.endsWith('}')) {
    try {
      final map = jsonDecode(clean);
      if (map is Map) {
        final id = (map['bookingId'] ?? map['scanBooking'] ?? map['id'] ?? '')
            .toString()
            .trim();
        final sig = map['sig']?.toString().trim();
        return ParsedBookingQr(
          bookingId: id,
          sig: (sig != null && sig.isNotEmpty) ? sig : null,
        );
      }
    } catch (_) {}
  }

  final uri = Uri.tryParse(clean);
  if (uri != null) {
    final qId = uri.queryParameters['scanBooking'] ??
        uri.queryParameters['bookingId'];
    final qSig = uri.queryParameters['sig']?.trim();
    if (qId != null && qId.trim().isNotEmpty) {
      return ParsedBookingQr(
        bookingId: qId.trim(),
        sig: (qSig != null && qSig.isNotEmpty) ? qSig : null,
      );
    }
    if (uri.scheme == 'hagzy' &&
        uri.host == 'checkin' &&
        uri.pathSegments.isNotEmpty) {
      return ParsedBookingQr(
        bookingId: uri.pathSegments.first.trim(),
        sig: (qSig != null && qSig.isNotEmpty) ? qSig : null,
      );
    }
  }

  return ParsedBookingQr(bookingId: clean);
}

enum _ScannerPhase {
  scanning,
  verifying,
  checkedIn,
  collectBalance,
  alreadyCheckedIn,
  error,
}

/// Launches the live Partner Portal QR Check-In scanner sheet/dialog.
Future<void> showPartnerQrScanner({
  required BuildContext context,
  required bool arabic,
  Future<Map<String, dynamic>> Function(String bookingId, String? sig)?
      onVerifyBookingQr,
  Future<void> Function(String bookingId, String? sig)? onCheckInBooking,
  List<Booking> localBookings = const [],
  String? initialScanBookingId,
  String? initialScanSig,
  Widget Function(BuildContext context, void Function(String rawValue) onDetect)?
      scannerWidgetBuilder,
  bool startInManualMode = false,
}) async {
  await showHagzyAdaptiveModal<void>(
    context: context,
    maxWidth: 500,
    builder: (ctx, isSheet) => PartnerQrScannerSheet(
      arabic: arabic,
      isSheet: isSheet,
      onVerifyBookingQr: onVerifyBookingQr,
      onCheckInBooking: onCheckInBooking,
      localBookings: localBookings,
      initialScanBookingId: initialScanBookingId,
      initialScanSig: initialScanSig,
      scannerWidgetBuilder: scannerWidgetBuilder,
      startInManualMode: startInManualMode,
    ),
  );
}

class PartnerQrScannerSheet extends StatefulWidget {
  const PartnerQrScannerSheet({
    super.key,
    required this.arabic,
    this.isSheet = true,
    this.onVerifyBookingQr,
    this.onCheckInBooking,
    this.localBookings = const [],
    this.initialScanBookingId,
    this.initialScanSig,
    this.scannerWidgetBuilder,
    this.startInManualMode = false,
  });

  final bool arabic;
  final bool isSheet;
  final Future<Map<String, dynamic>> Function(String bookingId, String? sig)?
      onVerifyBookingQr;
  final Future<void> Function(String bookingId, String? sig)? onCheckInBooking;
  final List<Booking> localBookings;
  final String? initialScanBookingId;
  final String? initialScanSig;
  final Widget Function(
      BuildContext context, void Function(String rawValue) onDetect)?
      scannerWidgetBuilder;
  final bool startInManualMode;

  @override
  State<PartnerQrScannerSheet> createState() => _PartnerQrScannerSheetState();
}

class _PartnerQrScannerSheetState extends State<PartnerQrScannerSheet> {
  final TextEditingController _manualCtrl = TextEditingController();
  MobileScannerController? _cameraCtrl;
  bool _manualMode = false;
  bool _torchOn = false;
  bool _cameraUnavailable = false;
  _ScannerPhase _phase = _ScannerPhase.scanning;

  String? _lastScannedRaw;
  DateTime? _lastScannedAt;
  bool _isProcessing = false;

  String? _activeBookingId;
  String? _activeSig;
  Map<String, dynamic>? _loadedDetails;
  String? _errorMessage;
  bool _submittingBalanceCheckIn = false;

  @override
  void initState() {
    super.initState();
    _manualMode = widget.startInManualMode;
    if (!isHagzyTestRuntime &&
        widget.scannerWidgetBuilder == null &&
        !_manualMode) {
      _initCameraController();
    }
    if (widget.initialScanBookingId != null &&
        widget.initialScanBookingId!.trim().isNotEmpty) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        unawaited(_processParsedQr(
          ParsedBookingQr(
            bookingId: widget.initialScanBookingId!.trim(),
            sig: widget.initialScanSig?.trim(),
          ),
        ));
      });
    }
  }

  void _initCameraController() {
    if (_cameraCtrl != null) return;
    try {
      _cameraCtrl = MobileScannerController(
        detectionSpeed: DetectionSpeed.normal,
        formats: const [BarcodeFormat.qrCode],
      );
    } catch (_) {
      _cameraUnavailable = true;
      _manualMode = true;
    }
  }

  @override
  void dispose() {
    _manualCtrl.dispose();
    _cameraCtrl?.dispose();
    super.dispose();
  }

  String _t(String en, String ar) => localized(widget.arabic, en, ar);

  Future<Map<String, dynamic>> _verifyWithBackendOrLocal(
      String bookingId, String? sig) async {
    if (widget.onVerifyBookingQr != null) {
      return widget.onVerifyBookingQr!(bookingId, sig);
    }
    final found = widget.localBookings
        .where((b) => b.id == bookingId)
        .firstOrNull;
    if (found == null) {
      throw Exception(_t('Booking not found.', 'الحجز غير موجود.'));
    }
    final paid = found.actualPaidAmount ??
        (found.isConfirmed ? (found.dueNow ?? 0.0) : 0.0);
    return {
      'signatureVerified': found.qrSignature.isNotEmpty &&
          (sig == null || sig.isEmpty || sig == found.qrSignature),
      'booking': found.toJson(),
      'financialSummary': {
        'totalPrice': found.price,
        'paidAmount': paid,
        'remainingDue': (found.price - paid).clamp(0.0, found.price),
      },
    };
  }

  void _onRawCodeDetected(String rawValue) {
    final trimmed = rawValue.trim();
    if (trimmed.isEmpty || _isProcessing) return;
    if (_phase != _ScannerPhase.scanning) return;

    final now = DateTime.now();
    if (_lastScannedRaw == trimmed &&
        _lastScannedAt != null &&
        now.difference(_lastScannedAt!) <
            const Duration(milliseconds: 2500)) {
      return;
    }

    _lastScannedRaw = trimmed;
    _lastScannedAt = now;
    final parsed = parsePartnerQrPayload(trimmed);
    if (parsed.bookingId.isEmpty) {
      setState(() {
        _phase = _ScannerPhase.error;
        _errorMessage = _t(
          'Unrecognized QR code. Scan a Hagzy guest check-in pass or enter the Booking ID manually.',
          'كود QR غير معروف. امسح بطاقة دخول حجزي أو أدخل رقم الحجز يدوياً.',
        );
      });
      return;
    }
    unawaited(_processParsedQr(parsed));
  }

  Future<void> _processParsedQr(ParsedBookingQr parsed) async {
    if (_isProcessing) return;
    _isProcessing = true;
    HagzyHaptics.light();

    setState(() {
      _phase = _ScannerPhase.verifying;
      _activeBookingId = parsed.bookingId;
      _activeSig = parsed.sig;
      _errorMessage = null;
      _loadedDetails = null;
    });

    try {
      final details =
          await _verifyWithBackendOrLocal(parsed.bookingId, parsed.sig);
      if (!mounted) return;

      final bJson = Map<String, dynamic>.from(
          details['booking'] as Map? ?? const {});
      final fin = Map<String, dynamic>.from(
          details['financialSummary'] as Map? ?? const {});
      final status = (bJson['status'] ?? '').toString().toLowerCase();
      final isCheckedIn =
          bJson['checkedIn'] == true || status == 'checked_in';
      final isCancelled = bJson['cancelled'] == true ||
          status == 'cancelled' ||
          status == 'expired';
      final isConfirmed = bJson['confirmed'] == true || status == 'confirmed';
      final remainingDue = (fin['remainingDue'] as num?)?.toDouble() ?? 0.0;

      if (isCheckedIn) {
        setState(() {
          _loadedDetails = details;
          _phase = _ScannerPhase.alreadyCheckedIn;
          _isProcessing = false;
        });
        return;
      }

      if (isCancelled) {
        setState(() {
          _loadedDetails = details;
          _phase = _ScannerPhase.error;
          _errorMessage = _t(
            'This reservation was cancelled or expired and cannot be checked in.',
            'هذا الحجز ملغي أو منتهي الصلاحية ولا يمكن تسجيل دخوله.',
          );
          _isProcessing = false;
        });
        return;
      }

      if (!isConfirmed) {
        setState(() {
          _loadedDetails = details;
          _phase = _ScannerPhase.error;
          _errorMessage = _t(
            'Booking deposit has not been paid or confirmed yet.',
            'لم يتم دفع أو تأكيد عربون هذا الحجز بعد.',
          );
          _isProcessing = false;
        });
        return;
      }

      if (remainingDue <= 0) {
        // Case A: 1-step instant auto check-in when paid in full
        await widget.onCheckInBooking?.call(parsed.bookingId, parsed.sig);
        if (!mounted) return;
        HagzyHaptics.medium();
        setState(() {
          _loadedDetails = details;
          _phase = _ScannerPhase.checkedIn;
          _isProcessing = false;
        });
        return;
      }

      // Case B: Remaining EGP due at venue -> pause for staff collection confirmation
      setState(() {
        _loadedDetails = details;
        _phase = _ScannerPhase.collectBalance;
        _isProcessing = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _phase = _ScannerPhase.error;
        _errorMessage = e.toString().replaceFirst('Exception: ', '');
        _isProcessing = false;
      });
    }
  }

  Future<void> _confirmCollectBalanceAndCheckIn() async {
    final bookingId = _activeBookingId;
    if (bookingId == null || bookingId.isEmpty || _submittingBalanceCheckIn) {
      return;
    }
    setState(() => _submittingBalanceCheckIn = true);
    try {
      await widget.onCheckInBooking?.call(bookingId, _activeSig);
      if (!mounted) return;
      HagzyHaptics.medium();
      setState(() {
        _submittingBalanceCheckIn = false;
        _phase = _ScannerPhase.checkedIn;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _submittingBalanceCheckIn = false;
        _phase = _ScannerPhase.error;
        _errorMessage = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  void _resetForNextGuest() {
    _lastScannedRaw = null;
    _lastScannedAt = null;
    _manualCtrl.clear();
    setState(() {
      _phase = _ScannerPhase.scanning;
      _activeBookingId = null;
      _activeSig = null;
      _loadedDetails = null;
      _errorMessage = null;
      _submittingBalanceCheckIn = false;
    });
  }

  void _switchMode(bool manual) {
    if (_manualMode == manual) return;
    HagzyHaptics.selection();
    if (!manual && !isHagzyTestRuntime && widget.scannerWidgetBuilder == null) {
      _initCameraController();
    }
    setState(() => _manualMode = manual);
  }

  @override
  Widget build(BuildContext context) {
    final maxH = MediaQuery.sizeOf(context).height * 0.88;
    return Material(
      color: Colors.transparent,
      child: Align(
        alignment: widget.isSheet ? Alignment.bottomCenter : Alignment.center,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: 480, maxHeight: maxH),
          child: Container(
            margin: widget.isSheet
                ? EdgeInsets.zero
                : const EdgeInsets.symmetric(horizontal: 16, vertical: 20),
            decoration: BoxDecoration(
              color: kPanel,
              borderRadius: widget.isSheet
                  ? const BorderRadius.vertical(
                      top: Radius.circular(HagzyTokens.radiusSheet))
                  : BorderRadius.circular(HagzyTokens.radiusXLarge),
              border: Border.all(color: kBorder),
              boxShadow: HagzyTheme.floatingShadow,
            ),
            clipBehavior: Clip.antiAlias,
            child: SafeArea(
              top: false,
              child: SingleChildScrollView(
                padding: EdgeInsets.fromLTRB(
                  18,
                  14,
                  18,
                  18 + MediaQuery.viewInsetsOf(context).bottom,
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (widget.isSheet)
                      Center(
                        child: Container(
                          width: 40,
                          height: 4,
                          margin: const EdgeInsets.only(bottom: 12),
                          decoration: BoxDecoration(
                            color: kBorderStrong,
                            borderRadius: BorderRadius.circular(2),
                          ),
                        ),
                      ),
                    _buildHeader(context),
                    const SizedBox(height: 12),
                    if (_phase == _ScannerPhase.scanning) ...[
                      _buildModeToggle(),
                      const SizedBox(height: 12),
                    ],
                    _buildPhaseBody(context),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildHeader(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: kSurfaceTint,
            borderRadius: BorderRadius.circular(HagzyTokens.radiusMedium),
          ),
          child: Icon(
            Icons.qr_code_scanner_rounded,
            color: kBrandAccent,
            size: 21,
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                _t('Partner QR Check-In', 'ماسح حضور العملاء QR'),
                style: hagzyDisplayStyle(
                  arabic: widget.arabic,
                  fontSize: 17,
                  color: kInk,
                ),
              ),
              Text(
                _t(
                  'Instant 1-step verification & arrival check-in',
                  'فحص فوري وتسجيل دخول العميل في خطوة واحدة',
                ),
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
        IconButton(
          tooltip: MaterialLocalizations.of(context).closeButtonTooltip,
          style: IconButton.styleFrom(
            minimumSize: const Size(44, 44),
            backgroundColor: kSurfaceSubtle,
            shape: const CircleBorder(),
          ),
          onPressed: () => Navigator.pop(context),
          icon: Icon(Icons.close_rounded, size: 19, color: kInk),
        ),
      ],
    );
  }

  Widget _buildModeToggle() {
    return HagzySlidingSelector(
      height: 42,
      padding: const EdgeInsets.all(3),
      itemCount: 2,
      selectedIndex: _manualMode ? 1 : 0,
      trackDecoration: BoxDecoration(
        color: kSurfaceSubtle,
        borderRadius: BorderRadius.circular(HagzyTokens.radiusMedium),
        border: Border.all(color: kBorder),
      ),
      indicatorDecoration: BoxDecoration(
        color: kPanel,
        borderRadius: BorderRadius.circular(HagzyTokens.radiusSmall),
        boxShadow: HagzyTheme.subtleShadow,
      ),
      itemBuilder: (context, idx, selected) {
        final isManualTab = idx == 1;
        return HagzyTap(
          onTap: () => _switchMode(isManualTab),
          child: Center(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    isManualTab
                        ? Icons.keyboard_alt_outlined
                        : Icons.videocam_rounded,
                    size: 16,
                    color: selected ? kBrandAccent : kMuted,
                  ),
                  const SizedBox(width: 6),
                  Flexible(
                    child: Text(
                      isManualTab
                          ? _t('Manual ID / Link', 'كود يدوي')
                          : _t('Camera Scan', 'مسح بالكاميرا'),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight:
                            selected ? FontWeight.w800 : FontWeight.w600,
                        color: selected ? kInk : kMuted,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildPhaseBody(BuildContext context) {
    switch (_phase) {
      case _ScannerPhase.scanning:
        return _manualMode
            ? _buildManualInputView()
            : _buildCameraView(context);
      case _ScannerPhase.verifying:
        return Container(
          padding: const EdgeInsets.symmetric(vertical: 38, horizontal: 20),
          decoration: BoxDecoration(
            color: kSurfaceSubtle,
            borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
            border: Border.all(color: kBorder),
          ),
          child: Column(
            children: [
              const HagzyBrandLoader(size: 42),
              const SizedBox(height: 14),
              Text(
                _t('Verifying pass & payment...', 'جاري التحقق من التذكرة والدفع...'),
                style: TextStyle(
                  color: kInk,
                  fontWeight: FontWeight.w700,
                  fontSize: 14,
                ),
              ),
            ],
          ),
        );
      case _ScannerPhase.checkedIn:
        return _buildCheckedInSuccessCard();
      case _ScannerPhase.collectBalance:
        return _buildCollectBalanceCard();
      case _ScannerPhase.alreadyCheckedIn:
        return _buildAlreadyCheckedInCard();
      case _ScannerPhase.error:
        return _buildErrorCard();
    }
  }

  Widget _buildCameraView(BuildContext context) {
    final hasCustomBuilder = widget.scannerWidgetBuilder != null;
    final showHardwareCamera =
        !hasCustomBuilder && !isHagzyTestRuntime && !_cameraUnavailable && _cameraCtrl != null;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
          child: AspectRatio(
            aspectRatio: 1.0,
            child: Stack(
              fit: StackFit.expand,
              children: [
                if (hasCustomBuilder)
                  widget.scannerWidgetBuilder!(context, _onRawCodeDetected)
                else if (showHardwareCamera)
                  MobileScanner(
                    controller: _cameraCtrl!,
                    onDetect: (capture) {
                      for (final barcode in capture.barcodes) {
                        final val = barcode.rawValue;
                        if (val != null && val.trim().isNotEmpty) {
                          _onRawCodeDetected(val);
                          break;
                        }
                      }
                    },
                    errorBuilder: (context, error) => Container(
                      color: kObsidian,
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(Icons.videocam_off_rounded,
                              size: 38, color: kBrandAccent),
                          const SizedBox(height: 10),
                          Text(
                            _t(
                              'Camera permission unavailable on this device. Switch to Manual ID entry below.',
                              'صلاحية الكاميرا غير متاحة على هذا الجهاز. استخدم الإدخال اليدوي بالأسفل.',
                            ),
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 12.5,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          const SizedBox(height: 12),
                          FilledButton(
                            onPressed: () => _switchMode(true),
                            child: Text(_t('Use Manual ID', 'إدخال الكود يدوياً')),
                          ),
                        ],
                      ),
                    ),
                  )
                else
                  Container(
                    color: kObsidian,
                    alignment: Alignment.center,
                    child: Text(
                      _t('Camera preview ready', 'الكاميرا جاهزة للمسح'),
                      style: const TextStyle(color: Colors.white70),
                    ),
                  ),
                const IgnorePointer(child: HagzyScannerReticle()),
                if (showHardwareCamera)
                  Positioned(
                    top: 10,
                    right: 10,
                    child: Row(
                      children: [
                        _cameraControlButton(
                          icon: _torchOn
                              ? Icons.flash_on_rounded
                              : Icons.flash_off_rounded,
                          tooltip: _t('Toggle Torch', 'الفلاش'),
                          onTap: () {
                            _cameraCtrl?.toggleTorch();
                            setState(() => _torchOn = !_torchOn);
                          },
                        ),
                        const SizedBox(width: 8),
                        _cameraControlButton(
                          icon: Icons.cameraswitch_rounded,
                          tooltip: _t('Switch Camera', 'تبديل الكاميرا'),
                          onTap: () => _cameraCtrl?.switchCamera(),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),
        Text(
          _t(
            'Point camera at the guest’s Hagzy QR pass — paid passes check in automatically.',
            'وجّه الكاميرا نحو كود الحجز — يتم تسجيل الدخول تلقائياً عند اكتمال الدفع.',
          ),
          textAlign: TextAlign.center,
          style: TextStyle(color: kMuted, fontSize: 12, fontWeight: FontWeight.w500),
        ),
      ],
    );
  }

  Widget _cameraControlButton({
    required IconData icon,
    required String tooltip,
    required VoidCallback onTap,
  }) {
    return IconButton(
      tooltip: tooltip,
      style: IconButton.styleFrom(
        minimumSize: const Size(44, 44),
        backgroundColor: kObsidian.withValues(alpha: 0.72),
        foregroundColor: Colors.white,
        shape: const CircleBorder(),
      ),
      onPressed: onTap,
      icon: Icon(icon, size: 19),
    );
  }

  Widget _buildManualInputView() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextField(
          key: const Key('partner_qr_manual_input'),
          controller: _manualCtrl,
          decoration: InputDecoration(
            labelText: _t('QR URL or Booking ID', 'رابط QR أو رقم الحجز'),
            hintText: 'https://hagzy.shop/partner?scanBooking=...',
            prefixIcon: Icon(Icons.confirmation_number_outlined, color: kMuted),
          ),
          onSubmitted: (val) {
            final parsed = parsePartnerQrPayload(val);
            if (parsed.bookingId.isNotEmpty) {
              unawaited(_processParsedQr(parsed));
            }
          },
        ),
        const SizedBox(height: 12),
        FilledButton.icon(
          key: const Key('partner_qr_manual_submit'),
          onPressed: () {
            final parsed = parsePartnerQrPayload(_manualCtrl.text);
            if (parsed.bookingId.isEmpty) {
              setState(() {
                _phase = _ScannerPhase.error;
                _errorMessage = _t(
                  'Enter a valid Booking ID or paste a Hagzy QR URL.',
                  'أدخل رقم حجز صحيح أو الصق رابط QR.',
                );
              });
              return;
            }
            unawaited(_processParsedQr(parsed));
          },
          icon: const Icon(Icons.verified_user_rounded, size: 18),
          label: Text(_t('Verify & Check In', 'تحقق وسجل الدخول')),
        ),
      ],
    );
  }

  Widget _buildCheckedInSuccessCard() {
    final bJson = Map<String, dynamic>.from(
        _loadedDetails?['booking'] as Map? ?? const {});
    final sigVerified = _loadedDetails?['signatureVerified'] == true;
    final guest =
        (bJson['customer'] ?? bJson['customerName'] ?? 'Guest').toString();
    final unit = (bJson['unitName'] ?? bJson['itemId'] ?? '').toString();
    final startsAt = DateTime.tryParse((bJson['startsAt'] ?? '').toString());

    return Container(
      key: const Key('partner_qr_checked_in_card'),
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: kSurfaceSubtle,
        borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
        border: Border.all(color: kSuccess.withValues(alpha: 0.45), width: 1.4),
      ),
      child: Column(
        children: [
          const HagzyAnimatedCheckmark(size: 64),
          const SizedBox(height: 14),
          Text(
            _t('Checked In ✓', 'تم تسجيل الحضور ✓'),
            style: hagzyDisplayStyle(
              arabic: widget.arabic,
              fontSize: 20,
              color: kSuccess,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            guest,
            style: TextStyle(
              color: kInk,
              fontSize: 16,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            [
              if (unit.isNotEmpty) unit,
              if (startsAt != null) formatDateTime(startsAt),
            ].join(' · '),
            textAlign: TextAlign.center,
            style: TextStyle(
              color: kMuted,
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
            ),
          ),
          if (sigVerified) ...[
            const SizedBox(height: 10),
            HagzyMonoTag(
              label: _t('VERIFIED HMAC PASS', 'تذكرة موثقة ومؤمنة'),
              backgroundColor: kSuccess.withValues(alpha: 0.14),
              foregroundColor: kSuccess,
              borderColor: kSuccess.withValues(alpha: 0.35),
            ),
          ],
          const SizedBox(height: 18),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => Navigator.pop(context),
                  child: Text(_t('Done', 'تم')),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: FilledButton(
                  onPressed: _resetForNextGuest,
                  child: Text(_t('Scan Next Guest', 'مسح عميل آخر')),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildCollectBalanceCard() {
    final bJson = Map<String, dynamic>.from(
        _loadedDetails?['booking'] as Map? ?? const {});
    final fin = Map<String, dynamic>.from(
        _loadedDetails?['financialSummary'] as Map? ?? const {});
    final guest =
        (bJson['customer'] ?? bJson['customerName'] ?? 'Guest').toString();
    final unit = (bJson['unitName'] ?? bJson['itemId'] ?? '').toString();
    final total = (fin['totalPrice'] as num?)?.toDouble() ?? 0.0;
    final paid = (fin['paidAmount'] as num?)?.toDouble() ?? 0.0;
    final remaining = (fin['remainingDue'] as num?)?.toDouble() ?? 0.0;

    return Container(
      key: const Key('partner_qr_collect_balance_card'),
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: kSurfaceSubtle,
        borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
        border: Border.all(color: kWarning.withValues(alpha: 0.55), width: 1.4),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: kWarning.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(Icons.payments_rounded, color: kWarning, size: 22),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _t('Collect Remaining Balance', 'تحصيل المبلغ المتبقي'),
                      style: TextStyle(
                        color: kWarning,
                        fontWeight: FontWeight.w900,
                        fontSize: 15,
                      ),
                    ),
                    Text(
                      '$guest${unit.isNotEmpty ? ' · $unit' : ''}',
                      style: TextStyle(
                        color: kInk,
                        fontWeight: FontWeight.w700,
                        fontSize: 13,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: kPanel,
              borderRadius: BorderRadius.circular(HagzyTokens.radiusMedium),
              border: Border.all(color: kBorder),
            ),
            child: Column(
              children: [
                Text(
                  _t('DUE AT COUNTER', 'المتبقي للدفع عند الوصول'),
                  style: hagzyMonoStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: kWarning,
                    arabic: widget.arabic,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  '${formatMoney(remaining)} EGP',
                  style: hagzyMonoStyle(
                    fontSize: 26,
                    fontWeight: FontWeight.w900,
                    color: kInk,
                    arabic: widget.arabic,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  _t(
                    'Paid Deposit: ${formatMoney(paid)} EGP · Total: ${formatMoney(total)} EGP',
                    'العربون المدفوع: ${formatMoney(paid)} ج.م · الإجمالي: ${formatMoney(total)} ج.م',
                  ),
                  style: TextStyle(
                    color: kMuted,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          FilledButton.icon(
            key: const Key('partner_qr_collected_checkin_btn'),
            onPressed: _submittingBalanceCheckIn
                ? null
                : _confirmCollectBalanceAndCheckIn,
            icon: const Icon(Icons.check_circle_rounded, size: 18),
            label: Text(
              _t('Collected & Check In Guest', 'تم التحصيل · تسجيل الدخول'),
            ),
          ),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: _resetForNextGuest,
            child: Text(_t('Scan Another Pass', 'مسح تذكرة أخرى')),
          ),
        ],
      ),
    );
  }

  Widget _buildAlreadyCheckedInCard() {
    final bJson = Map<String, dynamic>.from(
        _loadedDetails?['booking'] as Map? ?? const {});
    final guest =
        (bJson['customer'] ?? bJson['customerName'] ?? 'Guest').toString();
    final unit = (bJson['unitName'] ?? bJson['itemId'] ?? '').toString();
    final checkedInAt =
        DateTime.tryParse((bJson['checkedInAt'] ?? '').toString());

    return Container(
      key: const Key('partner_qr_already_checked_in_card'),
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: kSurfaceSubtle,
        borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
        border: Border.all(color: kBorderStrong),
      ),
      child: Column(
        children: [
          Icon(Icons.info_outline_rounded, size: 40, color: kBrandAccent),
          const SizedBox(height: 10),
          Text(
            _t('Already Checked In', 'تم تسجيل الدخول مسبقاً'),
            style: hagzyDisplayStyle(
              arabic: widget.arabic,
              fontSize: 18,
              color: kInk,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            '$guest${unit.isNotEmpty ? ' · $unit' : ''}',
            style: TextStyle(
              color: kInk,
              fontSize: 14,
              fontWeight: FontWeight.w700,
            ),
          ),
          if (checkedInAt != null) ...[
            const SizedBox(height: 4),
            Text(
              _t(
                'Checked in at ${formatDateTime(checkedInAt)}',
                'تم الحضور في ${formatDateTime(checkedInAt)}',
              ),
              style: TextStyle(color: kMuted, fontSize: 12),
            ),
          ],
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => Navigator.pop(context),
                  child: Text(_t('Done', 'تم')),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: FilledButton(
                  onPressed: _resetForNextGuest,
                  child: Text(_t('Scan Next Guest', 'مسح عميل آخر')),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildErrorCard() {
    return Container(
      key: const Key('partner_qr_error_card'),
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: kError.withValues(alpha: 0.10),
        borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
        border: Border.all(color: kError.withValues(alpha: 0.45)),
      ),
      child: Column(
        children: [
          Icon(Icons.gpp_bad_rounded, size: 42, color: kError),
          const SizedBox(height: 10),
          Text(
            _t('Pass Verification Failed', 'تعذر تأكيد التذكرة'),
            style: hagzyDisplayStyle(
              arabic: widget.arabic,
              fontSize: 17,
              color: kError,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            _errorMessage ??
                _t('Invalid or unauthorized QR pass.',
                    'كود التذكرة غير صالح أو غير مصرح به.'),
            textAlign: TextAlign.center,
            style: TextStyle(
              color: kInk,
              fontSize: 13,
              fontWeight: FontWeight.w600,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => Navigator.pop(context),
                  child: Text(_t('Close', 'إغلاق')),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: FilledButton(
                  onPressed: _resetForNextGuest,
                  child: Text(_t('Try Again', 'حاول مرة أخرى')),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
