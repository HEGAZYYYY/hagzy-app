import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'build', 'tmp_raw_screens');
const TMP_DIR = path.join(ROOT, 'build', 'tmp_preview_build');
const OUT_DIR = path.join(ROOT, 'store_assets', 'app_store', 'previews');
const PROFILE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hagzy-prev-'));

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);

const browserExe = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!browserExe) {
  console.error('Chrome/Edge not found.');
  process.exit(1);
}

fs.mkdirSync(TMP_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const W = 886;
const H = 1920;
const FPS = 30;

const pickRaw = (...names) => {
  const found = names.find((n) => fs.existsSync(path.join(RAW_DIR, n)));
  if (!found) throw new Error(`Missing raw screenshot: ${names.join(', ')}`);
  return pathToFileURL(path.join(RAW_DIR, found)).href;
};

function buildSceneCardHtml({ rawHref, screenMode, topBg, botBg, eyebrow, caption, rtl = false, isEndCard = false, tapDot = null }) {
  const font = rtl
    ? "'Readex Pro', 'Plus Jakarta Sans', Tahoma, sans-serif"
    : "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";

  if (isEndCard) {
    return `<!DOCTYPE html>
<html lang="${rtl ? 'ar' : 'en'}" dir="${rtl ? 'rtl' : 'ltr'}">
<head>
<meta charset="UTF-8" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;700;800&family=Readex+Pro:wght@500;600;700&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${W}px; height: ${H}px; overflow: hidden;
    background: #141311;
    font-family: ${font};
    display: flex; align-items: center; justify-content: center;
    -webkit-font-smoothing: antialiased;
  }
  .geo { position: absolute; inset: 0; width: 100%; height: 100%; }
  .wrap { position: relative; z-index: 2; text-align: center; padding: 0 64px; display: flex; flex-direction: column; align-items: center; }
  .icon {
    width: 176px; height: 176px; border-radius: 42px; overflow: hidden;
    box-shadow: 0 28px 64px rgba(0,0,0,0.55), 0 0 0 2px rgba(255,255,255,0.12);
    margin-bottom: 42px;
  }
  .icon img { width: 100%; height: 100%; display: block; }
  .brand { font-family: 'Plus Jakarta Sans', sans-serif; color: #FAF8F4; font-size: 92px; font-weight: 800; letter-spacing: -3px; line-height: 1; }
  .dot { color: #E8381C; }
  .ar-name { font-family: 'Readex Pro', sans-serif; color: #FF5B3F; font-size: 46px; font-weight: 700; margin-top: 10px; }
  .rule { width: 88px; height: 6px; border-radius: 999px; background: #E8381C; margin: 36px 0; }
  .tag { color: #FAF8F4; font-size: ${rtl ? 40 : 42}px; font-weight: 700; line-height: 1.25; }
  .sub { color: #BEB7AC; font-size: 27px; font-weight: 500; margin-top: 16px; }
  .cta {
    margin-top: 48px; padding: 18px 42px; border-radius: 999px;
    background: #E8381C; color: #FFFFFF; font-size: 26px; font-weight: 700;
  }
</style>
</head>
<body>
  <svg class="geo" viewBox="0 0 ${W} ${H}" fill="none">
    <rect x="44" y="220" width="${W - 88}" height="${H - 440}" rx="48" stroke="rgba(255,255,255,0.06)" stroke-width="2"/>
    <circle cx="${W / 2}" cy="${H / 2}" r="290" stroke="rgba(232,56,28,0.14)" stroke-width="2"/>
  </svg>
  <div class="wrap">
    <div class="icon"><img src="${pathToFileURL(path.join(ROOT, 'store_assets', 'app_store', 'app_icon_1024x1024.png')).href}" /></div>
    <div class="brand" dir="ltr">Hagzy<span class="dot">.</span></div>
    <div class="ar-name" dir="rtl">حجزي</div>
    <div class="rule"></div>
    <div class="tag">${caption}</div>
    <div class="sub">${eyebrow}</div>
    <div class="cta">${rtl ? 'احجز مجاناً الآن' : 'Book Free · hagzy.shop'}</div>
  </div>
</body>
</html>`;
  }

  const ink = screenMode === 'light' ? '#171614' : '#FAF8F4';
  const isLightBanner = screenMode === 'dark';
  const pillBg = isLightBanner ? 'rgba(250, 248, 244, 0.96)' : 'rgba(20, 19, 17, 0.94)';
  const pillText = isLightBanner ? '#141311' : '#FAF8F4';
  const pillSub = isLightBanner ? '#E8381C' : '#FF6A4E';

  const statusH = 68;
  const homeH = 30;
  const imgH = H - statusH - homeH;

  return `<!DOCTYPE html>
<html lang="${rtl ? 'ar' : 'en'}" dir="${rtl ? 'rtl' : 'ltr'}">
<head>
<meta charset="UTF-8" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;700;800&family=Readex+Pro:wght@500;600;700&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${W}px; height: ${H}px; overflow: hidden;
    background: ${topBg};
    font-family: ${font};
    -webkit-font-smoothing: antialiased;
  }
  .frame {
    position: relative; width: ${W}px; height: ${H}px;
    display: flex; flex-direction: column;
  }
  .status {
    height: ${statusH}px; background: ${topBg}; color: ${ink};
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 44px 0; position: relative; flex-shrink: 0;
  }
  .time { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 24px; font-weight: 700; }
  .island {
    position: absolute; left: 50%; top: 14px; transform: translateX(-50%);
    width: 196px; height: 44px; border-radius: 999px; background: #060606;
  }
  .icons { display: flex; align-items: center; gap: 10px; }
  .shot {
    width: ${W}px; height: ${imgH}px; object-fit: cover; object-position: top center; display: block;
  }
  .home {
    height: ${homeH}px; background: ${botBg}; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .bar { width: 260px; height: 8px; border-radius: 999px; background: ${screenMode === 'light' ? 'rgba(23,22,20,0.28)' : 'rgba(250,248,244,0.34)'}; }
  .caption-card {
    position: absolute; left: 36px; right: 36px; bottom: 194px; z-index: 10;
    background: ${pillBg};
    color: ${pillText};
    border-radius: 28px;
    padding: 24px 30px;
    box-shadow: 0 22px 54px rgba(0,0,0,0.34), 0 0 0 1.5px ${isLightBanner ? 'rgba(20,19,17,0.08)' : 'rgba(255,255,255,0.12)'};
    display: flex; align-items: center; justify-content: space-between; gap: 18px;
  }
  .cap-eyebrow {
    font-size: 18px; font-weight: 800; color: ${pillSub};
    letter-spacing: ${rtl ? '0px' : '1.4px'}; margin-bottom: 5px;
  }
  .cap-title {
    font-size: ${rtl ? 32 : 34}px; font-weight: ${rtl ? 700 : 800}; line-height: 1.15;
    letter-spacing: ${rtl ? '-0.2px' : '-0.8px'};
  }
  .cap-dot {
    width: 16px; height: 16px; border-radius: 999px; background: #E8381C; flex-shrink: 0;
  }
  .tap-ring {
    position: absolute; z-index: 9; width: 92px; height: 92px; border-radius: 999px;
    border: 5px solid #E8381C; background: rgba(232,56,28,0.22);
    transform: translate(-50%, -50%);
    box-shadow: 0 0 0 14px rgba(232,56,28,0.12);
  }
</style>
</head>
<body>
  <div class="frame">
    <div class="status" dir="ltr">
      <span class="time">9:41</span>
      <div class="island"></div>
      <div class="icons">
        <svg width="26" height="17" viewBox="0 0 18 12" fill="currentColor">
          <rect x="0" y="8" width="3" height="4" rx="1"/>
          <rect x="4.5" y="5.5" width="3" height="6.5" rx="1"/>
          <rect x="9" y="3" width="3" height="9" rx="1"/>
          <rect x="13.5" y="0" width="3" height="12" rx="1"/>
        </svg>
        <svg width="23" height="17" viewBox="0 0 16 12" fill="none">
          <path d="M8 10.5a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Z" fill="currentColor"/>
          <path d="M4.8 7.6a4.5 4.5 0 0 1 6.4 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
          <path d="M2.2 5a8.2 8.2 0 0 1 11.6 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
        </svg>
        <svg width="36" height="18" viewBox="0 0 26 13" fill="none">
          <rect x="1" y="1" width="21" height="11" rx="3" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.5"/>
          <rect x="2.8" y="2.8" width="17.4" height="7.4" rx="1.6" fill="currentColor"/>
          <path d="M23.5 4.5v4a1.5 1.5 0 0 0 0-4Z" fill="currentColor" fill-opacity="0.5"/>
        </svg>
      </div>
    </div>
    <img class="shot" src="${rawHref}" />
    <div class="home"><div class="bar"></div></div>
    ${tapDot ? `<div class="tap-ring" style="left:${tapDot.x}px; top:${tapDot.y}px;"></div>` : ''}
    ${
      caption
        ? `<div class="caption-card">
             <div>
               <div class="cap-eyebrow">${eyebrow}</div>
               <div class="cap-title">${caption}</div>
             </div>
             <div class="cap-dot"></div>
           </div>`
        : ''
    }
  </div>
</body>
</html>`;
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async render(html, htmlPath, pngPath) {
    fs.writeFileSync(htmlPath, html, 'utf8');
    await this.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await this.send('Page.navigate', { url: pathToFileURL(htmlPath).href });
    await this.send('Runtime.evaluate', {
      expression: `new Promise(async (resolve) => {
        if (document.readyState !== 'complete') await new Promise(r => window.addEventListener('load', r, { once: true }));
        try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 3500))]); } catch {}
        await Promise.all(Array.from(document.images).map(img => img.complete ? null : new Promise(r => { img.onload = r; img.onerror = r; })));
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      })`,
      awaitPromise: true,
    });
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(pngPath, Buffer.from(data, 'base64'));
  }
  async close() { try { this.ws.close(); } catch {} }
}

function encodePreviewMp4(sceneFiles, transitions, durations, outMp4, storyboardPng) {
  // Smooth micro-zoom motion per scene + crisp xfade transitions + silent stereo AAC 48kHz audio track
  const args = ['-y'];
  for (let i = 0; i < sceneFiles.length; i++) {
    args.push('-loop', '1', '-framerate', String(FPS), '-t', String(durations[i]), '-i', sceneFiles[i]);
  }
  // Silent stereo audio stream for strict Apple App Store Connect validator compatibility
  args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000');

  const xfadeDur = 0.4;
  const filters = [];
  for (let i = 0; i < sceneFiles.length; i++) {
    const frames = Math.round(durations[i] * FPS);
    const isEnd = i === sceneFiles.length - 1;
    // Gentle smooth Ken Burns zoom (1.0 -> 1.035) on full-bleed app screens; steady on end card
    if (isEnd) {
      filters.push(`[${i}:v]scale=${W}:${H},setsar=1,format=yuv420p,fps=${FPS}[v${i}]`);
    } else {
      const zExpr = i % 2 === 0
        ? `1+0.032*(on/${frames})`
        : `1.032-0.032*(on/${frames})`;
      filters.push(
        `[${i}:v]scale=${W * 2}:${H * 2},zoompan=z='${zExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${H}:fps=${FPS},setsar=1,format=yuv420p[v${i}]`
      );
    }
  }

  let curLabel = 'v0';
  let elapsed = durations[0];
  for (let i = 1; i < sceneFiles.length; i++) {
    const offset = Number((elapsed - xfadeDur).toFixed(3));
    const nextLabel = i === sceneFiles.length - 1 ? 'vout' : `vx${i}`;
    const tr = transitions[i - 1] || 'slideleft';
    filters.push(`[${curLabel}][v${i}]xfade=transition=${tr}:duration=${xfadeDur}:offset=${offset}[${nextLabel}]`);
    curLabel = nextLabel;
    elapsed = offset + durations[i];
  }

  const totalDur = Number(elapsed.toFixed(2));
  const audioIdx = sceneFiles.length;

  args.push(
    '-filter_complex', filters.join(';'),
    '-map', '[vout]',
    '-map', `${audioIdx}:a`,
    '-t', String(totalDur),
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-level:v', '4.0',
    '-pix_fmt', 'yuv420p',
    '-r', String(FPS),
    '-fps_mode', 'cfr',
    '-b:v', '10M',
    '-maxrate', '12M',
    '-bufsize', '20M',
    '-preset', 'medium',
    '-c:a', 'aac',
    '-b:a', '256k',
    '-ar', '48000',
    '-ac', '2',
    '-movflags', '+faststart',
    outMp4
  );

  execFileSync('ffmpeg', args, { stdio: 'pipe' });

  // Export 7-tile storyboard PNG for visual verification
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i', outMp4,
      '-vf', `fps=1/3,scale=260:-1,tile=7x1:padding=10:color=#141311`,
      '-frames:v', '1',
      storyboardPng,
    ],
    { stdio: 'pipe' }
  );

  // Verify exact technical specs with ffprobe
  const probeRaw = execFileSync(
    'ffprobe',
    ['-v', 'quiet', '-print_format', 'json', '-show_streams', '-show_format', outMp4],
    { encoding: 'utf8' }
  );
  const probe = JSON.parse(probeRaw);
  const vs = probe.streams.find((s) => s.codec_type === 'video');
  const as = probe.streams.find((s) => s.codec_type === 'audio');
  const dur = Number(probe.format.duration);
  const mb = (fs.statSync(outMp4).size / (1024 * 1024)).toFixed(2);
  console.log(
    `✓ ${path.basename(outMp4)}: ${vs.width}x${vs.height} | ${vs.codec_name} (${vs.profile}) | ${vs.pix_fmt} | ${vs.r_frame_rate} fps | audio=${as?.codec_name} ${as?.sample_rate}Hz ${as?.channels}ch | ${dur.toFixed(2)}s | ${mb} MB`
  );
  if (vs.width !== 886 || vs.height !== 1920 || dur < 15 || dur > 30) {
    throw new Error(`App Preview spec mismatch for ${outMp4}`);
  }
}

async function main() {
  const chrome = spawn(
    browserExe,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${PROFILE_DIR}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--disable-gpu',
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let debugPort = null;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome timeout')), 15000);
    chrome.stderr.on('data', (chunk) => {
      const m = chunk.toString().match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) { debugPort = Number(m[1]); clearTimeout(timer); resolve(); }
    });
  });

  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const cdp = new CdpClient((targets.find((t) => t.type === 'page') || targets[0]).webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  const enScenes = [
    { rawHref: pickRaw('01_home_light.png'), screenMode: 'light', topBg: '#F7F5F0', botBg: '#F7F5F0', eyebrow: 'HOME LAUNCHPAD', caption: 'Book any spot in seconds' },
    { rawHref: pickRaw('01b_home_promos_light.png'), screenMode: 'light', topBg: '#F7F5F0', botBg: '#F7F5F0', eyebrow: 'PROMO CODES & TONIGHT', caption: 'Tap WELCOME for 25% off' },
    { rawHref: pickRaw('02_explore_light.png'), screenMode: 'light', topBg: '#F7F5F0', botBg: '#F7F5F0', eyebrow: 'ALL 27 GOVERNORATES', caption: 'Padel, salons & lounges', tapDot: { x: 260, y: 740 } },
    { rawHref: pickRaw('03_booking_slots_dark.png'), screenMode: 'dark', topBg: '#121110', botBg: '#121110', eyebrow: 'LIVE AVAILABILITY', caption: 'Pick court & instant slot' },
    { rawHref: pickRaw('04_qr_pass_dark.png'), screenMode: 'dark', topBg: '#090808', botBg: '#090808', eyebrow: 'HMAC-VERIFIED TICKET', caption: 'Scan QR & walk right in' },
    { rawHref: pickRaw('05_bookings_light.png'), screenMode: 'light', topBg: '#F7F5F0', botBg: '#F7F5F0', eyebrow: 'WALLET & INSTAPAY', caption: '10-min 100% grace refund' },
    { rawHref: pickRaw('07_partner_pos_dark.png'), screenMode: 'dark', topBg: '#121110', botBg: '#121110', eyebrow: 'FOR VENUE OWNERS', caption: 'Built-in POS & QR scanner' },
    { isEndCard: true, eyebrow: 'Padel · Football · Salons · Gaming', caption: 'Book smarter across Egypt.' },
  ];

  const arScenes = [
    { rawHref: pickRaw('ar_01_home_light.png', '01_home_light.png'), screenMode: 'light', topBg: '#F7F5F0', botBg: '#F7F5F0', rtl: true, eyebrow: 'الشاشة الرئيسية', caption: 'احجز مكانك في ثوانٍ' },
    { rawHref: pickRaw('ar_01b_home_promos_light.png', '01b_home_promos_light.png'), screenMode: 'light', topBg: '#F7F5F0', botBg: '#F7F5F0', rtl: true, eyebrow: 'أكواد خصم نشطة', caption: 'خصم فوري حتى 25% بضغطة' },
    { rawHref: pickRaw('ar_02_explore_light.png', '02_explore_light.png'), screenMode: 'light', topBg: '#F7F5F0', botBg: '#F7F5F0', rtl: true, eyebrow: 'جميع الـ 27 محافظة', caption: 'بادل، صالونات وغرف هروب', tapDot: { x: 620, y: 740 } },
    { rawHref: pickRaw('ar_03_booking_slots_dark.png', '03_booking_slots_dark.png'), screenMode: 'dark', topBg: '#121110', botBg: '#121110', rtl: true, eyebrow: 'مواعيد لحظية', caption: 'اختر الملعب والمدة فوراً' },
    { rawHref: pickRaw('ar_04_qr_pass_dark.png', '04_qr_pass_dark.png'), screenMode: 'dark', topBg: '#090808', botBg: '#090808', rtl: true, eyebrow: 'تذكرة دخول موثقة', caption: 'امسح الـ QR وادخل فوراً' },
    { rawHref: pickRaw('ar_05_bookings_light.png', '05_bookings_light.png'), screenMode: 'light', topBg: '#F7F5F0', botBg: '#F7F5F0', rtl: true, eyebrow: 'محفظة وإنستاباي', caption: 'استرداد 100% خلال 10 دقائق' },
    { rawHref: pickRaw('ar_07_partner_pos_dark.png', '07_partner_pos_dark.png'), screenMode: 'dark', topBg: '#121110', botBg: '#121110', rtl: true, eyebrow: 'بوابة الشركاء', caption: 'أدِر مكانك وماسح QR مباشر' },
    { isEndCard: true, rtl: true, eyebrow: 'بادل · كورة · صالونات · ألعاب', caption: 'احجز أسرع في كل مصر.' },
  ];

  // Durations: sum = 24.4s minus 7 * 0.4s xfade = 21.6s exact (sweet spot inside Apple's 15-30s limit!)
  const durations = [3.1, 2.8, 3.1, 3.2, 3.2, 3.1, 3.1, 2.8];
  const enTrans = ['slideup', 'slideleft', 'smoothup', 'fade', 'slideleft', 'smoothup', 'fadeblack'];
  const arTrans = ['slideup', 'slideright', 'smoothup', 'fade', 'slideright', 'smoothup', 'fadeblack'];

  const enFiles = [];
  const arFiles = [];

  try {
    console.log('Rendering English preview frames (886x1920)...');
    for (let i = 0; i < enScenes.length; i++) {
      const htmlPath = path.join(TMP_DIR, `en_${i}.html`);
      const pngPath = path.join(TMP_DIR, `en_${i}.png`);
      await cdp.render(buildSceneCardHtml(enScenes[i]), htmlPath, pngPath);
      enFiles.push(pngPath);
    }

    console.log('Rendering Arabic RTL preview frames (886x1920)...');
    for (let i = 0; i < arScenes.length; i++) {
      const htmlPath = path.join(TMP_DIR, `ar_${i}.html`);
      const pngPath = path.join(TMP_DIR, `ar_${i}.png`);
      await cdp.render(buildSceneCardHtml(arScenes[i]), htmlPath, pngPath);
      arFiles.push(pngPath);
    }
  } finally {
    await cdp.close();
    chrome.kill('SIGKILL');
    setTimeout(() => { try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {} }, 500);
  }

  console.log('\nEncoding Apple App Store Connect MP4 previews (H.264 High 4.0, 30fps CFR, AAC 48kHz stereo)...');
  encodePreviewMp4(
    enFiles,
    enTrans,
    durations,
    path.join(OUT_DIR, 'hagzy_app_preview_en_6_9.mp4'),
    path.join(ROOT, 'build', 'preview_storyboard_en.png')
  );
  encodePreviewMp4(
    arFiles,
    arTrans,
    durations,
    path.join(OUT_DIR, 'hagzy_app_preview_ar_6_9.mp4'),
    path.join(ROOT, 'build', 'preview_storyboard_ar.png')
  );

  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  console.log('\nDone! Both App Preview videos saved to store_assets/app_store/previews/.');
}

main().catch((err) => {
  console.error(err);
  try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
  process.exit(1);
});
