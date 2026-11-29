import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';

class HagzySmartImage extends StatelessWidget {
  const HagzySmartImage({
    super.key,
    required this.imageUrl,
    this.fit = BoxFit.cover,
    this.width,
    this.height,
    this.cacheWidth,
    this.errorWidget,
    this.loadingBuilder,
  });

  static final Map<String, Uint8List> _base64Cache = {};
  static const int _maxCacheEntries = 48;

  static Uint8List? _decodeDataUrl(String dataUrl) {
    final existing = _base64Cache[dataUrl];
    if (existing != null) return existing;
    final commaIdx = dataUrl.indexOf(',');
    if (commaIdx == -1) return null;
    final bytes = base64Decode(dataUrl.substring(commaIdx + 1));
    if (_base64Cache.length >= _maxCacheEntries) {
      _base64Cache.remove(_base64Cache.keys.first);
    }
    _base64Cache[dataUrl] = bytes;
    return bytes;
  }

  final String imageUrl;
  final BoxFit fit;
  final double? width;
  final double? height;
  final int? cacheWidth;
  final Widget? errorWidget;
  final Widget Function(BuildContext, Widget, ImageChunkEvent?)? loadingBuilder;

  @override
  Widget build(BuildContext context) {
    final trimmed = imageUrl.trim();
    if (trimmed.isEmpty) {
      return errorWidget ?? const SizedBox.shrink();
    }
    if (trimmed.startsWith('data:image')) {
      try {
        final bytes = _decodeDataUrl(trimmed);
        if (bytes != null) {
          return Image.memory(
            bytes,
            fit: fit,
            width: width,
            height: height,
            cacheWidth: cacheWidth,
            errorBuilder: (_, __, ___) => errorWidget ?? const SizedBox.shrink(),
          );
        }
      } catch (_) {}
    }
    if (trimmed.startsWith('assets/')) {
      return Image.asset(
        trimmed,
        fit: fit,
        width: width,
        height: height,
        errorBuilder: (_, __, ___) => errorWidget ?? const SizedBox.shrink(),
      );
    }
    return Image.network(
      trimmed,
      fit: fit,
      width: width,
      height: height,
      cacheWidth: cacheWidth,
      loadingBuilder: loadingBuilder,
      errorBuilder: (_, __, ___) => errorWidget ?? const SizedBox.shrink(),
    );
  }
}
