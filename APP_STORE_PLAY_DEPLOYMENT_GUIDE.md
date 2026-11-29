# 🚀 Hagzy (حجزي) – App Store & Google Play Deployment & Reviewer Guide

This guide contains everything needed to upload and submit **Hagzy** (`com.hagzy.app`, version `1.0.0+1`) to **Google Play Console** and **Apple App Store Connect**.

---

## 1. 🔑 App Reviewer Notes (Copy-Paste into App Store Connect & Google Play Console)

Paste the block below into **App Store Connect → App Review Information → Notes** and **Google Play Console → App content → App access**:

```text
Demo Reviewer Account (No Email Inbox Required):
- Email: reviewer@hagzy.app
- Verification Code (OTP): 123456

How to Sign In:
1. Launch Hagzy and enter reviewer@hagzy.app in the Email Address field.
2. Tap "Log In" to advance to the 6-digit verification code screen.
3. Enter 123456 and tap "Verify & Sign In".

Pre-Seeded Test State:
- Signed-in customer profile ("App Reviewer") with 1,000 EGP in-app wallet balance.
- 1 pre-seeded confirmed upcoming venue booking with a scannable QR Check-In Pass (visible under the "Bookings" tab).
- 1 saved favorite venue (visible under the "Explore" tab).
- Full Partner Portal access: tap Profile -> "Partner Portal" (or tap "Partner Portal" on the sign-in screen and log in with reviewer@hagzy.app / OTP 123456) to inspect venue management, POS timeline, QR check-in, analytics, and switch back to Customer App.
- Full browsing, area/category filtering, venue booking flow, Dark Mode, and English/Arabic (RTL) switching are available without live payment charges.

Guest Browsing & Account Deletion:
- Users can also browse venues without signing in via "Explore Venues as Guest".
- In-app account deletion can be tested at any time from Profile -> "Delete Account & Personal Data", which permanently clears all local session, wallet, favorite, and booking data and returns to the sign-in screen.
```

---

## 2. 📱 App Identifiers, Privacy & Permissions

* **App Name:** `Hagzy` (حجزي)
* **Bundle Identifier (iOS):** `com.hagzy.app`
* **Application ID (Android):** `com.hagzy.app`
* **Version:** `1.0.0+1` (`pubspec.yaml`)
* **Privacy Policy URL:** `https://hagzy.shop/privacy.html` (clean `/privacy` rewrite also in `render.yaml`)
* **Terms of Service URL:** `https://hagzy.shop/terms.html` (clean `/terms` rewrite also in `render.yaml`)
* **Account Deletion URL (Google Play Data Safety):** `https://hagzy.shop/delete-account.html` (clean `/delete-account` rewrite also in `render.yaml`) + in-app deletion inside **Profile → Delete Account & Personal Data**
* **Support Email Check:** Verify your Hostinger mailbox/alias (`support@hagzy.shop` has active MX records; `hagzy.app` currently has no MX records and points to a parked IP) before entering `support@` in store consoles.
* **iOS Privacy Manifest:** `ios/Runner/PrivacyInfo.xcprivacy` (declares `UserDefaults` `CA92.1` + linked Name/Email/Phone + unlinked Coarse Location; `NSPrivacyTracking = false`)
* **iOS Export Compliance:** `ITSAppUsesNonExemptEncryption = false`

### Declared Permissions & Rationales
* **Location (`NSLocationWhenInUseUsageDescription` / `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION`):**
  * *Purpose:* Displays nearby sports courts, salons, escape rooms, and gaming lounges on the map and calculates distance in kilometers.
* **Internet (`INTERNET`):**
  * *Purpose:* Required for live availability sync, reservations, and user profile management.

---

## 3. 🤖 Upload to Google Play Console (Android `.aab`)

### Option A: Automated CI Upload via GitHub Actions (Recommended)
This repo includes [`.github/workflows/android-playstore.yml`](.github/workflows/android-playstore.yml) to verify all tests, build a release-signed `.aab` (`-PrequireReleaseSigning=true`), verify the signature with `jarsigner`, and upload directly to Google Play Console (`internal`, `alpha`, `beta`, or `production`).

#### One-Time Setup for Automated Google Play Uploads
1. **Create a Google Play Service Account JSON:**
   - Open [Google Cloud Console](https://console.cloud.google.com/) → select/create your project → enable **Google Play Android Developer API**.
   - Go to **IAM & Admin → Service Accounts → Create Service Account** → create a **JSON key** (`play-service-account.json`).
   - Open [Google Play Console](https://play.google.com/console) → **Users and permissions → Invite new users** → paste the service account email (`...@...iam.gserviceaccount.com`) and grant **Release apps to testing tracks / production** permissions for **Hagzy (`com.hagzy.app`)**.
   - **Important:** Your very first `.aab` upload for a brand-new app must usually be uploaded manually once in Play Console (`Internal testing` or `Closed testing`) before Google Play Developer API allows programmatic uploads.
2. **Encode your existing upload keystore on Windows PowerShell:**
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("android\app\upload-keystore.jks")) | Set-Clipboard
   ```
3. **Add the 5 GitHub Repository Secrets** (`Settings → Secrets and variables → Actions`):
   | Secret Name | Value |
   | :--- | :--- |
   | `ANDROID_KEYSTORE_BASE64` | Base64 of `android/app/upload-keystore.jks` |
   | `ANDROID_KEY_ALIAS` | `upload` (from `android/key.properties`) |
   | `ANDROID_KEY_PASSWORD` | Key password from `android/key.properties` |
   | `ANDROID_STORE_PASSWORD` | Keystore password from `android/key.properties` |
   | `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | Full JSON content of `play-service-account.json` |
4. **Trigger the Upload:**
   - GitHub → **Actions → Upload Android to Google Play Console → Run workflow** (`main` branch).
   - Start with `track: internal` and `release_status: draft` (or `completed` for immediate tester rollout).

### Option B: Build the Signed Production App Bundle locally
`android/key.properties` and `android/app/upload-keystore.jks` are already configured locally (and excluded from Git).

```powershell
flutter build appbundle --release `
  --android-project-arg=requireReleaseSigning=true `
  --dart-define=HAGZY_API_URL=https://qgimngblsrfgzavuxpde.supabase.co/functions/v1/hagzy-api
```

Output file to upload manually:
`build/app/outputs/bundle/release/app-release.aab`

### Upload Steps in Google Play Console
1. Open [Google Play Console](https://play.google.com/console) → select **Hagzy** (`com.hagzy.app`).
2. Go to **Test and release → Internal testing** (or **Closed testing** for new personal accounts' 12-tester / 14-day rule, then **Production**) → **Create new release**.
3. Upload `build/app/outputs/bundle/release/app-release.aab` (enable Play App Signing if prompted on first upload).
4. Add Release Name (`1.0.0 (1)`) and release notes.
5. Under **Policy and programs → App content**, confirm:
   - **Privacy Policy URL:** `https://hagzy.shop/privacy.html`
   - **App Access:** paste the Reviewer Notes from Section 1 (`reviewer@hagzy.app` / `123456`)
   - **Data Safety:** Name, Email, Phone, Approximate Location; Account deletion URL `https://hagzy.shop/delete-account.html` + in-app deletion
   - **Content Rating**, **Target Audience** (`16+ / 18+`), and **Ads** (`No ads`)
6. Click **Save → Next → Send for review**.

---

## 4. 🍎 Upload to Apple App Store Connect (iOS via GitHub Actions `macos-latest`)

Because Xcode requires macOS, this repo includes [`.github/workflows/ios-appstore.yml`](.github/workflows/ios-appstore.yml) to compile, sign, and upload directly to App Store Connect from Windows.

### One-Time Setup in Apple Developer & App Store Connect
1. **Register Bundle ID** in [Apple Developer Portal](https://developer.apple.com/account/resources/identifiers/list):
   - Identifier: `com.hagzy.app`
   - Capabilities: enable **Sign in with Apple** (matches `ios/Runner/Runner.entitlements`).
2. **Create App Record** in [App Store Connect](https://appstoreconnect.apple.com/apps) with Bundle ID `com.hagzy.app`.
3. **Create Apple Distribution Certificate (`.p12`)**:
   - Create an **Apple Distribution** certificate in Apple Developer Portal and export it with its private key as `dist_cert.p12` (protected with a password).
4. **Create App Store Provisioning Profile (`.mobileprovision`)**:
   - Type: **App Store Connect** → App ID: `com.hagzy.app` → select your Apple Distribution certificate → download `Hagzy_AppStore.mobileprovision`.
5. **Create App Store Connect API Key (`.p8`)**:
   - App Store Connect → **Users and Access → Integrations → App Store Connect API → Team Keys → "+"** (Role: **App Manager**).
   - Note the **Issuer ID**, **Key ID**, and download `AuthKey_<KEY_ID>.p8`.

### Encode Files to Base64 on Windows PowerShell
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\dist_cert.p12")) | Set-Clipboard
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\Hagzy_AppStore.mobileprovision")) | Set-Clipboard
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\AuthKey_XXXXXX.p8")) | Set-Clipboard
```

### Add the 7 GitHub Repository Secrets
In GitHub (`HEGAZYYYY/hagzy-app`) → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret Name | Value |
| :--- | :--- |
| `APPLE_DISTRIBUTION_CERT_BASE64` | Base64 of `dist_cert.p12` |
| `APPLE_DISTRIBUTION_CERT_PASSWORD` | Password of `dist_cert.p12` |
| `APPLE_PROVISIONING_PROFILE_BASE64` | Base64 of `Hagzy_AppStore.mobileprovision` |
| `APPLE_TEAM_ID` | Your 10-character Apple Developer Team ID |
| `APP_STORE_CONNECT_API_KEY_ID` | App Store Connect API Key ID |
| `APP_STORE_CONNECT_ISSUER_ID` | App Store Connect Issuer UUID |
| `APP_STORE_CONNECT_API_PRIVATE_KEY_BASE64` | Base64 of `AuthKey_<KEY_ID>.p8` |

### Trigger the Upload
1. In GitHub → **Actions → Upload iOS to Apple App Store Connect → Run workflow** (`main` branch).
2. Leave `build_name` and `build_number` blank for `1.0.0+1` (or set `build_number: 2` for subsequent uploads).
3. Wait ~10–12 minutes for the build to appear in **App Store Connect → TestFlight → Builds**.
4. In App Store Connect → **App Store tab → 1.0 Prepare for Submission**:
   - Attach the uploaded build.
   - Upload screenshots (6.9" / 6.7" iPhone required), description, keywords, Support URL, and Privacy Policy URL.
   - Paste the Reviewer Notes from Section 1 into **App Review Information → Notes** (and enter `reviewer@hagzy.app` / `123456` in Sign-in Information).
   - Click **Add for Review → Submit to App Review**.

---

## 5. 🧪 Quality & Verification Baseline
* `node scripts/release_preflight.mjs --full`: unified preflight + full test/analyze/parity gate
* `flutter analyze`: **0 issues**
* `flutter test`: **120 / 120 passing** (including WCAG AA dark-mode contrast checks, responsive LTR/RTL viewport checks, adaptive modal tests, and reviewer login + account deletion tests)
* `npm test --prefix server`: **50 / 50 passing**
* `node scripts/check_route_parity.js`: **49 / 49 client routes verified**
* Legacy `AlertDialog(` count in `lib/`: **0**
