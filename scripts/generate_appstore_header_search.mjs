import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'build', 'tmp_raw_screens');
const OUT_DIR = path.join(ROOT, 'store_assets', 'app_store', 'header_search');
const TMP_DIR = path.join(ROOT, 'build', 'tmp_header_search');
const PROFILE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hagzy-hs-'));

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);

const browserExe = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!browserExe) {
  console.error('Could not find Chrome or Edge executable.');
  process.exit(1);
}
if (!fs.existsSync(path.join(RAW_DIR, '01_home_light.png'))) {
  console.error('Missing build/tmp_raw_screens/. Run `node scripts/capture_store_screens.mjs` first.');
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

const rawUri = (name) => pathToFileURL(path.join(RAW_DIR, name)).href;
const pickRaw = (...names) => names.find((n) => fs.existsSync(path.join(RAW_DIR, n))) || names[0];

// Apple Official Product Page Header (21:9): 3840 x 1646
// Art Safe Area: 1646 x 661 at x: 1097, y: 493
function buildHeaderHtml({ isRtl }) {
  const w = 3840;
  const h = 1646;
  const heroRaw = isRtl ? pickRaw('ar_01_home_light.png', '01_home_light.png') : '01_home_light.png';
  const backRaw = isRtl ? pickRaw('ar_03_booking_slots_dark.png', '03_booking_slots_dark.png') : '03_booking_slots_dark.png';
  const fontFamily = isRtl
    ? "'Readex Pro', 'Plus Jakarta Sans', Tahoma, sans-serif"
    : "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";

  return `<!DOCTYPE html>
<html lang="${isRtl ? 'ar' : 'en'}" dir="${isRtl ? 'rtl' : 'ltr'}">
<head>
<meta charset="UTF-8" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Readex+Pro:wght@500;600;700&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${w}px; height: ${h}px; overflow: hidden;
    background: #141311;
    font-family: ${fontFamily};
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }
  .canvas {
    position: relative; width: ${w}px; height: ${h}px;
    background:
      radial-gradient(ellipse 1600px 1100px at ${isRtl ? '38%' : '62%'} 50%, rgba(232,56,28,0.34) 0%, rgba(232,56,28,0.10) 42%, transparent 72%),
      radial-gradient(ellipse 1400px 900px at ${isRtl ? '82%' : '18%'} 18%, rgba(255,91,63,0.16) 0%, transparent 65%),
      linear-gradient(125deg, #100F0D 0%, #191614 48%, #12100E 100%);
  }
  .bg-geo { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; }

  /* Subtle ambient architectural wings outside the safe area (never vital content) */
  .wing-glow {
    position: absolute; z-index: 1; pointer-events: none;
    border-radius: 50%; filter: blur(90px); opacity: 0.45;
  }

  /* Strict Apple Safe Zone: x: 1097, y: 493, width: 1646, height: 661
     We center our primary visual composition cleanly inside x: 1125..2715, y: 460..1185
     with all text strictly inside x: 1130..2710, y: 505..1140 so ZERO characters ever clip on iPhone portrait! */
  .safe-stage {
    position: absolute;
    left: 1120px; top: 470px;
    width: 1600px; height: 706px;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 64px;
  }
  .copy {
    flex: 1;
    max-width: 820px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
  }
  .brand-row {
    display: inline-flex; align-items: center; gap: 20px;
    margin-bottom: 28px;
  }
  .brand-mark {
    width: 68px; height: 68px; border-radius: 18px;
    background: #F7F5F0;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 12px 30px rgba(0,0,0,0.45);
    flex-shrink: 0;
  }
  .brand-name {
    font-size: ${isRtl ? '54px' : '50px'};
    font-weight: ${isRtl ? 700 : 800};
    color: #FAF8F4;
    letter-spacing: ${isRtl ? '0px' : '-1.4px'};
  }
  .brand-dot { color: #E8381C; }
  h1 {
    color: #FAF8F4;
    font-size: ${isRtl ? '96px' : '102px'};
    font-weight: ${isRtl ? 700 : 800};
    line-height: ${isRtl ? 1.22 : 1.02};
    letter-spacing: ${isRtl ? '-0.5px' : '-3px'};
  }
  .accent { color: #FF5B3F; }
  .sub {
    margin-top: ${isRtl ? '30px' : '24px'};
    color: #CFC8BD;
    font-size: ${isRtl ? '34px' : '33px'};
    font-weight: 500;
    letter-spacing: ${isRtl ? '0px' : '-0.2px'};
  }
  .pills {
    margin-top: 32px;
    display: flex; flex-wrap: nowrap; gap: 14px;
  }
  .pill {
    background: rgba(250,248,244,0.08);
    border: 1.5px solid rgba(250,248,244,0.16);
    color: #F3EEE6;
    font-size: ${isRtl ? '25px' : '24px'};
    font-weight: 600;
    padding: 12px 24px;
    border-radius: 999px;
    white-space: nowrap;
  }
  .pill.hot {
    background: #E8381C;
    border-color: #FF6B52;
    color: #FFFFFF;
  }

  .phones {
    position: relative;
    width: 680px;
    height: 700px;
    flex-shrink: 0;
  }
  .device {
    position: absolute;
    border-radius: 56px;
    padding: 12px;
    background: linear-gradient(150deg, #4E4943 0%, #1F1C19 52%, #3A3530 100%);
    box-shadow: 0 38px 90px rgba(0,0,0,0.68), 0 0 0 2px rgba(255,255,255,0.16);
  }
  .device-inner {
    border-radius: 45px;
    overflow: hidden;
    background: #121110;
  }
  .device-inner img {
    display: block; width: 100%; height: auto;
  }
  .device.back {
    width: 316px;
    top: 42px;
    ${isRtl ? 'left: 16px; transform: rotate(-6deg);' : 'right: 16px; transform: rotate(6deg);'}
    opacity: 0.94;
    z-index: 1;
  }
  .device.front {
    width: 348px;
    top: 6px;
    ${isRtl ? 'right: 26px; transform: rotate(2.5deg);' : 'left: 26px; transform: rotate(-2.5deg);'}
    z-index: 2;
  }
</style>
</head>
<body>
  <div class="canvas">
    <svg class="bg-geo" viewBox="0 0 ${w} ${h}" fill="none" xmlns="http://www.w3.org/2000/svg">
      <!-- Architectural full-bleed padel court geometry across all 21:9 -->
      <rect x="140" y="130" width="${w - 280}" height="${h - 260}" rx="64" stroke="rgba(255,255,255,0.06)" stroke-width="3"/>
      <line x1="${w * 0.5}" y1="130" x2="${w * 0.5}" y2="${h - 130}" stroke="rgba(255,255,255,0.05)" stroke-width="3"/>
      <line x1="140" y1="${h * 0.5}" x2="${w - 140}" y2="${h * 0.5}" stroke="rgba(232,56,28,0.14)" stroke-width="2.5"/>
      <circle cx="${w * 0.5}" cy="${h * 0.5}" r="420" stroke="rgba(255,255,255,0.055)" stroke-width="3"/>
      <circle cx="${isRtl ? 520 : w - 520}" cy="${h * 0.5}" r="540" stroke="rgba(232,56,28,0.16)" stroke-width="2.5"/>
      <circle cx="${isRtl ? w - 460 : 460}" cy="${h * 0.5}" r="360" stroke="rgba(255,255,255,0.045)" stroke-width="2.5"/>
      <!-- Crisp vermilion architectural accent lines on outer wings -->
      <line x1="0" y1="220" x2="880" y2="0" stroke="rgba(232,56,28,0.22)" stroke-width="3"/>
      <line x1="${w - 880}" y1="${h}" x2="${w}" y2="${h - 220}" stroke="rgba(232,56,28,0.22)" stroke-width="3"/>
    </svg>

    <div class="safe-stage">
      <div class="copy">
        <div class="brand-row">
          <div class="brand-mark">
            <svg width="42" height="42" viewBox="0 0 64 64" fill="none">
              <path d="M16 14V44C16 47.3137 18.6863 50 22 50H26" stroke="#161412" stroke-width="7" stroke-linecap="round"/>
              <path d="M16 32H38C41.3137 32 44 29.3137 44 26V14" stroke="#161412" stroke-width="7" stroke-linecap="round"/>
              <path d="M44 32V42C44 46.4183 40.4183 50 36 50H34" stroke="#161412" stroke-width="7" stroke-linecap="round"/>
              <circle cx="48" cy="48" r="6" fill="#E8381C"/>
            </svg>
          </div>
          <span class="brand-name">${isRtl ? 'حجزي' : 'Hagzy'}<span class="brand-dot">.</span></span>
        </div>
        <h1>
          ${
            isRtl
              ? 'احجز مكانك<br/>في <span class="accent">ثوانٍ.</span>'
              : 'Book any spot<br/>in <span class="accent">seconds.</span>'
          }
        </h1>
        <p class="sub">
          ${
            isRtl
              ? 'بادل · كرة قدم · صالونات · غرف هروب'
              : 'Padel · Football · Salons · Escape Rooms'
          }
        </p>
        <div class="pills">
          <span class="pill hot">${isRtl ? 'مواعيد لحظية' : 'Live Slots'}</span>
          <span class="pill">${isRtl ? 'بطاقة دخول QR' : 'Instant QR Pass'}</span>
          <span class="pill">${isRtl ? 'كل مصر' : 'All Egypt'}</span>
        </div>
      </div>

      <div class="phones">
        <div class="device back">
          <div class="device-inner">
            <img src="${rawUri(backRaw)}" />
          </div>
        </div>
        <div class="device front">
          <div class="device-inner" style="background:#F7F5F0;">
            <img src="${rawUri(heroRaw)}" />
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

// Apple Official Search Results Asset (3:2): 3840 x 2560
// Art Safe Area: 2168 x 1030 at x: 836, y: 765
function buildSearchResultsHtml({ isRtl }) {
  const w = 3840;
  const h = 2560;
  const leftRaw = isRtl ? pickRaw('ar_02_explore_light.png', '02_explore_light.png') : '02_explore_light.png';
  const centerRaw = isRtl ? pickRaw('ar_01_home_light.png', '01_home_light.png') : '01_home_light.png';
  const rightRaw = isRtl ? pickRaw('ar_04_qr_pass_dark.png', '04_qr_pass_dark.png') : '04_qr_pass_dark.png';
  const fontFamily = isRtl
    ? "'Readex Pro', 'Plus Jakarta Sans', Tahoma, sans-serif"
    : "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";

  return `<!DOCTYPE html>
<html lang="${isRtl ? 'ar' : 'en'}" dir="${isRtl ? 'rtl' : 'ltr'}">
<head>
<meta charset="UTF-8" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Readex+Pro:wght@500;600;700&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${w}px; height: ${h}px; overflow: hidden;
    background: #E8381C;
    font-family: ${fontFamily};
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }
  .canvas {
    position: relative; width: ${w}px; height: ${h}px;
    background:
      radial-gradient(ellipse 2200px 1500px at 50% 34%, #FF5538 0%, #E8381C 46%, #B4230D 100%);
  }
  /* Subtle warm obsidian vignette near bottom so iOS search card overlays read effortlessly */
  .bottom-scrim {
    position: absolute; left: 0; right: 0; bottom: 0; height: 760px;
    background: linear-gradient(180deg, rgba(20,16,14,0) 0%, rgba(20,16,14,0.48) 55%, rgba(16,14,12,0.82) 100%);
    z-index: 2;
  }
  .bg-geo { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; }

  /* Strict Apple Search Results Safe Area: x: 836, y: 765, width: 2168, height: 1030
     We keep all headline + 3-phone hero focal subject cleanly inside x: 860..2980, y: 760..1820 */
  .safe-stage {
    position: absolute;
    left: 860px; top: 735px;
    width: 2120px; height: 1120px;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 72px;
  }
  .copy {
    width: 880px;
    display: flex; flex-direction: column; align-items: flex-start;
  }
  .eyebrow {
    display: inline-flex; align-items: center; gap: 14px;
    background: rgba(20,16,14,0.28);
    border: 2px solid rgba(255,255,255,0.26);
    color: #FFFFFF;
    padding: 15px 30px;
    border-radius: 999px;
    font-size: ${isRtl ? '30px' : '27px'};
    font-weight: 700;
    letter-spacing: ${isRtl ? '0px' : '2px'};
    margin-bottom: 34px;
  }
  h1 {
    color: #FFFFFF;
    font-size: ${isRtl ? '114px' : '120px'};
    font-weight: ${isRtl ? 700 : 800};
    line-height: ${isRtl ? 1.22 : 1.02};
    letter-spacing: ${isRtl ? '-0.6px' : '-3.6px'};
  }
  .dark-ink { color: #161412; }
  .sub {
    margin-top: ${isRtl ? '34px' : '28px'};
    color: rgba(255,250,245,0.94);
    font-size: ${isRtl ? '40px' : '38px'};
    font-weight: 600;
    line-height: 1.35;
  }
  .chips {
    margin-top: 38px;
    display: flex; flex-wrap: wrap; gap: 14px;
  }
  .chip {
    background: #161412;
    color: #FAF8F4;
    padding: 15px 28px;
    border-radius: 999px;
    font-size: ${isRtl ? '28px' : '26px'};
    font-weight: 700;
    box-shadow: 0 14px 32px rgba(50,8,2,0.32);
  }
  .chip.light {
    background: #FAF8F4;
    color: #161412;
  }

  .trio {
    position: relative;
    width: 1140px;
    height: 1060px;
    flex-shrink: 0;
  }
  .phone {
    position: absolute;
    border-radius: 68px;
    padding: 15px;
    background: linear-gradient(155deg, #2E2A26 0%, #141210 52%, #292522 100%);
    box-shadow: 0 54px 120px rgba(58,10,2,0.52), 0 0 0 2.5px rgba(255,255,255,0.22);
  }
  .phone-screen {
    border-radius: 54px;
    overflow: hidden;
    background: #F7F5F0;
  }
  .phone-screen img { display: block; width: 100%; height: auto; }

  .phone.left {
    width: 396px;
    left: 20px; top: 140px;
    transform: rotate(-7deg);
    z-index: 1;
  }
  .phone.right {
    width: 396px;
    right: 20px; top: 140px;
    transform: rotate(7deg);
    z-index: 1;
  }
  .phone.center {
    width: 454px;
    left: 50%; top: 36px;
    transform: translateX(-50%);
    z-index: 3;
    box-shadow: 0 64px 140px rgba(42,6,1,0.62), 0 0 0 3px rgba(255,255,255,0.28);
  }
</style>
</head>
<body>
  <div class="canvas">
    <svg class="bg-geo" viewBox="0 0 ${w} ${h}" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="180" y="160" width="${w - 360}" height="${h - 320}" rx="88" stroke="rgba(255,255,255,0.14)" stroke-width="3.5"/>
      <line x1="${w * 0.5}" y1="160" x2="${w * 0.5}" y2="${h - 160}" stroke="rgba(255,255,255,0.11)" stroke-width="3"/>
      <circle cx="${w * 0.5}" cy="${h * 0.5}" r="620" stroke="rgba(255,255,255,0.12)" stroke-width="3"/>
      <circle cx="${w * 0.88}" cy="${h * 0.16}" r="760" stroke="rgba(255,255,255,0.11)" stroke-width="3"/>
      <circle cx="${w * 0.10}" cy="${h * 0.86}" r="640" stroke="rgba(22,20,18,0.16)" stroke-width="3"/>
    </svg>
    <div class="bottom-scrim"></div>

    <div class="safe-stage">
      <div class="copy">
        <span class="eyebrow">${isRtl ? 'تطبيق الحجز الأول في مصر' : "EGYPT'S BOOKING APP"}</span>
        <h1>
          ${
            isRtl
              ? 'بادل، صالونات<br/>وغرف <span class="dark-ink">هروب.</span>'
              : 'Padel, salons<br/>&amp; <span class="dark-ink">courts.</span>'
          }
        </h1>
        <p class="sub">
          ${
            isRtl
              ? 'احجز فوراً بمواعيد لحظية وبطاقة دخول QR في كل محافظات مصر'
              : 'Live slots, instant QR passes &amp; 10-min grace refunds across Egypt'
          }
        </p>
        <div class="chips">
          <span class="chip light">${isRtl ? 'حجز فوري' : 'Instant Hold'}</span>
          <span class="chip">${isRtl ? 'إنستاباي ومحفظة' : 'InstaPay & Wallet'}</span>
          <span class="chip">${isRtl ? 'بوابة الشركاء' : 'Partner POS'}</span>
        </div>
      </div>

      <div class="trio">
        <div class="phone left">
          <div class="phone-screen"><img src="${rawUri(leftRaw)}" /></div>
        </div>
        <div class="phone right">
          <div class="phone-screen" style="background:#090808;"><img src="${rawUri(rightRaw)}" /></div>
        </div>
        <div class="phone center">
          <div class="phone-screen"><img src="${rawUri(centerRaw)}" /></div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

const TARGETS = [
  { file: 'header_en_3840x1646.png', w: 3840, h: 1646, html: buildHeaderHtml({ isRtl: false }) },
  { file: 'header_ar_3840x1646.png', w: 3840, h: 1646, html: buildHeaderHtml({ isRtl: true }) },
  { file: 'search_results_en_3840x2560.png', w: 3840, h: 2560, html: buildSearchResultsHtml({ isRtl: false }) },
  { file: 'search_results_ar_3840x2560.png', w: 3840, h: 2560, html: buildSearchResultsHtml({ isRtl: true }) },
];

const port = 9351;
const proc = spawn(browserExe, [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  '--allow-file-access-from-files',
  `--user-data-dir=${PROFILE_DIR}`,
  `--remote-debugging-port=${port}`,
  '--window-size=1920,1280',
  'about:blank',
], { stdio: 'ignore' });

async function waitPort() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('CDP timeout');
}

const rendered = [];
try {
  const wsUrl = await waitPort();
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) rej(new Error(m.error.message));
      else res(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const mid = ++id;
    pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });

  for (const t of TARGETS) {
    const htmlPath = path.join(TMP_DIR, `${t.file}.html`);
    const outPath = path.join(OUT_DIR, t.file);
    fs.writeFileSync(htmlPath, t.html, 'utf8');
    // Render at exact 1x target pixels using deviceMetricsOverride
    await send('Emulation.setDeviceMetricsOverride', {
      width: t.w,
      height: t.h,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send('Page.navigate', { url: pathToFileURL(htmlPath).href });
    await new Promise((r) => setTimeout(r, 1400));
    await send('Runtime.evaluate', {
      expression: 'document.fonts.ready.then(() => Promise.all([...document.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; }))))',
      awaitPromise: true,
    });
    await new Promise((r) => setTimeout(r, 350));
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    rendered.push(outPath);
    console.log(`  ✓ ${t.file} (${t.w}x${t.h})`);
  }
  ws.close();
} finally {
  proc.kill();
  setTimeout(() => { try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {} }, 400);
}

// Convert all 4 PNGs to strict 24-bit opaque RGB (no alpha channel) for Apple App Store Connect
console.log('Converting to 24-bit opaque RGB PNG...');
const psScript = `
Add-Type -AssemblyName System.Drawing
$files = @(
${rendered.map((f) => `  '${f.replace(/'/g, "''")}'`).join(',\n')}
)
foreach ($f in $files) {
  $src = [System.Drawing.Bitmap]::FromFile($f)
  $dst = New-Object System.Drawing.Bitmap($src.Width, $src.Height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($dst)
  $g.Clear([System.Drawing.Color]::Black)
  $g.DrawImage($src, 0, 0, $src.Width, $src.Height)
  $g.Dispose()
  $src.Dispose()
  $tmp = "$f.tmp.png"
  $dst.Save($tmp, [System.Drawing.Imaging.ImageFormat]::Png)
  $dst.Dispose()
  Move-Item -Force $tmp $f
}
Write-Output ("Converted " + $files.Count + " PNGs to 24-bit opaque RGB.")
`;
const psPath = path.join(TMP_DIR, 'strip_alpha.ps1');
fs.writeFileSync(psPath, psScript, 'utf8');
execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psPath], { stdio: 'inherit' });

// Verify PNG headers (dimensions + colorType=2)
for (const t of TARGETS) {
  const buf = fs.readFileSync(path.join(OUT_DIR, t.file));
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  const bd = buf[24];
  const ct = buf[25];
  if (w !== t.w || h !== t.h || bd !== 8 || ct !== 2) {
    throw new Error(`Invalid PNG ${t.file}: ${w}x${h} bd=${bd} ct=${ct}`);
  }
  console.log(`  VERIFIED ${t.file}: ${w}x${h} 24-bit opaque RGB (${Math.round(buf.length / 1024)} KB)`);
}
