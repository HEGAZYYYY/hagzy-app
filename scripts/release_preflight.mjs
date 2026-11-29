import { spawnSync } from 'node:child_process';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const args = new Set(process.argv.slice(2));
const OFFLINE = args.has('--offline');
const RUN_FULL = args.has('--full');

let passes = 0;
let warnings = 0;
let failures = 0;

function pass(label, detail = '') {
  passes += 1;
  console.log(`  [PASS] ${label}${detail ? ` — ${detail}` : ''}`);
}

function warn(label, detail = '') {
  warnings += 1;
  console.log(`  [WARN] ${label}${detail ? ` — ${detail}` : ''}`);
}

function fail(label, detail = '') {
  failures += 1;
  console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
}

function readText(relPath) {
  const full = path.join(ROOT, relPath);
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
}

function readPngMetadata(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  const buf = fs.readFileSync(full);
  // PNG magic + IHDR chunk
  if (buf.length < 26 || buf.toString('hex', 0, 8) !== '89504e470d0a1a0a') {
    return { valid: false };
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25]; // 2 = RGB (no alpha), 6 = RGBA
  return { valid: true, width, height, colorType, hasAlpha: colorType === 4 || colorType === 6 };
}

console.log('=== Hagzy App Store & Google Play Release Preflight ===\n');

// 1. Version & Identifiers
console.log('1. Identifiers & Versioning');
const pubspec = readText('pubspec.yaml');
const verMatch = pubspec?.match(/^version:\s*([0-9]+\.[0-9]+\.[0-9]+)\+([0-9]+)/m);
if (verMatch) {
  pass('pubspec.yaml version', `${verMatch[1]}+${verMatch[2]}`);
} else {
  fail('pubspec.yaml version', 'Missing valid X.Y.Z+N version string');
}

const gradle = readText('android/app/build.gradle.kts');
if (gradle?.includes('applicationId = "com.hagzy.app"') && gradle?.includes('namespace = "com.hagzy.app"')) {
  pass('Android applicationId/namespace', 'com.hagzy.app');
} else {
  fail('Android applicationId/namespace', 'Expected com.hagzy.app in android/app/build.gradle.kts');
}
if (gradle?.includes('isMinifyEnabled = true') && gradle?.includes('isShrinkResources = true')) {
  pass('Android R8 minification & resource shrinking', 'enabled');
} else {
  warn('Android R8 minification', 'isMinifyEnabled / isShrinkResources not both true');
}

const pbxproj = readText('ios/Runner.xcodeproj/project.pbxproj');
if (pbxproj?.includes('PRODUCT_BUNDLE_IDENTIFIER = com.hagzy.app;') && pbxproj?.includes('IPHONEOS_DEPLOYMENT_TARGET = 15.0;')) {
  pass('iOS Bundle ID & Deployment Target', 'com.hagzy.app / iOS 15.0');
} else {
  fail('iOS Bundle ID & Deployment Target', 'Verify com.hagzy.app and 15.0 in project.pbxproj');
}

// 2. Platform Compliance & Signing Files
console.log('\n2. Platform Compliance, Signing & CI');
const infoPlist = readText('ios/Runner/Info.plist');
for (const key of ['ITSAppUsesNonExemptEncryption', 'NSLocationWhenInUseUsageDescription', 'NSAllowsArbitraryLoads', 'GIDClientID']) {
  if (infoPlist?.includes(`<key>${key}</key>`)) {
    pass(`iOS Info.plist: ${key}`);
  } else {
    fail(`iOS Info.plist: ${key}`, 'Missing required key');
  }
}

const privacyManifest = readText('ios/Runner/PrivacyInfo.xcprivacy');
if (privacyManifest?.includes('NSPrivacyTracking') && privacyManifest?.includes('CA92.1')) {
  pass('iOS PrivacyInfo.xcprivacy', 'Tracking=false, UserDefaults CA92.1 declared');
} else {
  fail('iOS PrivacyInfo.xcprivacy', 'Missing or incomplete privacy manifest');
}

const entitlements = readText('ios/Runner/Runner.entitlements');
if (entitlements?.includes('com.apple.developer.applesignin')) {
  pass('iOS Runner.entitlements', 'Sign in with Apple enabled');
} else {
  fail('iOS Runner.entitlements', 'Missing Sign in with Apple entitlement');
}

const releaseXcconfig = readText('ios/Flutter/Release.xcconfig');
if (releaseXcconfig && releaseXcconfig.endsWith('\n')) {
  pass('ios/Flutter/Release.xcconfig', 'Ends with newline for safe CI append');
} else {
  fail('ios/Flutter/Release.xcconfig', 'Missing trailing newline (breaks CI signing append)');
}

const manifest = readText('android/app/src/main/AndroidManifest.xml');
if (manifest?.includes('android:usesCleartextTraffic="false"')) {
  pass('Android cleartext traffic disabled', 'usesCleartextTraffic="false"');
} else {
  fail('Android cleartext traffic', 'Must set android:usesCleartextTraffic="false"');
}
if (manifest?.includes('android:host="hagzy.shop"')) {
  pass('Android App Links host', 'hagzy.shop configured');
} else {
  warn('Android App Links host', 'hagzy.shop not found in AndroidManifest.xml');
}

if (fs.existsSync(path.join(ROOT, 'android/key.properties')) && fs.existsSync(path.join(ROOT, 'android/app/upload-keystore.jks'))) {
  pass('Android local upload keystore', 'android/key.properties & upload-keystore.jks present');
} else if (process.env.CI) {
  warn('Android local upload keystore', 'Not checked into git (expected in CI; relies on ANDROID_KEYSTORE_BASE64 secret)');
} else {
  warn('Android local upload keystore', 'Missing android/key.properties or android/app/upload-keystore.jks');
}

for (const wf of ['.github/workflows/ios-appstore.yml', '.github/workflows/android-playstore.yml', '.github/workflows/build.yml']) {
  if (fs.existsSync(path.join(ROOT, wf))) {
    pass(`Workflow present: ${wf}`);
  } else {
    fail(`Workflow missing: ${wf}`);
  }
}

// 3. Store Visual Assets
console.log('\n3. Store Icons & Screenshots');
for (const iconPath of [
  'ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-1024x1024@1x.png',
  'store_assets/app_store/app_icon_1024x1024.png',
]) {
  const meta = readPngMetadata(iconPath);
  if (!meta?.valid) {
    fail(`App Store Icon: ${iconPath}`, 'Missing or invalid PNG');
  } else if (meta.width !== 1024 || meta.height !== 1024) {
    fail(`App Store Icon: ${iconPath}`, `Expected 1024x1024, got ${meta.width}x${meta.height}`);
  } else if (meta.hasAlpha) {
    fail(`App Store Icon: ${iconPath}`, 'Contains alpha channel (Apple rejects icons with alpha)');
  } else {
    pass(`App Store Icon: ${iconPath}`, '1024x1024 opaque RGB PNG');
  }
}

const playIcon = readPngMetadata('store_assets/google_play/app_icon_512x512.png');
if (playIcon?.valid && playIcon.width === 512 && playIcon.height === 512) {
  pass('Google Play Icon', '512x512 PNG');
} else {
  fail('Google Play Icon', 'Missing or wrong dimensions (expected 512x512)');
}

const featureGraphic = readPngMetadata('store_assets/google_play/feature_graphic_1024x500.png');
if (featureGraphic?.valid && featureGraphic.width === 1024 && featureGraphic.height === 500) {
  pass('Google Play Feature Graphic', '1024x500 PNG');
} else {
  fail('Google Play Feature Graphic', 'Missing or wrong dimensions (expected 1024x500)');
}

const iosShotDir = path.join(ROOT, 'store_assets/app_store/iphone_6_9');
const iosShots = fs.existsSync(iosShotDir) ? fs.readdirSync(iosShotDir).filter((f) => f.endsWith('.png')) : [];
if (iosShots.length >= 3) {
  let bad = [];
  for (const s of iosShots) {
    const m = readPngMetadata(`store_assets/app_store/iphone_6_9/${s}`);
    if (!m?.valid || m.width !== 1320 || m.height !== 2868 || m.hasAlpha) {
      bad.push(`${s}(${m?.width}x${m?.height},alpha=${m?.hasAlpha})`);
    }
  }
  if (bad.length === 0) {
    pass('App Store iPhone 6.9" Screenshots', `${iosShots.length} PNGs @ 1320x2868 opaque RGB`);
  } else {
    fail('App Store iPhone 6.9" Screenshots', `Invalid files: ${bad.join(', ')}`);
  }
} else {
  fail('App Store iPhone 6.9" Screenshots', 'Need at least 3 PNGs in store_assets/app_store/iphone_6_9/');
}

const playPhoneDir = path.join(ROOT, 'store_assets/google_play/phone');
const playShots = fs.existsSync(playPhoneDir) ? fs.readdirSync(playPhoneDir).filter((f) => f.endsWith('.png')) : [];
if (playShots.length >= 2) {
  pass('Google Play Phone Screenshots', `${playShots.length} PNGs present`);
} else {
  fail('Google Play Phone Screenshots', 'Missing phone screenshots');
}

// 4. Legal & Domain Consistency Check
console.log('\n4. Legal Docs & Live Domain Consistency');
for (const doc of ['web/privacy.html', 'web/terms.html', 'web/delete-account.html']) {
  if (fs.existsSync(path.join(ROOT, doc))) {
    pass(`Legal page present: ${doc}`);
  } else {
    fail(`Legal page missing: ${doc}`);
  }
}

const renderYaml = readText('render.yaml');
if (renderYaml?.includes('source: /privacy') && renderYaml?.includes('source: /delete-account')) {
  pass('render.yaml legal rewrites', '/privacy, /terms, /delete-account configured');
} else {
  warn('render.yaml legal rewrites', 'Add explicit /privacy, /terms, /delete-account rewrites');
}

if (!OFFLINE) {
  for (const url of [
    'https://hagzy.shop',
    'https://hagzy.shop/privacy.html',
    'https://hagzy.shop/terms.html',
    'https://hagzy.shop/delete-account.html',
  ]) {
    try {
      const resp = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(8000) });
      if (resp.ok) {
        pass(`Live URL reachable (${resp.status})`, url);
      } else {
        fail(`Live URL status ${resp.status}`, url);
      }
    } catch (err) {
      fail(`Live URL unreachable`, `${url} (${err.message})`);
    }
  }

  try {
    const mxShop = await dns.resolveMx('hagzy.shop');
    if (mxShop.length > 0) {
      pass('MX records for hagzy.shop', mxShop.map((m) => m.exchange).join(', '));
    } else {
      warn('MX records for hagzy.shop', 'None found');
    }
  } catch {
    warn('MX records for hagzy.shop', 'DNS lookup failed');
  }

  const supportEmailFiles = [
    'web/privacy.html',
    'web/terms.html',
    'web/delete-account.html',
    'lib/widgets/hagzy_components.dart',
    'store_assets/app_store/app_store_listing_copy.md',
  ];
  const deadSupportRefs = supportEmailFiles.filter((rel) =>
    (readText(rel) || '').includes('support@hagzy.app'),
  );
  if (deadSupportRefs.length === 0) {
    pass('Support email unified on support@hagzy.shop');
  } else {
    warn(
      'Legacy support@hagzy.app reference found',
      `${deadSupportRefs.join(', ')} (hagzy.app has no MX records)`,
    );
  }
}

// 5. Optional full verification gates (--full)
if (RUN_FULL) {
  console.log('\n5. Code & Test Gates (--full)');
  const commands = [
    ['Route parity check', 'node scripts/check_route_parity.js'],
    ['Server tests', 'npm test --prefix server'],
    ['Flutter analyze', 'flutter analyze'],
    ['Flutter tests', 'flutter test --reporter compact'],
  ];
  for (const [name, fullCmd] of commands) {
    const res = spawnSync(fullCmd, { cwd: ROOT, stdio: 'pipe', encoding: 'utf8', shell: true });
    if (res.status === 0) {
      pass(name);
    } else {
      fail(name, (res.stderr || res.stdout || '').trim().split('\n').slice(-5).join(' | '));
    }
  }
}

console.log(`\nSummary: ${passes} passed, ${warnings} warnings, ${failures} failed.`);
if (failures > 0) process.exit(1);
