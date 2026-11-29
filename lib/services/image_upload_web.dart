// ignore_for_file: avoid_web_libraries_in_flutter, deprecated_member_use
import 'dart:async';
import 'dart:html' as html;

const Set<String> _allowedImageMimeTypes = {
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
};

const int _maxRawImageBytes = 8 * 1024 * 1024;
const int _maxEncodedDataUrlLength = 3 * 1024 * 1024;

Future<String?> pickImageFileAsDataUrl() async {
  final completer = Completer<String?>();
  final input = html.FileUploadInputElement()
    ..accept = 'image/png,image/jpeg,image/webp,image/jpg'
    ..multiple = false;

  void finish(String? result) {
    input.remove();
    if (!completer.isCompleted) completer.complete(result);
  }

  input.onChange.listen((_) {
    final files = input.files;
    if (files == null || files.isEmpty) {
      finish(null);
      return;
    }
    final file = files[0];
    final mime = file.type.toLowerCase().trim();
    if (mime.isNotEmpty && !_allowedImageMimeTypes.contains(mime)) {
      finish(null);
      return;
    }
    if (file.size > _maxRawImageBytes) {
      finish(null);
      return;
    }

    final reader = html.FileReader();
    reader.onLoadEnd.listen((_) {
      final dataUrl = reader.result;
      if (dataUrl is! String || !dataUrl.startsWith('data:image/')) {
        finish(null);
        return;
      }

      // If already small (< 300KB), return directly
      if (file.size < 300 * 1024 && dataUrl.length <= _maxEncodedDataUrlLength) {
        finish(dataUrl);
        return;
      }

      // Optimize/compress image using canvas
      try {
        final img = html.ImageElement();
        img.crossOrigin = 'anonymous';
        img.onLoad.listen((_) {
          try {
            var width = img.naturalWidth;
            var height = img.naturalHeight;
            const maxDim = 1200;
            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = (height * maxDim / width).round();
                width = maxDim;
              } else {
                width = (width * maxDim / height).round();
                height = maxDim;
              }
            }
            final canvas = html.CanvasElement(width: width, height: height);
            canvas.context2D.drawImageScaled(img, 0, 0, width, height);
            final compressed = canvas.toDataUrl('image/jpeg', 0.82);
            img.src = '';
            canvas.width = 0;
            canvas.height = 0;
            finish(compressed.length <= _maxEncodedDataUrlLength ? compressed : null);
          } catch (_) {
            finish(dataUrl.length <= _maxEncodedDataUrlLength ? dataUrl : null);
          }
        });
        img.onError.listen((_) {
          finish(dataUrl.length <= _maxEncodedDataUrlLength ? dataUrl : null);
        });
        img.src = dataUrl;
      } catch (_) {
        finish(dataUrl.length <= _maxEncodedDataUrlLength ? dataUrl : null);
      }
    });

    reader.onError.listen((_) => finish(null));
    reader.readAsDataUrl(file);
  });

  input.click();
  return completer.future.timeout(
    const Duration(minutes: 5),
    onTimeout: () {
      input.remove();
      return null;
    },
  );
}
