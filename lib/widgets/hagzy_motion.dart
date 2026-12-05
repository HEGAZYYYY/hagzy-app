import 'dart:math' as math;

import 'package:flutter/cupertino.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:flutter/services.dart';

import '../theme/hagzy_theme.dart';

/// Shared test-runtime detector (used across motion & brand components so
/// continuous tickers never block `tester.pumpAndSettle()`).
bool get isHagzyTestRuntime => WidgetsBinding.instance.runtimeType
    .toString()
    .toLowerCase()
    .contains('test');

/// Subtle, platform-appropriate tactile haptics guarded safely for Web & tests.
enum HagzyHapticStyle { none, selection, light, medium }

abstract class HagzyHaptics {
  static void trigger(HagzyHapticStyle style) {
    if (style == HagzyHapticStyle.none || kIsWeb || isHagzyTestRuntime) return;
    try {
      switch (style) {
        case HagzyHapticStyle.none:
          break;
        case HagzyHapticStyle.selection:
          HapticFeedback.selectionClick();
        case HagzyHapticStyle.light:
          HapticFeedback.lightImpact();
        case HagzyHapticStyle.medium:
          HapticFeedback.mediumImpact();
      }
    } catch (_) {}
  }

  static void selection() => trigger(HagzyHapticStyle.selection);
  static void light() => trigger(HagzyHapticStyle.light);
  static void medium() => trigger(HagzyHapticStyle.medium);
}

/// Motion system configuration & accessibility helpers.
abstract class HagzyMotion {
  static const Duration durationPress = Duration(milliseconds: 65);
  static const Duration durationRelease = Duration(milliseconds: 180);
  static const Duration durationMicro = Duration(milliseconds: 120);
  static const Duration durationDialogExit = Duration(milliseconds: 150);
  static const Duration durationDialogEnter = Duration(milliseconds: 240);
  static const Duration durationSnappy = Duration(milliseconds: 220);
  static const Duration durationSheetEnter = Duration(milliseconds: 280);
  static const Duration durationSheetExit = Duration(milliseconds: 200);
  static const Duration durationFluid = Duration(milliseconds: 300);
  static const Duration durationChoreo = Duration(milliseconds: 400);

  static const Curve curvePress = Curves.easeOutQuad;
  static const Curve curveRelease = Cubic(0.22, 1.0, 0.36, 1.0);
  static const Curve curveDialogEnter = Cubic(0.16, 1.0, 0.3, 1.0);
  static const Curve curveDialogExit = Curves.easeInCubic;
  static const Curve curveSnappy = Curves.easeOutCubic;
  static const Curve curveDecel = Curves.easeOutQuart;
  static const Curve curveSpring = Curves.easeOutBack;
  static const Curve curveSmooth = Curves.easeInOutCubic;

  /// Critically damped spring for crisp, zero-overshoot tactile press release.
  static const SpringDescription releaseSpring = SpringDescription(
    mass: 1.0,
    stiffness: 420.0,
    damping: 32.0,
  );

  /// Returns `true` in Flutter widget tests or whenever the user has enabled
  /// OS-level Reduce Motion / Disable Animations.
  static bool reduced(BuildContext context) =>
      isHagzyTestRuntime || MediaQuery.disableAnimationsOf(context);
}

/// Unified Dialog & Popup Transition Engine.
///
/// - Entrance: `240ms` crisp ease-out (`Cubic(0.16, 1, 0.3, 1)`), subtle scale
///   `0.94 → 1.0`, gentle `12px` upward drift + smooth fade + frosted scrim.
/// - Exit: faster `150ms` ease-in (`1.0 → 0.96` scale + fade).
/// - Respects `MediaQuery.disableAnimationsOf(context)` and test runtimes.
Future<T?> showHagzyDialog<T>({
  required BuildContext context,
  required WidgetBuilder builder,
  bool barrierDismissible = true,
  String? barrierLabel,
  Color? barrierColor,
  bool useRootNavigator = true,
  RouteSettings? routeSettings,
}) {
  final reduced = HagzyMotion.reduced(context);
  final resolvedLabel = barrierLabel ??
      MaterialLocalizations.of(context).modalBarrierDismissLabel;
  final defaultBarrier = kDarkMode.value
      ? Colors.black.withValues(alpha: 0.62)
      : const Color(0xFF0F0E0C).withValues(alpha: 0.42);

  return showGeneralDialog<T>(
    context: context,
    barrierDismissible: barrierDismissible,
    barrierLabel: barrierDismissible ? resolvedLabel : null,
    barrierColor: barrierColor ?? defaultBarrier,
    useRootNavigator: useRootNavigator,
    routeSettings: routeSettings,
    transitionDuration:
        reduced ? Duration.zero : HagzyMotion.durationDialogEnter,
    pageBuilder: (dialogContext, _, __) => builder(dialogContext),
    transitionBuilder: (dialogContext, animation, secondaryAnimation, child) {
      if (reduced) return child;
      final isReversing = animation.status == AnimationStatus.reverse;
      final anim = CurvedAnimation(
        parent: animation,
        curve: isReversing
            ? const Interval(0.375, 1.0, curve: HagzyMotion.curveDialogExit)
            : HagzyMotion.curveDialogEnter,
      );
      return AnimatedBuilder(
        animation: anim,
        child: child,
        builder: (context, inner) {
          final t = anim.value.clamp(0.0, 1.0);
          final scale = isReversing ? (0.96 + 0.04 * t) : (0.94 + 0.06 * t);
          final dy = isReversing ? 0.0 : (12.0 * (1.0 - t));
          return Opacity(
            opacity: t,
            child: Transform.translate(
              offset: Offset(0, dy),
              child: Transform.scale(
                scale: scale,
                child: inner,
              ),
            ),
          );
        },
      );
    },
  );
}

/// Unified Silky Modal Bottom Sheet Engine.
///
/// Standardizes deceleration physics (`280ms` `Cubic(0.16, 1, 0.3, 1)`),
/// swipe-to-dismiss, safe areas, warm dark scrim, keyboard-safe insets, and
/// reduced motion support.
Future<T?> showHagzySheet<T>({
  required BuildContext context,
  required WidgetBuilder builder,
  bool isDismissible = true,
  bool enableDrag = true,
  bool useSafeArea = true,
  bool isScrollControlled = true,
  Color? barrierColor,
  Color? backgroundColor,
  ShapeBorder? shape,
  RouteSettings? routeSettings,
}) {
  final reduced = HagzyMotion.reduced(context);
  final defaultBarrier = kDarkMode.value
      ? Colors.black.withValues(alpha: 0.62)
      : const Color(0xFF0F0E0C).withValues(alpha: 0.42);
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: isScrollControlled,
    isDismissible: isDismissible,
    enableDrag: enableDrag,
    useSafeArea: useSafeArea,
    backgroundColor: backgroundColor ?? Colors.transparent,
    barrierColor: barrierColor ?? defaultBarrier,
    shape: shape,
    routeSettings: routeSettings,
    sheetAnimationStyle: reduced
        ? AnimationStyle.noAnimation
        : const AnimationStyle(
            duration: HagzyMotion.durationSheetEnter,
            reverseDuration: HagzyMotion.durationSheetExit,
            curve: HagzyMotion.curveDialogEnter,
            reverseCurve: HagzyMotion.curveDialogExit,
          ),
    builder: builder,
  );
}

/// Platform-native & fluid page route: Cupertino swipe-back on iOS/macOS,
/// crisp ease-out slide + fade on Android/Web, instant when animations disabled.
Route<T> hagzyPageRoute<T>({
  required WidgetBuilder builder,
  RouteSettings? settings,
}) {
  if (!kIsWeb &&
      !isHagzyTestRuntime &&
      (defaultTargetPlatform == TargetPlatform.iOS ||
          defaultTargetPlatform == TargetPlatform.macOS)) {
    return CupertinoPageRoute<T>(builder: builder, settings: settings);
  }
  return PageRouteBuilder<T>(
    settings: settings,
    transitionDuration:
        isHagzyTestRuntime ? Duration.zero : const Duration(milliseconds: 230),
    reverseTransitionDuration:
        isHagzyTestRuntime ? Duration.zero : const Duration(milliseconds: 180),
    pageBuilder: (context, _, __) => builder(context),
    transitionsBuilder: (context, animation, _, child) {
      if (HagzyMotion.reduced(context)) return child;
      final curved = CurvedAnimation(
        parent: animation,
        curve: HagzyMotion.curveDialogEnter,
        reverseCurve: HagzyMotion.curveDialogExit,
      );
      final slide = Tween<Offset>(
        begin: const Offset(0, 0.03),
        end: Offset.zero,
      ).animate(curved);
      return FadeTransition(
        opacity: curved,
        child: SlideTransition(position: slide, child: child),
      );
    },
  );
}

/// Spring-Damped Tactile Click & Press Feedback Wrapper (`65ms` press-in,
/// critically damped spring release, subtle opacity compression & desktop hover
/// tint, plus optional platform haptics).
///
/// Use [HagzyTap] directly around non-button containers/cards/pills/rows.
/// Do NOT attach duplicate `onTap` callbacks both here and on an inner
/// `FilledButton` or `InkWell`.
class HagzyTap extends StatefulWidget {
  const HagzyTap({
    super.key,
    required this.child,
    this.onTap,
    this.onLongPress,
    this.scaleDown = 0.965,
    this.pressedOpacity = 0.94,
    this.haptic = HagzyHapticStyle.light,
    this.enabled = true,
    this.behavior = HitTestBehavior.opaque,
    this.borderRadius,
    this.hoverColor,
  });

  final Widget child;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final double scaleDown;
  final double pressedOpacity;
  final HagzyHapticStyle haptic;
  final bool enabled;
  final HitTestBehavior behavior;
  final BorderRadius? borderRadius;
  final Color? hoverColor;

  @override
  State<HagzyTap> createState() => _HagzyTapState();
}

class _HagzyTapState extends State<HagzyTap>
    with SingleTickerProviderStateMixin {
  late final AnimationController _pressCtrl;
  bool _hovered = false;

  bool get _hasAction =>
      widget.enabled && (widget.onTap != null || widget.onLongPress != null);

  @override
  void initState() {
    super.initState();
    _pressCtrl = AnimationController.unbounded(vsync: this, value: 0.0);
  }

  @override
  void dispose() {
    _pressCtrl.dispose();
    super.dispose();
  }

  void _pressIn() {
    if (!mounted || !_hasAction || HagzyMotion.reduced(context)) return;
    _pressCtrl.animateTo(
      1.0,
      duration: HagzyMotion.durationPress,
      curve: HagzyMotion.curvePress,
    );
  }

  void _springOut() {
    if (!mounted) return;
    if (HagzyMotion.reduced(context)) {
      _pressCtrl.value = 0.0;
      return;
    }
    _pressCtrl.animateWith(
      SpringSimulation(HagzyMotion.releaseSpring, _pressCtrl.value, 0.0, 0.0),
    );
  }

  void _handleTap() {
    if (!_hasAction) return;
    HagzyHaptics.trigger(widget.haptic);
    widget.onTap?.call();
  }

  void _handleLongPress() {
    if (!widget.enabled || widget.onLongPress == null) return;
    HagzyHaptics.medium();
    widget.onLongPress?.call();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = HagzyMotion.reduced(context);
    if (!_hasAction) return widget.child;

    final resolvedHoverColor = widget.hoverColor ??
        (kDarkMode.value
            ? Colors.white.withValues(alpha: 0.05)
            : const Color(0xFF171614).withValues(alpha: 0.035));

    Widget content = widget.child;
    if (widget.borderRadius != null || widget.hoverColor != null) {
      content = AnimatedContainer(
        duration: HagzyMotion.durationMicro,
        curve: HagzyMotion.curveSnappy,
        decoration: BoxDecoration(
          borderRadius: widget.borderRadius,
          color: _hovered ? resolvedHoverColor : Colors.transparent,
        ),
        child: content,
      );
    }

    if (!reduced) {
      content = AnimatedBuilder(
        animation: _pressCtrl,
        child: content,
        builder: (context, child) {
          final t = _pressCtrl.value.clamp(0.0, 1.0);
          final scale = 1.0 - (1.0 - widget.scaleDown) * t;
          final opacity = 1.0 - (1.0 - widget.pressedOpacity) * t;
          return Opacity(
            opacity: opacity,
            child: Transform.scale(
              scale: scale,
              child: child,
            ),
          );
        },
      );
    }

    return MouseRegion(
      cursor: SystemMouseCursors.click,
      onEnter: (_) => setState(() => _hovered = true),
      onExit: (_) {
        if (_hovered) setState(() => _hovered = false);
      },
      child: GestureDetector(
        behavior: widget.behavior,
        onTapDown: (_) => _pressIn(),
        onTapUp: (_) => _springOut(),
        onTapCancel: _springOut,
        onTap: widget.onTap != null ? _handleTap : null,
        onLongPress: widget.onLongPress != null ? _handleLongPress : null,
        child: content,
      ),
    );
  }
}

/// Choreographed one-shot entrance animation (fade + directional slide + micro-scale).
///
/// Uses a single `AnimationController` with an `Interval` (zero `Future.delayed`
/// timers), and renders [child] immediately with zero animation cost when
/// [HagzyMotion.reduced] is true.
class HagzyReveal extends StatefulWidget {
  const HagzyReveal({
    super.key,
    required this.child,
    this.index = 0,
    this.stepMs = 40,
    this.durationMs = 280,
    this.slideOffset = const Offset(0, 10),
    this.scaleFrom = 0.985,
  });

  final Widget child;
  final int index;
  final int stepMs;
  final int durationMs;
  final Offset slideOffset;
  final double scaleFrom;

  @override
  State<HagzyReveal> createState() => _HagzyRevealState();
}

class _HagzyRevealState extends State<HagzyReveal>
    with SingleTickerProviderStateMixin {
  AnimationController? _ctrl;
  late final int _delayMs;

  @override
  void initState() {
    super.initState();
    _delayMs = (widget.index.clamp(0, 8)) * widget.stepMs;
    if (!isHagzyTestRuntime) {
      final totalMs = _delayMs + widget.durationMs;
      _ctrl = AnimationController(
        vsync: this,
        duration: Duration(milliseconds: totalMs),
      )..forward();
    }
  }

  @override
  void dispose() {
    _ctrl?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ctrl = _ctrl;
    if (ctrl == null || HagzyMotion.reduced(context)) {
      return widget.child;
    }

    final totalMs = (_delayMs + widget.durationMs).toDouble();
    final start = totalMs > 0 ? (_delayMs / totalMs).clamp(0.0, 0.85) : 0.0;
    final anim = CurvedAnimation(
      parent: ctrl,
      curve: Interval(start, 1.0, curve: HagzyMotion.curveDialogEnter),
    );

    return AnimatedBuilder(
      animation: anim,
      child: widget.child,
      builder: (context, child) {
        final t = anim.value;
        final dx = widget.slideOffset.dx * (1.0 - t);
        final dy = widget.slideOffset.dy * (1.0 - t);
        final scale = widget.scaleFrom + (1.0 - widget.scaleFrom) * t;
        return Opacity(
          opacity: t.clamp(0.0, 1.0),
          child: Transform.translate(
            offset: Offset(dx, dy),
            child: Transform.scale(
              scale: scale,
              child: child,
            ),
          ),
        );
      },
    );
  }
}

/// Tactile interactive wrapper providing desktop hover choreography + mobile
/// press physics (`70ms` down, `150ms` release) + optional haptics without
/// blocking child `InkWell` / `GestureDetector` taps.
class HagzyInteractiveSurface extends StatefulWidget {
  const HagzyInteractiveSurface({
    super.key,
    required this.builder,
    this.onTap,
    this.enabled = true,
    this.hoverLift = 1.5,
    this.pressScale = 0.975,
    this.haptic = HagzyHapticStyle.none,
  });

  final Widget Function(BuildContext context, bool hovered, bool pressed) builder;
  final VoidCallback? onTap;
  final bool enabled;
  final double hoverLift;
  final double pressScale;
  final HagzyHapticStyle haptic;

  @override
  State<HagzyInteractiveSurface> createState() =>
      _HagzyInteractiveSurfaceState();
}

class _HagzyInteractiveSurfaceState extends State<HagzyInteractiveSurface> {
  bool _hovered = false;
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final reduced = HagzyMotion.reduced(context);
    final active = widget.enabled;
    final lift = (!reduced && active && _hovered && !_pressed)
        ? -widget.hoverLift
        : 0.0;
    final scale = (!reduced && active && _pressed) ? widget.pressScale : 1.0;
    final pressDuration = _pressed
        ? HagzyMotion.durationPress
        : HagzyMotion.durationRelease;
    final pressCurve = _pressed
        ? HagzyMotion.curvePress
        : HagzyMotion.curveRelease;

    Widget content =
        widget.builder(context, active && _hovered, active && _pressed);

    if (!reduced) {
      content = AnimatedContainer(
        duration: HagzyMotion.durationRelease,
        curve: HagzyMotion.curveRelease,
        transform: Matrix4.translationValues(0, lift, 0),
        child: AnimatedScale(
          scale: scale,
          duration: pressDuration,
          curve: pressCurve,
          child: content,
        ),
      );
    }

    return MouseRegion(
      cursor: active ? SystemMouseCursors.click : SystemMouseCursors.basic,
      onEnter: active ? (_) => setState(() => _hovered = true) : null,
      onExit: active ? (_) => setState(() => _hovered = false) : null,
      child: Listener(
        onPointerDown: active ? (_) => setState(() => _pressed = true) : null,
        onPointerUp: active ? (_) => setState(() => _pressed = false) : null,
        onPointerCancel:
            active ? (_) => setState(() => _pressed = false) : null,
        child: widget.onTap != null && active
            ? GestureDetector(
                behavior: HitTestBehavior.translucent,
                onTap: () {
                  HagzyHaptics.trigger(widget.haptic);
                  widget.onTap?.call();
                },
                child: content,
              )
            : content,
      ),
    );
  }
}

/// Spatial-continuity equal-slot sliding selector.
///
/// Glides an active capsule physically across equal-width items in
/// both LTR and Arabic RTL layouts (`AnimatedPositionedDirectional`).
/// When [livePosition] emits a non-null fractional index (e.g. during an
/// interactive horizontal tab swipe), the capsule tracks the user's finger 1:1
/// with zero lag and snaps cleanly on release.
class HagzySlidingSelector extends StatelessWidget {
  const HagzySlidingSelector({
    super.key,
    required this.itemCount,
    required this.selectedIndex,
    required this.itemBuilder,
    required this.indicatorDecoration,
    this.padding = const EdgeInsets.all(4),
    this.height,
    this.trackDecoration,
    this.duration = const Duration(milliseconds: 240),
    this.curve = HagzyMotion.curveDialogEnter,
    this.livePosition,
  });

  final int itemCount;
  final int selectedIndex;
  final Widget Function(BuildContext context, int index, bool selected)
      itemBuilder;
  final BoxDecoration indicatorDecoration;
  final EdgeInsetsGeometry padding;
  final double? height;
  final BoxDecoration? trackDecoration;
  final Duration duration;
  final Curve curve;
  final ValueListenable<double?>? livePosition;

  @override
  Widget build(BuildContext context) {
    final safeCount = math.max(1, itemCount);
    final safeIndex = selectedIndex.clamp(0, safeCount - 1);
    final reduced = HagzyMotion.reduced(context);

    return Container(
      height: height,
      padding: padding,
      decoration: trackDecoration,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final slotWidth = constraints.maxWidth / safeCount;
          final effectiveDuration = reduced ? Duration.zero : duration;
          final indicatorBox = IgnorePointer(
            child: DecoratedBox(decoration: indicatorDecoration),
          );

          Widget buildIndicator(double? live) {
            if (live != null && !reduced) {
              final clamped = live.clamp(0.0, (safeCount - 1).toDouble());
              return PositionedDirectional(
                start: slotWidth * clamped,
                top: 0,
                bottom: 0,
                width: slotWidth,
                child: indicatorBox,
              );
            }
            return AnimatedPositionedDirectional(
              duration: effectiveDuration,
              curve: curve,
              start: slotWidth * safeIndex,
              top: 0,
              bottom: 0,
              width: slotWidth,
              child: indicatorBox,
            );
          }

          return Stack(
            children: [
              if (livePosition != null)
                ValueListenableBuilder<double?>(
                  valueListenable: livePosition!,
                  builder: (context, live, _) => buildIndicator(live),
                )
              else
                buildIndicator(null),
              Row(
                crossAxisAlignment: height != null
                    ? CrossAxisAlignment.stretch
                    : CrossAxisAlignment.center,
                children: List.generate(
                  safeCount,
                  (i) => Expanded(
                    child: itemBuilder(context, i, i == safeIndex),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// Platform-tuned page physics for horizontal tab swiping.
///
/// Combines native edge feel (rubber-band bounce on iOS/macOS, clean clamping
/// on Android) with a critically damped spring and a slightly firmer fling
/// velocity threshold so accidental diagonal nudges during vertical scrolling
/// settle cleanly back to the current tab.
class HagzyTabPageScrollPhysics extends PageScrollPhysics {
  const HagzyTabPageScrollPhysics({super.parent});

  @override
  HagzyTabPageScrollPhysics applyTo(ScrollPhysics? ancestor) {
    return HagzyTabPageScrollPhysics(parent: buildParent(ancestor));
  }

  @override
  SpringDescription get spring => const SpringDescription(
        mass: 1.0,
        stiffness: 360.0,
        damping: 32.0,
      );

  @override
  double get minFlingVelocity => 420.0;
}

/// Native-feeling swipeable tab container synchronized with bottom/top nav.
///
/// Features:
/// - Preserves each visited tab's full state (scroll position, filters, inputs)
///   via [AutomaticKeepAliveClientMixin].
/// - Respects LTR (English) and RTL (Arabic) swipe direction automatically.
/// - Emits live fractional page position to [livePositionNotifier] during
///   interactive drags so the bottom dock indicator tracks the finger 1:1.
/// - Suppresses intermediate `onPageChanged` callbacks and duplicate haptics
///   when jumping across non-adjacent tabs via bottom-bar taps.
/// - Applies a subtle depth scale & opacity polish during swipes (disabled
///   automatically under reduced motion and widget tests).
/// - Dismisses active soft keyboards on horizontal swipe start.
class HagzySwipeTabView extends StatefulWidget {
  const HagzySwipeTabView({
    super.key,
    required this.selectedIndex,
    required this.children,
    required this.onPageChanged,
    this.swipeEnabled = true,
    this.livePositionNotifier,
    this.dismissKeyboardOnSwipe = true,
  });

  final int selectedIndex;
  final List<Widget> children;
  final ValueChanged<int> onPageChanged;
  final bool swipeEnabled;
  final ValueNotifier<double?>? livePositionNotifier;
  final bool dismissKeyboardOnSwipe;

  @override
  State<HagzySwipeTabView> createState() => _HagzySwipeTabViewState();
}

class _HagzySwipeTabViewState extends State<HagzySwipeTabView> {
  late PageController _controller;
  int? _programmaticTarget;
  int _programmaticToken = 0;
  bool _userDragging = false;

  int get _maxIndex => math.max(0, widget.children.length - 1);

  @override
  void initState() {
    super.initState();
    _controller = PageController(
      initialPage: widget.selectedIndex.clamp(0, _maxIndex),
    );
  }

  @override
  void didUpdateWidget(covariant HagzySwipeTabView oldWidget) {
    super.didUpdateWidget(oldWidget);
    final target = widget.selectedIndex.clamp(0, _maxIndex);
    if (target != oldWidget.selectedIndex) {
      if (!_controller.hasClients || !_controller.position.haveDimensions) {
        final token = ++_programmaticToken;
        _programmaticTarget = target;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (!mounted || !_controller.hasClients || _programmaticToken != token) {
            return;
          }
          final resolved = widget.selectedIndex.clamp(0, _maxIndex);
          _programmaticTarget = resolved;
          _controller.jumpToPage(resolved);
          _programmaticTarget = null;
        });
        return;
      }
      final current =
          (_controller.page ?? _controller.initialPage.toDouble()).round();
      if (current != target) {
        widget.livePositionNotifier?.value = null;
        final token = ++_programmaticToken;
        final distance = (target - current).abs();
        // Jump across non-adjacent tabs (e.g. Home -> Bookings) so PageView never
        // mounts or sweeps through intermediate tabs (e.g. Explore).
        if (HagzyMotion.reduced(context) || distance > 1) {
          _programmaticTarget = target;
          _controller.jumpToPage(target);
          _programmaticTarget = null;
        } else {
          _programmaticTarget = target;
          _controller
              .animateToPage(
                target,
                duration: const Duration(milliseconds: 260),
                curve: HagzyMotion.curveRelease,
              )
              .whenComplete(() {
            if (mounted &&
                _programmaticToken == token &&
                _programmaticTarget == target) {
              _programmaticTarget = null;
            }
          });
        }
      }
    }
  }

  @override
  void dispose() {
    if (widget.livePositionNotifier?.value != null) {
      widget.livePositionNotifier!.value = null;
    }
    _controller.dispose();
    super.dispose();
  }

  ScrollPhysics _resolvePhysics() {
    if (!widget.swipeEnabled || widget.children.length <= 1) {
      return const NeverScrollableScrollPhysics();
    }
    final isApple = !kIsWeb &&
        (defaultTargetPlatform == TargetPlatform.iOS ||
            defaultTargetPlatform == TargetPlatform.macOS);
    return HagzyTabPageScrollPhysics(
      parent: isApple
          ? const BouncingScrollPhysics()
          : const ClampingScrollPhysics(),
    );
  }

  bool _handleScrollNotification(ScrollNotification notification) {
    // Only track our own PageView notifications, never nested scrollables.
    if (notification.depth != 0) return false;

    if (notification is ScrollStartNotification) {
      if (notification.dragDetails != null) {
        _userDragging = true;
        _programmaticToken++;
        _programmaticTarget = null;
        if (widget.dismissKeyboardOnSwipe) {
          FocusManager.instance.primaryFocus?.unfocus();
        }
      }
    } else if (notification is ScrollUpdateNotification) {
      if (_userDragging &&
          _controller.hasClients &&
          _controller.position.haveDimensions) {
        final page = _controller.page;
        if (page != null) {
          widget.livePositionNotifier?.value =
              page.clamp(0.0, _maxIndex.toDouble());
        }
      }
    } else if (notification is ScrollEndNotification) {
      if (_userDragging) {
        _userDragging = false;
        widget.livePositionNotifier?.value = null;
      } else if (_programmaticTarget == null) {
        widget.livePositionNotifier?.value = null;
      }
    }
    return false;
  }

  void _handlePageChanged(int index) {
    if (_programmaticTarget != null) {
      return;
    }
    if (index != widget.selectedIndex) {
      HagzyHaptics.selection();
      widget.onPageChanged(index);
    }
  }

  @override
  Widget build(BuildContext context) {
    final reduced = HagzyMotion.reduced(context);
    return NotificationListener<ScrollNotification>(
      onNotification: _handleScrollNotification,
      child: PageView.builder(
        controller: _controller,
        physics: _resolvePhysics(),
        allowImplicitScrolling: false,
        itemCount: widget.children.length,
        onPageChanged: _handlePageChanged,
        itemBuilder: (context, index) {
          final pageChild = _KeepAliveTabPage(
            key: ValueKey<String>('hagzy_tab_page_$index'),
            child: widget.children[index],
          );
          if (reduced) return pageChild;
          return AnimatedBuilder(
            animation: _controller,
            child: pageChild,
            builder: (context, child) {
              double page = widget.selectedIndex.toDouble();
              if (_controller.hasClients &&
                  _controller.position.haveDimensions) {
                page = _controller.page ?? page;
              }
              final delta = (page - index).abs().clamp(0.0, 1.0);
              if (delta < 0.001) return child!;
              final scale = 1.0 - (0.015 * delta);
              final opacity = 1.0 - (0.14 * delta);
              return Opacity(
                opacity: opacity,
                child: Transform.scale(
                  scale: scale,
                  child: child,
                ),
              );
            },
          );
        },
      ),
    );
  }
}

class _KeepAliveTabPage extends StatefulWidget {
  const _KeepAliveTabPage({super.key, required this.child});

  final Widget child;

  @override
  State<_KeepAliveTabPage> createState() => _KeepAliveTabPageState();
}

class _KeepAliveTabPageState extends State<_KeepAliveTabPage>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return widget.child;
  }
}

/// Smooth rolling value transition for dynamic totals, headcounts, and KPIs.
class HagzyAnimatedValue extends StatelessWidget {
  const HagzyAnimatedValue({
    super.key,
    required this.valueKey,
    required this.child,
  });

  final Object valueKey;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (HagzyMotion.reduced(context)) return child;
    return AnimatedSwitcher(
      duration: HagzyMotion.durationSnappy,
      switchInCurve: HagzyMotion.curveDialogEnter,
      switchOutCurve: Curves.easeInCubic,
      transitionBuilder: (widget, anim) {
        final offset = Tween<Offset>(
          begin: const Offset(0, 0.18),
          end: Offset.zero,
        ).animate(anim);
        return FadeTransition(
          opacity: anim,
          child: SlideTransition(position: offset, child: widget),
        );
      },
      child: KeyedSubtree(
        key: ValueKey<Object>(valueKey),
        child: child,
      ),
    );
  }
}

/// Custom-painted animated confirmation seal for Checkout Success & Instant Hold.
class HagzySuccessSeal extends StatefulWidget {
  const HagzySuccessSeal({
    super.key,
    this.size = 96,
  });

  final double size;

  @override
  State<HagzySuccessSeal> createState() => _HagzySuccessSealState();
}

class _HagzySuccessSealState extends State<HagzySuccessSeal>
    with SingleTickerProviderStateMixin {
  AnimationController? _ctrl;

  @override
  void initState() {
    super.initState();
    if (!isHagzyTestRuntime) {
      _ctrl = AnimationController(
        vsync: this,
        duration: const Duration(milliseconds: 720),
      )..forward();
    }
  }

  @override
  void dispose() {
    _ctrl?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ctrl = _ctrl;
    if (ctrl == null || HagzyMotion.reduced(context)) {
      return SizedBox.square(
        dimension: widget.size,
        child: const CustomPaint(
          painter: _SuccessSealPainter(progress: 1.0),
        ),
      );
    }

    return AnimatedBuilder(
      animation: ctrl,
      builder: (context, _) => SizedBox.square(
        dimension: widget.size,
        child: CustomPaint(
          painter: _SuccessSealPainter(progress: ctrl.value),
        ),
      ),
    );
  }
}

class _SuccessSealPainter extends CustomPainter {
  const _SuccessSealPainter({required this.progress});

  final double progress;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final r = size.width * 0.36;

    // 1. Soft expanding confirmation halo
    final pulseT = ((progress - 0.18) / 0.82).clamp(0.0, 1.0);
    if (pulseT > 0 && pulseT < 0.99) {
      final ringPaint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.0 * (1.0 - pulseT)
        ..color = kVermilion.withValues(alpha: 0.55 * (1.0 - pulseT));
      canvas.drawCircle(center, r + size.width * 0.14 * pulseT, ringPaint);
    }

    // 2. Dark medallion scaling cleanly
    final discT =
        HagzyMotion.curveDialogEnter.transform((progress / 0.48).clamp(0.0, 1.0));
    final discR = r * discT;
    canvas.drawCircle(
      center,
      discR,
      Paint()
        ..isAntiAlias = true
        ..color = kObsidian,
    );

    // 3. Brand Vermilion precision ring sweeping 360°
    final ringSweep = Curves.easeOutCubic
        .transform(((progress - 0.12) / 0.50).clamp(0.0, 1.0));
    if (ringSweep > 0.01) {
      final arcPaint = Paint()
        ..isAntiAlias = true
        ..style = PaintingStyle.stroke
        ..strokeWidth = size.width * 0.04
        ..strokeCap = StrokeCap.round
        ..color = kVermilion;
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: discR),
        -math.pi / 2,
        2 * math.pi * ringSweep,
        false,
        arcPaint,
      );
    }

    // 4. Clean white checkmark stroke trace
    final checkT = Curves.easeOutCubic
        .transform(((progress - 0.42) / 0.46).clamp(0.0, 1.0));
    if (checkT > 0.01) {
      final checkPath = Path()
        ..moveTo(center.dx - r * 0.34, center.dy + r * 0.02)
        ..lineTo(center.dx - r * 0.07, center.dy + r * 0.28)
        ..lineTo(center.dx + r * 0.38, center.dy - r * 0.22);

      final checkPaint = Paint()
        ..isAntiAlias = true
        ..style = PaintingStyle.stroke
        ..strokeWidth = size.width * 0.055
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round
        ..color = Colors.white;

      for (final metric in checkPath.computeMetrics()) {
        final seg = metric.extractPath(0, metric.length * checkT);
        canvas.drawPath(seg, checkPaint);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _SuccessSealPainter oldDelegate) =>
      oldDelegate.progress != progress;
}

/// Warm Alabaster / Elevated Stone shimmer placeholder for loading skeletons.
///
/// Renders a static warm block in widget tests or when Reduced Motion is active
/// so `tester.pumpAndSettle()` never stalls.
class HagzyShimmer extends StatefulWidget {
  const HagzyShimmer({
    super.key,
    this.width,
    this.height,
    this.borderRadius = const BorderRadius.all(Radius.circular(10)),
    this.child,
  });

  final double? width;
  final double? height;
  final BorderRadiusGeometry borderRadius;
  final Widget? child;

  @override
  State<HagzyShimmer> createState() => _HagzyShimmerState();
}

class _HagzyShimmerState extends State<HagzyShimmer>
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
  void dispose() {
    _ctrl?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = kDarkMode.value;
    final baseColor =
        isDark ? const Color(0xFF262320) : const Color(0xFFEDE8DF);
    final highlightColor =
        isDark ? const Color(0xFF332E29) : const Color(0xFFF7F5F0);

    final ctrl = _ctrl;
    if (ctrl == null || HagzyMotion.reduced(context)) {
      return Container(
        width: widget.width,
        height: widget.height,
        decoration: BoxDecoration(
          color: baseColor,
          borderRadius: widget.borderRadius,
        ),
        child: widget.child,
      );
    }

    return AnimatedBuilder(
      animation: ctrl,
      builder: (context, child) {
        final slide = -1.2 + ctrl.value * 2.4;
        return Container(
          width: widget.width,
          height: widget.height,
          decoration: BoxDecoration(
            borderRadius: widget.borderRadius,
            gradient: LinearGradient(
              begin: Alignment(slide - 0.8, 0),
              end: Alignment(slide + 0.8, 0),
              colors: [baseColor, highlightColor, baseColor],
            ),
          ),
          child: child,
        );
      },
      child: widget.child,
    );
  }
}

/// Skeleton loader card for initial venue / tonight-rail loading states.
class HagzyVenueSkeletonCard extends StatelessWidget {
  const HagzyVenueSkeletonCard({
    super.key,
    this.compact = false,
  });

  final bool compact;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: compact ? 228 : double.infinity,
      padding: EdgeInsets.all(compact ? 12 : 14),
      decoration: BoxDecoration(
        color: kPanel,
        borderRadius: BorderRadius.circular(HagzyTokens.radiusLarge),
        border: Border.all(color: kBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          HagzyShimmer(
            width: double.infinity,
            height: compact ? 86 : 138,
            borderRadius: BorderRadius.circular(HagzyTokens.radiusMedium),
          ),
          const SizedBox(height: 12),
          const HagzyShimmer(width: 150, height: 15),
          const SizedBox(height: 8),
          const HagzyShimmer(width: 105, height: 11),
          if (!compact) ...[
            const SizedBox(height: 12),
            const Row(
              children: [
                HagzyShimmer(width: 68, height: 24),
                SizedBox(width: 8),
                HagzyShimmer(width: 82, height: 24),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

/// Spring-pop favorite heart button (`1.0 -> 1.28 -> 1.0`, >= 44x44 target).
class HagzySpringFavoriteButton extends StatefulWidget {
  const HagzySpringFavoriteButton({
    super.key,
    required this.isFavorite,
    required this.onPressed,
    this.tooltip,
    this.overlayStyle = false,
    this.iconSize = 20,
  });

  final bool isFavorite;
  final VoidCallback onPressed;
  final String? tooltip;
  final bool overlayStyle;
  final double iconSize;

  @override
  State<HagzySpringFavoriteButton> createState() =>
      _HagzySpringFavoriteButtonState();
}

class _HagzySpringFavoriteButtonState extends State<HagzySpringFavoriteButton>
    with SingleTickerProviderStateMixin {
  AnimationController? _ctrl;
  late Animation<double> _scale;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 260),
    );
    _scale = TweenSequence<double>([
      TweenSequenceItem(
        tween: Tween<double>(begin: 1.0, end: 1.28)
            .chain(CurveTween(curve: HagzyMotion.curveDialogEnter)),
        weight: 45,
      ),
      TweenSequenceItem(
        tween: Tween<double>(begin: 1.28, end: 1.0)
            .chain(CurveTween(curve: HagzyMotion.curveRelease)),
        weight: 55,
      ),
    ]).animate(_ctrl!);
  }

  @override
  void didUpdateWidget(covariant HagzySpringFavoriteButton oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.isFavorite != oldWidget.isFavorite &&
        !HagzyMotion.reduced(context)) {
      _ctrl?.forward(from: 0.0);
    }
  }

  @override
  void dispose() {
    _ctrl?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final active = widget.isFavorite;
    final reduced = HagzyMotion.reduced(context);

    final iconWidget = Icon(
      active ? Icons.favorite_rounded : Icons.favorite_border_rounded,
      size: widget.iconSize,
      color: active
          ? (widget.overlayStyle ? Colors.white : kBrandAccent)
          : (widget.overlayStyle ? Colors.white : kInk),
    );

    final animatedIcon = (reduced || _ctrl == null)
        ? iconWidget
        : ScaleTransition(scale: _scale, child: iconWidget);

    return IconButton(
      tooltip: widget.tooltip,
      style: IconButton.styleFrom(
        minimumSize: const Size(44, 44),
        fixedSize: const Size(44, 44),
        padding: EdgeInsets.zero,
        backgroundColor: widget.overlayStyle
            ? (active
                ? kBrandAccent
                : kObsidian.withValues(alpha: 0.62))
            : (active ? kSurfaceTint : kSurfaceSubtle),
        shape: const CircleBorder(),
        side: widget.overlayStyle
            ? null
            : BorderSide(
                color: active
                    ? kBrandAccent.withValues(alpha: 0.38)
                    : kBorder,
              ),
      ),
      onPressed: () {
        HagzyHaptics.selection();
        widget.onPressed();
      },
      icon: animatedIcon,
    );
  }
}

/// Crisp path-trim animated checkmark badge for QR check-in and confirmations.
class HagzyAnimatedCheckmark extends StatefulWidget {
  const HagzyAnimatedCheckmark({
    super.key,
    this.size = 64,
    this.color = Colors.white,
    this.backgroundColor,
    this.strokeWidth = 4.0,
  });

  final double size;
  final Color color;
  final Color? backgroundColor;
  final double strokeWidth;

  @override
  State<HagzyAnimatedCheckmark> createState() => _HagzyAnimatedCheckmarkState();
}

class _HagzyAnimatedCheckmarkState extends State<HagzyAnimatedCheckmark>
    with SingleTickerProviderStateMixin {
  AnimationController? _ctrl;

  @override
  void initState() {
    super.initState();
    if (!isHagzyTestRuntime) {
      _ctrl = AnimationController(
        vsync: this,
        duration: const Duration(milliseconds: 280),
      )..forward();
    }
  }

  @override
  void dispose() {
    _ctrl?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bg = widget.backgroundColor ?? kSuccess;
    final ctrl = _ctrl;
    if (ctrl == null || HagzyMotion.reduced(context)) {
      return SizedBox.square(
        dimension: widget.size,
        child: CustomPaint(
          painter: _AnimatedCheckmarkPainter(
            progress: 1.0,
            color: widget.color,
            backgroundColor: bg,
            strokeWidth: widget.strokeWidth,
          ),
        ),
      );
    }

    final curved = CurvedAnimation(
      parent: ctrl,
      curve: HagzyMotion.curveDialogEnter,
    );
    return AnimatedBuilder(
      animation: curved,
      builder: (context, _) => SizedBox.square(
        dimension: widget.size,
        child: CustomPaint(
          painter: _AnimatedCheckmarkPainter(
            progress: curved.value,
            color: widget.color,
            backgroundColor: bg,
            strokeWidth: widget.strokeWidth,
          ),
        ),
      ),
    );
  }
}

class _AnimatedCheckmarkPainter extends CustomPainter {
  const _AnimatedCheckmarkPainter({
    required this.progress,
    required this.color,
    required this.backgroundColor,
    required this.strokeWidth,
  });

  final double progress;
  final Color color;
  final Color backgroundColor;
  final double strokeWidth;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = size.width / 2;
    final bgScale = (progress * 1.4).clamp(0.0, 1.0);
    canvas.drawCircle(
      center,
      radius * bgScale,
      Paint()
        ..isAntiAlias = true
        ..color = backgroundColor,
    );

    final checkT = ((progress - 0.18) / 0.82).clamp(0.0, 1.0);
    if (checkT <= 0.01) return;

    final path = Path()
      ..moveTo(size.width * 0.28, size.height * 0.52)
      ..lineTo(size.width * 0.44, size.height * 0.67)
      ..lineTo(size.width * 0.73, size.height * 0.35);

    final paint = Paint()
      ..isAntiAlias = true
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..color = color;

    for (final metric in path.computeMetrics()) {
      canvas.drawPath(metric.extractPath(0, metric.length * checkT), paint);
    }
  }

  @override
  bool shouldRepaint(covariant _AnimatedCheckmarkPainter oldDelegate) =>
      oldDelegate.progress != progress ||
      oldDelegate.color != color ||
      oldDelegate.backgroundColor != backgroundColor;
}

/// Architectural viewfinder reticle with darkened scrim, corner brackets, and
/// smooth Vermilion scan sweep (static in tests / reduced motion).
class HagzyScannerReticle extends StatefulWidget {
  const HagzyScannerReticle({
    super.key,
    this.reticleSize = 236,
    this.accentColor,
  });

  final double reticleSize;
  final Color? accentColor;

  @override
  State<HagzyScannerReticle> createState() => _HagzyScannerReticleState();
}

class _HagzyScannerReticleState extends State<HagzyScannerReticle>
    with SingleTickerProviderStateMixin {
  AnimationController? _ctrl;

  @override
  void initState() {
    super.initState();
    if (!isHagzyTestRuntime) {
      _ctrl = AnimationController(
        vsync: this,
        duration: const Duration(milliseconds: 1800),
      )..repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _ctrl?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final accent = widget.accentColor ?? kBrandAccent;
    final ctrl = _ctrl;
    if (ctrl == null || HagzyMotion.reduced(context)) {
      return CustomPaint(
        painter: _ScannerReticlePainter(
          reticleSize: widget.reticleSize,
          scanProgress: 0.5,
          accentColor: accent,
        ),
        child: const SizedBox.expand(),
      );
    }
    return AnimatedBuilder(
      animation: ctrl,
      builder: (context, _) => CustomPaint(
        painter: _ScannerReticlePainter(
          reticleSize: widget.reticleSize,
          scanProgress: Curves.easeInOutSine.transform(ctrl.value),
          accentColor: accent,
        ),
        child: const SizedBox.expand(),
      ),
    );
  }
}

class _ScannerReticlePainter extends CustomPainter {
  const _ScannerReticlePainter({
    required this.reticleSize,
    required this.scanProgress,
    required this.accentColor,
  });

  final double reticleSize;
  final double scanProgress;
  final Color accentColor;

  @override
  void paint(Canvas canvas, Size size) {
    final boxSide = math.min(reticleSize, math.min(size.width, size.height) - 48);
    if (boxSide <= 40) return;

    final rect = Rect.fromCenter(
      center: Offset(size.width / 2, size.height / 2),
      width: boxSide,
      height: boxSide,
    );
    final rrect = RRect.fromRectAndRadius(rect, const Radius.circular(20));

    final scrimPath = Path()
      ..addRect(Offset.zero & size)
      ..addRRect(rrect)
      ..fillType = PathFillType.evenOdd;
    canvas.drawPath(
      scrimPath,
      Paint()..color = const Color(0xFF121110).withValues(alpha: 0.62),
    );

    // Corner brackets
    const bracketLen = 26.0;
    const cornerR = 16.0;
    final bracketPaint = Paint()
      ..isAntiAlias = true
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3.5
      ..strokeCap = StrokeCap.round
      ..color = kPaperCream;

    final path = Path()
      // Top-left
      ..moveTo(rect.left, rect.top + bracketLen)
      ..lineTo(rect.left, rect.top + cornerR)
      ..quadraticBezierTo(rect.left, rect.top, rect.left + cornerR, rect.top)
      ..lineTo(rect.left + bracketLen, rect.top)
      // Top-right
      ..moveTo(rect.right - bracketLen, rect.top)
      ..lineTo(rect.right - cornerR, rect.top)
      ..quadraticBezierTo(rect.right, rect.top, rect.right, rect.top + cornerR)
      ..lineTo(rect.right, rect.top + bracketLen)
      // Bottom-right
      ..moveTo(rect.right, rect.bottom - bracketLen)
      ..lineTo(rect.right, rect.bottom - cornerR)
      ..quadraticBezierTo(
          rect.right, rect.bottom, rect.right - cornerR, rect.bottom)
      ..lineTo(rect.right - bracketLen, rect.bottom)
      // Bottom-left
      ..moveTo(rect.left + bracketLen, rect.bottom)
      ..lineTo(rect.left + cornerR, rect.bottom)
      ..quadraticBezierTo(
          rect.left, rect.bottom, rect.left, rect.bottom - cornerR)
      ..lineTo(rect.left, rect.bottom - bracketLen);
    canvas.drawPath(path, bracketPaint);

    // Laser sweep line
    final scanY = rect.top + 18 + (rect.height - 36) * scanProgress;
    final lineRect = Rect.fromLTWH(rect.left + 14, scanY - 1.2, rect.width - 28, 2.4);
    final laserPaint = Paint()
      ..shader = LinearGradient(
        colors: [
          accentColor.withValues(alpha: 0.0),
          accentColor,
          accentColor.withValues(alpha: 0.0),
        ],
      ).createShader(lineRect);
    canvas.drawRRect(
      RRect.fromRectAndRadius(lineRect, const Radius.circular(2)),
      laserPaint,
    );
  }

  @override
  bool shouldRepaint(covariant _ScannerReticlePainter oldDelegate) =>
      oldDelegate.scanProgress != scanProgress ||
      oldDelegate.reticleSize != reticleSize ||
      oldDelegate.accentColor != accentColor;
}

/// Smooth directional/vertical switcher for filter results and content transitions.
class HagzyTabSlideTransition extends StatelessWidget {
  const HagzyTabSlideTransition({
    super.key,
    required this.contentKey,
    required this.child,
    this.duration = const Duration(milliseconds: 240),
  });

  final Object contentKey;
  final Widget child;
  final Duration duration;

  @override
  Widget build(BuildContext context) {
    final reduced = HagzyMotion.reduced(context);
    if (reduced) {
      return KeyedSubtree(key: ValueKey<Object>(contentKey), child: child);
    }
    return AnimatedSwitcher(
      duration: duration,
      switchInCurve: HagzyMotion.curveDialogEnter,
      switchOutCurve: HagzyMotion.curveDialogExit,
      transitionBuilder: (widget, anim) {
        final offset = Tween<Offset>(
          begin: const Offset(0, 0.025),
          end: Offset.zero,
        ).animate(anim);
        return FadeTransition(
          opacity: anim,
          child: SlideTransition(position: offset, child: widget),
        );
      },
      child: KeyedSubtree(
        key: ValueKey<Object>(contentKey),
        child: child,
      ),
    );
  }
}
