import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'store_assets', 'google_play', 'phone');
const OUT_DIR = path.join(ROOT, 'store_assets', 'app_store', 'iphone_6_9');
const TMP_DIR = path.join(ROOT, 'build', 'tmp_appstore_shots');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);

const browserExe = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!browserExe) {
  console.error('Could not find Chrome or Edge executable for screenshot rendering.');
  process.exit(1);
}

const SLIDES = [
  {
    file: '01_explore_light.png',
    mode: 'light',
    headline: "Book Egypt's Best Venues",
    sub: 'Padel, football, salons & escape rooms near you',
    topColor: '#F7F5F0',
    botColor: '#E6E4DE',
  },
  {
    file: '02_booking_slots_dark.png',
    mode: 'dark',
    headline: 'Live Availability & Pricing',
    sub: 'Pick your room, squad size & time slot in seconds',
    topColor: '#121110',
    botColor: '#0B0B0A',
  },
  {
    file: '03_bookings_dark.png',
    mode: 'dark',
    headline: 'Track Every Reservation',
    sub: 'Instant confirmation & 10-min wallet grace refunds',
    topColor: '#121110',
    botColor: '#0B0B0A',
  },
  {
    file: '04_qr_pass_dark.png',
    mode: 'dark',
    headline: 'Digital QR Check-In Pass',
    sub: 'Walk straight in without paper receipts or waiting',
    topColor: '#080707',
    botColor: '#060505',
  },
  {
    file: '05_passport_wallet.png',
    mode: 'dark',
    headline: 'Hagzy Wallet & Passport',
    sub: 'Earn reliability perks & unlock loyalty rewards',
    topColor: '#121110',
    botColor: '#0B0B0A',
  },
  {
    file: '06_arabic_rtl_dark.png',
    mode: 'dark',
    headline: 'Full Arabic & Dark Mode',
    sub: 'Native RTL interface crafted for comfort',
    topColor: '#121110',
    botColor: '#0B0B0A',
  },
  {
    file: '07_partner_portal.png',
    mode: 'dark',
    headline: 'Built-In Partner Portal',
    sub: 'Manage venues, POS timeline & QR check-ins',
    topColor: '#121110',
    botColor: '#0B0B0A',
  },
];

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

// Step 1: Extract clean inner UI captures (716x1562 inside 1080x1920 Google Play frame)
const cropScript = `
Add-Type -AssemblyName System.Drawing
$srcDir = '${SRC_DIR.replace(/'/g, "''")}'
$tmpDir = '${TMP_DIR.replace(/'/g, "''")}'
Get-ChildItem -Path $srcDir -Filter '*.png' | ForEach-Object {
  $src = [System.Drawing.Bitmap]::FromFile($_.FullName)
  $rect = New-Object System.Drawing.Rectangle(182, 284, 716, 1562)
  $crop = $src.Clone($rect, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $dst = Join-Path $tmpDir ('crop_' + $_.Name)
  $crop.Save($dst, [System.Drawing.Imaging.ImageFormat]::Png)
  $crop.Dispose()
  $src.Dispose()
}
`;
execFileSync('powershell', ['-NoProfile', '-Command', cropScript], { stdio: 'inherit' });

function buildSlideHtml(slide, cropUri) {
  const isLight = slide.mode === 'light';
  const bgStyle = isLight
    ? 'background: radial-gradient(circle at 50% 0%, #FFFFFF 0%, #F7F5F0 52%, #EFECE4 100%);'
    : 'background: radial-gradient(ellipse 80% 42% at 50% 10%, rgba(232, 56, 28, 0.22) 0%, rgba(18, 17, 16, 0.96) 55%, #0D0C0B 100%), #0D0C0B;';
  const titleColor = isLight ? '#171614' : '#FAF8F4';
  const subColor = isLight ? '#6B655C' : '#BEB7AD';
  const statusInk = slide.mode === 'light' ? '#171614' : '#F5F2EB';
  const homeBarColor = slide.mode === 'light' ? 'rgba(23, 22, 20, 0.28)' : 'rgba(245, 242, 235, 0.34)';
  const bezelGradient = isLight
    ? 'linear-gradient(145deg, #2D2A27 0%, #171614 48%, #262320 100%)'
    : 'linear-gradient(145deg, #433F3A 0%, #1F1D1B 45%, #34302C 100%)';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1320px;
    height: 2868px;
    overflow: hidden;
    ${bgStyle}
    font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .canvas {
    width: 1320px;
    height: 2868px;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 82px 72px 0;
  }
  .accent-bar {
    width: 92px;
    height: 9px;
    border-radius: 999px;
    background: #E8381C;
    margin-bottom: 34px;
  }
  h1 {
    color: ${titleColor};
    font-size: 70px;
    font-weight: 800;
    letter-spacing: -1.6px;
    line-height: 1.12;
    text-align: center;
    margin-bottom: 18px;
  }
  .sub {
    color: ${subColor};
    font-size: 35px;
    font-weight: 500;
    line-height: 1.35;
    text-align: center;
    max-width: 1020px;
    margin-bottom: 50px;
  }
  .iphone-outer {
    width: 1060px;
    height: 2418px;
    border-radius: 132px;
    padding: 24px;
    background: ${bezelGradient};
    box-shadow:
      0 52px 120px rgba(0, 0, 0, ${isLight ? '0.24' : '0.68'}),
      0 0 0 3px ${isLight ? 'rgba(23,22,20,0.16)' : 'rgba(255,255,255,0.14)'},
      inset 0 0 0 3px rgba(255,255,255,0.08);
    position: relative;
  }
  .iphone-screen {
    width: 100%;
    height: 100%;
    border-radius: 108px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    background: ${slide.topColor};
    position: relative;
  }
  .status-bar {
    height: 104px;
    width: 100%;
    background: ${slide.topColor};
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 72px 0;
    position: relative;
    flex-shrink: 0;
  }
  .time {
    color: ${statusInk};
    font-size: 30px;
    font-weight: 700;
    letter-spacing: -0.4px;
  }
  .dynamic-island {
    position: absolute;
    left: 50%;
    top: 26px;
    transform: translateX(-50%);
    width: 254px;
    height: 66px;
    border-radius: 999px;
    background: #080808;
    box-shadow: inset 0 0 0 2px rgba(255,255,255,0.06);
  }
  .status-icons {
    display: flex;
    align-items: center;
    gap: 14px;
    color: ${statusInk};
  }
  .app-viewport {
    flex: 1;
    width: 100%;
    overflow: hidden;
    background: ${slide.topColor};
    display: flex;
    align-items: stretch;
    justify-content: center;
  }
  .app-viewport img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    object-position: top center;
    display: block;
  }
  .home-area {
    height: 58px;
    width: 100%;
    background: ${slide.botColor};
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .home-indicator {
    width: 344px;
    height: 11px;
    border-radius: 999px;
    background: ${homeBarColor};
    margin-top: 8px;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="accent-bar"></div>
    <h1>${slide.headline}</h1>
    <p class="sub">${slide.sub}</p>
    <div class="iphone-outer">
      <div class="iphone-screen">
        <div class="status-bar">
          <span class="time">9:41</span>
          <div class="dynamic-island"></div>
          <div class="status-icons">
            <svg width="36" height="24" viewBox="0 0 18 12" fill="currentColor">
              <rect x="0" y="8" width="3" height="4" rx="1"/>
              <rect x="4.5" y="5.5" width="3" height="6.5" rx="1"/>
              <rect x="9" y="3" width="3" height="9" rx="1"/>
              <rect x="13.5" y="0" width="3" height="12" rx="1"/>
            </svg>
            <svg width="32" height="24" viewBox="0 0 16 12" fill="none">
              <path d="M8 10.5a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Z" fill="currentColor"/>
              <path d="M4.8 7.6a4.5 4.5 0 0 1 6.4 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
              <path d="M2.2 5a8.2 8.2 0 0 1 11.6 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
            </svg>
            <svg width="52" height="25" viewBox="0 0 26 13" fill="none">
              <rect x="1" y="1" width="21" height="11" rx="3" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.5"/>
              <rect x="2.8" y="2.8" width="17.4" height="7.4" rx="1.6" fill="currentColor"/>
              <path d="M23.5 4.5v4a1.5 1.5 0 0 0 0-4Z" fill="currentColor" fill-opacity="0.5"/>
            </svg>
          </div>
        </div>
        <div class="app-viewport">
          <img src="${cropUri}" alt="${slide.headline}" />
        </div>
        <div class="home-area">
          <div class="home-indicator"></div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

// Step 2: Render each slide via headless browser at exact 1320x2868
for (const slide of SLIDES) {
  const cropPath = path.join(TMP_DIR, `crop_${slide.file}`);
  const htmlPath = path.join(TMP_DIR, `${slide.file.replace('.png', '.html')}`);
  const rawShotPath = path.join(TMP_DIR, `raw_${slide.file}`);
  const cropUri = pathToFileURL(cropPath).href;

  fs.writeFileSync(htmlPath, buildSlideHtml(slide, cropUri), 'utf8');

  const res = spawnSync(
    browserExe,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--window-size=1320,2868',
      '--virtual-time-budget=3000',
      `--screenshot=${rawShotPath}`,
      pathToFileURL(htmlPath).href,
    ],
    { stdio: 'pipe', encoding: 'utf8' }
  );

  if (res.status !== 0 || !fs.existsSync(rawShotPath)) {
    console.error(`Failed rendering ${slide.file}:`, res.stderr || res.stdout);
    process.exit(1);
  }
  console.log(`Rendered ${slide.file}`);
}

// Step 3: Strip alpha channel (Format24bppRgb) and verify exact 1320x2868 dimensions
const finalizeScript = `
Add-Type -AssemblyName System.Drawing
$tmpDir = '${TMP_DIR.replace(/'/g, "''")}'
$outDir = '${OUT_DIR.replace(/'/g, "''")}'
Get-ChildItem -Path $tmpDir -Filter 'raw_*.png' | ForEach-Object {
  $name = $_.Name.Substring(4)
  $src = [System.Drawing.Bitmap]::FromFile($_.FullName)
  $rgb = New-Object System.Drawing.Bitmap(1320, 2868, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($rgb)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($src, 0, 0, 1320, 2868)
  $g.Dispose()
  $outPath = Join-Path $outDir $name
  $rgb.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $rgb.Dispose()
  $src.Dispose()
  Write-Output ("Saved " + $outPath + " (1320x2868 24bppRgb)")
}
`;
execFileSync('powershell', ['-NoProfile', '-Command', finalizeScript], { stdio: 'inherit' });

fs.rmSync(TMP_DIR, { recursive: true, force: true });
console.log('Done! Generated all 7 App Store 6.9" screenshots in store_assets/app_store/iphone_6_9/');
