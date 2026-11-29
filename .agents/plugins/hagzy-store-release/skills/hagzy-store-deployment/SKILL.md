---
name: hagzy-store-deployment
description: >-
  End-to-end deployment runbook for Hagzy (com.hagzy.app) to Apple App Store Connect
  and Google Play Console. Use when running release preflight checks, bumping versions,
  regenerating App Store screenshots, building signed AAB/IPA artifacts, troubleshooting
  signing or store rejections, or triggering store CI/CD workflows.
---

# Hagzy App Store & Google Play Deployment Runbook

Follow this procedure whenever preparing, verifying, or shipping a Hagzy mobile release.

## 1. Run Preflight & Quality Gates
Run the automated preflight script (checks identifiers, signing files, icons/alpha channels, screenshot dimensions, legal URLs, DNS/MX, route parity, server tests, `flutter analyze`, and `flutter test`):

```powershell
node scripts/release_preflight.mjs --full
```

Use `node scripts/release_preflight.mjs --offline` in air-gapped CI environments.

## 2. Version Bump (When Preparing a New Release Upload)
1. Inspect `pubspec.yaml` (`version: X.Y.Z+N`).
2. Increment build number `+N` for every App Store Connect / Google Play upload (both platforms reject duplicate build numbers / `versionCode`s).
3. Update "What's New" / release notes in:
   - `store_assets/app_store/app_store_listing_copy.md`
   - `store_assets/google_play/google_play_listing_copy.md`

## 3. Refresh Store Screenshots (If UI Changed)
- Update phone captures in `store_assets/google_play/phone/01_*.png` – `07_*.png` (`1080x1920`).
- Regenerate alpha-free iPhone 6.9" (`1320x2868` 24-bit RGB) App Store screenshots:
  ```powershell
  node scripts/generate_appstore_screenshots.mjs
  ```

## 4. Deploy to Google Play Console (`.aab`)
### Option A — Automated GitHub Actions Upload
Trigger `.github/workflows/android-playstore.yml` (`Actions -> Upload Android to Google Play Console -> Run workflow`):
- Choose `track` (`internal` first for validation/closed testing, then `production`), `release_status` (`draft` or `completed`), and optional `build_name` / `build_number`.
- Requires 5 GitHub Repository Secrets:
  - `ANDROID_KEYSTORE_BASE64` (base64 of `android/app/upload-keystore.jks`)
  - `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `ANDROID_STORE_PASSWORD`
  - `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` (unless `skip_upload=true`)

### Option B — Local Signed Build on Windows
```powershell
flutter build appbundle --release `
  --android-project-arg=requireReleaseSigning=true `
  --dart-define=HAGZY_API_URL=https://qgimngblsrfgzavuxpde.supabase.co/functions/v1/hagzy-api
```
Upload `build/app/outputs/bundle/release/app-release.aab` in Google Play Console.

## 5. Deploy to Apple App Store Connect (`.ipa`)
Because Xcode requires macOS, trigger `.github/workflows/ios-appstore.yml` (`Actions -> Upload iOS to Apple App Store Connect -> Run workflow` on `main`):
- Requires 7 GitHub Repository Secrets (see `APP_STORE_PLAY_DEPLOYMENT_GUIDE.md` Section 4):
  `APPLE_DISTRIBUTION_CERT_BASE64`, `APPLE_DISTRIBUTION_CERT_PASSWORD`, `APPLE_PROVISIONING_PROFILE_BASE64`, `APPLE_TEAM_ID`, `APP_STORE_CONNECT_API_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID`, `APP_STORE_CONNECT_API_PRIVATE_KEY_BASE64`.
- Wait ~10–12 minutes for TestFlight processing, attach the build in App Store Connect, verify screenshots/metadata, paste Reviewer Notes (`reviewer@hagzy.app` / `123456`), and submit for review.

## 6. Reference Files
- Full store checklist & reviewer notes: [APP_STORE_PLAY_DEPLOYMENT_GUIDE.md](../../../../APP_STORE_PLAY_DEPLOYMENT_GUIDE.md)
- Android Play CI workflow: [.github/workflows/android-playstore.yml](../../../../.github/workflows/android-playstore.yml)
- iOS App Store CI workflow: [.github/workflows/ios-appstore.yml](../../../../.github/workflows/ios-appstore.yml)
- Preflight script: [scripts/release_preflight.mjs](../../../../scripts/release_preflight.mjs)
