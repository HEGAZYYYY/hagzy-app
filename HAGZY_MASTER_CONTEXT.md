# Hagzy (`حجزي`) — Authoritative Master Context & Brief for AI Assistants

> **Snapshot Date:** November 29, 2026  
> **App Version:** `1.0.0+1`  
> **Bundle / Application ID:** `com.hagzy.app`  
> **Repository:** `https://github.com/HEGAZYYYY/hagzy-app` (Branch: `main`)  
> **Purpose:** Single self-contained brief you can upload or paste into **Gemini** for App Store & Google Play publishing, ASO copywriting, UI/UX & marketing design, social media graphics, pitch materials, and product planning.

> [!IMPORTANT]
> **Notice on Older Docs:** Ignore any references in legacy files (`MEMORY.md`, `README.md`) to an "emerald & slate" theme, "Cairo" font, or "Firebase". **Firebase has been completely removed**, and the active production design system is **Warm Alabaster, Deep Espresso Ink & International Signal Vermilion** using **Plus Jakarta Sans** (English) and **Readex Pro** (Arabic). All information in this document is verified directly against the current codebase.

---

## 1. How to Use This File with Gemini

Upload or paste this entire file into a Gemini conversation and tell Gemini what you want to work on. Everything Gemini needs—product positioning, features, exact hex colors, typography, inline SVG logo, realistic Egyptian venue data, store copy, reviewer credentials, technical stack, and remaining launch gaps—is included below.

---

## 2. Product Overview, Market & Positioning

* **Brand Name:** **Hagzy** (`حجزي`)
* **Editorial Wordmark:** `Hagzy.` (English) / `حجزي.` (Arabic) with a **Vermilion terminal dot (`.`)**
* **Taglines:**
  * **English:** *"Courts, salons & spaces across Egypt"* / *"Book padel courts, salons, gaming lounges & escape rooms in Egypt instantly."*
  * **Arabic:** *"ملاعب · صالونات · مساحات ترفيه في مصر"* / *"احجز ملاعب البادل وكرة القدم والصالونات وغرف الهروب في مصر بضغطة زر."*
* **Core Problem Solved:**
  * Booking padel courts, 5v5 pitches, barbershops, gaming lounges, or escape rooms in Egypt normally means slow phone calls, unconfirmed WhatsApp voice notes, double-bookings, and manual transfers with no hold guarantee.
  * **Hagzy** replaces that friction with live slot availability, a **15-minute instant slot hold**, automated Egyptian payment matching, a **10-minute free cancellation grace period**, and a scannable **QR Check-In Pass**.
* **4 Supported Verticals:**
  1. **Sports Courts:** Padel courts, 5v5 & 7v7 football pitches, tennis, basketball (with flexible match duration selection).
  2. **Salons & Barbershops:** Individual barber chairs, styling stations, spa suites, specialist selection, and additive service checklists (duration in minutes + EGP price).
  3. **Entertainment & Gaming:** Escape rooms (dynamic per-person tiered "Shilla" pricing up to 15–20 players where cost per player drops as the group grows), PS5 VIP suites, billiards, and table tennis.
  4. **Workspaces & Creative Studios:** Co-working spaces, private meeting rooms, quiet study desks, and podcast/media studios (hourly & flexible passes).
* **Target Market & Localization:**
  * Built Egypt-first across **all 27 Egyptian governorates** (Cairo, Giza, Alexandria, Kafr El Sheikh, Mansoura, Tanta, Zagazig, Red Sea, etc.).
  * Currency: **Egyptian Pounds (`EGP` / `ج.م`)**.
  * **Bilingual Native Experience:** First-class Egyptian Arabic (`ar`, full RTL mirroring) and English (`en`, LTR).
* **Two-Sided Ecosystem (Single Codebase):**
  * **Customer App** and a built-in **Partner Portal** for venue owners/admins live in the same Flutter codebase (accessible via Profile → Partner Portal, Sign-In screen → Partner Portal, `/partner` web path, or `--dart-define=HAGZY_ADMIN_APP=true`).

---

## 3. Complete Feature Inventory

### A. Customer App
* **Explore & Discovery:**
  * Category filters (Sports, Salons, Entertainment/Lounges, Workspaces) and area/governorate filters (`All Egypt` + governorates/cities).
  * **Shilla Group Size Filter (`ShillaGroupSizeFilterBar`):** Instant group-size presets (`All`, `Solo`, `Duo`, `Group`, `Squad`).
  * **Vibe Smart Banner** & open lobby carousel.
  * **Interactive Map & GPS Near-Me Discovery:** Powered by `flutter_map` + `geolocator` (foreground location only) to find nearby venues and distance in km.
  * Saved favorite venues.
* **Universal Booking Flows (`universal_booking`):**
  * **Sports:** Interactive match duration selection phase (padel & sports courts) + live hourly/slot availability.
  * **Escape Rooms:** Dedicated group-size selection phase (up to 15–20 players) with tier highlighting, expandable room story cards, and live per-person tiered pricing.
  * **Salons & Barbershops:** Chair/station & specialist picker + additive service checklist.
  * **Workspaces:** Hourly/flexible pass & room/desk selection.
* **Checkout, Trust & Egyptian Payments:**
  * **15-Minute Guaranteed Instant Hold:** Prevents double-booking while completing payment; unpaid holds expire automatically after 15 minutes.
  * **Payment Methods:** **Hagzy Wallet**, **InstaPay**, **Vodafone Cash** (with **2-digit piaster disambiguation**, e.g., `100.14 EGP` vs `100.28 EGP`, so simultaneous same-amount transfers auto-confirm deterministically), **FawryPay** (10-digit service code), **Paymob** (Visa, Mastercard, Meeza, mobile wallets), plus automated receipt upload / OCR verification (`ReceiptOcrVerifier`).
  * **Checkout Psychology:** Contrast-anchored checkout card, loss-aversion exit dialog, and **10-Minute Free Cancellation Grace Period** countdown banner giving an instant **100% refund to Hagzy Wallet**.
* **Bookings & Check-In:**
  * Active & past bookings list with scannable **QR Check-In Pass** (`qr_flutter`) and venue directions.
* **Hagzy Lifestyle Passport & Wallet:**
  * **100-Point Dynamic Reliability Score Card (`UserReliabilityPassportCard`):** Rewards reliable users with loyalty perks and **zero-deposit weekday bookings**.
  * Cross-category loyalty vouchers carousel and wallet top-up flow.
* **Social "El-Shilla" Open Lobby (`SocialLobbyRosterScreen`):**
  * Public/group match & hangout rosters showing filled vs. open spots, automatic **per-person EGP split**, and **1-tap WhatsApp invite** link generation.
* **Auth, Guest Mode, Accessibility & Privacy:**
  * Email/Phone OTP login, Google Sign-In, Sign in with Apple (`com.apple.developer.applesignin`), and **Guest Browsing** ("Explore Venues as Guest").
  * Instant Light/Dark Mode toggle and English/Arabic (`EN`/`AR`) RTL toggle.
  * Instant in-app **Delete Account & Personal Data** in Profile tab.

### B. Built-in Partner Portal (Venue Owners & Admins)
* **Role-Based Isolation:** Platform `owner` / `super_admin` vs. venue-specific `partner` (partners only see and manage their own venues and bookings).
* **Operations & POS:** Live POS timeline, walk-in slot blocking, instant QR check-in pass scanning, revenue analytics, and Customer View preview toggle.
* **Smooth Venue & Room Editor (`smooth_venue_editor.dart`):** Fast, zero-AI direct editor for category, city/address, deposit percentage (`15%`, `20%`, `25%`, `30%`, `50%`), courts/rooms/chairs, tiered pricing builder, salon services, cover & gallery photo uploads, amenities, operating hours, and InstaPay / Vodafone Cash payout details.
* **Venue Trash Bin:** Soft-delete & tombstone persistence.
* **Printable Counter QR Standee Generator (`QrStandeeGenerator`):** Generates a high-contrast white printable counter standee with a QR code linking directly to `/#/venue/<venueId>`.
* **Payment Review Queue:** Manual one-click attachment for ambiguous matches or high-value transfers (`> 5,000 EGP`).

### C. Internal Companion App (`android_payment_gateway`)
* **Strictly Private / Merchant-Only:** An internal Android SMS & notification listener APK distributed only via private sideloading to dedicated merchant/cashier phones.
* Sends HMAC-SHA256 signed webhooks (`X-Signature` / `X-Hagzy-Signature`) to auto-verify inbound Vodafone Cash & InstaPay transfers.
* **Never published to Google Play or Apple App Store.**

---

## 4. Brand Identity & Complete Design System (Authoritative)

> Use this exact design system for **all** UI mockups, App Store/Play Store screenshots, marketing banners, social posts, and pitch decks.

* **Aesthetic Philosophy:** **Warm Human Consumer Craft** — calm warm-paper editorial surfaces, crisp espresso ink typography, subtle borders, refined 10–14px radii, generous whitespace, and tactile unhurried motion. **WCAG AA contrast compliant** in both Light and Dark modes ($\ge$ 4.5:1 body text, $\ge$ 3.0:1 bold/headers).

### A. Logo Mark — "The Interlocking Arena & Chrono-Sun"
* **Concept:** Two rotationally symmetric stadium arches interlock around a suspended **International Signal Vermilion** sphere at `(128, 128)` on a `256×256` grid—subliminally echoing both a court/chair portal (`H`) and the Arabic letter `ح`.
* **Usage:** Stands free with zero outer box in headers, posters, and passes. Uses the framed **Warm Archival Paper Seal** (`#F6F3EC`, `rx="48"`, subtle 12% `#141311` border) for App Icons.
* **5 Official Variants (`HagzyBrandVariant`):**
  * `obsidian` (default adaptive): Espresso Ink arches + Vermilion sphere (Light); Warm Ivory `#F5F2EB` arches + Luminous Vermilion `#FF5C40` sphere (Dark)
  * `volt` (inverted poster mark on dark or Vermilion backgrounds): Warm Paper Cream `#FAF8F4` arches & sphere
  * `light` (framed app-icon seal): `#F7F5F0` rounded box + `#171614` arches + `#E8381C` sphere
  * `monochromeDark`: Pure `#171614`
  * `monochromeLight`: Pure `#FFFFFF`

**Exact Official SVG (`assets/hagzy_logo.svg`):**
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none">
  <!-- App Icon / Standalone Ground: Warm Archival Paper with Crisp Espresso Ink Frame -->
  <rect width="256" height="256" rx="48" fill="#F6F3EC"/>
  <rect x="6" y="6" width="244" height="244" rx="42" stroke="#141311" stroke-opacity="0.12" stroke-width="4"/>
  <!-- Upper-Left Interlocking Stadium Arch -->
  <path d="M48 188 V92 A54 54 0 0 1 156 92" stroke="#141311" stroke-width="32" stroke-linecap="butt"/>
  <!-- Lower-Right Interlocking Stadium Arch (180-deg rotational twin) -->
  <path d="M208 68 V164 A54 54 0 0 1 100 164" stroke="#141311" stroke-width="32" stroke-linecap="butt"/>
  <!-- Central Suspended Chrono-Sun Sphere (International Signal Vermilion) -->
  <circle cx="128" cy="128" r="20" fill="#E8381C"/>
</svg>
```

### B. Exact Color Palette (`lib/theme/hagzy_theme.dart`)

| Token / Role | Light Mode Hex | Dark Mode Hex | Usage Notes |
| :--- | :--- | :--- | :--- |
| **Page Canvas (`kPage`)** | `#F7F5F0` | `#121110` | Warm Alabaster (Light) / Warm Charcoal (Dark) |
| **Card / Panel (`kPanel`)** | `#FFFFFF` | `#1C1A18` | Crisp White (Light) / Elevated Stone (Dark) |
| **Elevated Panel (`kPanelElevated`)** | `#FFFFFF` | `#25221F` | Secondary elevated surfaces |
| **Paper Cream (`kPaperCream`)** | `#FAF8F4` | `#FAF8F4` | Poster & inverted mark highlight |
| **Subtle Surface (`kSurfaceSubtle`)** | `#F0ECE4` | `#262320` | Soft pills, secondary containers |
| **Input Fill** | `#FFFFFF` | `#23201D` | Text fields & form inputs |
| **Soft Accent Tint (`kSurfaceTint`)** | `#FDF0ED` | `#2C1B18` | Selected chips, highlights, soft Vermilion tint |
| **Primary Ink / Text (`kInk`)** | `#171614` | `#F5F2EB` | Deep Espresso Ink (Light) / Warm Ivory (Dark) |
| **Muted Text (`kMuted`)** | `#6B655C` | `#BEB7AD` | Secondary labels, captions |
| **Border (`kBorder`)** | `#E5E0D7` | `#35312C` (`#302C28` theme) | 1px subtle card & divider borders |
| **Strong Border (`kBorderStrong`)** | `#CFC8BC` | `#4F4A43` | Emphasized outlines |
| **Brand Vermilion (`kVermilion` / `kSignal`)** | `#E8381C` | `#FF5C40` (`kVermilionBright`) | Primary brand accent, dot, sun sphere, highlights |
| **Brand Vermilion Muted (`kVoltMuted`)** | `#C42B12` | `#C42B12` | Pressed / deep Vermilion |
| **Primary CTA Surface (`kAccentSurface`)** | `#171614` | `#D93016` | Primary filled buttons (`#FFFFFF` text; 4.8:1 contrast in dark) |
| **Brand Gradient** | `#E8381C` → `#D62E14` | `#E8381C` → `#D62E14` | Top-left to bottom-right |
| **Success (`kSuccess`)** | `#157347` | `#4ADE80` | Confirmed bookings, zero-deposit badge |
| **Warning / Gold (`kWarning` / `kGold`)** | `#B45309` / `#C26A1B` | `#FBBF24` | Pending holds, ratings, passport tiers |
| **Error (`kError`)** | `#D92D20` | `#FB7185` | Validation errors, expired/cancelled states |
| **Info / Cobalt (`kCobalt`)** | `#1D4ED8` | `#60A5FA` | Informational badges |
| **SnackBar (`kSnackBarBg`)** | `#0F172A` | `#1F352D` | Floating toast notifications |

### C. Typography (`lib/theme/hagzy_theme.dart` & `tokens.dart`)
* **English Font:** `Plus Jakarta Sans` (Display: `w800`, tight letter-spacing `-0.45` to `-0.7`, line-height `1.16–1.18`; Body: `w500`–`w600`, line-height `1.32–1.46`).
* **Arabic Font:** `Readex Pro` (Display: `w700`, `0` letter-spacing, line-height `1.32`; Body: `w500`–`w600`, line-height `1.44–1.54`).
* **Numbers / Prices / Timers:** Same font families with `FontFeature.tabularFigures()` enabled.
* **Scale:** `12` (`fontXs`), `13` (`fontSm`), `14` (`fontBase`), `16` (`fontMd`), `18` (`fontLg`), `22` (`fontXl`), `26` (`font2Xl`), `32` (`font3Xl`), `40` (`font4Xl`) px.
* **Accessibility:** Minimum font size `12px`; clamped text scale factor `1.0x–1.35x`.

### D. Spacing, Radii, Breakpoints & Motion (`tokens.dart` & `hagzy_motion.dart`)
* **Spacing (4px base grid):** `2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40, 48, 64` px.
* **Corner Radii:** XS `6px`, Small `10px`, Medium `12px` (inputs/chips), Large `14px` (cards/buttons), XLarge `18px` (dialogs), Bottom Sheet `24px` (top corners), Pill `999px`.
* **Tap Targets:** Minimum `44×44px` (`48px` height for primary buttons).
* **Responsive Breakpoints:**
  * Mobile: `< 640px` (1 column, `16px` horizontal padding)
  * Tablet: `640px–899px` (2 columns starting at `860px`, `20px` horizontal padding)
  * Wide / Desktop: `>= 900px` / `>= 1200px` (3 columns at `>= 1200px`, max content width `1280px`, `32px` horizontal padding)
* **Motion Language:**
  * Tactile Press (`HagzyTap`): `65ms` press-in (`scale 0.965`, `opacity 0.94`), critically damped spring release (`mass 1.0, stiffness 420.0, damping 32.0`).
  * Dialogs (`showHagzyDialog`): `240ms` enter (`Cubic(0.16, 1.0, 0.3, 1.0)`), `150ms` exit, scale `0.94 → 1.0`, `12px` upward drift + `sigma 6.0` frosted backdrop blur.
  * Sheets (`showHagzySheet`): `280ms` enter / `200ms` exit.
  * Splash Reveal (`HagzyBrandSplashOverlay`): `1350ms` sequence — Warm Paper stage → dual arches trace via `PathMetrics` → Vermilion sun-disc drops in → `Hagzy.` wordmark & horizontal rule expand → fade out.

---

## 5. Current Venue Catalog Snapshot (`assets/venues_seed.json`)

These **12 verified venues** are pre-seeded in the app and are ideal for realistic UI mockups, App Store screenshots, and marketing examples:

| # | Venue Name | Location | Vertical / Subcategories | Pricing & Sample Rates (EGP) | Deposit | Rating |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Adrenaline Escape Room** *(أدرينالين إسكيب روم)* — Flagship | Kafr El Sheikh (47 St) | Lounge / `escape_rooms`, `entertainment` | **Per-person tiered**: *Orphans* (2–15 players: 150→120→100 EGP/p), *Cannibal* (4–15: 120→100 EGP/p), *The Curse* (3–20: 200→150 EGP/p) | 25% | 5.0 |
| 2 | **Smash Padel Club** *(سماش بادل كلوب)* | 5th Settlement, New Cairo | Sports / `padel` | 3 courts: Panoramic WPT 400 EGP/hr, Standard 350 EGP/hr | 25% | 4.90 |
| 3 | **Champions Arena 5v5** *(ملعب تشامبيونز خماسي)* | Maadi, Cairo | Sports / `football`, `soccer` | 2 FIFA AstroTurf pitches: 280 EGP/hr | 20% | 4.85 |
| 4 | **Zayed Padel Park** *(زايد بادل بارك)* | Sheikh Zayed, Giza | Sports / `padel`, `tennis` | Padel Court 380 EGP/hr, Tennis Clay 300 EGP/hr | 25% | 4.92 |
| 5 | **The Bunker Gaming Lounge** *(بانكر لاونج)* | Maadi, Cairo | Lounge / `playstation`, `billiards` | VIP PS5 Suites 150–200 EGP/hr, Tournament Pool 120 EGP/hr | 20% | 4.88 |
| 6 | **Enigma Escape Arena** *(إنيجما إسكيب روم)* | 1st Settlement, New Cairo | Lounge / `escape_rooms`, `entertainment` | *Pharaohs Tomb* & *Bank Vault Heist*: 250–400 EGP/hr | 25% | 4.95 |
| 7 | **Respawn Esports Lounge** *(ريسبون جيمنج هاب)* | Nasr City, Cairo | Lounge / `playstation`, `table_tennis` | PS5 Lounge 130–180 EGP/hr, Ping Pong 80 EGP/hr | 20% | 4.82 |
| 8 | **L'Étoile Beauty Lounge** *(صالون ليتوال بيوتي)* | Zamalek, Cairo | Salon / `salon`, `spa` | Station 220 EGP/hr, Spa Suite 350 EGP/hr + services (HydraFacial 350, Styling 280, Mani-Pedi 220) | 25% | 4.93 |
| 9 | **The Gentleman Barbershop** *(ذا جينتلمان باربر)* | Sheikh Zayed, Giza | Salon / `salon`, `barber` | Barber Chairs 180 EGP/hr + services (Haircut 180 EGP/30m, Beard & Oil 120 EGP/25m) | 25% | 4.89 |
| 10 | **The Hive Coworking** *(ذا هايف مساحة عمل مشتركة)* | 5th Settlement, New Cairo | Workspace / `workspace`, `meeting_rooms` | Exec Meeting Room (8p) 250–350 EGP/hr, Private Office 300 EGP/hr | 20% | 4.91 |
| 11 | **The Station Study & Work Hub** *(ذا ستيشن ورك هاب)* | Dokki, Giza | Workspace / `workspace`, `study` | Study Group Room (6p) 150–200 EGP/hr, Quiet Focus Desk 50 EGP/hr | 20% | 4.86 |
| 12 | **SoundWave Podcast & Media Studio** *(ستوديو ساوند ويف)* | Nasr City, Cairo | Workspace / `workspace`, `studio` | 4-Mic Podcast Studio 350–500 EGP/hr, Voiceover Booth 200 EGP/hr | 25% | 4.96 |

---

## 6. App Store & Google Play Publishing Kit

### A. App Identifiers & Platform Config
* **Display Name:** `Hagzy` (`حجزي`)
* **iOS Bundle Identifier:** `com.hagzy.app` (`MARKETING_VERSION = 1.0`, `CURRENT_PROJECT_VERSION = 1`, `IPHONEOS_DEPLOYMENT_TARGET = 15.0`)
* **Android Application ID / Namespace:** `com.hagzy.app` (`minSdk`/`targetSdk` via Flutter 3.47.7, Java 17, `isMinifyEnabled = true`, `isShrinkResources = true`)
* **Version:** `1.0.0+1` (`pubspec.yaml`)
* **Entitlements & Export Compliance:**
  * iOS Entitlements (`ios/Runner/Runner.entitlements`): `com.apple.developer.applesignin` (`Default`)
  * `ITSAppUsesNonExemptEncryption = false`
  * `NSAppTransportSecurity` → `NSAllowsArbitraryLoads = false`
  * Android `usesCleartextTraffic="false"`
  * Android Deep Link App Links: `https://hagzy.app/venue` (`autoVerify="true"`)

### B. Contact, Support & Legal Pages
* **Support & Privacy Email:** `support@hagzy.app`
* **WhatsApp Business:** `+20 102 412 9393` (`201024129393`)
* **Legal Pages Already Built in `web/`:**
  * `web/privacy.html` (Bilingual AR/EN Privacy Policy)
  * `web/terms.html` (Bilingual AR/EN Terms of Service)
  * `web/delete-account.html` (Account & Personal Data Deletion instructions)
* **Store Compliance URLs (Unified on live production domain `https://hagzy.shop`):**
  * Privacy Policy: `https://hagzy.shop/privacy.html` (plus `/privacy` rewrite in `render.yaml`)
  * Terms of Service: `https://hagzy.shop/terms.html` (plus `/terms` rewrite in `render.yaml`)
  * Account Deletion URL: `https://hagzy.shop/delete-account.html` (plus `/delete-account` rewrite in `render.yaml`, and in-app deletion under **Profile → Delete Account & Personal Data**)

### C. Permissions & Privacy Declarations
* **Android Permissions:** `INTERNET`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` (foreground only; never tracked in background).
* **iOS Location Usage Description:** *"Hagzy uses your location to show sports courts, salons, and venues near you on the map."*
* **iOS Privacy Manifest (`ios/Runner/PrivacyInfo.xcprivacy`):**
  * `NSPrivacyTracking`: `false`
  * `NSPrivacyAccessedAPITypes`: `NSPrivacyAccessedAPICategoryUserDefaults` (Reason: `CA92.1` for local preferences/profile cache)
  * `NSPrivacyCollectedDataTypes` (App Functionality only, not used for tracking): Linked Name, Email Address, Phone Number; Unlinked Coarse Location.
* **Google Play Store Metadata & Data Safety:**
  * **Type:** App | **Free/Paid:** Free | **Ads:** No | **In-App Purchases:** No (venue deposits pay for real-world physical bookings off-platform)
  * **Category:** `Lifestyle` (Alternative: `Sports`)
  * **Tags:** `Booking`, `Sports`, `Lifestyle`, `Local`, `Beauty`
  * **Target Audience:** `16+ / 18+` (not designed for children)
  * **Data Safety Summary:** Collects Name (optional), Phone Number (required), Approximate Location (optional, ephemeral), Payment Reference IDs (retained for accounting); none shared for ads or sold to third parties.

### D. Ready-to-Use Store Listing Copy (`store_assets/google_play/google_play_listing_copy.md`)

**English (`en-US`):**
* **App Name (28/30 chars):** `Hagzy - Book Venues in Egypt`
* **Short Description (76/80 chars):** `Book padel courts, salons, gaming lounges & escape rooms in Egypt instantly.`
* **Full Description:**
  > Hagzy is Egypt's all-in-one booking app for sports courts, grooming salons, gaming lounges, and escape rooms — across all 27 Egyptian governorates.
  >
  > Skip phone calls, waiting lists, and back-and-forth messages. Browse verified nearby venues, check live time slots, lock your booking in seconds, and walk straight in with your digital QR Check-In Pass.
  >
  > **WHAT YOU CAN BOOK ON HAGZY**
  > • Sports Courts: Padel courts, 5v5 & 7v7 football pitches, and private sports clubs with flexible match durations.
  > • Grooming & Salons: Barbershops, hair salons, and grooming studios — pick your chair, specialist, and service add-ons.
  > • Entertainment & Gaming: Escape rooms with dynamic group pricing (Shilla headcount), PlayStation VIP suites, and billiard lounges.
  >
  > **BUILT FOR SPEED & PEACE OF MIND**
  > • Live Availability & Instant Hold: See real open time slots and lock your spot with a guaranteed 15-minute hold while you complete checkout.
  > • Flexible Egyptian Payments: Pay securely with your Hagzy Wallet, InstaPay, Vodafone Cash, Fawry, or Paymob cards.
  > • Digital QR Check-In Pass: Every confirmed reservation generates a scannable pass with directions and venue details — no paper receipts needed.
  > • 10-Minute Grace Period: Plans changed with your squad? Cancel within 10 minutes of confirmation for an instant 100% refund to your Hagzy Wallet.
  > • Interactive Map & GPS Discovery: Find the closest open venues around Cairo, Giza, Alexandria, Kafr El Sheikh, Mansoura, and every governorate in Egypt.
  > • Hagzy Lifestyle Passport: Build your reliability score to unlock loyalty perks and zero-deposit weekday bookings.
  > • Bilingual & Theme Ready: Switch seamlessly between English and full Arabic (RTL), plus Light Mode and high-contrast Dark Mode.
  >
  > **FOR VENUE OWNERS & PARTNERS**
  > Manage your sports club, salon, or gaming lounge right inside Hagzy with the built-in Partner Portal:
  > • Real-time POS timeline & walk-in slot blocking
  > • Instant QR pass scanning & customer check-in
  > • Venue editor for courts, rooms, chairs, services, and peak pricing
  > • Revenue analytics & automated transfer verification
  >
  > Download Hagzy today and book your next spot in seconds.

**Arabic (`ar`):**
* **اسم التطبيق (26/30 حرف):** `حجزي - احجز ملاعب وصالونات`
* **الوصف المختصر (68/80 حرف):** `احجز ملاعب البادل وكرة القدم والصالونات وغرف الهروب في مصر بضغطة زر.`
* **الوصف الكامل:**
  > حجزي هو تطبيقك الشامل لحجز الملاعب الرياضية، صالونات الحلاقة والعناية، صالات الألعاب، وغرف الهروب في جميع محافظات مصر.
  >
  > وداعاً للمكالمات والانتظار — استكشف الأماكن القريبة منك، راجع المواعيد المتاحة لحظياً، ثبّت حجزك في ثوانٍ، وادخل مباشرة عبر بطاقة الدخول الذكية (QR Pass).
  >
  > **ماذا يمكنك أن تحجز عبر حجزي؟**
  > • ملاعب ورياضة: ملاعب بادل، كرة قدم خماسي وسباعي، وأندية رياضية بمدد لعب مرنة.
  > • حلاقة وعناية: صالونات حلاقة وتجميل — اختر الكرسي، المصفف، والخدمات الإضافية بسهولة.
  > • ترفيه وألعاب: غرف هروب بتسعير مرن لعدد الشلة، غرف بلايستيشن VIP، وصالات بلياردو.
  >
  > **مميزات مصممة لراحتك:**
  > • مواعيد متاحة لحظياً: تصفح الأوقات المفتوحة فعلياً واحجز موعدك بضمان حجز مؤقت لمدة 15 دقيقة أثناء الدفع.
  > • طرق دفع مصرية مرنة: ادفع عبر محفظة حجزي، إنستاباي، فودافون كاش، فوري، أو البطاقات البنكية عبر Paymob.
  > • بطاقة دخول QR فورية: كل حجز مؤكد يمنحك تذكرة إلكترونية قابلة للمسح مع الاتجاهات وتفاصيل الموعد.
  > • فترة سماح 10 دقائق: تغيرت خطة الشلة؟ ألغِ خلال 10 دقائق من التأكيد واسترد العربون 100% فوراً في محفظة حجزي.
  > • خريطة تفاعلية وGPS: اكتشف أقرب الأماكن في القاهرة، الجيزة، الإسكندرية، كفر الشيخ، المنصورة، وجميع الـ 27 محافظة.
  > • جواز سفر حجزي: ارفع تقييم موثوقيتك لفتح كوبونات ولاء وحجوزات بدون عربون.
  > • تجربة عربية كاملة ووضع ليلي: واجهة عربية متكاملة (RTL) مع وضع نهاري ووضع ليلي مريح للعين.
  >
  > **لأصحاب الملاعب والصالونات والأماكن (بوابة الشركاء):**
  > أدِر مكانك بالكامل من داخل التطبيق عبر بوابة الشركاء المدمجة:
  > • جدول مواعيد فوري وإدارة الحجوزات وحجب الأوقات
  > • مسح بطاقات QR وتسجيل حضور العملاء
  > • تعديل الملاعب والغرف والخدمات وأسعار الذروة
  > • تحليلات الإيرادات ومتابعة التحويلات
  >
  > حمّل حجزي الآن واحجز مكانك القادم في ثوانٍ.

### E. App Reviewer Credentials & Notes (Copy-Paste for App Store Connect & Play Console)
* **Email:** `reviewer@hagzy.app`
* **Verification Code (OTP):** `123456`
* **Pre-Seeded Reviewer State:**
  * Signed-in customer profile (`"App Reviewer"`) with **1,000 EGP** wallet balance.
  * 1 pre-seeded confirmed upcoming booking with a scannable **QR Check-In Pass**.
  * 1 saved favorite venue.
  * **Full Partner Portal access** (via Profile → Partner Portal, or Partner Portal button on Sign-In screen using the same credentials) with switch-back to Customer App.
  * Guest browsing via *"Explore Venues as Guest"* and full in-app account deletion via Profile → *"Delete Account & Personal Data"*.

### F. Build & CI/CD Pipelines
* **Android Signed `.aab`:**
  * Local signing config (`android/key.properties` and `android/app/upload-keystore.jks`) is already present locally (and git-ignored).
  * Build command:
    ```powershell
    flutter build appbundle --release --dart-define=HAGZY_API_URL=https://qgimngblsrfgzavuxpde.supabase.co/functions/v1/hagzy-api
    ```
  * Output: `build/app/outputs/bundle/release/app-release.aab`
  * Also automated via `.github/workflows/build.yml` (runs tests, analysis, route parity, web build, Android APK/AAB, and unsigned iOS IPA).
* **Apple App Store Connect Upload (`.github/workflows/ios-appstore.yml`):**
  * Runs on `macos-latest` via GitHub Actions (`workflow_dispatch` with optional `build_name`, `build_number`, `skip_upload`), archives `ios/Runner.xcworkspace`, signs, and uploads via `xcrun altool --upload-app`.
  * Requires **7 GitHub Repository Secrets**:
    1. `APPLE_DISTRIBUTION_CERT_BASE64`
    2. `APPLE_DISTRIBUTION_CERT_PASSWORD`
    3. `APPLE_PROVISIONING_PROFILE_BASE64`
    4. `APPLE_TEAM_ID`
    5. `APP_STORE_CONNECT_API_KEY_ID`
    6. `APP_STORE_CONNECT_ISSUER_ID`
    7. `APP_STORE_CONNECT_API_PRIVATE_KEY_BASE64`

### G. Store Visual Assets Status
* **Ready for Google Play (`store_assets/google_play/`):**
  * `app_icon_512x512.png` (`512×512`)
  * `feature_graphic_1024x500.png` & `feature_graphic_light_1024x500.png` (`1024×500`)
  * `phone/` (7 screenshots, `1080×1920`): `01_explore_light.png`, `02_booking_slots_dark.png`, `03_bookings_dark.png`, `04_qr_pass_dark.png`, `05_passport_wallet.png`, `06_arabic_rtl_dark.png`, `07_partner_portal.png`
  * `tablet_7inch/` (3 screenshots, `1200×1920`), `tablet_10inch/` (3 screenshots, `1920×1200`), `foldable/` (4 screenshots)
* **Still Needed for Apple App Store:**
  * iPhone 6.9" (`1320×2868`) or 6.7" (`1290×2796`) screenshots (EN & AR)
  * Optional iPad 13" (`2064×2752`) screenshots (if supporting iPad in submission)
  * Apple-specific metadata fields: **Subtitle** (max 30 chars EN & AR), **Promotional Text** (max 170 chars EN & AR), and **Keywords** (max 100 chars EN & AR).

---

## 7. Technical Architecture & Quality Baseline

* **Frontend:** Flutter `3.47.7` (Dart `>=3.2.0 <4.0.0`) targeting **iOS, Android, and Web**.
  * Key dependencies (`pubspec.yaml`): `supabase_flutter`, `google_sign_in`, `sign_in_with_apple`, `flutter_map`, `latlong2`, `geolocator`, `qr_flutter`, `google_fonts`, `http`, `shared_preferences`, `url_launcher`, `crypto`.
* **Primary Production Backend:** **Supabase Edge Functions** (`https://qgimngblsrfgzavuxpde.supabase.co/functions/v1/hagzy-api`, Deno TypeScript in `supabase/functions/hagzy-api/`) backed by **Supabase PostgreSQL** (project `hagzy-prod`, migrations `001`–`005` with Row-Level Security & RPCs).
* **Legacy / Parity Backend (`server/`):** Node.js 20+ Express API with PostgreSQL migrations and in-memory state engine, maintained at **37/37 route parity** with the client (`scripts/check_route_parity.js`).
* **Web Hosting (`render.yaml`):** Static Flutter Web deployment (`hagzy-web`) rewriting `/*` → `/index.html`.
* **Core Invariants:**
  * **Booking State Machine (`bookingStateMachine.js` / `state_machine.ts`):** `pending_payment -> confirmed -> completed | cancelled | expired | no_show`. Cancelled bookings cannot be confirmed (`409 Conflict`). Unpaid holds expire after 15 minutes. Every transition writes an immutable audit log entry.
  * **Payment Integrity:** Exact amount matching + piaster disambiguation, SHA-256 event fingerprinting for idempotency, HMAC-SHA256 webhook verification with 5-minute replay window, and automatic quarantine of ambiguous or `> 5,000 EGP` transfers to `reviewQueue`.
* **Verified Quality Baseline (recorded in `APP_STORE_PLAY_DEPLOYMENT_GUIDE.md`):**
  * `flutter analyze`: **0 issues**
  * `flutter test`: **107 / 107 passing** (including WCAG AA dark-mode contrast checks, responsive LTR/RTL viewport checks, adaptive modals, and reviewer login + account deletion tests)
  * `npm test --prefix server`: **49 / 49 passing**
  * `node scripts/check_route_parity.js`: **37 / 37 client routes verified**
  * Legacy `AlertDialog(` calls in `lib/`: **0**

---

## 8. Current Launch Gaps, Action Items & Tasks to Give Gemini

### A. Remaining Apple App Store Checklist
1. Register Bundle ID `com.hagzy.app` in Apple Developer Portal with **Sign in with Apple** enabled.
2. Create the app record in App Store Connect (`com.hagzy.app`).
3. Generate & export Apple Distribution certificate (`.p12`), App Store provisioning profile (`.mobileprovision`), and App Store Connect API Key (`.p8`).
4. Base64-encode and add all **7 GitHub Actions Secrets**, then trigger `.github/workflows/ios-appstore.yml` (`main` branch).
5. Create iPhone 6.9" / 6.7" App Store screenshots (in the Warm Alabaster / Espresso / Vermilion brand system) and Apple ASO metadata (Subtitle, Promo Text, Keywords in EN & AR).
6. Attach the TestFlight build, paste Reviewer Notes (`reviewer@hagzy.app` / `123456`), and submit for App Review.

### B. Remaining Google Play Checklist
1. Build or download the signed `app-release.aab` (verified with release keystore).
2. Upload `.aab` to Google Play Console (`com.hagzy.app`) and paste listing copy + upload assets from `store_assets/google_play/`.
3. Complete Policy & App Content forms (Privacy Policy URL, App Access reviewer notes, Data Safety table, Content Rating, Target Audience `16+/18+`, No Ads).
4. Note: If publishing under a new personal Google Play developer account, plan for the mandatory **12-tester / 14-day Closed Testing** requirement before Production access.

### C. Domain & URL Unification (Verified Against Live DNS)
* **`https://hagzy.shop` is the verified live production domain** (`216.24.57.1` on Render/Cloudflare with active Hostinger MX records), whereas `hagzy.app` currently resolves to a parked IP with no MX records.
* Store URLs and deep links are unified on `https://hagzy.shop`:
  * `https://hagzy.shop/privacy.html` (and `/privacy` via `render.yaml`)
  * `https://hagzy.shop/terms.html` (and `/terms` via `render.yaml`)
  * `https://hagzy.shop/delete-account.html` (and `/delete-account` via `render.yaml`)
  * `https://hagzy.shop/venue/<id>`, `/partner`, `/join/<id>`
* **Action Needed Before Submitting:** Ensure your `support@hagzy.shop` (Hostinger) inbox is active/forwarded — or update DNS/MX on `hagzy.app` if you prefer using `support@hagzy.app` — so Apple/Google reviewer emails never bounce.

### D. Great Prompts You Can Give Gemini Using This File
* *"Using the Hagzy design system (Warm Alabaster `#F7F5F0`, Espresso `#171614`, Vermilion `#E8381C`, Plus Jakarta Sans / Readex Pro) and the 12 seed venues, design a 6-slide Apple App Store 6.9" screenshot storyboard with headlines in English and Egyptian Arabic."*
* *"Write Apple App Store Connect metadata for Hagzy: 30-char Subtitle, 170-char Promotional Text, and 100-char Keywords field in both English and Arabic, optimized for Egyptian padel, football, salon, and escape room searches."*
* *"Walk me step-by-step through filling out Google Play Data Safety, App Content, and App Store Connect App Privacy using Hagzy's exact declarations."*
* *"Design an Instagram launch carousel and a B2B partner pitch one-pager for Egyptian venue owners (padel clubs, barbershops, escape rooms) using Hagzy's SVG mark and color tokens."*
