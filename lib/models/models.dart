import 'dart:math';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/utils/datetime_iso.dart';
import '../theme/hagzy_theme.dart';

const egyptGovernorates = <(String, String)>[
  ('Cairo', 'القاهرة'),
  ('Giza', 'الجيزة'),
  ('Alexandria', 'الإسكندرية'),
  ('Dakahlia', 'الدقهلية'),
  ('Red Sea', 'البحر الأحمر'),
  ('Beheira', 'البحيرة'),
  ('Fayoum', 'الفيوم'),
  ('Gharbia', 'الغربية'),
  ('Ismailia', 'الإسماعيلية'),
  ('Menoufia', 'المنوفية'),
  ('Minya', 'المنيا'),
  ('Qalyubia', 'القليوبية'),
  ('New Valley', 'الوادي الجديد'),
  ('Suez', 'السويس'),
  ('Aswan', 'أسوان'),
  ('Assiut', 'أسيوط'),
  ('Beni Suef', 'بني سويف'),
  ('Port Said', 'بورسعيد'),
  ('Damietta', 'دمياط'),
  ('Sharkia', 'الشرقية'),
  ('South Sinai', 'جنوب سيناء'),
  ('Kafr El Sheikh', 'كفر الشيخ'),
  ('Matrouh', 'مطروح'),
  ('Luxor', 'الأقصر'),
  ('Qena', 'قنا'),
  ('North Sinai', 'شمال سيناء'),
  ('Sohag', 'سوهاج'),
];

const Map<String, (double, double)> kEgyptGovernorateCoordinates = {
  'Cairo': (30.0444, 31.2357),
  'Giza': (29.9870, 31.2118),
  'Alexandria': (31.2001, 29.9187),
  'Dakahlia': (31.0409, 31.3785),
  'Red Sea': (27.2579, 33.8116),
  'Beheira': (31.0364, 30.4689),
  'Fayoum': (29.3084, 30.8428),
  'Gharbia': (30.7865, 31.0004),
  'Ismailia': (30.5965, 32.2715),
  'Menoufia': (30.5972, 30.9876),
  'Minya': (28.0871, 30.7618),
  'Qalyubia': (30.2884, 31.2168),
  'New Valley': (25.4514, 30.5471),
  'Suez': (29.9668, 32.5498),
  'Aswan': (24.0889, 32.8998),
  'Assiut': (27.1783, 31.1859),
  'Beni Suef': (29.0661, 31.0994),
  'Port Said': (31.2653, 32.3019),
  'Damietta': (31.4175, 31.8144),
  'Sharkia': (30.5765, 31.5041),
  'South Sinai': (27.9158, 34.3299),
  'Kafr El Sheikh': (31.1107, 30.9388),
  'Matrouh': (31.3543, 27.2373),
  'Luxor': (25.6872, 32.6396),
  'Qena': (26.1551, 32.7160),
  'North Sinai': (31.1316, 33.7984),
  'Sohag': (26.5591, 31.6957),
};

double calculateDistanceKm(double lat1, double lon1, double lat2, double lon2) {
  const p = 0.017453292519943295;
  final a = 0.5 -
      cos((lat2 - lat1) * p) / 2 +
      cos(lat1 * p) * cos(lat2 * p) * (1 - cos((lon2 - lon1) * p)) / 2;
  return 12742 * asin(sqrt(a));
}

String findNearestGovernorate(double userLat, double userLng) {
  String nearest = 'Cairo';
  double minDistance = double.infinity;

  for (final entry in kEgyptGovernorateCoordinates.entries) {
    final dist = calculateDistanceKm(
      userLat,
      userLng,
      entry.value.$1,
      entry.value.$2,
    );
    if (dist < minDistance) {
      minDistance = dist;
      nearest = entry.key;
    }
  }
  return nearest;
}

/// Compile-time opt-in for App Store / Play Store reviewer test accounts.
/// Must NEVER be enabled in standard production builds.
const bool kReviewerMode = bool.fromEnvironment('HAGZY_REVIEWER_MODE');

/// True only inside automated `flutter test` runs or when explicitly built
/// with `--dart-define=HAGZY_REVIEWER_MODE=true`.
bool get isReviewerModeAllowed =>
    kReviewerMode ||
    WidgetsBinding.instance.runtimeType.toString().contains('Test');

/// Determines whether an error was caused by a network disconnection or unreachable host.
bool isNetworkError(Object error) {
  final lower = error.toString().toLowerCase();
  return lower.contains('socketexception') ||
      lower.contains('clientexception') ||
      lower.contains('failed host lookup') ||
      lower.contains('xmlhttprequest') ||
      lower.contains('connection refused') ||
      lower.contains('network is unreachable') ||
      lower.contains('handshakeexception') ||
      lower.contains('connection timed out') ||
      lower.contains('connection reset') ||
      lower.contains('network error') ||
      lower.contains('failed to fetch') ||
      lower.contains('no address associated with hostname') ||
      lower.contains('software caused connection abort');
}

/// Turns an exception into a message a customer can act on, instead of
/// showing raw text like "Exception: SocketException: Failed host lookup".
String friendlyError(Object error, {required bool arabic}) {
  final raw = error.toString();
  final lower = raw.toLowerCase();
  if (lower.contains('timeoutexception') ||
      lower.contains('request timed out')) {
    return localized(arabic, 'The request timed out. Please try again.',
        'انتهت مهلة الطلب. حاول مرة أخرى.');
  }
  if (isNetworkError(error)) {
    return localized(
        arabic,
        'No internet connection. Please check your Wi-Fi or mobile data.',
        'لا يوجد اتصال بالإنترنت. يرجى التحقق من اتصال الواي فاي أو بيانات الهاتف.');
  }
  if (lower.contains('http 429')) {
    return localized(arabic, 'Too many attempts. Please wait a few minutes.',
        'محاولات كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.');
  }
  if (lower.contains('overlap conflict')) {
    return localized(
        arabic,
        'Sorry, that slot was just taken. Please pick another time.',
        'عذراً، تم حجز هذا الموعد للتو. اختر موعداً آخر.');
  }
  if (lower.contains('insufficient wallet')) {
    return localized(arabic, 'Your wallet balance is not enough for this deposit.',
        'رصيد محفظتك لا يكفي لدفع العربون.');
  }
  if (lower.contains('sign in to pay with your wallet')) {
    return localized(arabic, 'Please sign in to pay with your wallet.',
        'سجّل الدخول للدفع من محفظتك.');
  }
  return raw.replaceFirst(
      RegExp(r'^(Exception|Bad state|FormatException|Invalid argument\(s\)):\s*'),
      '');
}

String localized(bool arabic, String english, String arabicText) =>
    arabic ? arabicText : english;

/// Splits parenthetical bilingual names like `"Smash Padel Club (سماش بادل كلوب)"`
/// so English and Arabic never collide awkwardly in the same line.
String displayLocalizedTitle(String raw, bool arabic) {
  final trimmed = raw.trim();
  final parenMatch =
      RegExp(r'^(.+?)\s*\(([^()]+)\)\s*$').firstMatch(trimmed);
  if (parenMatch != null) {
    final primary = parenMatch.group(1)!.trim();
    final secondary = parenMatch.group(2)!.trim();
    final hasArabicPrimary = RegExp(r'[\u0600-\u06FF]').hasMatch(primary);
    final hasArabicSecondary = RegExp(r'[\u0600-\u06FF]').hasMatch(secondary);
    if (!hasArabicPrimary && hasArabicSecondary) {
      return arabic ? secondary : primary;
    }
    if (hasArabicPrimary && !hasArabicSecondary) {
      return arabic ? primary : secondary;
    }
  }
  return trimmed;
}

/// Cleans and localizes common Egyptian neighborhood/city addresses for display
/// when viewing the app in English, keeping Arabic addresses natural in Arabic.
String displayLocalizedLocation(String raw, bool arabic) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty || arabic) return trimmed;
  final hasArabic = RegExp(r'[\u0600-\u06FF]').hasMatch(trimmed);
  if (!hasArabic) return trimmed;
  const knownAddresses = <String, String>{
    'التجمع الخامس، القاهرة الجديدة': 'Fifth Settlement, New Cairo',
    'التجمع الأول، القاهرة الجديدة': 'First Settlement, New Cairo',
    'المعادي، القاهرة': 'Maadi, Cairo',
    'الشيخ زايد، الجيزة': 'Sheikh Zayed, Giza',
    'الزمالك، القاهرة': 'Zamalek, Cairo',
    'مدينة نصر، القاهرة': 'Nasr City, Cairo',
    'الدقي، الجيزة': 'Dokki, Giza',
    'بجوار الباب الخلفي لكافيه بليسمو، فرع الـ 47، شارع مستشفى تداوي، كفر الشيخ':
        'Al-47 District, Tadawi St., Kafr El Sheikh',
  };
  final exact = knownAddresses[trimmed];
  if (exact != null) return exact;
  if (trimmed.contains('كفر الشيخ')) return 'Kafr El Sheikh';
  if (trimmed.contains('القاهرة الجديدة') || trimmed.contains('التجمع')) {
    return 'New Cairo';
  }
  if (trimmed.contains('الشيخ زايد')) return 'Sheikh Zayed, Giza';
  if (trimmed.contains('المعادي')) return 'Maadi, Cairo';
  if (trimmed.contains('مدينة نصر')) return 'Nasr City, Cairo';
  if (trimmed.contains('الزمالك')) return 'Zamalek, Cairo';
  if (trimmed.contains('الدقي')) return 'Dokki, Giza';
  if (trimmed.contains('القاهرة')) return 'Cairo';
  if (trimmed.contains('الجيزة')) return 'Giza';
  if (trimmed.contains('الإسكندرية') || trimmed.contains('اسكندرية')) {
    return 'Alexandria';
  }
  return trimmed;
}

/// Translates seeded Arabic venue amenities into crisp English when the
/// app is in English mode, keeping Arabic labels unchanged in Arabic mode.
String displayLocalizedAmenity(String raw, bool arabic) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty || arabic) return trimmed;
  final hasArabic = RegExp(r'[\u0600-\u06FF]').hasMatch(trimmed);
  if (!hasArabic) return trimmed;
  const map = <String, String>{
    'واي فاي': 'Wi-Fi',
    'واي فاي مجاني': 'Free Wi-Fi',
    'إنترنت فائق السرعة': 'High-Speed Wi-Fi',
    'إنترنت فايبر 200 ميجا': '200 Mbps Fiber Wi-Fi',
    'تكييف': 'Air Conditioning',
    'تكييف مركزي': 'Central A/C',
    'تكييف مركزي بالكامل': 'Full Central A/C',
    'موقف سيارات': 'Parking',
    'باركنج': 'Parking',
    'باركينج خاص': 'Private Parking',
    'خدمة VIP': 'VIP Service',
    'كافيه': 'Café',
    'كافيه ومطعم': 'Café & Restaurant',
    'كافيه ومشروبات': 'Café & Drinks',
    'كافتيريا للمشروبات': 'Drinks Cafeteria',
    'مشروبات مجانية': 'Complimentary Drinks',
    'مشروبات وعصائر فريش': 'Fresh Juices & Drinks',
    'مشروبات دافئة وسناكس': 'Hot Drinks & Snacks',
    'مشروبات وبوفيه مفتوح': 'Drinks & Open Buffet',
    'منيو مشروبات وسناكس': 'Drinks & Snacks Menu',
    'إسبريسو وقهوة مجانية': 'Complimentary Espresso',
    'غرف خاصة': 'Private Rooms',
    'غرف مكالمات خاصة': 'Private Call Booths',
    'غرف PS5 VIP خاصة': 'Private VIP PS5 Rooms',
    'غرف تغيير ملابس': 'Locker Rooms',
    'غرف ملابس واستحمام': 'Lockers & Showers',
    'غرف تبديل': 'Changing Rooms',
    'إضاءة احترافية': 'Pro Lighting',
    'إضاءة ليلية': 'Night Lighting',
    'إضاءة ليلية LED': 'LED Night Lighting',
    'كشافات ليلية احترافية': 'Pro Floodlights',
    'إضاءات سينمائية Aputure': 'Aputure Cinema Lighting',
    'شاشات 4K': '4K Screens',
    'شاشات 4K HDR': '4K HDR Displays',
    'شاشات عرض رياضية': 'Sports Screens',
    'شاشات عرض بروجيكتور': 'Projector Screens',
    'بلايستيشن 5': 'PlayStation 5',
    'أحدث ألعاب PS5': 'Latest PS5 Games',
    'بينج بونج وبلياردو': 'Ping Pong & Billiards',
    'طاولات بلياردو احترافية': 'Pro Billiards Tables',
    'ملاعب بانورامية WPT': 'Panoramic WPT Courts',
    'ملاعب بادل وتنس': 'Padel & Tennis Courts',
    'تأجير مضارب وكرات': 'Racket & Ball Rental',
    'متجر معدات رياضية': 'Pro Sports Shop',
    'نجيل صناعي معتمد FIFA': 'FIFA Certified Turf',
    'لاونج خارجي': 'Outdoor Lounge',
    'أخصائيات شعر وبشرة محترفات': 'Hair & Skin Specialists',
    'منتجات فرنسية أصلية': 'Authentic French Products',
    'قسم خاص للسبا والمساج': 'Private Spa & Massage',
    'أجواء كلاسيكية فخمة': 'Classic Grooming Lounge',
    'كراسي جلدية مريحة': 'Luxury Leather Chairs',
    'أجواء هادئة للمذاكرة': 'Quiet Study Atmosphere',
    'منافذ شحن لكل مقعد': 'Power Outlets at Every Seat',
    'طباعة وتصوير أوراق': 'Printing & Scanning',
    'ميكروفونات Shure SM7B': 'Shure SM7B Microphones',
    'عزل صوتي احترافي 100%': '100% Acoustic Isolation',
    'كاميرات Sony 4K': 'Sony 4K Cameras',
    'مؤثرات رعب وإضاءة سينمائية': 'Cinematic Lighting & FX',
    'مؤثرات صوتية حية وحبكة تفاعلية': 'Live Audio & Interactive Plot',
    'مناسب للمجموعات من 2 إلى 20 فرد': 'Groups of 2–20 Players',
    'مناسب للمجموعات 2-8 أشخاص': 'Groups of 2–8 Players',
    'خزائن أمانات للأجهزة والمتعلقات': 'Secure Belongings Lockers',
    'استراحة انتظار ومشروبات': 'Waiting Lounge & Drinks',
    'ألغاز تفاعلية بالكامل': 'Interactive Puzzles',
    'أجواء سينمائية وإضاءة ذكية': 'Smart Cinematic Lighting',
    'قسم عائلات': 'Family Area',
    'حجز خاص للسيدات': 'Ladies Only',
    'منتجات أصلية': 'Premium Products',
    'تعقيم شامل': 'Full Sanitization',
    'أدوات معقمة': 'Sanitized Tools',
    'جلسات مريحة': 'Lounge Seating',
  };
  return map[trimmed] ?? trimmed;
}

/// Provides natural English descriptions for seeded Egyptian venues when viewed
/// in English mode, preserving Arabic descriptions in Arabic mode.
String displayLocalizedDescription(Venue venue, bool arabic) {
  final raw = venue.description.trim();
  if (raw.isEmpty || arabic) return raw;
  if (!isPrimarilyArabic(raw)) return raw;
  const knownDescriptions = <String, String>{
    'adrenaline-escape-room-kafr-el-sheikh':
        'Immersive interactive escape rooms in Kafr El Sheikh with cinematic sets and 60-minute team challenges.',
    'smash-padel-tagamoa':
        'Panoramic WPT-standard padel courts in Fifth Settlement with an on-site café and locker rooms.',
    'champions-turf-cairo':
        'FIFA-grade 5v5 football pitches with pro night floodlights and full changing facilities.',
    'zayed-padel-park':
        'Outdoor padel and tennis courts in Sheikh Zayed with pro shop, outdoor lounge, and fresh drinks.',
    'bunker-gaming-lounge':
        'Private VIP PlayStation 5 suites with 4K HDR screens, pro billiards tables, and full snacks menu.',
    'enigma-escape-cairo':
        'Interactive puzzle escape rooms with cinematic smart lighting for groups of 2 to 8 players.',
    'respawn-gaming-cafe':
        'Modern gaming lounge featuring the latest PS5 titles, billiards, ping pong, and high-speed Wi-Fi.',
    'letoile-beauty-cairo':
        'Luxury beauty salon and spa in Zamalek offering hair styling, skincare, nails, and organic products.',
    'the-gentleman-barber-zayed':
        'Classic English barbershop in Sheikh Zayed with master stylists, beard grooming, and complimentary espresso.',
    'hive-coworking-tagamoa':
        'Modern coworking space and executive meeting rooms with 200 Mbps fiber internet and open café.',
    'station-study-hub-dokki':
        'Quiet study and remote work hub in Dokki with private group study rooms, power outlets, and hot drinks.',
    'soundwave-podcast-studio':
        'Acoustically treated podcast and media studio equipped with Shure SM7B mics, Aputure lights, and Sony 4K cameras.',
  };
  return knownDescriptions[venue.id] ?? raw;
}

/// Returns whether [text] starts with or is primarily Arabic script so mixed
/// content renders with proper RTL punctuation alignment.
bool isPrimarilyArabic(String text) {
  final arabicMatches = RegExp(r'[\u0600-\u06FF]').allMatches(text).length;
  final latinMatches = RegExp(r'[A-Za-z]').allMatches(text).length;
  return arabicMatches > latinMatches;
}

String governorateName(String english, bool arabic) {
  final governorate =
      egyptGovernorates.where((entry) => entry.$1 == english).firstOrNull;
  if (governorate == null) {
    return english == kAllEgyptAreas
        ? localized(arabic, 'All Egypt', 'كل محافظات مصر')
        : english;
  }
  return arabic ? governorate.$2 : governorate.$1;
}

enum VenueType { sports, salon, lounge, workspace, fitness }

extension VenueTypeLabel on VenueType {
  String get label => switch (this) {
        VenueType.sports => 'Padel / Football Club',
        VenueType.salon => 'Hair Salon / Barbershop',
        VenueType.lounge => 'PS5 / Billiards / Ping Pong Lounge',
        VenueType.workspace => 'Coworking / Study Workspace',
        VenueType.fitness => 'Gym & Personal Training',
      };

  IconData get icon => switch (this) {
        VenueType.sports => Icons.sports_tennis,
        VenueType.salon => Icons.content_cut,
        VenueType.lounge => Icons.sports_esports,
        VenueType.workspace => Icons.workspaces_rounded,
        VenueType.fitness => Icons.fitness_center_rounded,
      };
}

class VenueItem {
  VenueItem({
    required this.id,
    required this.name,
    required this.kind,
    required this.hourlyRate,
    this.multiRate = 0,
    this.description = '',
    this.imageUrl,
    this.pricingMode,
    this.pricingTiers,
    this.minCapacity,
    this.maxCapacity,
    this.customDurations,
  });

  final String id;
  final String name;
  final String kind;
  final double hourlyRate;
  final double multiRate;
  final String description;
  final String? imageUrl;
  final String? pricingMode;
  final Map<String, dynamic>? pricingTiers;
  final int? minCapacity;
  final int? maxCapacity;
  final Map<String, dynamic>? customDurations;

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'kind': kind,
        'hourlyRate': hourlyRate,
        'multiRate': multiRate,
        if (description.isNotEmpty) 'description': description,
        if (imageUrl != null && imageUrl!.isNotEmpty) 'imageUrl': imageUrl,
        if (pricingMode != null) 'pricing_mode': pricingMode,
        if (pricingTiers != null) 'pricing_tiers': pricingTiers,
        if (minCapacity != null) 'min_capacity': minCapacity,
        if (maxCapacity != null) 'max_capacity': maxCapacity,
        if (customDurations != null && customDurations!.isNotEmpty) 'custom_durations': customDurations,
      };

  /// Lightweight JSON for local cache storage (strips inline base64 images).
  Map<String, dynamic> toCacheJson() {
    final safeImageUrl = (imageUrl != null &&
            imageUrl!.isNotEmpty &&
            !imageUrl!.trimLeft().startsWith('data:image'))
        ? imageUrl
        : null;
    return {
      'id': id,
      'name': name,
      'kind': kind,
      'hourlyRate': hourlyRate,
      'multiRate': multiRate,
      if (description.isNotEmpty) 'description': description,
      if (safeImageUrl != null) 'imageUrl': safeImageUrl,
      if (pricingMode != null) 'pricing_mode': pricingMode,
      if (pricingTiers != null) 'pricing_tiers': pricingTiers,
      if (minCapacity != null) 'min_capacity': minCapacity,
      if (maxCapacity != null) 'max_capacity': maxCapacity,
      if (customDurations != null && customDurations!.isNotEmpty)
        'custom_durations': customDurations,
    };
  }

  factory VenueItem.fromJson(Map<String, dynamic> json) {
    final rawRate = json['hourlyRate'] ?? json['pricePerHour'] ?? json['price'];
    final rate = (rawRate is num)
        ? rawRate.toDouble()
        : (double.tryParse(rawRate?.toString() ?? '') ?? 0.0);
    final rawMulti = json['multiRate'];
    final multi = (rawMulti is num)
        ? rawMulti.toDouble()
        : (double.tryParse(rawMulti?.toString() ?? '') ?? 0.0);
    Map<String, dynamic>? tiers;
    if (json['pricing_tiers'] is Map) {
      tiers = Map<String, dynamic>.from(json['pricing_tiers'] as Map);
    } else if (json['pricingTiers'] is Map) {
      tiers = Map<String, dynamic>.from(json['pricingTiers'] as Map);
    }
    final minCap = json['min_capacity'] ?? json['minCapacity'];
    final maxCap = json['max_capacity'] ?? json['maxCapacity'];
    Map<String, dynamic>? durations;
    if (json['custom_durations'] is Map) {
      durations = Map<String, dynamic>.from(json['custom_durations'] as Map);
    } else if (json['customDurations'] is Map) {
      durations = Map<String, dynamic>.from(json['customDurations'] as Map);
    }
    return VenueItem(
      id: (json['id'] ?? generateId()).toString(),
      name: (json['name'] ?? 'Unit').toString(),
      kind: (json['kind'] ?? json['type'] ?? json['unitType'] ?? json['category'] ?? 'General').toString(),
      hourlyRate: rate,
      multiRate: multi,
      description: (json['description'] ?? '').toString(),
      imageUrl: (json['imageUrl'] ?? json['image_url'])?.toString(),
      pricingMode: json['pricing_mode']?.toString() ?? json['pricingMode']?.toString(),
      pricingTiers: tiers,
      minCapacity: minCap is num ? minCap.toInt() : int.tryParse(minCap?.toString() ?? ''),
      maxCapacity: maxCap is num ? maxCap.toInt() : int.tryParse(maxCap?.toString() ?? ''),
      customDurations: durations,
    );
  }

  double priceForDuration(int minutes) {
    if (customDurations != null && customDurations!.containsKey(minutes.toString())) {
      final raw = customDurations![minutes.toString()];
      if (raw is num) return raw.toDouble();
      final parsed = double.tryParse(raw.toString());
      if (parsed != null) return parsed;
    }
    return hourlyRate * minutes / 60.0;
  }

  double priceForHeadcount(int headcount) {
    if (pricingTiers != null && pricingTiers!.isNotEmpty) {
      final sortedSizes = pricingTiers!.keys
          .map((k) => int.tryParse(k))
          .whereType<int>()
          .toList()
        ..sort();
      if (sortedSizes.isNotEmpty) {
        if (headcount <= sortedSizes.first) {
          return (pricingTiers![sortedSizes.first.toString()] as num?)?.toDouble() ?? hourlyRate;
        }
        for (int i = 0; i < sortedSizes.length; i++) {
          if (headcount <= sortedSizes[i]) {
            return (pricingTiers![sortedSizes[i].toString()] as num?)?.toDouble() ?? hourlyRate;
          }
        }
        return (pricingTiers![sortedSizes.last.toString()] as num?)?.toDouble() ?? hourlyRate;
      }
    }
    return hourlyRate;
  }
}

class SalonService {
  SalonService({
    required this.id,
    required this.name,
    required this.minutes,
    required this.price,
  });

  final String id;
  final String name;
  final int minutes;
  final double price;

  Map<String, dynamic> toJson() =>
      {'id': id, 'name': name, 'minutes': minutes, 'price': price};

  factory SalonService.fromJson(Map<String, dynamic> json) {
    final rawMin = json['minutes'] ?? json['durationMinutes'] ?? 30;
    final minutes = (rawMin is num)
        ? rawMin.toInt()
        : (int.tryParse(rawMin?.toString() ?? '') ?? 30);
    final rawPrice = json['price'] ?? json['pricePerHour'] ?? 0;
    final price = (rawPrice is num)
        ? rawPrice.toDouble()
        : (double.tryParse(rawPrice?.toString() ?? '') ?? 0.0);
    return SalonService(
      id: (json['id'] ?? generateId()).toString(),
      name: (json['name'] ?? 'Service').toString(),
      minutes: minutes,
      price: price,
    );
  }
}

class VenueReview {
  VenueReview({
    required this.id,
    required this.author,
    required this.rating,
    this.comment = '',
    DateTime? createdAt,
  }) : createdAt = createdAt ?? DateTime.now();

  final String id;
  final String author;
  final double rating;
  final String comment;
  final DateTime createdAt;

  Map<String, dynamic> toJson() => {
        'id': id,
        'author': author,
        'rating': rating,
        'comment': comment,
        'createdAt': createdAt.toIso8601String(),
      };

  factory VenueReview.fromJson(Map<String, dynamic> json) => VenueReview(
        id: (json['id'] ?? generateId()).toString(),
        author: (json['author'] ?? json['authorName'] ?? 'Guest').toString(),
        rating: (json['rating'] as num?)?.toDouble() ?? 5.0,
        comment: (json['comment'] ?? '').toString(),
        createdAt:
            DateTime.tryParse(json['createdAt']?.toString() ?? json['date']?.toString() ?? '') ?? DateTime.now(),
      );
}

class PromoOffer {
  const PromoOffer({
    required this.code,
    required this.englishDescription,
    required this.arabicDescription,
    required this.discountType,
    required this.value,
    this.minSpend = 0,
    this.maxDiscount = 9999,
    this.allowedCategory,
  });

  final String code;
  final String englishDescription;
  final String arabicDescription;
  final String discountType; // 'percent' or 'fixed'
  final double value;
  final double minSpend;
  final double maxDiscount;
  final VenueType? allowedCategory;

  double calculateDiscount(double subtotal, VenueType venueType) {
    if (allowedCategory != null && allowedCategory != venueType) return 0;
    if (subtotal < minSpend) return 0;
    double d = 0;
    if (discountType == 'percent') {
      d = subtotal * (value / 100);
    } else {
      d = value;
    }
    if (d > maxDiscount) d = maxDiscount;
    if (d > subtotal) d = subtotal;
    return d;
  }
}

const List<PromoOffer> kAvailablePromos = [
  PromoOffer(
    code: 'HAGZY50',
    englishDescription: '50 EGP off on bookings above 150 EGP',
    arabicDescription: 'خصم ٥٠ ج على الحجوزات أكثر من ١٥٠ ج',
    discountType: 'fixed',
    value: 50,
    minSpend: 150,
  ),
  PromoOffer(
    code: 'HAGZY20',
    englishDescription: '20% off up to 100 EGP',
    arabicDescription: 'خصم ٢٠٪ بحد أقصى ١٠٠ ج',
    discountType: 'percent',
    value: 20,
    maxDiscount: 100,
  ),
  PromoOffer(
    code: 'WELCOME',
    englishDescription: '25% off first booking (up to 120 EGP)',
    arabicDescription: 'خصم ٢٥٪ ترحيبي (حتى ١٢٠ ج)',
    discountType: 'percent',
    value: 25,
    maxDiscount: 120,
  ),
  PromoOffer(
    code: 'PADEL100',
    englishDescription: '100 EGP off sports & padel (min 350 EGP)',
    arabicDescription: 'خصم ١٠٠ ج لملاعب البادل والكرة (حجوزات ٣٥٠+ ج)',
    discountType: 'fixed',
    value: 100,
    minSpend: 350,
    allowedCategory: VenueType.sports,
  ),
];

class HagzyWallet {
  static const String keyWallet = 'hagzy_customer_wallet_balance';
  static const double defaultWelcomeBalance = 0.0;

  static Future<double> getBalance() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getDouble(keyWallet) ?? defaultWelcomeBalance;
  }

  static Future<double> addFunds(double amount) async {
    final prefs = await SharedPreferences.getInstance();
    final current = prefs.getDouble(keyWallet) ?? defaultWelcomeBalance;
    final updated = current + amount;
    await prefs.setDouble(keyWallet, updated);
    return updated;
  }

  static Future<double> deductFunds(double amount) async {
    final prefs = await SharedPreferences.getInstance();
    final current = prefs.getDouble(keyWallet) ?? defaultWelcomeBalance;
    final updated = (current - amount).clamp(0.0, double.infinity);
    await prefs.setDouble(keyWallet, updated);
    return updated;
  }
}

class SubCategoryDef {
  const SubCategoryDef({
    required this.id,
    required this.parentType,
    required this.englishTitle,
    required this.arabicTitle,
    required this.icon,
    required this.emoji,
  });

  final String id;
  final VenueType parentType;
  final String englishTitle;
  final String arabicTitle;
  final IconData icon;
  final String emoji;

  String title(bool arabic) => arabic ? arabicTitle : englishTitle;
}

const List<SubCategoryDef> kAllSubCategories = [
  // Grooming
  SubCategoryDef(
    id: 'barbers',
    parentType: VenueType.salon,
    englishTitle: 'Barbers',
    arabicTitle: 'صالونات حلاقة',
    icon: Icons.content_cut_rounded,
    emoji: 'barbers',
  ),
  SubCategoryDef(
    id: 'salons',
    parentType: VenueType.salon,
    englishTitle: 'Salons & Spa',
    arabicTitle: 'صالونات وبيوتي سنتر',
    icon: Icons.spa_rounded,
    emoji: 'salons',
  ),

  // Sports
  SubCategoryDef(
    id: 'padel',
    parentType: VenueType.sports,
    englishTitle: 'Padel Courts',
    arabicTitle: 'ملاعب بادل',
    icon: Icons.sports_tennis_rounded,
    emoji: 'padel',
  ),
  SubCategoryDef(
    id: 'soccer',
    parentType: VenueType.sports,
    englishTitle: 'Soccer & Football',
    arabicTitle: 'ملاعب كرة قدم',
    icon: Icons.sports_soccer_rounded,
    emoji: 'soccer',
  ),

  // Entertainment
  SubCategoryDef(
    id: 'playstation',
    parentType: VenueType.lounge,
    englishTitle: 'PlayStations',
    arabicTitle: 'بلايستيشن',
    icon: Icons.sports_esports_rounded,
    emoji: 'playstation',
  ),
  SubCategoryDef(
    id: 'billiards',
    parentType: VenueType.lounge,
    englishTitle: 'Billiards & Pool',
    arabicTitle: 'بلياردو',
    icon: Icons.sports_baseball_rounded,
    emoji: 'billiards',
  ),
  SubCategoryDef(
    id: 'table_tennis',
    parentType: VenueType.lounge,
    englishTitle: 'Table Tennis',
    arabicTitle: 'بينج بونج',
    icon: Icons.sports_cricket_rounded,
    emoji: 'table_tennis',
  ),
  SubCategoryDef(
    id: 'escape_rooms',
    parentType: VenueType.lounge,
    englishTitle: 'Escape Rooms',
    arabicTitle: 'غرف هروب',
    icon: Icons.vpn_key_rounded,
    emoji: 'escape_rooms',
  ),
  SubCategoryDef(
    id: 'workspace',
    parentType: VenueType.workspace,
    englishTitle: 'Workspaces',
    arabicTitle: 'مساحات عمل',
    icon: Icons.workspaces_rounded,
    emoji: 'workspace',
  ),

  // Gym & Personal Trainers
  SubCategoryDef(
    id: 'gym',
    parentType: VenueType.fitness,
    englishTitle: 'Gyms & Day Passes',
    arabicTitle: 'جيم وتدريب',
    icon: Icons.fitness_center_rounded,
    emoji: 'gym',
  ),
  SubCategoryDef(
    id: 'personal_trainer',
    parentType: VenueType.fitness,
    englishTitle: 'Personal Trainers',
    arabicTitle: 'مدربين شخصيين',
    icon: Icons.sports_gymnastics_rounded,
    emoji: 'personal_trainer',
  ),
];

SubCategoryDef? findSubCategoryDef(String id) {
  return kAllSubCategories.where((s) => s.id == id).firstOrNull;
}

List<SubCategoryDef> subCategoriesForParent(VenueType? parent) {
  if (parent == null) return kAllSubCategories;
  return kAllSubCategories.where((s) => s.parentType == parent).toList();
}

String normalizeEgyptPhone(String raw) {
  final digits = raw.replaceAll(RegExp(r'\D'), '');
  if (digits.isEmpty) return '';
  if (digits.startsWith('20') && digits.length >= 12) {
    return '0${digits.substring(2)}';
  }
  if (digits.length == 10 && digits.startsWith('1')) {
    return '0$digits';
  }
  return digits;
}

class Venue {
  Venue({
    required this.id,
    required this.name,
    required this.location,
    required this.type,
    this.ownerId = '',
    this.ownerEmail = '',
    this.ownerPhone = '',
    this.depositPercent = 25,
    this.imageUrl,
    this.description = '',
    this.googleMapsUrl = '',
    this.instaPayAddress = '',
    this.vodafoneCashNumber = '',
    this.openHour = 10,
    this.closeHour = 22,
    this.rating = 4.9,
    this.latitude,
    this.longitude,
    List<String>? subCategories,
    List<String>? staffMembers,
    List<String>? galleryUrls,
    List<String>? amenities,
    List<VenueReview>? reviews,
    List<VenueItem>? items,
    List<SalonService>? services,
  })  : subCategories = subCategories ?? const [],
        galleryUrls = galleryUrls ?? [],
        amenities = amenities ?? [],
        reviews = reviews ?? [],
        items = items ?? [],
        services = services ?? [],
        staffMembers = staffMembers ?? [];

  final String id;
  final String name;
  final String location;
  final VenueType type;
  final String ownerId;
  final String ownerEmail;
  final String ownerPhone;

  bool isOwnedBy({String? userId, String? email, String? phone}) {
    final cleanId = (userId ?? '').trim();
    if (cleanId.isNotEmpty && ownerId.trim() == cleanId) return true;
    final cleanEmail = (email ?? '').trim().toLowerCase();
    if (cleanEmail.isNotEmpty && ownerEmail.trim().toLowerCase() == cleanEmail) {
      return true;
    }
    final cleanPhone = normalizeEgyptPhone(phone ?? '');
    final venuePhone = normalizeEgyptPhone(ownerPhone);
    if (cleanPhone.isNotEmpty && venuePhone.isNotEmpty && cleanPhone == venuePhone) {
      return true;
    }
    return false;
  }
  final double depositPercent;
  final String? imageUrl;
  final String description;
  final String googleMapsUrl;
  final String instaPayAddress;
  final String vodafoneCashNumber;
  final int openHour;
  final int closeHour;
  final double rating;
  final double? latitude;
  final double? longitude;
  final List<String> subCategories;
  final List<String> staffMembers;
  final List<String> galleryUrls;
  final List<String> amenities;
  final List<VenueReview> reviews;
  final List<VenueItem> items;
  final List<SalonService> services;

  List<String> get effectiveSubCategories {
    if (subCategories.isNotEmpty) return subCategories;
    final detected = <String>{};
    final text =
        '${name.toLowerCase()} ${description.toLowerCase()} ${items.map((i) => i.kind.toLowerCase()).join(' ')} ${items.map((i) => i.name.toLowerCase()).join(' ')} ${services.map((s) => s.name.toLowerCase()).join(' ')}';

    if (type == VenueType.salon) {
      if (text.contains('barber') ||
          text.contains('حلاق') ||
          text.contains('حلاقة') ||
          text.contains('لحية') ||
          text.contains('haircut') ||
          text.contains('fade')) {
        detected.add('barbers');
      }
      if (text.contains('salon') ||
          text.contains('spa') ||
          text.contains('beauty') ||
          text.contains('بيوتي') ||
          text.contains('سبا') ||
          text.contains('مكياج') ||
          text.contains('عناية')) {
        detected.add('salons');
      }
      if (detected.isEmpty) detected.add('barbers');
    } else if (type == VenueType.sports) {
      if (text.contains('padel') ||
          text.contains('بادل') ||
          text.contains('tennis') ||
          text.contains('مضرب')) {
        detected.add('padel');
      }
      if (text.contains('soccer') ||
          text.contains('football') ||
          text.contains('كورة') ||
          text.contains('كرة قدم') ||
          text.contains('ملعب') ||
          text.contains('turf') ||
          text.contains('نجيل')) {
        detected.add('soccer');
      }
      if (detected.isEmpty) detected.add('padel');
    } else if (type == VenueType.lounge) {
      if (text.contains('ps5') ||
          text.contains('ps4') ||
          text.contains('playstation') ||
          text.contains('بلايستيشن') ||
          text.contains('gaming')) {
        detected.add('playstation');
      }
      if (text.contains('billiard') ||
          text.contains('pool') ||
          text.contains('بلياردو')) {
        detected.add('billiards');
      }
      if (text.contains('ping') ||
          text.contains('pong') ||
          text.contains('table tennis') ||
          text.contains('بينج') ||
          text.contains('طاولة')) {
        detected.add('table_tennis');
      }
      if (text.contains('escape') ||
          text.contains('room') ||
          text.contains('puzzle') ||
          text.contains('هروب') ||
          text.contains('إسكيب')) {
        detected.add('escape_rooms');
      }
      if (detected.isEmpty) detected.add('playstation');
    } else if (type == VenueType.workspace) {
      detected.add('workspace');
    } else if (type == VenueType.fitness) {
      if (text.contains('trainer') ||
          text.contains('personal') ||
          text.contains('coach') ||
          text.contains('pt ') ||
          text.contains(' pt') ||
          text.contains('مدرب') ||
          text.contains('كوتش') ||
          text.contains('شخصي')) {
        detected.add('personal_trainer');
      }
      if (text.contains('gym') ||
          text.contains('fitness') ||
          text.contains('crossfit') ||
          text.contains('workout') ||
          text.contains('جيم') ||
          text.contains('لياقة') ||
          text.contains('فيتنس') ||
          text.contains('حديد') ||
          detected.isEmpty) {
        detected.add('gym');
      }
    }
    return detected.toList();
  }

  double get effectiveLatitude =>
      latitude ?? kEgyptGovernorateCoordinates[location]?.$1 ?? 30.0444;

  double get effectiveLongitude =>
      longitude ?? kEgyptGovernorateCoordinates[location]?.$2 ?? 31.2357;

  Venue copyWith({
    String? id,
    String? name,
    String? location,
    VenueType? type,
    String? ownerPhone,
    double? depositPercent,
    String? imageUrl,
    String? description,
    String? googleMapsUrl,
    String? instaPayAddress,
    String? vodafoneCashNumber,
    int? openHour,
    int? closeHour,
    double? rating,
    double? latitude,
    double? longitude,
    List<String>? subCategories,
    List<String>? staffMembers,
    List<String>? galleryUrls,
    List<String>? amenities,
    List<VenueReview>? reviews,
    List<VenueItem>? items,
    List<SalonService>? services,
    String? ownerId,
    String? ownerEmail,
  }) =>
      Venue(
        id: id ?? this.id,
        name: name ?? this.name,
        location: location ?? this.location,
        type: type ?? this.type,
        ownerId: ownerId ?? this.ownerId,
        ownerEmail: ownerEmail ?? this.ownerEmail,
        ownerPhone: ownerPhone ?? this.ownerPhone,
        depositPercent: depositPercent ?? this.depositPercent,
        imageUrl: imageUrl ?? this.imageUrl,
        description: description ?? this.description,
        googleMapsUrl: googleMapsUrl ?? this.googleMapsUrl,
        instaPayAddress: instaPayAddress ?? this.instaPayAddress,
        vodafoneCashNumber: vodafoneCashNumber ?? this.vodafoneCashNumber,
        openHour: openHour ?? this.openHour,
        closeHour: closeHour ?? this.closeHour,
        rating: rating ?? this.rating,
        latitude: latitude ?? this.latitude,
        longitude: longitude ?? this.longitude,
        subCategories: subCategories ?? this.subCategories,
        staffMembers: staffMembers ?? this.staffMembers,
        galleryUrls: galleryUrls ?? this.galleryUrls,
        amenities: amenities ?? this.amenities,
        reviews: reviews ?? this.reviews,
        items: items ?? this.items,
        services: services ?? this.services,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'location': location,
        'type': type.name,
        if (ownerId.isNotEmpty) 'ownerId': ownerId,
        if (ownerEmail.isNotEmpty) 'ownerEmail': ownerEmail,
        'ownerPhone': ownerPhone,
        'depositPercent': depositPercent,
        if (imageUrl != null && imageUrl!.isNotEmpty) 'imageUrl': imageUrl,
        'images': galleryUrls.isNotEmpty
            ? galleryUrls
            : (imageUrl != null && imageUrl!.isNotEmpty ? [imageUrl] : const []),
        if (description.isNotEmpty) 'description': description,
        if (googleMapsUrl.isNotEmpty) 'googleMapsUrl': googleMapsUrl,
        if (instaPayAddress.isNotEmpty) 'instaPayAddress': instaPayAddress,
        if (vodafoneCashNumber.isNotEmpty)
          'vodafoneCashNumber': vodafoneCashNumber,
        'openHour': openHour,
        'closeHour': closeHour,
        'rating': rating,
        if (latitude != null) 'latitude': latitude,
        if (longitude != null) 'longitude': longitude,
        if (subCategories.isNotEmpty) 'subCategories': subCategories,
        if (staffMembers.isNotEmpty) 'staffMembers': staffMembers,
        if (galleryUrls.isNotEmpty) 'galleryUrls': galleryUrls,
        if (amenities.isNotEmpty) 'amenities': amenities,
        if (reviews.isNotEmpty)
          'reviews': reviews.map((r) => r.toJson()).toList(),
        'items': items.map((item) => item.toJson()).toList(),
        'services': services.map((service) => service.toJson()).toList(),
      };

  static bool _isInlineDataImage(String? value) =>
      value != null && value.trimLeft().startsWith('data:image');

  /// Lightweight JSON for local device/browser cache storage.
  /// Strips inline `data:image/...` base64 blobs and avoids duplicating
  /// gallery URLs so mobile web `localStorage` stays within its ~5 MB quota.
  Map<String, dynamic> toCacheJson() {
    final safeImageUrl = (imageUrl != null &&
            imageUrl!.isNotEmpty &&
            !_isInlineDataImage(imageUrl))
        ? imageUrl
        : null;
    final safeGallery = galleryUrls
        .where((url) => url.isNotEmpty && !_isInlineDataImage(url))
        .toList();
    return {
      'id': id,
      'name': name,
      'location': location,
      'type': type.name,
      if (ownerId.isNotEmpty) 'ownerId': ownerId,
      if (ownerEmail.isNotEmpty) 'ownerEmail': ownerEmail,
      'ownerPhone': ownerPhone,
      'depositPercent': depositPercent,
      if (safeImageUrl != null) 'imageUrl': safeImageUrl,
      if (safeGallery.isNotEmpty) 'galleryUrls': safeGallery,
      if (description.isNotEmpty) 'description': description,
      if (googleMapsUrl.isNotEmpty) 'googleMapsUrl': googleMapsUrl,
      if (instaPayAddress.isNotEmpty) 'instaPayAddress': instaPayAddress,
      if (vodafoneCashNumber.isNotEmpty)
        'vodafoneCashNumber': vodafoneCashNumber,
      'openHour': openHour,
      'closeHour': closeHour,
      'rating': rating,
      if (latitude != null) 'latitude': latitude,
      if (longitude != null) 'longitude': longitude,
      if (subCategories.isNotEmpty) 'subCategories': subCategories,
      if (staffMembers.isNotEmpty) 'staffMembers': staffMembers,
      if (amenities.isNotEmpty) 'amenities': amenities,
      if (reviews.isNotEmpty)
        'reviews': reviews.map((r) => r.toJson()).toList(),
      'items': items.map((item) => item.toCacheJson()).toList(),
      'services': services.map((service) => service.toJson()).toList(),
    };
  }

  factory Venue.fromJson(Map<String, dynamic> json) {
    VenueType resolveType(dynamic raw) {
      if (raw == null) return VenueType.sports;
      final str = raw.toString().toLowerCase().trim();
      if (str == 'salon' || str == 'barber' || str == 'grooming') return VenueType.salon;
      if (str == 'lounge' || str == 'playstation' || str == 'entertainment' || str == 'gaming' || str == 'billiards') return VenueType.lounge;
      if (str == 'workspace' || str == 'coworking' || str == 'study' || str == 'office') return VenueType.workspace;
      if (str == 'fitness' ||
          str == 'gym' ||
          str == 'personal_trainer' ||
          str == 'personal-trainer' ||
          str == 'pt' ||
          str == 'trainer' ||
          str == 'coach' ||
          str == 'crossfit' ||
          str == 'training') {
        return VenueType.fitness;
      }
      for (final t in VenueType.values) {
        if (t.name.toLowerCase() == str) return t;
      }
      return VenueType.sports;
    }

    return Venue(
      id: (json['id'] ?? generateId()).toString(),
      name: (json['name'] ?? 'Venue').toString(),
      location: (json['location'] ?? json['address'] ?? json['city'] ?? '').toString(),
      type: resolveType(json['type'] ?? json['category']),
      ownerId: (json['ownerId'] ?? json['owner_id'] ?? '').toString(),
      ownerEmail: (json['ownerEmail'] ?? json['owner_email'] ?? '').toString(),
      ownerPhone: (json['ownerPhone'] ?? json['owner_phone'] ?? '').toString(),
      depositPercent: (json['depositPercent'] as num?)?.toDouble() ??
          (json['deposit_percent'] as num?)?.toDouble() ?? 25.0,
      imageUrl: (json['imageUrl'] ??
              json['image_url'] ??
              json['image'] ??
              ((json['images'] is List && (json['images'] as List).isNotEmpty)
                  ? (json['images'] as List).first
                  : null))
          ?.toString(),
      description: (json['description'] ?? '').toString(),
      googleMapsUrl: (json['googleMapsUrl'] ?? '').toString(),
      instaPayAddress: (json['instaPayAddress'] ?? json['instapayAddress'] ?? '').toString(),
      vodafoneCashNumber: (json['vodafoneCashNumber'] ?? json['walletNumber'] ?? '').toString(),
      openHour: (json['openHour'] as num?)?.toInt() ?? 10,
      closeHour: (json['closeHour'] as num?)?.toInt() ?? 22,
      rating: (json['rating'] as num?)?.toDouble() ?? 4.9,
      latitude: (json['latitude'] as num?)?.toDouble(),
      longitude: (json['longitude'] as num?)?.toDouble(),
      subCategories: (json['subCategories'] is List)
          ? (json['subCategories'] as List)
              .map((e) => e.toString())
              .toList()
          : const <String>[],
      staffMembers: (json['staffMembers'] is List)
          ? (json['staffMembers'] as List)
              .map((e) => e.toString())
              .toList()
          : const <String>[],
      galleryUrls: (json['galleryUrls'] is List && (json['galleryUrls'] as List).isNotEmpty)
          ? (json['galleryUrls'] as List).map((e) => e.toString()).toList()
          : ((json['images'] is List)
              ? (json['images'] as List).map((e) => e.toString()).toList()
              : const <String>[]),
      amenities: (json['amenities'] is List)
          ? (json['amenities'] as List).map((e) => e.toString()).toList()
          : const <String>[],
      reviews: (json['reviews'] is List
              ? (json['reviews'] as List)
              : (json['reviewsList'] is List
                  ? (json['reviewsList'] as List)
                  : const []))
          .whereType<Map>()
          .map((r) => VenueReview.fromJson(Map<String, dynamic>.from(r)))
          .toList(),
      items: (json['items'] is List
              ? (json['items'] as List)
              : (json['units'] is List
                  ? (json['units'] as List)
                  : const []))
          .whereType<Map>()
          .map((item) => VenueItem.fromJson(Map<String, dynamic>.from(item)))
          .toList(),
      services: (json['services'] is List
              ? (json['services'] as List)
              : const [])
          .whereType<Map>()
          .map((item) => SalonService.fromJson(Map<String, dynamic>.from(item)))
          .toList(),
    );
  }
}

class Booking {
  Booking({
    required this.id,
    required this.venueId,
    required this.itemId,
    required this.customer,
    required this.startsAt,
    required this.durationMinutes,
    required this.price,
    this.serviceNames = const [],
    this.splitCount = 1,
    this.multiController = false,
    this.cancelled = false,
    this.phone = '',
    this.email = '',
    this.dueNow,
    this.status = 'pending_payment',
    this.paymentStatus = 'unpaid',
    this.holdExpiresAt,
    this.paymentMethod = '',
    this.paymentReference = '',
    this.promoCode = '',
    this.discountAmount = 0,
    this.staffMember = '',
    this.blockReason = '',
    this.checkedIn = false,
    this.checkedInAt,
    this.qrSignature = '',
    this.qrCheckInUrl = '',
    this.actualPaidAmount,
    this.reminderOffsetMinutes = 120,
    this.reminderSentAt,
    this.createdAt,
    this.confirmedAt,
  });

  final String id;
  final String venueId;
  final String itemId;
  final String customer;
  final DateTime startsAt;
  final int durationMinutes;
  final double price;
  final List<String> serviceNames;
  final int splitCount;
  final bool multiController;
  final bool cancelled;
  final String phone;
  final String email;
  final double? dueNow;
  final String status;
  final String paymentStatus;
  final DateTime? holdExpiresAt;
  final String paymentMethod;
  final String paymentReference;
  final String promoCode;
  final double discountAmount;
  final String staffMember;
  final String blockReason;
  final bool checkedIn;
  final DateTime? checkedInAt;
  final String qrSignature;
  final String qrCheckInUrl;
  final double? actualPaidAmount;
  final int reminderOffsetMinutes;
  final DateTime? reminderSentAt;
  final DateTime? createdAt;
  final DateTime? confirmedAt;

  DateTime get endsAt => startsAt.add(Duration(minutes: durationMinutes));

  bool get isBlocked =>
      blockReason.isNotEmpty || customer.startsWith('[BLOCKED]');

  bool get isConfirmed =>
      !cancelled &&
      (status == 'confirmed' ||
          status == 'checked_in' ||
          checkedIn ||
          paymentStatus == 'paid');

  bool get isPendingPayment =>
      !isConfirmed &&
      !cancelled &&
      status == 'pending_payment' &&
      paymentStatus != 'paid' &&
      (holdExpiresAt == null || holdExpiresAt!.isAfter(DateTime.now()));

  bool get isPendingVerification =>
      !isConfirmed &&
      isPendingPayment &&
      (paymentStatus == 'pending' || paymentReference.trim().isNotEmpty);

  bool get isHoldExpired =>
      !isConfirmed &&
      !cancelled &&
      (status == 'expired' ||
          (status == 'pending_payment' &&
              holdExpiresAt != null &&
              holdExpiresAt!.isBefore(DateTime.now())));

  bool get blocksAvailability =>
      !cancelled &&
      (isBlocked ||
          isConfirmed ||
          (status == 'pending_payment' &&
              (holdExpiresAt == null ||
                  holdExpiresAt!.isAfter(DateTime.now()))));

  Booking copyWith({
    String? id,
    String? venueId,
    String? itemId,
    String? customer,
    DateTime? startsAt,
    int? durationMinutes,
    double? price,
    List<String>? serviceNames,
    int? splitCount,
    bool? multiController,
    bool? cancelled,
    String? phone,
    String? email,
    double? dueNow,
    String? status,
    String? paymentStatus,
    DateTime? holdExpiresAt,
    bool clearHoldExpiresAt = false,
    String? paymentMethod,
    String? paymentReference,
    String? promoCode,
    double? discountAmount,
    String? staffMember,
    String? blockReason,
    bool? checkedIn,
    DateTime? checkedInAt,
    String? qrSignature,
    String? qrCheckInUrl,
    double? actualPaidAmount,
    int? reminderOffsetMinutes,
    DateTime? reminderSentAt,
    DateTime? createdAt,
    DateTime? confirmedAt,
  }) =>
      Booking(
        id: id ?? this.id,
        venueId: venueId ?? this.venueId,
        itemId: itemId ?? this.itemId,
        customer: customer ?? this.customer,
        startsAt: startsAt ?? this.startsAt,
        durationMinutes: durationMinutes ?? this.durationMinutes,
        price: price ?? this.price,
        serviceNames: serviceNames ?? this.serviceNames,
        splitCount: splitCount ?? this.splitCount,
        multiController: multiController ?? this.multiController,
        cancelled: cancelled ?? this.cancelled,
        phone: phone ?? this.phone,
        email: email ?? this.email,
        dueNow: dueNow ?? this.dueNow,
        status: status ?? this.status,
        paymentStatus: paymentStatus ?? this.paymentStatus,
        holdExpiresAt:
            clearHoldExpiresAt ? null : (holdExpiresAt ?? this.holdExpiresAt),
        paymentMethod: paymentMethod ?? this.paymentMethod,
        paymentReference: paymentReference ?? this.paymentReference,
        promoCode: promoCode ?? this.promoCode,
        discountAmount: discountAmount ?? this.discountAmount,
        staffMember: staffMember ?? this.staffMember,
        blockReason: blockReason ?? this.blockReason,
        checkedIn: checkedIn ?? this.checkedIn,
        checkedInAt: checkedInAt ?? this.checkedInAt,
        qrSignature: qrSignature ?? this.qrSignature,
        qrCheckInUrl: qrCheckInUrl ?? this.qrCheckInUrl,
        actualPaidAmount: actualPaidAmount ?? this.actualPaidAmount,
        reminderOffsetMinutes:
            reminderOffsetMinutes ?? this.reminderOffsetMinutes,
        reminderSentAt: reminderSentAt ?? this.reminderSentAt,
        createdAt: createdAt ?? this.createdAt,
        confirmedAt: confirmedAt ?? this.confirmedAt,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'venueId': venueId,
        'itemId': itemId,
        'customer': customer,
        'startsAt': iso8601WithOffset(startsAt),
        'durationMinutes': durationMinutes,
        'price': price,
        'serviceNames': serviceNames,
        'splitCount': splitCount,
        'multiController': multiController,
        'cancelled': cancelled,
        'phone': phone,
        'email': email,
        'dueNow': dueNow,
        'status': status,
        'confirmed': isConfirmed,
        'paymentStatus': paymentStatus,
        'holdExpiresAt': holdExpiresAt != null ? iso8601WithOffset(holdExpiresAt!) : null,
        if (paymentMethod.isNotEmpty) 'paymentMethod': paymentMethod,
        if (paymentReference.isNotEmpty) 'paymentReference': paymentReference,
        if (promoCode.isNotEmpty) 'promoCode': promoCode,
        if (discountAmount > 0) 'discountAmount': discountAmount,
        if (staffMember.isNotEmpty) 'staffMember': staffMember,
        if (blockReason.isNotEmpty) 'blockReason': blockReason,
        if (checkedIn) 'checkedIn': true,
        if (checkedInAt != null) 'checkedInAt': checkedInAt!.toIso8601String(),
        if (qrSignature.isNotEmpty) 'qrSignature': qrSignature,
        if (qrCheckInUrl.isNotEmpty) 'qrCheckInUrl': qrCheckInUrl,
        if (actualPaidAmount != null) 'actualPaidAmount': actualPaidAmount,
        'reminderOffsetMinutes': reminderOffsetMinutes,
        if (reminderSentAt != null)
          'reminderSentAt': reminderSentAt!.toIso8601String(),
        if (createdAt != null) 'createdAt': iso8601WithOffset(createdAt!),
        if (confirmedAt != null) 'confirmedAt': iso8601WithOffset(confirmedAt!),
      };

  factory Booking.fromJson(Map<String, dynamic> json) {
    final rawStatus = (json['status']?.toString() ?? '').toLowerCase();
    final isCheckedIn =
        (json['checkedIn'] as bool? ?? false) || rawStatus == 'checked_in';
    final isExplicitlyConfirmed = isCheckedIn ||
        (json['confirmed'] as bool? ?? false) ||
        rawStatus == 'confirmed' ||
        (json['paymentStatus']?.toString() ?? '').toLowerCase() == 'paid';

    DateTime parseDate(dynamic raw) {
      if (raw == null) return DateTime.now();
      if (raw is DateTime) return raw;
      final parsed = DateTime.tryParse(raw.toString());
      if (parsed == null) return DateTime.now();
      // Server timestamps are UTC ("...Z"); show them in device-local time.
      return parsed.isUtc ? parsed.toLocal() : parsed;
    }

    final rawDur = json['durationMinutes'] ?? json['duration_minutes'] ?? 60;
    final dur = (rawDur is num)
        ? rawDur.toInt()
        : (int.tryParse(rawDur.toString()) ?? 60);

    final rawPrice = json['price'] ?? json['totalPrice'] ?? json['total_price'] ?? 0;
    final price = (rawPrice is num)
        ? rawPrice.toDouble()
        : (double.tryParse(rawPrice.toString()) ?? 0.0);

    return Booking(
      id: (json['id'] ?? generateId()).toString(),
      venueId: (json['venueId'] ?? json['venue_id'] ?? '').toString(),
      itemId: (json['itemId'] ?? json['unitId'] ?? json['unit_id'] ?? '').toString(),
      customer: (json['customer'] ?? json['customerName'] ?? json['customer_name'] ?? 'Customer').toString(),
      startsAt: parseDate(json['startsAt'] ?? json['booking_date']),
      durationMinutes: dur,
      price: price,
      serviceNames: (json['serviceNames'] is List)
          ? (json['serviceNames'] as List)
              .map((e) => e.toString())
              .toList()
          : const <String>[],
      splitCount: (json['splitCount'] as num?)?.toInt() ?? 1,
      multiController: json['multiController'] == true ||
          json['multiController'] == 1 ||
          json['multiController']?.toString() == 'true',
      cancelled: json['cancelled'] == true ||
          json['cancelled'] == 1 ||
          json['cancelled']?.toString() == 'true' ||
          rawStatus == 'cancelled',
      phone: (json['phone'] ?? json['customerPhone'] ?? json['customer_phone'] ?? '').toString(),
      email: (json['email'] ?? json['customerEmail'] ?? json['customer_email'] ?? '').toString(),
      dueNow: isExplicitlyConfirmed ? 0.0 : ((json['dueNow'] ?? json['due_now']) as num?)?.toDouble(),
      status: isCheckedIn
          ? 'checked_in'
          : (isExplicitlyConfirmed
              ? 'confirmed'
              : (rawStatus.isNotEmpty ? rawStatus : 'pending_payment')),
      paymentStatus: isExplicitlyConfirmed
          ? 'paid'
          : (json['paymentStatus']?.toString() ?? (isExplicitlyConfirmed ? 'paid' : 'unpaid')),
      holdExpiresAt: isExplicitlyConfirmed
          ? null
          : (json['holdExpiresAt'] != null || json['expires_at'] != null
              ? parseDate(json['holdExpiresAt'] ?? json['expires_at'])
              : (rawStatus == 'pending_payment' ? DateTime.now() : null)),
      paymentMethod: (json['paymentMethod'] ?? json['payment_method'] ?? '').toString(),
      paymentReference: (json['paymentReference'] ?? json['payment_reference'] ?? '').toString(),
      promoCode: (json['promoCode'] ?? json['promo_code'] ?? '').toString(),
      discountAmount: ((json['discountAmount'] ?? json['discount_amount']) as num?)?.toDouble() ?? 0.0,
      staffMember: (json['staffMember'] ?? json['staff_member'] ?? '').toString(),
      blockReason: (json['blockReason'] ?? json['block_reason'] ?? '').toString(),
      checkedIn: isCheckedIn,
      checkedInAt: json['checkedInAt'] != null || json['checked_in_at'] != null
          ? parseDate(json['checkedInAt'] ?? json['checked_in_at'])
          : null,
      qrSignature: (json['qrSignature'] ?? json['qr_signature'] ?? '').toString(),
      qrCheckInUrl: (json['qrCheckInUrl'] ?? json['qr_check_in_url'] ?? '').toString(),
      actualPaidAmount: ((json['actualPaidAmount'] ?? json['actual_paid_amount']) as num?)?.toDouble(),
      reminderOffsetMinutes:
          ((json['reminderOffsetMinutes'] ?? json['reminder_offset_minutes']) as num?)?.toInt() ?? 120,
      reminderSentAt: json['reminderSentAt'] != null || json['reminder_sent_at'] != null
          ? parseDate(json['reminderSentAt'] ?? json['reminder_sent_at'])
          : null,
      createdAt: json['createdAt'] != null || json['created_at'] != null
          ? parseDate(json['createdAt'] ?? json['created_at'])
          : null,
      confirmedAt: json['confirmedAt'] != null || json['confirmed_at'] != null
          ? parseDate(json['confirmedAt'] ?? json['confirmed_at'])
          : null,
    );
  }
}

Venue demo5EgpVenueSample() => Venue(
      id: 'hagzy-demo-5egp',
      name: 'Hagzy 5 EGP Test Lab (تجربة ٥ جنيه)',
      location: 'Kafr El Sheikh & Cairo',
      type: VenueType.lounge,
      subCategories: const ['playstation'],
      ownerPhone: '01015325250',
      depositPercent: 100,
      latitude: 30.0444,
      longitude: 31.2357,
      staffMembers: const ['Demo Host / كابتن التجربة'],
      imageUrl:
          'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=1000&q=80',
      galleryUrls: const [
        'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=800&q=80',
      ],
      googleMapsUrl: 'https://maps.google.com/?q=Cairo+Egypt',
      description:
          'مختبر حجزي التجريبي لاختبار دفع ٥ جنيه عبر إنستاباي وفودافون كاش والتأكيد الفوري.',
      instaPayAddress: '01015325250',
      vodafoneCashNumber: '01041570557',
      openHour: 0,
      closeHour: 24,
      rating: 5.0,
      amenities: const ['Instant Verification', '5 EGP Demo', 'AC', 'Wi-Fi'],
      items: [
        VenueItem(
          id: 'demo-slot-5egp',
          name: '5 EGP Test Slot (حجز تجريبي ٥ جنيه)',
          kind: 'PlayStation / PS5',
          hourlyRate: 5.0,
          multiRate: 0.0,
        ),
      ],
      services: [
        SalonService(
          id: 'demo-svc-5egp',
          name: '5 EGP Test Booking',
          minutes: 60,
          price: 5.0,
        ),
      ],
    );

Venue naderSalonSample() => Venue(
      id: 'nader-el-khawaga-kafr-el-sheikh',
      name: 'Nader El Khawaga',
      location: 'Kafr El Sheikh',
      type: VenueType.salon,
      subCategories: const ['barbers'],
      depositPercent: 30,
      latitude: 31.1107,
      longitude: 30.9388,
      staffMembers: const [
        'كابتن نادر (Master Barber)',
        'أحمد عصام (Senior Stylist)',
        'مينا فوزي (Beard Specialist)',
        'Any Specialist / أي مصفف متاح',
      ],
      imageUrl:
          'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=1000&q=80',
      galleryUrls: const [
        'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=800&q=80',
      ],
      googleMapsUrl:
          'https://www.google.com/maps/search/?api=1&query=Nader+El+Khawaga+Kafr+El+Sheikh',
      description:
          'Premier men’s grooming & barbershop in Kafr El Sheikh offering precision haircuts, beard styling, and VIP chair service.',
      instaPayAddress: 'nader.salon@instapay',
      vodafoneCashNumber: '01024129393',
      amenities: const ['AC', 'Wi-Fi', 'VIP Chair', 'Kids Friendly'],
      items: [
        VenueItem(
          id: 'nader-el-khawaga-chair-1',
          name: 'Barber Chair 1',
          kind: 'Barber / chair',
          hourlyRate: 150,
        ),
      ],
      services: [
        SalonService(
          id: 'nader-haircut',
          name: 'Haircut (قص شعر كلاسيك)',
          minutes: 30,
          price: 150,
        ),
        SalonService(
          id: 'nader-beard-trim',
          name: 'Beard trim & shaping (تحديد لحية بالموس)',
          minutes: 20,
          price: 100,
        ),
        SalonService(
          id: 'nader-vip-grooming',
          name: 'VIP Grooming Package (باقة العريس VIP)',
          minutes: 60,
          price: 350,
        ),
        SalonService(
          id: 'nader-haircut-beard',
          name: 'Haircut + beard (شعر ولحية)',
          minutes: 45,
          price: 220,
        ),
        SalonService(
          id: 'nader-kids-haircut',
          name: 'Kids haircut (قص أطفال)',
          minutes: 25,
          price: 100,
        ),
        SalonService(
          id: 'nader-facial-scrub',
          name: 'Facial Steam & Scrub (حمام بخار وسكراب)',
          minutes: 25,
          price: 120,
        ),
      ],
    );

Venue adrenalineEscapeRoomSample() => Venue(
      id: 'adrenaline-escape-room-kafr-el-sheikh',
      name: 'Adrenaline Escape Room (أدرينالين إسكيب روم)',
      location: 'بجوار الباب الخلفي لكافيه بليسمو، فرع الـ 47، شارع مستشفى تداوي، كفر الشيخ',
      type: VenueType.lounge,
      subCategories: const ['escape_rooms', 'entertainment'],
      ownerPhone: '01015325250',
      depositPercent: 25,
      latitude: 31.1107,
      longitude: 30.9388,
      openHour: 14,
      closeHour: 2,
      imageUrl: 'assets/adrenaline_escape_room.jpg',
      galleryUrls: const ['assets/adrenaline_escape_room.jpg'],
      googleMapsUrl:
          'https://maps.google.com/?q=Adrenaline+Escape+Room+Kafr+El+Sheikh',
      description:
          'أقوى تجربة إسكيب روم ورعب وإثارة في كفر الشيخ 👻🗝️ غرف هروب تفاعلية وقصص غامضة ومثيرة تعيشك جو الأدرينالين الحقيقي مع أصحابك! قدامكم 60 دقيقة لحل الألغاز والهروب قبل فوات الأوان.',
      instaPayAddress: 'adrenaline.escape@instapay',
      vodafoneCashNumber: '01015325250',
      amenities: const [
        'تكييف مركزي بالكامل',
        'مؤثرات رعب وإضاءة سينمائية',
        'مؤثرات صوتية حية وحبكة تفاعلية',
        'مناسب للمجموعات من 2 إلى 20 فرد',
        'خزائن أمانات للأجهزة والمتعلقات',
        'استراحة انتظار ومشروبات',
      ],
      items: [
        VenueItem(
          id: 'adrenaline-orphans',
          name: '👻 Orphans – دار الأيتام 🏚️🧸',
          kind: 'Escape Room (2 - 15 أفراد)',
          hourlyRate: 150,
          multiRate: 0,
          pricingMode: 'per_person_tiered',
          pricingTiers: const {'3': 150, '5': 120, '15': 100},
          minCapacity: 2,
          maxCapacity: 15,
          imageUrl: 'assets/adrenaline_escape_room.jpg',
          description:
              '📖 القصة:\nدار أيتام مهجور من سنة 1920، اتجهرت بسبب لعنة حصلت جواه، وكل أطفال الدار اختفوا ومحدش عارف إيه اللي حصلهم… 👀\nبس لما كانوا بيعدّوا جنب الدار، كانوا بيسمعوا صوتين.. صوت ضحك الأطفال 😂 وأحيانًا صريخهم 😱\n\n⏳ قدامكم 60 دقيقة!\nالمطلوب إنكم تدخلوا تعرفوا إيه اللي حصل، وتهربوا قبل ما يحصل لكم زي ما حصل لهم! 🏃‍♂️💀',
        ),
        VenueItem(
          id: 'adrenaline-cannibal',
          name: '🔪 Cannibal – آكلي لحوم البشر 🩸☠️',
          kind: 'Escape Room (4 - 15 أفراد)',
          hourlyRate: 120,
          multiRate: 0,
          pricingMode: 'per_person_tiered',
          pricingTiers: const {'5': 120, '15': 100},
          minCapacity: 4,
          maxCapacity: 15,
          imageUrl: 'assets/adrenaline_escape_room.jpg',
          description:
              '📖 القصة:\nمخطوفين ف بيت راجل مجنون مش بيعمل حاجة فحياته غير انو يخطف الناس علشان يدبحهم وياكلهم قدامكو 60 دقيقة هتلحق تفك نفسك وتهرب ولا هتكون الوجبة الجاية بتاعته ☠️🔪',
        ),
        VenueItem(
          id: 'adrenaline-the-curse',
          name: '👑 The Curse – اللعنة 🔑💀',
          kind: 'Escape Room (3 - 20 فرداً)',
          hourlyRate: 200,
          multiRate: 0,
          pricingMode: 'per_person_tiered',
          pricingTiers: const {'4': 200, '20': 150},
          minCapacity: 3,
          maxCapacity: 20,
          imageUrl: 'assets/adrenaline_escape_room.jpg',
          description:
              '📖 القصة:\nلعنة المكان هنا كانت مختلفة 😈 اللعنة حصلت عن طريق كاهن الملك اللي طمع ف الملك استخدم صولجان الملك ف انو يلعن جسمه ويجمده ويستولي علي المكان 🪄 عيلة الكاهن ده حفظت اللعنة طول الفتره دي 🕯️ انتو دخلتو المكان لكن للاسف الكاهن قبض عليكو واتربطو ⛓️ واحد صاحبكو بس هو اللي جه متاخر وهو اللي فايده انو يفككو وتفكو اللعنة وتهربو قبل رجوع الكاهن 🏃‍♂️👑',
        ),
      ],
    );

List<Venue> defaultPrototypeVenues() => [
      demo5EgpVenueSample(),
      adrenalineEscapeRoomSample(),
      Venue(
        id: 'kafr-sports-arena',
        name: 'Kafr El Sheikh Sports & Padel Arena',
        location: 'Kafr El Sheikh',
        type: VenueType.sports,
        subCategories: const ['padel', 'soccer'],
        ownerPhone: '01023456789',
        depositPercent: 25,
        latitude: 31.1150,
        longitude: 30.9410,
        staffMembers: const [
          'Court Marshal / كابتن الملعب',
        ],
        imageUrl:
            'https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=1000&q=80',
        galleryUrls: const [
          'https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=800&q=80',
        ],
        googleMapsUrl:
            'https://www.google.com/maps/search/?api=1&query=Kafr+El+Sheikh+Sports+Club',
        description:
            'Premier sports club in Kafr El Sheikh featuring panoramic padel courts and floodlit 5-a-side AstroTurf football turf.',
        instaPayAddress: 'kafr.padel@instapay',
        vodafoneCashNumber: '01023456789',
        amenities: const ['Floodlights', 'Racket Rental', 'Café', 'Parking'],
        items: [
          VenueItem(
            id: 'kafr-padel-1',
            name: 'Panoramic Padel Court 1 (ملعب بادل)',
            kind: 'Padel court',
            hourlyRate: 350,
          ),
          VenueItem(
            id: 'kafr-soccer-1',
            name: '5-a-Side AstroTurf Pitch (ملعب كرة قدم خماسي)',
            kind: 'Soccer pitch',
            hourlyRate: 260,
          ),
        ],
      ),
      Venue(
        id: 'kafr-bunker-lounge',
        name: 'The Bunker Gaming & Escape Arena',
        location: 'Kafr El Sheikh',
        type: VenueType.lounge,
        subCategories: const ['playstation', 'billiards', 'table_tennis', 'escape_rooms'],
        ownerPhone: '01034567890',
        depositPercent: 20,
        latitude: 31.1090,
        longitude: 30.9360,
        staffMembers: const [
          'Lounge Host / مشرف الصالة',
        ],
        imageUrl:
            'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?auto=format&fit=crop&w=1000&q=80',
        galleryUrls: const [
          'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=800&q=80',
        ],
        googleMapsUrl:
            'https://www.google.com/maps/search/?api=1&query=The+Bunker+Kafr+El+Sheikh',
        description:
            'All-in-one entertainment hub in Kafr El Sheikh with PS5 4K suites, tournament billiards, Olympic ping pong, and mystery escape rooms.',
        instaPayAddress: 'bunker.kafr@instapay',
        vodafoneCashNumber: '01034567890',
        amenities: const ['85" 4K TV', 'Tournament Tables', 'AC', 'Snack Bar'],
        items: [
          VenueItem(
            id: 'kafr-ps5-suite',
            name: 'PS5 VIP Suite 4K (غرفة بلايستيشن ٥)',
            kind: 'PS5 room',
            hourlyRate: 150,
            multiRate: 200,
          ),
          VenueItem(
            id: 'kafr-billiards-table',
            name: 'Tournament Billiards Table (طاولة بلياردو)',
            kind: 'Billiards table',
            hourlyRate: 120,
          ),
          VenueItem(
            id: 'kafr-pingpong-table',
            name: 'Olympic Ping Pong Table (طاولة بينج بونج)',
            kind: 'Table tennis',
            hourlyRate: 80,
          ),
          VenueItem(
            id: 'kafr-escape-room',
            name: "Pharaoh's Mystery Escape Room (إسكيب روم لغز الفراعنة)",
            kind: 'Escape room',
            hourlyRate: 200,
            multiRate: 300,
          ),
        ],
      ),
      Venue(
        id: 'kafr-larose-spa',
        name: 'La Rose Beauty Lounge & Spa',
        location: 'Kafr El Sheikh',
        type: VenueType.salon,
        subCategories: const ['salons'],
        ownerPhone: '01045678901',
        depositPercent: 25,
        latitude: 31.1120,
        longitude: 30.9400,
        staffMembers: const [
          'مدام ريم (Senior Stylist)',
        ],
        imageUrl:
            'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1000&q=80',
        galleryUrls: const [
          'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=800&q=80',
        ],
        googleMapsUrl:
            'https://www.google.com/maps/search/?api=1&query=La+Rose+Salon+Kafr+El+Sheikh',
        description:
            'Top-rated beauty salon & spa in Kafr El Sheikh providing hair styling, skincare, facial cleanses, and Moroccan bath rituals.',
        instaPayAddress: 'larose.spa@instapay',
        vodafoneCashNumber: '01045678901',
        amenities: const ['Private Suites', 'AC', 'Beverage Bar', 'Wi-Fi'],
        items: [
          VenueItem(
            id: 'larose-station-1',
            name: 'VIP Styling Chair',
            kind: 'Salon station',
            hourlyRate: 180,
          ),
        ],
        services: [
          SalonService(
            id: 'larose-hydrafacial',
            name: 'HydraFacial Glow (جلسة هيدرافيشل نضارة)',
            minutes: 40,
            price: 280,
          ),
          SalonService(
            id: 'larose-moroccan',
            name: 'Moroccan Bath & Steam (حمام مغربي وبخار)',
            minutes: 50,
            price: 350,
          ),
          SalonService(
            id: 'larose-hair',
            name: 'Hair Styling & Blowdry (سشوار وبراشينج)',
            minutes: 30,
            price: 150,
          ),
          SalonService(
            id: 'larose-mani-pedi',
            name: 'Full Spa Manicure & Pedicure (مانيكير وباديكير)',
            minutes: 35,
            price: 180,
          ),
        ],
      ),
      Venue(
        id: 'smash-padel-tagamoa',
        name: 'Smash Padel Club',
        location: 'Cairo',
        type: VenueType.sports,
        subCategories: const ['padel'],
        ownerPhone: '01012345678',
        depositPercent: 25,
        latitude: 30.0298,
        longitude: 31.4789,
        staffMembers: const [
          'Court Marshal / مشرف الملعب',
          'Padel Coach Omar / كابتن عمر',
        ],
        imageUrl:
            'https://images.unsplash.com/photo-1622279457486-62dcc4a431d6?auto=format&fit=crop&w=1000&q=80',
        galleryUrls: const [
          'https://images.unsplash.com/photo-1622279457486-62dcc4a431d6?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=800&q=80',
        ],
        googleMapsUrl:
            'https://www.google.com/maps/search/?api=1&query=Smash+Padel+Club+New+Cairo',
        description:
            'Championship panoramic padel courts in New Cairo with LED floodlights, pro racket rentals, and specialty coffee lounge.',
        instaPayAddress: 'smash.padel@instapay',
        vodafoneCashNumber: '01012345678',
        amenities: const ['Parking', 'Café', 'Locker Room', 'Racket Rental'],
        items: [
          VenueItem(
            id: 'smash-court-1',
            name: 'Court 1 (Panoramic)',
            kind: 'Padel court',
            hourlyRate: 450,
          ),
          VenueItem(
            id: 'smash-court-2',
            name: 'Court 2 (Standard)',
            kind: 'Padel court',
            hourlyRate: 400,
          ),
        ],
      ),
      Venue(
        id: 'champions-turf-cairo',
        name: 'Champions Football Arena',
        location: 'Cairo',
        type: VenueType.sports,
        subCategories: const ['soccer'],
        ownerPhone: '01122334455',
        depositPercent: 20,
        latitude: 30.0654,
        longitude: 31.3284,
        staffMembers: const [
          'Captain Tamer / حكم الملعب',
        ],
        imageUrl:
            'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1000&q=80',
        galleryUrls: const [
          'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=800&q=80',
        ],
        googleMapsUrl:
            'https://www.google.com/maps/search/?api=1&query=Champions+Football+Turf+Cairo',
        description:
            'FIFA-grade 5-a-side and 7-a-side AstroTurf pitches with floodlights, professional bibs, tournament footballs, and hot showers.',
        instaPayAddress: 'champions.turf@instapay',
        vodafoneCashNumber: '01122334455',
        amenities: const ['Floodlights', 'Free Bibs & Balls', 'Showers', 'Cafeteria', 'Parking'],
        items: [
          VenueItem(
            id: 'champions-pitch-5',
            name: '5-a-Side AstroTurf Pitch (ملعب ٥ خماسي)',
            kind: 'Soccer pitch',
            hourlyRate: 280,
          ),
          VenueItem(
            id: 'champions-pitch-7',
            name: '7-a-Side Championship Pitch (ملعب ٧ سباعي)',
            kind: 'Soccer pitch',
            hourlyRate: 480,
          ),
        ],
      ),
      Venue(
        id: 'bunker-lounge-maadi',
        name: 'The Bunker VIP Lounge',
        location: 'Cairo',
        type: VenueType.lounge,
        subCategories: const ['playstation', 'billiards', 'table_tennis'],
        ownerPhone: '01098765432',
        depositPercent: 20,
        latitude: 29.9602,
        longitude: 31.2569,
        staffMembers: const [
          'VIP Lounge Host / مسؤول الصالة',
        ],
        imageUrl:
            'https://images.unsplash.com/photo-1593305841991-05c297ba4575?auto=format&fit=crop&w=1000&q=80',
        galleryUrls: const [
          'https://images.unsplash.com/photo-1593305841991-05c297ba4575?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?auto=format&fit=crop&w=800&q=80',
        ],
        googleMapsUrl:
            'https://www.google.com/maps/search/?api=1&query=Maadi+Gaming+Lounge+Cairo',
        description:
            'Soundproof PS5 VIP suites with 85-inch 4K OLED screens, tournament billiards tables, Olympic ping pong, and full snack & drink service.',
        instaPayAddress: 'bunker.lounge@instapay',
        vodafoneCashNumber: '01098765432',
        amenities: const [
          '85" 4K TV',
          'AC',
          'Snacks & Drinks',
          'High-Speed Wi-Fi',
        ],
        items: [
          VenueItem(
            id: 'bunker-ps5-vip',
            name: 'PS5 VIP Suite (85-inch 4K)',
            kind: 'PS5 room',
            hourlyRate: 180,
            multiRate: 240,
          ),
          VenueItem(
            id: 'bunker-billiards-1',
            name: 'Championship Billiards Table',
            kind: 'Billiards table',
            hourlyRate: 140,
          ),
          VenueItem(
            id: 'bunker-pingpong-1',
            name: 'Olympic Ping Pong Table (طاولة بينج بونج)',
            kind: 'Table tennis',
            hourlyRate: 90,
          ),
        ],
      ),
      Venue(
        id: 'enigma-escape-cairo',
        name: 'Enigma Escape Rooms Egypt',
        location: 'Cairo',
        type: VenueType.lounge,
        subCategories: const ['escape_rooms'],
        ownerPhone: '01055566677',
        depositPercent: 25,
        latitude: 30.0131,
        longitude: 31.4285,
        staffMembers: const [
          'Game Master كريم / Clue Host',
        ],
        imageUrl:
            'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1000&q=80',
        galleryUrls: const [
          'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=800&q=80',
        ],
        googleMapsUrl:
            'https://www.google.com/maps/search/?api=1&query=Escape+Room+Cairo',
        description:
            'Immersive themed escape room experiences. Solve high-stakes puzzles, decipher ancient hieroglyphs, and escape within 60 minutes with your squad.',
        instaPayAddress: 'enigma.escape@instapay',
        vodafoneCashNumber: '01055566677',
        amenities: const ['Air Conditioned', 'Live Game Master', 'Props & Costumes', 'Team Photo'],
        items: [
          VenueItem(
            id: 'enigma-pharaoh-tomb',
            name: "The Pharaoh's Tomb (غرفة مقبرة الفراعنة)",
            kind: 'Escape room',
            hourlyRate: 250,
            multiRate: 350,
          ),
          VenueItem(
            id: 'enigma-bank-heist',
            name: 'The Secret Vault Heist (سرقة الخزينة السرية)',
            kind: 'Escape room',
            hourlyRate: 250,
            multiRate: 350,
          ),
        ],
      ),
      Venue(
        id: 'letoile-beauty-cairo',
        name: 'L’Étoile Beauty Lounge & Spa',
        location: 'Cairo',
        type: VenueType.salon,
        subCategories: const ['salons'],
        ownerPhone: '01233445566',
        depositPercent: 30,
        latitude: 30.0444,
        longitude: 31.2357,
        staffMembers: const [
          'Madame Nour (Master Stylist)',
          'سارة (Skincare Specialist)',
        ],
        imageUrl:
            'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1000&q=80',
        galleryUrls: const [
          'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=800&q=80',
          'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=800&q=80',
        ],
        googleMapsUrl:
            'https://www.google.com/maps/search/?api=1&query=Beauty+Salon+Spa+Cairo',
        description:
            'Luxury beauty sanctuary offering premium styling, HydraFacial treatments, royal Moroccan bath, and spa pampering.',
        instaPayAddress: 'letoile.spa@instapay',
        vodafoneCashNumber: '01233445566',
        amenities: const ['Private Spa Suites', 'Beverage Bar', 'Wi-Fi', 'Valet Parking'],
        items: [
          VenueItem(
            id: 'letoile-station-1',
            name: 'VIP Styling Station',
            kind: 'Salon station',
            hourlyRate: 200,
          ),
        ],
        services: [
          SalonService(
            id: 'letoile-hydrafacial',
            name: 'HydraFacial Glow Treatment (جلسة هيدرافيشل نضارة)',
            minutes: 45,
            price: 350,
          ),
          SalonService(
            id: 'letoile-moroccan-bath',
            name: 'Royal Moroccan Bath & Steam (حمام مغربي ملكي وبخار)',
            minutes: 60,
            price: 450,
          ),
          SalonService(
            id: 'letoile-hair-styling',
            name: 'Hair Styling & Blowdry (سشوار وبراشينج)',
            minutes: 30,
            price: 180,
          ),
          SalonService(
            id: 'letoile-manicure-pedicure',
            name: 'Spa Manicure & Pedicure (مانيكير وباديكير سبا)',
            minutes: 40,
            price: 220,
          ),
        ],
      ),
    ];

List<Venue> upsertNaderSalon(List<Venue> venues) {
  return venues
      .where((v) =>
          v.id != 'nader-el-khawaga-kafr-el-sheikh' &&
          !v.name.toLowerCase().contains('nader el khawaga') &&
          !v.name.contains('نادر الخواجة'))
      .toList();
}

String? requiredValidator(String? value) =>
    value == null || value.trim().isEmpty ? 'This field is required' : null;

String? positiveNumberValidator(String? value) {
  final number = double.tryParse(value ?? '');
  return number == null || !number.isFinite || number <= 0
      ? 'Enter an amount greater than zero'
      : null;
}

String? phoneValidator(String? value) {
  final digits = (value ?? '').replaceAll(RegExp(r'\D'), '');
  return digits.length >= 7 ? null : 'Enter a valid phone number';
}

String generateId() =>
    '${DateTime.now().microsecondsSinceEpoch}_${Random.secure().nextInt(0x7fffffff)}';

/// Formats prices for display: whole amounts drop the decimals ("150"),
/// fractional amounts keep two decimals ("37.50").
String formatMoney(double amount) {
  if (amount.isNaN || amount.isInfinite) return '0';
  final rounded = (amount * 100).roundToDouble() / 100;
  return rounded == rounded.truncateToDouble()
      ? rounded.toStringAsFixed(0)
      : rounded.toStringAsFixed(2);
}

String formatDateTime(DateTime value) =>
    '${value.day}/${value.month}/${value.year} ${value.hour.toString().padLeft(2, '0')}:${value.minute.toString().padLeft(2, '0')}';
