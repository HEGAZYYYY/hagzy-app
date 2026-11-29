# Hagzy Store Release Rules

- Never commit private signing keys, certificates, provisioning profiles, or service account JSON files (`.p12`, `.p8`, `.mobileprovision`, `.jks`, `key.properties`, `play-service-account.json`) to Git or print secret values in output.
- Never publish or bundle `android_payment_gateway/` (internal merchant SMS/notification listener APK) for Google Play or Apple App Store.
- Never build or upload a debug-signed Android `.aab` for Google Play; always enforce `-PrequireReleaseSigning=true`.
- Keep `com.hagzy.app`, `https://hagzy.shop` live legal/deep-link URLs, `reviewer@hagzy.app` / `123456` demo login, guest browsing, and in-app account deletion intact across every release.
- Always run `node scripts/release_preflight.mjs --full` after release edits and report exact verified results.
