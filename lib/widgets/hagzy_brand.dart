import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../theme/hagzy_theme.dart';
import 'hagzy_motion.dart';

/// Brand variants for the Free-Standing Hagzy Arena-Sundial Mark.
enum HagzyBrandVariant {
  /// Default adaptive free-standing mark: Espresso Ink arches + Vermilion core
  /// in light mode; Warm Alabaster arches + Luminous Vermilion core in dark mode.
  obsidian,

  /// Inverted poster mark (for dark or Vermilion backgrounds): Warm Paper arches.
  volt,

  /// Framed Paper Seal (for app icon / embossed badge contexts).
  light,

  /// Pure dark monochrome mark (1-color ink).
  monochromeDark,

  /// Pure light monochrome mark (1-color paper white).
  monochromeLight,
}

/// Iconic Free-Standing HAGZY Symbol — "The Interlocking Arena & Chrono-Sun".
///
/// Two rotationally symmetric stadium arches interlock around a suspended
/// International Vermilion sphere at `(128, 128)`:
/// - Needs ZERO outer box to stand in website headers, posters, or passes.
/// - Subliminally echoes both the court/chair portal (`H`) and Arabic `ح` curve.
/// - Animates via continuous `PathMetrics` stroke-sweeps + spring-loaded core.
class HagzyBrandSymbol extends StatelessWidget {
  const HagzyBrandSymbol({
    super.key,
    this.size = 36,
    this.variant = HagzyBrandVariant.obsidian,
    this.withGlow = false,
    this.wingLockProgress = 1.0,
    this.coreScale = 1.0,
    this.coreRotationRadians = 0.0,
    this.pulseRingProgress = 0.0,
    this.sheenProgress = 0.0,
  });

  final double size;
  final HagzyBrandVariant variant;
  final bool withGlow;

  /// `0.0..1.0` stroke-draw progress for the two interlocking stadium arches.
  final double wingLockProgress;

  /// `0.0..1.0` scale of the central suspended Vermilion sphere.
  final double coreScale;

  /// Optional subtle orbital rotation (used by [HagzyBrandLoader]).
  final double coreRotationRadians;

  /// `0.0..1.0` expansion progress for the optional concentric Vermilion
  /// hairline pulse ring emitted during the opening lock beat.
  final double pulseRingProgress;

  /// Unused legacy hook retained for API compatibility.
  final double sheenProgress;

  @override
  Widget build(BuildContext context) {
    final isDark =
        Theme.of(context).brightness == Brightness.dark || kDarkMode.value;
    return SizedBox.square(
      dimension: size,
      child: CustomPaint(
        painter: _HagzyArenaSundialPainter(
          variant: variant,
          isDarkTheme: isDark,
          archProgress: wingLockProgress,
          coreScale: coreScale,
          orbitalAngle: coreRotationRadians,
          pulseRingProgress: pulseRingProgress,
        ),
      ),
    );
  }
}

class _HagzyArenaSundialPainter extends CustomPainter {
  const _HagzyArenaSundialPainter({
    required this.variant,
    required this.isDarkTheme,
    required this.archProgress,
    required this.coreScale,
    required this.orbitalAngle,
    this.pulseRingProgress = 0.0,
  });

  final HagzyBrandVariant variant;
  final bool isDarkTheme;
  final double archProgress;
  final double coreScale;
  final double orbitalAngle;
  final double pulseRingProgress;

  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width / 256.0;
    final rect = Offset.zero & size;

    // Optional framed paper seal only for `light` app-icon variant
    if (variant == HagzyBrandVariant.light) {
      final rrect = RRect.fromRectAndRadius(rect, Radius.circular(36 * s));
      canvas.drawRRect(
        rrect,
        Paint()
          ..isAntiAlias = true
          ..color = kPaperLight,
      );
      canvas.drawRRect(
        rrect.deflate(2 * s),
        Paint()
          ..isAntiAlias = true
          ..style = PaintingStyle.stroke
          ..strokeWidth = (3 * s).clamp(1.0, 4.0)
          ..color = kObsidian.withValues(alpha: 0.16),
      );
    }

    final Color archColor;
    final Color sunColor;
    switch (variant) {
      case HagzyBrandVariant.obsidian:
        archColor = isDarkTheme ? const Color(0xFFF5F2EB) : kObsidian;
        sunColor = isDarkTheme ? kVermilionBright : kVermilion;
      case HagzyBrandVariant.volt:
        archColor = kPaperCream;
        sunColor = kVermilionBright;
      case HagzyBrandVariant.light:
        archColor = kObsidian;
        sunColor = kVermilion;
      case HagzyBrandVariant.monochromeDark:
        archColor = kObsidian;
        sunColor = kObsidian;
      case HagzyBrandVariant.monochromeLight:
        archColor = Colors.white;
        sunColor = Colors.white;
    }

    canvas.save();
    if (orbitalAngle != 0.0) {
      canvas.translate(128 * s, 128 * s);
      canvas.rotate(orbitalAngle);
      canvas.translate(-128 * s, -128 * s);
    }

    final strokePaint = Paint()
      ..isAntiAlias = true
      ..style = PaintingStyle.stroke
      ..strokeWidth = 32.0 * s
      ..strokeCap = StrokeCap.butt
      ..strokeJoin = StrokeJoin.miter
      ..color = archColor;

    // 1. Upper-Left Interlocking Stadium Arch: (48, 188) -> (48, 92) -> 180° arc to (156, 92)
    final upperArch = Path()
      ..moveTo(48 * s, 188 * s)
      ..lineTo(48 * s, 92 * s)
      ..arcTo(
        Rect.fromCircle(center: Offset(102 * s, 92 * s), radius: 54 * s),
        math.pi,
        math.pi,
        false,
      );

    // 2. Lower-Right Interlocking Stadium Arch: (208, 68) -> (208, 164) -> 180° arc to (100, 164)
    final lowerArch = Path()
      ..moveTo(208 * s, 68 * s)
      ..lineTo(208 * s, 164 * s)
      ..arcTo(
        Rect.fromCircle(center: Offset(154 * s, 164 * s), radius: 54 * s),
        0,
        math.pi,
        false,
      );

    final p = archProgress.clamp(0.0, 1.0);
    if (p >= 0.999) {
      canvas.drawPath(upperArch, strokePaint);
      canvas.drawPath(lowerArch, strokePaint);
    } else if (p > 0.005) {
      for (final metric in upperArch.computeMetrics()) {
        canvas.drawPath(metric.extractPath(0, metric.length * p), strokePaint);
      }
      for (final metric in lowerArch.computeMetrics()) {
        canvas.drawPath(metric.extractPath(0, metric.length * p), strokePaint);
      }
    }

    canvas.restore();

    // 2b. Whisper-thin concentric Vermilion pulse ring (Beat 2)
    final rp = pulseRingProgress.clamp(0.0, 1.0);
    if (rp > 0.001 && rp < 0.999) {
      final ringRadius = (22.0 + 50.0 * rp) * s; // 22 * s -> 72 * s
      final ringAlpha = (0.36 * (1.0 - rp)).clamp(0.0, 0.36); // 0.36 -> 0.0
      canvas.drawCircle(
        Offset(128 * s, 128 * s),
        ringRadius,
        Paint()
          ..isAntiAlias = true
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.5
          ..color = sunColor.withValues(alpha: ringAlpha),
      );
    }

    // 3. Central Suspended Chrono-Sun Sphere
    final cs = coreScale.clamp(0.0, 1.35);
    if (cs > 0.01) {
      canvas.drawCircle(
        Offset(128 * s, 128 * s),
        20.0 * s * cs,
        Paint()
          ..isAntiAlias = true
          ..color = sunColor,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _HagzyArenaSundialPainter oldDelegate) =>
      oldDelegate.variant != variant ||
      oldDelegate.isDarkTheme != isDarkTheme ||
      oldDelegate.archProgress != archProgress ||
      oldDelegate.coreScale != coreScale ||
      oldDelegate.orbitalAngle != orbitalAngle ||
      oldDelegate.pulseRingProgress != pulseRingProgress;
}

/// Primary horizontal editorial lockup: Free-standing Arena-Sundial symbol +
/// sculptural `HAGZY.` wordmark with Vermilion terminal dot.
class HagzyPrimaryLogo extends StatelessWidget {
  const HagzyPrimaryLogo({
    super.key,
    this.symbolSize = 32,
    this.variant = HagzyBrandVariant.obsidian,
    this.arabic = false,
    this.onDark = false,
    this.showSubtitleTag = true,
    this.compact = false,
  });

  final double symbolSize;
  final HagzyBrandVariant variant;
  final bool arabic;
  final bool onDark;
  final bool showSubtitleTag;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final textColor = onDark ? kPaperCream : kInk;
    final dotColor = onDark ? kVermilionBright : kVermilion;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        HagzyBrandSymbol(
          size: symbolSize,
          variant: onDark ? HagzyBrandVariant.volt : variant,
        ),
        SizedBox(width: compact ? 8 : 10),
        Flexible(
          child: Row(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Flexible(
                child: Text(
                  arabic ? 'حجزي' : 'Hagzy',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: hagzyDisplayStyle(
                    arabic: arabic,
                    fontSize: compact ? 18 : 21,
                    fontWeight: FontWeight.w800,
                    letterSpacing: arabic ? 0 : -0.5,
                    color: textColor,
                  ),
                ),
              ),
              if (!arabic)
                Text(
                  '.',
                  style: TextStyle(
                    fontSize: compact ? 20 : 24,
                    fontWeight: FontWeight.w900,
                    height: 0.9,
                    color: dotColor,
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Secondary stacked editorial brand lockup.
class HagzySecondaryLogo extends StatelessWidget {
  const HagzySecondaryLogo({
    super.key,
    this.symbolSize = 64,
    this.variant = HagzyBrandVariant.obsidian,
    this.arabic = false,
    this.onDark = false,
    this.tagline,
  });

  final double symbolSize;
  final HagzyBrandVariant variant;
  final bool arabic;
  final bool onDark;
  final String? tagline;

  @override
  Widget build(BuildContext context) {
    final fg = onDark ? kPaperCream : kInk;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        HagzyBrandSymbol(
          size: symbolSize,
          variant: onDark ? HagzyBrandVariant.volt : variant,
        ),
        const SizedBox(height: 14),
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              arabic ? 'حجزي' : 'Hagzy',
              style: hagzyDisplayStyle(
                arabic: arabic,
                fontSize: 26,
                fontWeight: FontWeight.w800,
                letterSpacing: arabic ? 0 : -0.5,
                color: fg,
              ),
            ),
            if (!arabic)
              Text(
                '.',
                style: TextStyle(
                  fontSize: 28,
                  fontWeight: FontWeight.w900,
                  color: onDark ? kVermilionBright : kVermilion,
                ),
              ),
          ],
        ),
        if (tagline != null && tagline!.isNotEmpty) ...[
          const SizedBox(height: 6),
          Text(
            tagline!,
            textAlign: TextAlign.center,
            style: hagzyMonoStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              letterSpacing: arabic ? 0.0 : 0.8,
              color: onDark ? kPaperCream.withValues(alpha: 0.72) : kMuted,
              arabic: arabic,
            ),
          ),
        ],
      ],
    );
  }
}

/// Kinetic Arena-Sundial Loader: the two interlocking stadium arches trace and
/// rotate in 180-degree harmonic intervals around the Vermilion sun-core.
class HagzyBrandLoader extends StatefulWidget {
  const HagzyBrandLoader({
    super.key,
    this.size = 42,
    this.label,
    this.variant = HagzyBrandVariant.obsidian,
  });

  final double size;
  final String? label;
  final HagzyBrandVariant variant;

  @override
  State<HagzyBrandLoader> createState() => _HagzyBrandLoaderState();
}

class _HagzyBrandLoaderState extends State<HagzyBrandLoader>
    with SingleTickerProviderStateMixin {
  AnimationController? _ctrl;

  @override
  void initState() {
    super.initState();
    if (!isHagzyTestRuntime) {
      _ctrl = AnimationController(
        vsync: this,
        duration: const Duration(milliseconds: 1400),
      )..repeat();
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final ctrl = _ctrl;
    if (ctrl == null) return;
    if (HagzyMotion.reduced(context)) {
      if (ctrl.isAnimating) ctrl.stop();
    } else if (!ctrl.isAnimating) {
      ctrl.repeat();
    }
  }

  @override
  void dispose() {
    _ctrl?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = HagzyMotion.reduced(context);
    final ctrl = _ctrl;

    Widget mark;
    if (reduced || ctrl == null) {
      mark = HagzyBrandSymbol(
        size: widget.size,
        variant: widget.variant,
      );
    } else {
      mark = AnimatedBuilder(
        animation: ctrl,
        builder: (context, _) {
          final t = ctrl.value;
          final sweep = 0.80 + 0.20 * math.sin(t * 2 * math.pi);
          final pulse = 0.88 + 0.18 * math.sin(t * 2 * math.pi);
          return HagzyBrandSymbol(
            size: widget.size,
            variant: widget.variant,
            wingLockProgress: sweep,
            coreScale: pulse,
            coreRotationRadians: t * 2 * math.pi,
          );
        },
      );
    }

    if (widget.label == null || widget.label!.isEmpty) return mark;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        mark,
        const SizedBox(height: 12),
        Text(
          widget.label!,
          textAlign: TextAlign.center,
          style: hagzyMonoStyle(
            fontSize: 11.5,
            fontWeight: FontWeight.w700,
            color: kMuted,
            letterSpacing: 0.5,
            arabic: isArabicMode,
          ),
        ),
      ],
    );
  }
}

/// Minimalist Symbol-Only Brand Opening Reveal — "Precision Lock & Portal Dissolve":
/// Adaptive Warm Alabaster / Warm Charcoal canvas → dual stadium arches sweep
/// along `PathMetrics` while locking from `-14°` to `0°` → Vermilion core snaps
/// in with a single crisp hairline pulse ring & light haptic tick → symbol scales
/// gently forward (`1.0 → 1.08`) as the canvas dissolves into the live app.
class HagzyBrandSplashOverlay extends StatefulWidget {
  const HagzyBrandSplashOverlay({
    super.key,
    required this.onDismiss,
    this.arabic = false,
    this.onExitProgress,
    this.forceAnimateInTest = false,
  });

  final VoidCallback onDismiss;

  /// Retained for API compatibility; the opening reveal is symbol-only.
  final bool arabic;

  /// Reports Beat 3 portal-dissolve progress (`0.0 → 1.0` eased with
  /// `Curves.easeInOutCubic` over controller `0.74 → 1.00`), snapping to
  /// `1.0` on skip or reduced-motion instant dismiss.
  final ValueChanged<double>? onExitProgress;

  /// Test-only hook to exercise the full 980ms choreography inside widget
  /// tests where `isHagzyTestRuntime` normally makes `HagzyMotion.reduced`
  /// return `true`. Still respects `MediaQuery.disableAnimationsOf(context)`.
  @visibleForTesting
  final bool forceAnimateInTest;

  @override
  State<HagzyBrandSplashOverlay> createState() =>
      _HagzyBrandSplashOverlayState();
}

class _HagzyBrandSplashOverlayState extends State<HagzyBrandSplashOverlay>
    with SingleTickerProviderStateMixin {
  static const double _initialArchRotationRadians = -0.244;

  late final AnimationController _ctrl;
  late final CurvedAnimation _archBeat;
  late final Animation<double> _archRotation;
  late final CurvedAnimation _coreScale;
  late final CurvedAnimation _pulseRing;
  late final CurvedAnimation _exitProgress;

  bool _started = false;
  bool _reduced = false;
  bool _dismissScheduled = false;
  bool _dismissed = false;
  bool _hapticFired = false;
  double _lastReportedExitProgress = 0.0;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 980),
    );

    _archBeat = CurvedAnimation(
      parent: _ctrl,
      curve: const Interval(0.00, 0.48, curve: Curves.easeOutQuart),
    );
    _archRotation = Tween<double>(
      begin: _initialArchRotationRadians,
      end: 0.0,
    ).animate(_archBeat);
    _coreScale = CurvedAnimation(
      parent: _ctrl,
      curve: const Interval(0.34, 0.66, curve: Curves.easeOutBack),
    );
    _pulseRing = CurvedAnimation(
      parent: _ctrl,
      curve: const Interval(0.40, 0.72, curve: Curves.easeOutCubic),
    );
    _exitProgress = CurvedAnimation(
      parent: _ctrl,
      curve: const Interval(0.74, 1.00, curve: Curves.easeInOutCubic),
    );

    _ctrl.addListener(_onTick);
    _ctrl.addStatusListener(_onStatusChanged);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final reduced = widget.forceAnimateInTest
        ? MediaQuery.disableAnimationsOf(context)
        : HagzyMotion.reduced(context);
    if (reduced) {
      _reduced = true;
      if (!_dismissScheduled && !_dismissed) {
        _dismissScheduled = true;
        _ctrl.stop();
        WidgetsBinding.instance.addPostFrameCallback((_) {
          _handleDismiss();
        });
      }
      return;
    }
    if (!_started) {
      _started = true;
      _ctrl.forward();
    }
  }

  void _onTick() {
    if (!_hapticFired && _ctrl.value >= 0.42) {
      _hapticFired = true;
      if (!kIsWeb && !isHagzyTestRuntime) {
        HagzyHaptics.light();
      }
    }
    final exit = _exitProgress.value.clamp(0.0, 1.0);
    if (exit != _lastReportedExitProgress) {
      _lastReportedExitProgress = exit;
      widget.onExitProgress?.call(exit);
    }
  }

  void _onStatusChanged(AnimationStatus status) {
    if (status == AnimationStatus.completed) {
      _handleDismiss();
    }
  }

  void _handleDismiss() {
    if (_dismissed || !mounted) return;
    _dismissed = true;
    _ctrl.stop();
    if (_lastReportedExitProgress != 1.0) {
      _lastReportedExitProgress = 1.0;
      widget.onExitProgress?.call(1.0);
    }
    widget.onDismiss();
  }

  @override
  void dispose() {
    _ctrl.removeListener(_onTick);
    _ctrl.removeStatusListener(_onStatusChanged);
    _archBeat.dispose();
    _coreScale.dispose();
    _pulseRing.dispose();
    _exitProgress.dispose();
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark =
        Theme.of(context).brightness == Brightness.dark || kDarkMode.value;
    final bg = isDark ? const Color(0xFF121110) : kPaperLight;

    return GestureDetector(
      onTap: _handleDismiss,
      behavior: HitTestBehavior.opaque,
      child: AnimatedBuilder(
        animation: _ctrl,
        builder: (context, _) {
          final exitT = _reduced ? 0.0 : _exitProgress.value.clamp(0.0, 1.0);
          final overlayOpacity = (1.0 - exitT).clamp(0.0, 1.0);
          final symbolScale = 1.0 + 0.08 * exitT;
          return Opacity(
            opacity: overlayOpacity,
            child: Material(
              color: bg,
              child: Center(
                child: Transform.scale(
                  scale: symbolScale,
                  child: HagzyBrandSymbol(
                    size: 96,
                    variant: HagzyBrandVariant.obsidian,
                    wingLockProgress: _reduced ? 1.0 : _archBeat.value,
                    coreScale: _reduced ? 1.0 : _coreScale.value,
                    coreRotationRadians: _reduced ? 0.0 : _archRotation.value,
                    pulseRingProgress: _reduced ? 0.0 : _pulseRing.value,
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}
