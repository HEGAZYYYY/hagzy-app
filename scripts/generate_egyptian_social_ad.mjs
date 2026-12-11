import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { buildQrSvg } from './ad_qr.mjs';
import { generateWarmCinematicScore, DURATION_SEC } from './social_ad_audio.mjs';

/**
 * Hagzy — Calm, Pure-Vector 5-Scene Social Media Motion Graphics Ad (Zero Photos, Zero VO)
 *
 * Output: 1080x1920 (9:16), 60fps CFR, 28.00s (1,680 frames), H.264 High@4.2 + AAC 256kbps stereo.
 * Palette: Warm Human Consumer Design System (lib/theme/hagzy_theme.dart)
 *          Light Alabaster #F7F5F0, White #FFFFFF, Espresso Ink #171614, Vermilion #E8381C, Emerald #1D6F48.
 * Brand Lockup: Official Arabic wordmark without dot (`حجزي`) + English `Hagzy.` with Vermilion dot,
 *               matching lib/widgets/hagzy_brand.dart (free-standing Arena-Sundial symbol).
 * Safe Zones: Instagram Reels / TikTok / YouTube Shorts compliant (top >= 170px, bottom <= 1490px,
 *             lower-half critical content inside x: 110..945px).
 *
 * Usage:
 *   node scripts/generate_egyptian_social_ad.mjs                  # Full 60fps render + built-in 92 BPM score
 *   node scripts/generate_egyptian_social_ad.mjs --preview        # Fast 16-keyframe QA contact sheet (~3s)
 *   node scripts/generate_egyptian_social_ad.mjs --music song.mp3 # Instant remux (if MP4 exists) or render with custom track
 *   node scripts/generate_egyptian_social_ad.mjs --reuse-audio    # Reuse existing mastered build/social_ad_eg/master_mix.wav
 */

const ROOT = process.cwd();
const AD_ASSETS_DIR = path.join(ROOT, 'build', 'ad_assets');
const WORK_DIR = path.join(ROOT, 'build', 'social_ad_eg');
const FRAMES_DIR = path.join(WORK_DIR, 'tmp_frames');
const OUT_DIR = path.join(ROOT, 'store_assets', 'promotional');
const OUT_MP4 = path.join(OUT_DIR, 'hagzy_social_ad_eg_9x16.mp4');
const MASTER_AUDIO_WAV = path.join(WORK_DIR, 'master_mix.wav');

const W = 1080;
const H = 1920;
const FPS = 60;
const TOTAL_FRAMES = Math.round(DURATION_SEC * FPS); // 1680 frames
const WORKERS = 8;

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function parseArgs(argv) {
  const args = { preview: false, keepFrames: false, reuseAudio: false, musicFile: null, forceRender: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--preview') args.preview = true;
    else if (a === '--keep-frames') args.keepFrames = true;
    else if (a === '--reuse-audio') args.reuseAudio = true;
    else if (a === '--render') args.forceRender = true;
    else if (a === '--music' && argv[i + 1]) args.musicFile = path.resolve(argv[++i]);
  }
  return args;
}

function ensureFontsAndGrain() {
  fs.mkdirSync(AD_ASSETS_DIR, { recursive: true });
  fs.mkdirSync(WORK_DIR, { recursive: true });

  const grainDst = path.join(AD_ASSETS_DIR, 'grain.png');
  if (!fs.existsSync(grainDst)) {
    execFileSync(
      'ffmpeg',
      ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'nullsrc=s=256x256,geq=random(1)*255:128:128', '-frames:v', '1', grainDst],
      { stdio: 'pipe' }
    );
  }
  const fontsCss = path.join(AD_ASSETS_DIR, 'fonts.css');
  if (!fs.existsSync(fontsCss)) {
    throw new Error(`Missing cached fonts at ${fontsCss}.`);
  }
}

function prepareCustomMusic(musicFile, outWav) {
  if (!fs.existsSync(musicFile)) {
    throw new Error(`Custom music file not found: ${musicFile}`);
  }
  execFileSync(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      '-stream_loop', '-1',
      '-i', musicFile,
      '-t', String(DURATION_SEC),
      '-af', `afade=t=in:st=0:d=0.08,afade=t=out:st=${(DURATION_SEC - 1.1).toFixed(2)}:d=1.1,loudnorm=I=-15:TP=-1.2:LRA=7`,
      '-ar', '48000',
      '-ac', '2',
      '-c:a', 'pcm_s24le',
      outWav,
    ],
    { stdio: 'pipe' }
  );
  return outWav;
}

function startAssetServer(htmlContent) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || '/').split('?')[0]);
      if (clean === '/' || clean === '/stage.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
        res.end(htmlContent);
        return;
      }
      const rel = clean.replace(/^\/+/, '');
      const filePath = path.join(AD_ASSETS_DIR, rel);
      if (!filePath.startsWith(AD_ASSETS_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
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
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data.toString());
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
  async close() {
    try {
      this.ws.close();
    } catch {}
  }
}

function buildStageHtml() {
  const qrDownloadSvg = buildQrSvg('https://hagzy.shop', { dark: '#171614', light: '#FFFFFF' });

  // Free-standing Hagzy Arena-Sundial symbol (matches lib/widgets/hagzy_brand.dart — zero outer box)
  const hagzyMark = (archColor = '#171614', sunColor = '#E8381C', size = 84) => `
    <svg width="${size}" height="${size}" viewBox="0 0 256 256" fill="none" style="display:block;flex-shrink:0;">
      <path d="M48 188 V92 A54 54 0 0 1 156 92" stroke="${archColor}" stroke-width="32" stroke-linecap="butt"/>
      <path d="M208 68 V164 A54 54 0 0 1 100 164" stroke="${archColor}" stroke-width="32" stroke-linecap="butt"/>
      <circle cx="128" cy="128" r="20" fill="${sunColor}"/>
    </svg>`;

  // Clean custom geometric vector icons (ZERO photos, ZERO emojis)
  const icPhone = `<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`;
  const icPhoneMissed = `<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-16.73-16.74A2 2 0 0 1 5.07 3h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L9.05 10.9"/><line x1="21" y1="3" x2="3" y2="21"/></svg>`;
  const icDoubleCheck = `<svg viewBox="0 0 24 16" width="22" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 8.5 L5.5 12.5 L13.5 3.5"/><path d="M8.5 8.5 L12.5 12.5 L20.5 3.5"/></svg>`;
  const icCourt = `<svg viewBox="0 0 28 28" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="22" height="18" rx="2.5"/><line x1="14" y1="5" x2="14" y2="23"/><line x1="8" y1="5" x2="8" y2="23"/><line x1="20" y1="5" x2="20" y2="23"/><line x1="8" y1="14" x2="20" y2="14"/></svg>`;
  const icScissors = `<svg viewBox="0 0 28 28" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="8.5" r="3"/><circle cx="7.5" cy="19.5" r="3"/><line x1="23" y1="6" x2="10" y2="17.5"/><line x1="17" y1="16.2" x2="23" y2="22"/><line x1="10" y1="10.5" x2="14" y2="14"/></svg>`;
  const icGaming = `<svg viewBox="0 0 28 28" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="22" height="12" rx="5.5"/><path d="M8 14h4M10 12v4"/><circle cx="17.5" cy="12.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="20" cy="15.5" r="1.2" fill="currentColor" stroke="none"/></svg>`;
  const icDesk = `<svg viewBox="0 0 28 28" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="6" width="20" height="13" rx="2.5"/><line x1="10" y1="23" x2="18" y2="23"/><line x1="14" y1="19" x2="14" y2="23"/></svg>`;
  const icGym = `<svg viewBox="0 0 28 28" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="7" y1="14" x2="21" y2="14"/><rect x="4.5" y="9" width="3" height="10" rx="1"/><rect x="20.5" y="9" width="3" height="10" rx="1"/><line x1="2.5" y1="11.5" x2="2.5" y2="16.5"/><line x1="25.5" y1="11.5" x2="25.5" y2="16.5"/></svg>`;
  const icCheckSm = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 12.5 10 17.5 19.5 7.5"/></svg>`;
  const icCalendar = `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="16.5" rx="3"/><line x1="8" y1="2.5" x2="8" y2="6.5"/><line x1="16" y1="2.5" x2="16" y2="6.5"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
  const icWallet = `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5.5" width="19" height="13" rx="3"/><path d="M16 12h5.5"/><circle cx="16.5" cy="12" r="1" fill="currentColor" stroke="none"/></svg>`;
  const icTicket = `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M9 6v12" stroke-dasharray="2.5 2.5"/></svg>`;
  // Store badge icons (App Store / Google Play / Web)
  const icApple = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M16.365 12.7c-.014-2.16 1.763-3.204 1.844-3.255-1.007-1.472-2.573-1.668-3.128-1.69-1.324-.135-2.596.783-3.27.783-.68 0-1.72-.765-2.833-.744-1.452.022-2.796.847-3.543 2.148-1.52 2.634-.387 6.53 1.084 8.665.722 1.044 1.58 2.214 2.707 2.172 1.09-.044 1.503-.702 2.82-.702 1.314 0 1.69.702 2.836.678 1.174-.02 1.916-1.06 2.632-2.108.833-1.213 1.174-2.393 1.192-2.454-.026-.012-2.326-.892-2.341-3.493zM14.22 6.354c.598-.725 1.002-1.73.892-2.734-.862.035-1.91.575-2.527 1.298-.552.639-1.037 1.665-.908 2.646.963.074 1.946-.486 2.543-1.21z"/></svg>`;
  const icPlay = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M4.5 3.6c0-.8.87-1.28 1.55-.86l13.9 8.4c.65.4.65 1.33 0 1.72l-13.9 8.4c-.68.42-1.55-.06-1.55-.86V3.6z"/></svg>`;
  const icGlobe = `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><line x1="3.5" y1="9" x2="20.5" y2="9"/><line x1="3.5" y1="15" x2="20.5" y2="15"/></svg>`;

  const categories = [
    { id: 'cat-0', label: 'ملاعب', icon: icCourt },
    { id: 'cat-1', label: 'صالونات', icon: icScissors },
    { id: 'cat-2', label: 'ألعاب وهروب', icon: icGaming },
    { id: 'cat-3', label: 'مساحات عمل', icon: icDesk },
    { id: 'cat-4', label: 'جيم', icon: icGym },
  ];

  const catHtml = categories
    .map(
      (c) => `
      <div id="${c.id}" class="cat-tile">
        <div class="cat-ic">${c.icon}</div>
        <div class="cat-lbl">${c.label}</div>
      </div>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<link rel="stylesheet" href="/fonts.css" />
<style>
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    letter-spacing: 0 !important;
  }
  html, body {
    width: 1080px;
    height: 1920px;
    overflow: hidden;
    background: #151412;
    direction: rtl;
    font-family: 'Readex Pro', 'Plus Jakarta Sans', sans-serif;
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }

  /* Isolated LTR spans for English & tabular numerals only */
  .en {
    font-family: 'Plus Jakarta Sans', sans-serif;
    direction: ltr;
    unicode-bidi: isolate;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.03em !important;
  }
  .en-sub {
    font-family: 'Plus Jakarta Sans', sans-serif;
    direction: ltr;
    unicode-bidi: isolate;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.015em !important;
  }

  .stage {
    position: relative;
    width: 1080px;
    height: 1920px;
    overflow: hidden;
  }

  /* Fine tactile archival paper grain */
  .grain {
    position: absolute;
    inset: 0;
    opacity: 0.028;
    pointer-events: none;
    background-image: url('/grain.png');
    background-repeat: repeat;
    z-index: 90;
  }

  /* =====================================================================
     SCENE 1 (0.00 - 6.20s): THE CORE ISSUE (DARK WARM CHARCOAL #151412)
     ===================================================================== */
  #scene1 {
    position: absolute;
    inset: 0;
    background: #151412;
    z-index: 10;
  }
  .s1-grid {
    position: absolute;
    inset: 0;
    width: 1080px;
    height: 1920px;
    pointer-events: none;
  }
  #s1-title {
    position: absolute;
    top: 210px;
    left: 135px;
    width: 810px;
    text-align: right;
    font-size: 56px;
    font-weight: 700;
    line-height: 1.32;
    color: #F5F2EB;
    opacity: 0;
  }
  /* Beat 1A: Ringing -> Missed Call Vector Card */
  #s1-call-card {
    position: absolute;
    top: 416px;
    left: 135px;
    width: 810px;
    background: #1F1D1A;
    border: 1.5px solid #35312C;
    border-radius: 24px;
    padding: 30px 32px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    opacity: 0;
  }
  .call-left {
    display: flex;
    align-items: center;
    gap: 22px;
  }
  .call-ic-wrap {
    position: relative;
    width: 72px;
    height: 72px;
    border-radius: 20px;
    background: #2A2622;
    border: 1.5px solid #443E37;
    color: #F5F2EB;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .call-ic-wrap.missed {
    background: #2C1B18;
    border-color: rgba(255,92,64,0.55);
    color: #FF5C40;
  }
  .ring-pulse {
    position: absolute;
    inset: -6px;
    border-radius: 24px;
    border: 2px solid #F5F2EB;
    opacity: 0;
    pointer-events: none;
  }
  .call-title {
    font-size: 31px;
    font-weight: 700;
    color: #F5F2EB;
    line-height: 1.25;
  }
  .call-sub {
    margin-top: 6px;
    font-size: 22px;
    font-weight: 500;
    color: #BEB7AD;
  }
  .call-sub.missed {
    color: #FF6B52;
    font-weight: 600;
  }
  .call-time {
    font-size: 21px;
    font-weight: 600;
    color: #8C857B;
    white-space: nowrap;
  }

  /* Beat 1B: Vector Chat Thread */
  #s1-chat {
    position: absolute;
    top: 608px;
    left: 135px;
    width: 810px;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  .chat-out {
    align-self: flex-start;
    max-width: 680px;
    background: #262320;
    border: 1.5px solid #3D3832;
    border-radius: 24px 6px 24px 24px;
    padding: 26px 32px;
    opacity: 0;
  }
  .chat-out-txt {
    font-size: 31px;
    font-weight: 600;
    color: #F5F2EB;
    line-height: 1.4;
  }
  .chat-meta {
    margin-top: 10px;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 19px;
    color: #9A9389;
  }
  #chat-typing {
    align-self: flex-end;
    background: #1F1D1A;
    border: 1.5px solid #35312C;
    border-radius: 6px 24px 24px 24px;
    padding: 22px 30px;
    display: flex;
    align-items: center;
    gap: 10px;
    opacity: 0;
  }
  .t-dot {
    width: 12px;
    height: 12px;
    border-radius: 999px;
    background: #BEB7AD;
  }
  #chat-in {
    align-self: flex-end;
    max-width: 680px;
    background: #2C1B18;
    border: 1.5px solid rgba(255,92,64,0.48);
    border-radius: 6px 24px 24px 24px;
    padding: 26px 32px;
    opacity: 0;
    margin-top: -78px;
  }
  .chat-in-txt {
    font-size: 32px;
    font-weight: 700;
    color: #FAF8F4;
    line-height: 1.38;
  }
  .chat-in-meta {
    margin-top: 10px;
    font-size: 20px;
    font-weight: 600;
    color: #FF755D;
  }

  /* Beat 1C: Core Relatable Question */
  #s1-question {
    position: absolute;
    top: 1042px;
    left: 135px;
    width: 810px;
    text-align: center;
    opacity: 0;
  }
  .s1-q-rule {
    width: 72px;
    height: 4px;
    border-radius: 999px;
    background: #E8381C;
    margin: 0 auto 28px;
  }
  .s1-q-txt {
    font-size: 52px;
    font-weight: 700;
    color: #FF5C40;
    line-height: 1.32;
  }

  /* =====================================================================
     WARM ARCHIVAL ALABASTER WORLD (SCENES 2, 3, 4 & 5: #F7F5F0)
     ===================================================================== */
  #light-world {
    position: absolute;
    inset: 0;
    background: #F7F5F0;
    z-index: 20;
    transform: translateY(1920px);
    overflow: hidden;
  }
  .paper-frame {
    position: absolute;
    inset: 40px;
    border: 1.5px solid #E5E0D7;
    border-radius: 20px;
    pointer-events: none;
    z-index: 5;
  }
  .paper-grid {
    position: absolute;
    inset: 0;
    width: 1080px;
    height: 1920px;
    pointer-events: none;
    z-index: 1;
  }

  .l-scene {
    position: absolute;
    inset: 0;
    z-index: 10;
    pointer-events: none;
    opacity: 0;
  }

  /* =====================================================================
     SCENE 2 (6.20 - 11.20s): OFFICIAL BRAND REVEAL & CORE PROMISE
     ===================================================================== */
  #scene2 {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    padding-top: 410px;
  }
  .s2-ar {
    margin-top: 34px;
    font-size: 138px;
    font-weight: 700;
    color: #171614;
    line-height: 1.18;
  }
  .s2-en {
    margin-top: 32px;
    font-size: 44px;
    color: #6B655C;
    line-height: 1;
  }
  .s2-en .dot { color: #E8381C; }
  .s2-rule {
    margin-top: 42px;
    width: 0px;
    height: 5px;
    border-radius: 999px;
    background: #E8381C;
  }
  .s2-headline {
    margin-top: 42px;
    width: 820px;
    font-size: 58px;
    font-weight: 700;
    color: #171614;
    line-height: 1.32;
  }
  .s2-sub {
    margin-top: 18px;
    width: 780px;
    font-size: 32px;
    font-weight: 500;
    color: #6B655C;
    line-height: 1.45;
  }

  /* =====================================================================
     SCENE 3 (11.20 - 17.00s): 5 VECTOR CATEGORIES + LIVE SLOT PICKER
     ===================================================================== */
  .s-top-head {
    position: absolute;
    top: 196px;
    left: 135px;
    width: 810px;
    text-align: center;
  }
  .s-top-h {
    font-size: 62px;
    font-weight: 700;
    color: #171614;
    line-height: 1.24;
  }
  .s-top-h .acc { color: #E8381C; }

  .cat-strip {
    position: absolute;
    top: 408px;
    left: 135px;
    width: 810px;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 12px;
  }
  .cat-tile {
    background: #FFFFFF;
    border: 1.5px solid #E5E0D7;
    border-radius: 18px;
    padding: 18px 8px 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    color: #6B655C;
    box-shadow: 0 6px 18px rgba(23,22,20,0.03);
  }
  .cat-tile.active {
    background: #FDF0ED;
    border-color: #E8381C;
    border-width: 2px;
    color: #E8381C;
    box-shadow: 0 12px 28px rgba(232,56,28,0.12);
  }
  .cat-ic {
    width: 52px;
    height: 52px;
    border-radius: 14px;
    background: #F7F5F0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .cat-tile.active .cat-ic {
    background: #E8381C;
    color: #FFFFFF;
  }
  .cat-lbl {
    font-size: 17px;
    font-weight: 700;
    color: #171614;
    text-align: center;
    white-space: nowrap;
  }
  .cat-tile.active .cat-lbl {
    color: #E8381C;
  }

  .slots-card {
    position: absolute;
    top: 576px;
    left: 135px;
    width: 810px;
    background: #FFFFFF;
    border: 1.5px solid #E5E0D7;
    border-radius: 28px;
    padding: 36px 38px 36px;
    box-shadow: 0 24px 58px rgba(23,22,20,0.06);
  }
  .slots-hdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 26px;
    border-bottom: 1.5px solid #EFEAE1;
  }
  .slots-hdr-r {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .court-badge {
    width: 60px;
    height: 60px;
    border-radius: 16px;
    background: #FDF0ED;
    color: #E8381C;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .live-chip {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    padding: 10px 20px;
    border-radius: 999px;
    background: #ECF7F1;
    color: #1D6F48;
    font-size: 20px;
    font-weight: 700;
  }
  .live-dot {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    background: #1D6F48;
  }
  .slots-grid {
    margin-top: 28px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }
  .slot-btn {
    position: relative;
    background: #F7F5F0;
    border: 1.5px solid #E5E0D7;
    border-radius: 20px;
    padding: 26px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    overflow: hidden;
  }
  .slot-btn.booked {
    background: #FAF8F4;
    border-color: #EFEAE1;
    opacity: 0.52;
  }
  .slot-btn.selected {
    background: #E8381C;
    border-color: #E8381C;
    box-shadow: 0 14px 32px rgba(232,56,28,0.28);
  }
  .sl-time {
    font-size: 31px;
    font-weight: 700;
    color: #171614;
  }
  .slot-btn.booked .sl-time {
    text-decoration: line-through;
    color: #8A8378;
    font-weight: 500;
  }
  .slot-btn.selected .sl-time {
    color: #FFFFFF;
  }
  .sl-state {
    font-size: 20px;
    font-weight: 600;
    color: #1D6F48;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .slot-btn.booked .sl-state { color: #8A8378; }
  .slot-btn.selected .sl-state { color: #FFFFFF; font-weight: 700; }

  #slot-tap-ripple {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 90px;
    height: 90px;
    border-radius: 999px;
    border: 4px solid #FFFFFF;
    background: rgba(255,255,255,0.25);
    transform: translate(-50%,-50%) scale(0.2);
    opacity: 0;
  }
  #slots-cta {
    margin-top: 28px;
    height: 82px;
    border-radius: 18px;
    background: #EAE4DA;
    color: #6B655C;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    font-size: 29px;
    font-weight: 700;
  }
  #slots-cta.ready {
    background: #171614;
    color: #FFFFFF;
  }

  /* =====================================================================
     SCENE 4 (17.00 - 21.80s): SIMPLE CONFIRMATION CARD (ACCURATE INFO)
     ===================================================================== */
  .conf-card {
    position: absolute;
    top: 432px;
    left: 135px;
    width: 810px;
    background: #FFFFFF;
    border: 1.5px solid #E5E0D7;
    border-radius: 30px;
    padding: 48px 44px 40px;
    box-shadow: 0 26px 64px rgba(23,22,20,0.06);
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .conf-title {
    margin-top: 26px;
    font-size: 48px;
    font-weight: 700;
    color: #171614;
    text-align: center;
  }
  .conf-sub {
    margin-top: 8px;
    font-size: 25px;
    font-weight: 500;
    color: #6B655C;
    text-align: center;
  }
  .conf-rows {
    margin-top: 38px;
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .conf-row {
    background: #F7F5F0;
    border: 1.5px solid #EAE4DA;
    border-radius: 20px;
    padding: 24px 28px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
  }
  .conf-row-r {
    display: flex;
    align-items: center;
    gap: 16px;
    color: #E8381C;
  }
  .conf-k {
    font-size: 25px;
    font-weight: 600;
    color: #6B655C;
  }
  .conf-v {
    font-size: 28px;
    font-weight: 700;
    color: #171614;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .pay-pill {
    padding: 9px 20px;
    border-radius: 999px;
    background: #FFFFFF;
    border: 1.5px solid #CFC8BC;
    color: #171614;
    font-size: 22px;
    font-weight: 700;
  }
  .conf-banner {
    margin-top: 28px;
    width: 100%;
    padding: 22px 24px;
    border-radius: 18px;
    background: #FDF0ED;
    border: 1.5px solid rgba(232,56,28,0.22);
    text-align: center;
    font-size: 24px;
    font-weight: 700;
    color: #E8381C;
  }

  /* =====================================================================
     SCENE 5 (21.80 - 28.00s): BRIGHT ARCHIVAL QR CODE DOWNLOAD FINALE
     ===================================================================== */
  #scene5 {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
  .s5-brand-wrap {
    margin-top: 186px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .s5-wordmark-row {
    margin-top: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 24px;
  }
  .s5-ar-word {
    font-size: 76px;
    font-weight: 700;
    color: #171614;
    line-height: 1.1;
    padding-bottom: 4px;
  }
  .s5-vdiv {
    width: 2px;
    height: 48px;
    background: #B8B0A4;
    border-radius: 2px;
  }
  .s5-en-word {
    font-size: 52px;
    color: #171614;
    line-height: 1;
    padding-top: 4px;
  }
  .s5-en-word .dot { color: #E8381C; }

  .s5-cta-head {
    margin-top: 40px;
    font-size: 52px;
    font-weight: 700;
    color: #171614;
    line-height: 1.24;
  }
  .s5-cta-sub {
    margin-top: 10px;
    font-size: 28px;
    font-weight: 500;
    color: #6B655C;
  }

  /* Hero Architectural QR Download Card */
  #s5-qr-card {
    margin-top: 40px;
    width: 616px;
    background: #FFFFFF;
    border: 2px solid #E5E0D7;
    border-radius: 34px;
    padding: 42px 42px 34px;
    box-shadow: 0 28px 68px rgba(23,22,20,0.08);
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .qr-frame {
    position: relative;
    width: 452px;
    height: 452px;
    padding: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .qr-frame svg.qr-svg-el {
    width: 412px;
    height: 412px;
    display: block;
  }
  .qr-corners {
    position: absolute;
    inset: 0;
    width: 452px;
    height: 452px;
    pointer-events: none;
  }
  .s5-url-pill {
    margin-top: 26px;
    width: 100%;
    height: 76px;
    border-radius: 999px;
    background: #171614;
    color: #FFFFFF;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 18px;
    font-size: 28px;
    font-weight: 700;
  }
  .s5-url-pill .free-tag {
    padding: 6px 18px;
    border-radius: 999px;
    background: #E8381C;
    color: #FFFFFF;
    font-size: 21px;
    font-weight: 700;
  }

  /* Custom Vector Store Badges (strictly above Reels/TikTok bottom overlay y=1490) */
  #s5-stores {
    margin-top: 34px;
    width: 780px;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 14px;
  }
  .store-badge {
    height: 70px;
    border-radius: 16px;
    background: #FFFFFF;
    border: 1.5px solid #CFC8BC;
    color: #171614;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    font-size: 22px;
    font-weight: 700;
    box-shadow: 0 6px 18px rgba(23,22,20,0.03);
  }

  /* Minimal quiet bottom scene step dots (inside safe zone top-center y=126px) */
  #step-dots {
    position: absolute;
    top: 126px;
    left: 540px;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 10px;
    z-index: 60;
    direction: ltr;
    pointer-events: none;
  }
  .sd {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: rgba(245,242,235,0.24);
  }
  .sd.active {
    width: 28px;
    background: #E8381C;
  }
</style>
</head>
<body>
<div class="stage">

  <!-- Quiet 5-scene indicator dots (top safe bar y=126px) -->
  <div id="step-dots">
    <div id="sd-0" class="sd active"></div>
    <div id="sd-1" class="sd"></div>
    <div id="sd-2" class="sd"></div>
    <div id="sd-3" class="sd"></div>
    <div id="sd-4" class="sd"></div>
  </div>

  <!-- ================= SCENE 1 (0.00 - 6.20s): THE CORE PROBLEM ================= -->
  <div id="scene1">
    <svg class="s1-grid" viewBox="0 0 1080 1920" fill="none">
      <rect x="40" y="40" width="1000" height="1840" rx="20" stroke="#F5F2EB" stroke-opacity="0.08" stroke-width="1.5"/>
      <line x1="135" y1="40" x2="135" y2="1880" stroke="#F5F2EB" stroke-opacity="0.035" stroke-width="1"/>
      <line x1="945" y1="40" x2="945" y2="1880" stroke="#F5F2EB" stroke-opacity="0.035" stroke-width="1"/>
    </svg>

    <div id="s1-title">عايز تحجز ملعب<br/>أو حلاقة النهاردة؟</div>

    <!-- Vector Ringing -> Missed Call -->
    <div id="s1-call-card">
      <div class="call-left">
        <div id="call-ic-wrap" class="call-ic-wrap">
          <div id="rp-1" class="ring-pulse"></div>
          <div id="rp-2" class="ring-pulse"></div>
          <span id="call-ic-ring">${icPhone}</span>
          <span id="call-ic-miss" style="display:none;">${icPhoneMissed}</span>
        </div>
        <div>
          <div id="call-title" class="call-title">جاري الاتصال بالمكان...</div>
          <div id="call-sub" class="call-sub">يرن بدون رد...</div>
        </div>
      </div>
      <div class="call-time">٠٧:٤٢ م</div>
    </div>

    <!-- Vector Chat Thread -->
    <div id="s1-chat">
      <div id="chat-out" class="chat-out">
        <div class="chat-out-txt">مساء الخير، في معاد فاضي الساعة ٨ النهاردة؟</div>
        <div class="chat-meta">
          <span>٠٧:٤٥ م</span>
          <span id="chat-seen" style="display:inline-flex;align-items:center;color:#9A9389;">${icDoubleCheck}</span>
          <span id="chat-seen-lbl">تمت القراءة</span>
        </div>
      </div>

      <div id="chat-typing">
        <div id="td-0" class="t-dot"></div>
        <div id="td-1" class="t-dot"></div>
        <div id="td-2" class="t-dot"></div>
      </div>

      <div id="chat-in">
        <div class="chat-in-txt">للأسف المعاد لسه محجوز من شوية.</div>
        <div class="chat-in-meta">٠٩:٣٨ م · بعد ساعتين انتظار</div>
      </div>
    </div>

    <!-- Core Question -->
    <div id="s1-question">
      <div class="s1-q-rule"></div>
      <div class="s1-q-txt">ليه الحجز لسه بالصعوبة دي؟</div>
    </div>
  </div>

  <!-- ================= WARM ARCHIVAL ALABASTER WORLD (SCENES 2 - 5) ================= -->
  <div id="light-world">
    <svg class="paper-grid" viewBox="0 0 1080 1920" fill="none">
      <line x1="135" y1="40" x2="135" y2="1880" stroke="#171614" stroke-opacity="0.035" stroke-width="1"/>
      <line x1="945" y1="40" x2="945" y2="1880" stroke="#171614" stroke-opacity="0.035" stroke-width="1"/>
      <circle cx="540" cy="860" r="405" stroke="#171614" stroke-opacity="0.03" stroke-width="1.2"/>
    </svg>
    <div class="paper-frame"></div>

    <!-- SCENE 2 (6.20 - 11.20s): FREE-STANDING BRAND REVEAL -->
    <div id="scene2" class="l-scene">
      <svg width="176" height="176" viewBox="0 0 256 256" fill="none">
        <circle id="s2-ring" cx="128" cy="128" r="24" stroke="#E8381C" stroke-width="3.5" opacity="0"/>
        <path id="s2-a1" d="M48 188 V92 A54 54 0 0 1 156 92" stroke="#171614" stroke-width="32" stroke-linecap="butt" stroke-dasharray="270" stroke-dashoffset="270"/>
        <path id="s2-a2" d="M208 68 V164 A54 54 0 0 1 100 164" stroke="#171614" stroke-width="32" stroke-linecap="butt" stroke-dasharray="270" stroke-dashoffset="270"/>
        <circle id="s2-sun" cx="128" cy="128" r="0" fill="#E8381C"/>
      </svg>
      <div id="s2-ar" class="s2-ar">حجزي</div>
      <div id="s2-en" class="s2-en en">Hagzy<span class="dot">.</span></div>
      <div id="s2-rule" class="s2-rule"></div>
      <div id="s2-headline" class="s2-headline">كل المواعيد المتاحة<br/>قدامك لايف.</div>
      <div id="s2-sub" class="s2-sub">من غير مكالمة واحدة · ومن غير انتظار.</div>
    </div>

    <!-- SCENE 3 (11.20 - 17.00s): 5 VECTOR CATEGORIES + LIVE SLOT PICKER -->
    <div id="scene3" class="l-scene">
      <div class="s-top-head">
        <div class="s-top-h">اختار مكانك ومعادك..<br/><span class="acc">بضغطة واحدة.</span></div>
      </div>

      <div class="cat-strip">
        ${catHtml}
      </div>

      <div id="s3-card" class="slots-card">
        <div class="slots-hdr">
          <div class="slots-hdr-r">
            <div class="court-badge">${icCourt}</div>
            <div>
              <div style="font-size:28px;font-weight:700;color:#171614;">ملعب ١ · بادل بانورامي</div>
              <div style="font-size:20px;font-weight:500;color:#6B655C;margin-top:3px;">الخميس · مواعيد حقيقية متجددة</div>
            </div>
          </div>
          <div class="live-chip">
            <span id="s3-live-dot" class="live-dot"></span>
            <span>متاح لايف</span>
          </div>
        </div>

        <div class="slots-grid">
          <div class="slot-btn booked">
            <span class="sl-time">٠٦:٠٠ م</span>
            <span class="sl-state">محجوز</span>
          </div>
          <div class="slot-btn">
            <span class="sl-time">٠٧:٠٠ م</span>
            <span class="sl-state">متاح</span>
          </div>
          <div id="slot-hero" class="slot-btn">
            <span class="sl-time">٠٨:٠٠ م</span>
            <span id="slot-hero-state" class="sl-state">متاح الآن</span>
            <div id="slot-tap-ripple"></div>
          </div>
          <div class="slot-btn">
            <span class="sl-time">٠٩:٠٠ م</span>
            <span class="sl-state">متاح</span>
          </div>
          <div class="slot-btn">
            <span class="sl-time">١٠:٠٠ م</span>
            <span class="sl-state">متاح</span>
          </div>
          <div class="slot-btn booked">
            <span class="sl-time">١١:٠٠ م</span>
            <span class="sl-state">محجوز</span>
          </div>
        </div>

        <div id="slots-cta">
          <span id="slots-cta-txt">اختر الموعد المناسب لك</span>
        </div>
      </div>
    </div>

    <!-- SCENE 4 (17.00 - 21.80s): SIMPLE CONFIRMATION CARD (ACCURATE INFO) -->
    <div id="scene4" class="l-scene">
      <div class="s-top-head">
        <div class="s-top-h">أكد حجزك في ثواني.<br/><span class="acc">وروح على معادك علطول.</span></div>
      </div>

      <div id="s4-card" class="conf-card">
        <svg width="136" height="136" viewBox="0 0 136 136" fill="none">
          <circle id="c4-halo" cx="68" cy="68" r="46" stroke="#1D6F48" stroke-width="3" opacity="0"/>
          <circle id="c4-disc" cx="68" cy="68" r="0" fill="#1D6F48"/>
          <path id="c4-chk" d="M48 69.5 L62 83.5 L89 55" stroke="#FFFFFF" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="68" stroke-dashoffset="68"/>
        </svg>

        <div class="conf-title">حجزك مؤكد وجاهز</div>
        <div class="conf-sub">مفيش انتظار ولا لخبطة مواعيد</div>

        <div class="conf-rows">
          <div id="cr-0" class="conf-row">
            <div class="conf-row-r">${icCalendar}<span class="conf-k">الموعد</span></div>
            <div class="conf-v">الليلة · ٠٨:٠٠ مساءً</div>
          </div>
          <div id="cr-1" class="conf-row">
            <div class="conf-row-r">${icWallet}<span class="conf-k">الدفع</span></div>
            <div class="conf-v">
              <span class="pay-pill en-sub">InstaPay</span>
              <span class="pay-pill">المحافظ الإلكترونية</span>
            </div>
          </div>
          <div id="cr-2" class="conf-row">
            <div class="conf-row-r">${icTicket}<span class="conf-k">الدخول</span></div>
            <div class="conf-v">تذكرة رقمية جاهزة بالتطبيق</div>
          </div>
        </div>

        <div id="c4-banner" class="conf-banner">
          بدون مكالمات · بدون انتظار · متاح في كل محافظات مصر
        </div>
      </div>
    </div>

    <!-- SCENE 5 (21.80 - 28.00s): BRIGHT ARCHIVAL QR CODE DOWNLOAD FINALE -->
    <div id="scene5" class="l-scene">
      <div id="s5-brand" class="s5-brand-wrap">
        ${hagzyMark('#171614', '#E8381C', 86)}
        <div class="s5-wordmark-row">
          <span class="s5-ar-word">حجزي</span>
          <span class="s5-vdiv"></span>
          <span class="s5-en-word en">Hagzy<span class="dot">.</span></span>
        </div>
      </div>

      <div id="s5-head" class="s5-cta-head">امسح الكود وحمّل حجزي الآن</div>
      <div id="s5-sub" class="s5-cta-sub">احجز ملعبك، صالونك، أو خروجاتك في ثواني</div>

      <div id="s5-qr-card">
        <div class="qr-frame">
          <svg id="s5-corners" class="qr-corners" viewBox="0 0 452 452" fill="none">
            <path d="M4 46 V14 Q4 4 14 4 H46" stroke="#E8381C" stroke-width="5" stroke-linecap="round"/>
            <path d="M406 4 H438 Q448 4 448 14 V46" stroke="#E8381C" stroke-width="5" stroke-linecap="round"/>
            <path d="M448 406 V438 Q448 448 438 448 H406" stroke="#E8381C" stroke-width="5" stroke-linecap="round"/>
            <path d="M46 448 H14 Q4 448 4 438 V406" stroke="#E8381C" stroke-width="5" stroke-linecap="round"/>
          </svg>
          <div style="width:404px;height:404px;">
            ${qrDownloadSvg.replace('<svg ', '<svg class="qr-svg-el" ')}
          </div>
        </div>
        <div class="s5-url-pill">
          <span class="free-tag">مجاناً</span>
          <span class="en" style="font-size:31px;color:#FFFFFF;">hagzy.shop</span>
        </div>
      </div>

      <div id="s5-stores">
        <div class="store-badge">${icApple}<span class="en-sub">App Store</span></div>
        <div class="store-badge">${icPlay}<span class="en-sub">Google Play</span></div>
        <div class="store-badge">${icGlobe}<span class="en-sub">Web App</span></div>
      </div>
    </div>
  </div>

  <div class="grain"></div>
</div>

<script>
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, u) => a + (b - a) * u;
const invLerp = (a, b, v) => clamp((v - a) / (b - a));
const cubicOut = (u) => 1 - Math.pow(1 - clamp(u), 3);
const hagzyEase = (u) => 1 - Math.pow(1 - clamp(u), 4);
const smoothStep = (u) => {
  u = clamp(u);
  return u * u * (3 - 2 * u);
};
const el = (id) => document.getElementById(id);

function setActiveStepDot(idx, isLight) {
  for (let i = 0; i < 5; i++) {
    const d = el('sd-' + i);
    const active = i === idx;
    d.className = active ? 'sd active' : 'sd';
    if (!active) {
      d.style.background = isLight ? 'rgba(23,22,20,0.16)' : 'rgba(245,242,235,0.22)';
    } else {
      d.style.background = '#E8381C';
    }
  }
}

window.setTimelineTime = function (t) {
  // Top quiet step dot indicator
  let activeScene = 0;
  if (t >= 21.80) activeScene = 4;
  else if (t >= 17.00) activeScene = 3;
  else if (t >= 11.20) activeScene = 2;
  else if (t >= 6.20) activeScene = 1;
  setActiveStepDot(activeScene, t >= 6.28);

  // =========================================================================
  // SCENE 1 (0.00 - 6.65s): THE CORE PROBLEM
  // =========================================================================
  const s1 = el('scene1');
  if (t < 6.75) {
    s1.style.display = 'block';
    const titleU = hagzyEase(invLerp(0.12, 0.72, t));
    el('s1-title').style.opacity = String(titleU.toFixed(3));
    el('s1-title').style.transform = 'translateY(' + lerp(26, 0, titleU).toFixed(1) + 'px)';

    // Beat 1A: Ringing -> Missed Call
    const callU = hagzyEase(invLerp(0.42, 0.96, t));
    el('s1-call-card').style.opacity = String(callU.toFixed(3));
    el('s1-call-card').style.transform = 'translateY(' + lerp(28, 0, callU).toFixed(1) + 'px)';

    const missed = t >= 2.12;
    el('call-ic-wrap').className = missed ? 'call-ic-wrap missed' : 'call-ic-wrap';
    el('call-ic-ring').style.display = missed ? 'none' : 'flex';
    el('call-ic-miss').style.display = missed ? 'flex' : 'none';
    el('call-title').textContent = missed ? 'المكالمة لم يُرد عليها' : 'جاري الاتصال بالمكان...';
    el('call-sub').className = missed ? 'call-sub missed' : 'call-sub';
    el('call-sub').textContent = missed ? 'لا يوجد رد · ٣ مكالمات فائتة' : 'يرن بدون رد...';
    el('s1-call-card').style.borderColor = missed ? 'rgba(255,92,64,0.45)' : '#35312C';

    // Concentric phone ring pulses during 0.55 - 2.08s
    if (!missed && t >= 0.55) {
      const p1 = ((t - 0.55) * 1.25) % 1;
      const p2 = ((t - 0.55) * 1.25 + 0.5) % 1;
      el('rp-1').style.opacity = String(((1 - p1) * 0.48).toFixed(3));
      el('rp-1').style.transform = 'scale(' + lerp(1.0, 1.48, p1).toFixed(3) + ')';
      el('rp-2').style.opacity = String(((1 - p2) * 0.36).toFixed(3));
      el('rp-2').style.transform = 'scale(' + lerp(1.0, 1.48, p2).toFixed(3) + ')';
    } else {
      el('rp-1').style.opacity = '0';
      el('rp-2').style.opacity = '0';
    }

    // Beat 1B: Vector Chat Thread
    const outU = hagzyEase(invLerp(2.50, 3.05, t));
    el('chat-out').style.opacity = String(outU.toFixed(3));
    el('chat-out').style.transform = 'translateY(' + lerp(24, 0, outU).toFixed(1) + 'px)';
    const seen = t >= 3.05;
    el('chat-seen').style.color = seen ? '#60A5FA' : '#9A9389';
    el('chat-seen-lbl').textContent = seen ? 'تمت القراءة' : 'تم الإرسال';

    // Typing dots (3.10 - 3.75s)
    const typIn = cubicOut(invLerp(3.08, 3.30, t));
    const typOut = cubicOut(invLerp(3.66, 3.82, t));
    el('chat-typing').style.opacity = String((typIn * (1 - typOut)).toFixed(3));
    for (let d = 0; d < 3; d++) {
      const bounce = Math.sin(t * 7.5 - d * 1.0) * 4.5;
      el('td-' + d).style.transform = 'translateY(' + bounce.toFixed(1) + 'px)';
    }

    // Incoming rejection reply (3.75s)
    const inU = hagzyEase(invLerp(3.75, 4.28, t));
    el('chat-in').style.opacity = String(inU.toFixed(3));
    el('chat-in').style.transform = 'translateY(' + lerp(22, 0, inU).toFixed(1) + 'px)';

    // Beat 1C: Core relatable question (4.42s)
    const qU = hagzyEase(invLerp(4.42, 5.05, t));
    el('s1-question').style.opacity = String(qU.toFixed(3));
    el('s1-question').style.transform = 'translateY(' + lerp(26, 0, qU).toFixed(1) + 'px)';

    // Gentle parallax push as Warm Alabaster curtain wipes upward (5.92 - 6.62s)
    const wipeU = smoothStep(invLerp(5.92, 6.62, t));
    s1.style.transform = 'translateY(' + (-wipeU * 140).toFixed(1) + 'px)';
  } else {
    s1.style.display = 'none';
  }

  // =========================================================================
  // WARM ALABASTER CURTAIN WIPE (5.92 - 6.62s)
  // =========================================================================
  const lw = el('light-world');
  if (t >= 5.90) {
    const wipeU = hagzyEase(invLerp(5.92, 6.62, t));
    lw.style.transform = 'translateY(' + lerp(1920, 0, wipeU).toFixed(1) + 'px)';
  } else {
    lw.style.transform = 'translateY(1920px)';
  }

  // =========================================================================
  // SCENE 2 (6.20 - 11.20s): FREE-STANDING BRAND REVEAL
  // =========================================================================
  const s2 = el('scene2');
  if (t >= 6.15 && t <= 11.45) {
    const exit = smoothStep(invLerp(10.72, 11.28, t));
    s2.style.opacity = String((1 - exit).toFixed(3));
    s2.style.transform = 'translateY(' + lerp(0, -38, exit).toFixed(1) + 'px)';

    // Exact Arena-Sundial path trace (matching lib/widgets/hagzy_brand.dart)
    const archU = cubicOut(invLerp(6.32, 7.18, t));
    const off = (270 * (1 - archU)).toFixed(1);
    el('s2-a1').setAttribute('stroke-dashoffset', off);
    el('s2-a2').setAttribute('stroke-dashoffset', off);

    const sunU = hagzyEase(invLerp(6.58, 7.12, t));
    el('s2-sun').setAttribute('r', (20 * sunU).toFixed(2));

    const ringU = cubicOut(invLerp(6.72, 7.62, t));
    el('s2-ring').setAttribute('r', (24 + 58 * ringU).toFixed(1));
    el('s2-ring').setAttribute('opacity', (ringU > 0.01 && ringU < 0.99 ? 0.36 * (1 - ringU) : 0).toFixed(3));

    const arU = hagzyEase(invLerp(6.86, 7.45, t));
    el('s2-ar').style.opacity = String(arU.toFixed(3));
    el('s2-ar').style.transform = 'translateY(' + lerp(28, 0, arU).toFixed(1) + 'px)';

    const enU = hagzyEase(invLerp(7.04, 7.58, t));
    el('s2-en').style.opacity = String(enU.toFixed(3));
    el('s2-en').style.transform = 'translateY(' + lerp(18, 0, enU).toFixed(1) + 'px)';

    el('s2-rule').style.width = (92 * cubicOut(invLerp(7.24, 7.72, t))).toFixed(1) + 'px';

    const hU = hagzyEase(invLerp(7.35, 7.95, t));
    el('s2-headline').style.opacity = String(hU.toFixed(3));
    el('s2-headline').style.transform = 'translateY(' + lerp(26, 0, hU).toFixed(1) + 'px)';

    const subU = hagzyEase(invLerp(7.60, 8.20, t));
    el('s2-sub').style.opacity = String(subU.toFixed(3));
    el('s2-sub').style.transform = 'translateY(' + lerp(20, 0, subU).toFixed(1) + 'px)';
  } else {
    s2.style.opacity = '0';
  }

  // =========================================================================
  // SCENE 3 (11.20 - 17.00s): 5 VECTOR CATEGORIES + LIVE SLOT PICKER
  // =========================================================================
  const s3 = el('scene3');
  if (t >= 11.05 && t <= 17.25) {
    const enter = hagzyEase(invLerp(11.12, 11.72, t));
    const exit = smoothStep(invLerp(16.52, 17.08, t));
    s3.style.opacity = String((enter * (1 - exit)).toFixed(3));
    s3.style.transform = 'translateY(' + (lerp(42, 0, enter) + lerp(0, -38, exit)).toFixed(1) + 'px)';

    // Calm sequential highlight across the 5 categories (11.5s -> 13.4s), then settle on Sports (0)
    let activeCat = 0;
    if (t >= 11.55 && t < 12.00) activeCat = 0;
    else if (t >= 12.00 && t < 12.42) activeCat = 1;
    else if (t >= 12.42 && t < 12.84) activeCat = 2;
    else if (t >= 12.84 && t < 13.26) activeCat = 3;
    else if (t >= 13.26 && t < 13.64) activeCat = 4;
    else activeCat = 0;

    for (let i = 0; i < 5; i++) {
      el('cat-' + i).className = i === activeCat ? 'cat-tile active' : 'cat-tile';
    }

    // Subtle live dot breathing
    el('s3-live-dot').style.opacity = String((0.55 + 0.45 * Math.sin(t * 4.2)).toFixed(3));

    // Smooth HagzyTap selection of 08:00 PM slot at 14.10s
    const picked = t >= 14.10;
    const slotHero = el('slot-hero');
    slotHero.className = picked ? 'slot-btn selected' : 'slot-btn';
    el('slot-hero-state').innerHTML = picked ? '${icCheckSm}<span>تم الاختيار</span>' : 'متاح الآن';

    const tapDt = t - 14.10;
    if (tapDt >= 0 && tapDt < 0.55) {
      const sc = tapDt < 0.08 ? lerp(1, 0.965, tapDt / 0.08) : lerp(0.965, 1.0, cubicOut((tapDt - 0.08) / 0.24));
      slotHero.style.transform = 'scale(' + sc.toFixed(4) + ')';
      const rU = cubicOut(tapDt / 0.46);
      el('slot-tap-ripple').style.opacity = String(((1 - rU) * 0.85).toFixed(3));
      el('slot-tap-ripple').style.transform = 'translate(-50%,-50%) scale(' + lerp(0.25, 2.2, rU).toFixed(3) + ')';
    } else {
      slotHero.style.transform = 'scale(1)';
      el('slot-tap-ripple').style.opacity = '0';
    }

    // CTA transitions cleanly to ready state at 14.32s, soft press at 16.05s
    const ctaReady = t >= 14.32;
    const cta = el('slots-cta');
    cta.className = ctaReady ? 'ready' : '';
    el('slots-cta-txt').textContent = ctaReady ? 'تأكيد حجز ٠٨:٠٠ مساءً ←' : 'اختر الموعد المناسب لك';
    const cDt = t - 16.05;
    if (cDt >= 0 && cDt < 0.28) {
      const sc = cDt < 0.07 ? lerp(1, 0.97, cDt / 0.07) : lerp(0.97, 1.0, cubicOut((cDt - 0.07) / 0.20));
      cta.style.transform = 'scale(' + sc.toFixed(4) + ')';
    } else {
      cta.style.transform = 'scale(1)';
    }
  } else {
    s3.style.opacity = '0';
  }

  // =========================================================================
  // SCENE 4 (17.00 - 21.80s): SIMPLE CONFIRMATION CARD
  // =========================================================================
  const s4 = el('scene4');
  if (t >= 16.88 && t <= 22.05) {
    const enter = hagzyEase(invLerp(16.96, 17.56, t));
    const exit = smoothStep(invLerp(21.32, 21.88, t));
    s4.style.opacity = String((enter * (1 - exit)).toFixed(3));
    s4.style.transform = 'translateY(' + (lerp(42, 0, enter) + lerp(0, -38, exit)).toFixed(1) + 'px)';

    // Smooth success seal animation (17.26 - 18.02s)
    const discU = hagzyEase(invLerp(17.24, 17.68, t));
    const chkU = cubicOut(invLerp(17.46, 17.92, t));
    const haloU = cubicOut(invLerp(17.34, 18.22, t));
    el('c4-disc').setAttribute('r', (46 * discU).toFixed(2));
    el('c4-chk').setAttribute('stroke-dashoffset', (68 * (1 - chkU)).toFixed(2));
    el('c4-halo').setAttribute('r', (46 + 20 * haloU).toFixed(1));
    el('c4-halo').setAttribute('opacity', (haloU > 0.01 && haloU < 0.99 ? 0.35 * (1 - haloU) : 0).toFixed(3));

    // Calm staggered rows
    [0, 1, 2].forEach((ri) => {
      const ru = hagzyEase(invLerp(17.50 + ri * 0.14, 18.04 + ri * 0.14, t));
      const row = el('cr-' + ri);
      row.style.opacity = String(ru.toFixed(3));
      row.style.transform = 'translateY(' + lerp(18, 0, ru).toFixed(1) + 'px)';
    });
    const banU = hagzyEase(invLerp(18.02, 18.58, t));
    el('c4-banner').style.opacity = String(banU.toFixed(3));
    el('c4-banner').style.transform = 'translateY(' + lerp(14, 0, banU).toFixed(1) + 'px)';
  } else {
    s4.style.opacity = '0';
  }

  // =========================================================================
  // SCENE 5 (21.80 - 28.00s): BRIGHT ARCHIVAL QR CODE DOWNLOAD FINALE
  // =========================================================================
  const s5 = el('scene5');
  if (t >= 21.68) {
    const enter = hagzyEase(invLerp(21.74, 22.38, t));
    s5.style.opacity = String(enter.toFixed(3));

    const bU = hagzyEase(invLerp(21.76, 22.36, t));
    el('s5-brand').style.opacity = String(bU.toFixed(3));
    el('s5-brand').style.transform = 'translateY(' + lerp(24, 0, bU).toFixed(1) + 'px)';

    const hU = hagzyEase(invLerp(21.92, 22.52, t));
    el('s5-head').style.opacity = String(hU.toFixed(3));
    el('s5-head').style.transform = 'translateY(' + lerp(22, 0, hU).toFixed(1) + 'px)';

    const subU = hagzyEase(invLerp(22.04, 22.62, t));
    el('s5-sub').style.opacity = String(subU.toFixed(3));
    el('s5-sub').style.transform = 'translateY(' + lerp(16, 0, subU).toFixed(1) + 'px)';

    const qU = hagzyEase(invLerp(22.14, 22.82, t));
    el('s5-qr-card').style.opacity = String(qU.toFixed(3));
    el('s5-qr-card').style.transform = 'translateY(' + lerp(32, 0, qU).toFixed(1) + 'px) scale(' + lerp(0.95, 1.0, qU).toFixed(4) + ')';

    // Gentle single breath pulse on corner scan brackets (around 23.4s and 25.8s)
    const cPulse = 1 + 0.018 * Math.exp(-Math.pow((t - 23.4) * 2.4, 2)) + 0.014 * Math.exp(-Math.pow((t - 25.8) * 2.4, 2));
    el('s5-corners').style.transform = 'scale(' + cPulse.toFixed(4) + ')';

    const stU = hagzyEase(invLerp(22.42, 23.02, t));
    el('s5-stores').style.opacity = String(stU.toFixed(3));
    el('s5-stores').style.transform = 'translateY(' + lerp(18, 0, stU).toFixed(1) + 'px)';
  } else {
    s5.style.opacity = '0';
  }
};
</script>
</body>
</html>`;
}

async function launchWorkerBrowser(browserExe, stageUrl, idx) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), `hagzy-v3-w${idx}-`));
  const chrome = spawn(
    browserExe,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${prof}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-extensions',
      '--hide-scrollbars',
      '--disable-gpu-sandbox',
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  const debugPort = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome/Edge startup timeout')), 20000);
    chrome.stderr.on('data', (chunk) => {
      const m = chunk.toString().match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        clearTimeout(timer);
        resolve(Number(m[1]));
      }
    });
  });

  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const target = targets.find((t) => t.type === 'page') || targets[0];
  const cdp = new CdpClient(target.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: stageUrl });
  await cdp.send('Runtime.evaluate', {
    expression: `new Promise(async (resolve) => {
      if (document.readyState !== 'complete') await new Promise(r => window.addEventListener('load', r, { once: true }));
      try { await document.fonts.ready; } catch {}
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    })`,
    awaitPromise: true,
  });

  return {
    cdp,
    close: async () => {
      await cdp.close();
      chrome.kill('SIGKILL');
      setTimeout(() => {
        try {
          fs.rmSync(prof, { recursive: true, force: true });
        } catch {}
      }, 400);
    },
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const startMs = Date.now();
  fs.mkdirSync(WORK_DIR, { recursive: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // Fast ~2s custom music remux when --music is given and MP4 already exists
  if (args.musicFile && !args.forceRender && !args.preview && fs.existsSync(OUT_MP4)) {
    console.log(`Swapping soundtrack (--music): ${args.musicFile}`);
    const customWav = path.join(WORK_DIR, 'custom_music.wav');
    prepareCustomMusic(args.musicFile, customWav);
    const tmpMp4 = OUT_MP4.replace(/\.mp4$/i, '.remux.mp4');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-i', OUT_MP4,
        '-i', customWav,
        '-map', '0:v:0',
        '-map', '1:a:0',
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-b:a', '256k',
        '-ar', '48000',
        '-ac', '2',
        '-movflags', '+faststart',
        '-shortest',
        tmpMp4,
      ],
      { stdio: 'pipe' }
    );
    fs.renameSync(tmpMp4, OUT_MP4);
    fs.rmSync(customWav, { force: true });
    console.log(`✓ Re-muxed custom music into ${OUT_MP4} in ${((Date.now() - startMs) / 1000).toFixed(1)}s`);
    return;
  }

  ensureFontsAndGrain();
  const browserExe = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  if (!browserExe) throw new Error('Chrome/Edge executable not found.');

  let audioPath = MASTER_AUDIO_WAV;
  if (!args.preview) {
    if (args.musicFile) {
      console.log(`1/3 Mastering custom music track (-15 LUFS): ${args.musicFile}`);
      audioPath = prepareCustomMusic(args.musicFile, path.join(WORK_DIR, 'custom_music.wav'));
    } else if (!args.reuseAudio || !fs.existsSync(MASTER_AUDIO_WAV)) {
      console.log('1/3 Synthesizing 28.00s 92 BPM warm cinematic acoustic-ambient score...');
      generateWarmCinematicScore(MASTER_AUDIO_WAV);
    } else {
      console.log('1/3 Reusing mastered 28.00s warm cinematic soundtrack.');
    }
  }

  const stageHtml = buildStageHtml();
  const { server, port } = await startAssetServer(stageHtml);
  const stageUrl = `http://127.0.0.1:${port}/stage.html`;

  fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
  fs.mkdirSync(FRAMES_DIR, { recursive: true });

  const workerCount = args.preview ? 1 : WORKERS;
  console.log(`   Stage live at ${stageUrl} (${workerCount} Chrome worker${workerCount > 1 ? 's' : ''})`);
  const workers = await Promise.all(
    Array.from({ length: workerCount }, (_, idx) => launchWorkerBrowser(browserExe, stageUrl, idx))
  );

  if (args.preview) {
    const keyTimes = [
      1.15, 2.30, 3.40, 5.20,
      6.30, 7.05, 8.60, 10.20,
      12.20, 13.05, 14.30, 15.60,
      17.85, 19.60, 23.40, 26.50,
    ];
    console.log(`Rendering ${keyTimes.length} preview keyframes...`);
    try {
      for (let i = 0; i < keyTimes.length; i++) {
        await workers[0].cdp.send('Runtime.evaluate', { expression: `window.setTimelineTime(${keyTimes[i].toFixed(3)})` });
        const { data } = await workers[0].cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
        fs.writeFileSync(path.join(FRAMES_DIR, `kf_${String(i).padStart(2, '0')}.png`), Buffer.from(data, 'base64'));
      }
    } finally {
      await Promise.all(workers.map((w) => w.close()));
      server.close();
    }
    const previewSheet = path.join(WORK_DIR, 'preview_keyframes.png');
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-i', path.join(FRAMES_DIR, 'kf_%02d.png'),
        '-vf', 'scale=300:-1,tile=4x4:padding=10:color=#0B0A09',
        '-frames:v', '1',
        previewSheet,
      ],
      { stdio: 'pipe' }
    );
    fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
    console.log(`✓ Preview sheet saved: ${previewSheet} (${((Date.now() - startMs) / 1000).toFixed(1)}s)`);
    return;
  }

  console.log(`2/3 Rendering ${TOTAL_FRAMES} frames (${W}x${H} @ ${FPS}fps, ${DURATION_SEC.toFixed(1)}s) across ${WORKERS} workers...`);
  let doneCount = 0;
  let nextFrame = 0;

  async function workerLoop(w) {
    const { cdp } = w;
    while (true) {
      const idx = nextFrame++;
      if (idx >= TOTAL_FRAMES) break;
      const t = idx / FPS;
      await cdp.send('Runtime.evaluate', { expression: `window.setTimelineTime(${t.toFixed(5)})` });
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, optimizeForSpeed: true });
      fs.writeFileSync(path.join(FRAMES_DIR, `frame_${String(idx).padStart(5, '0')}.png`), Buffer.from(data, 'base64'));
      doneCount++;
      if (doneCount % 280 === 0 || doneCount === TOTAL_FRAMES) {
        const pct = ((doneCount / TOTAL_FRAMES) * 100).toFixed(0);
        const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
        console.log(`   Progress: ${doneCount}/${TOTAL_FRAMES} (${pct}%) in ${elapsed}s`);
      }
    }
  }

  try {
    await Promise.all(workers.map((w) => workerLoop(w)));
  } finally {
    await Promise.all(workers.map((w) => w.close()));
    server.close();
  }

  console.log('3/3 Mastering H.264 High@4.2 60fps MP4 + AAC 256kbps stereo...');
  execFileSync(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      '-framerate', String(FPS),
      '-i', path.join(FRAMES_DIR, 'frame_%05d.png'),
      '-i', audioPath,
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-c:v', 'libx264',
      '-profile:v', 'high',
      '-level:v', '4.2',
      '-pix_fmt', 'yuv420p',
      '-r', String(FPS),
      '-fps_mode', 'cfr',
      '-b:v', '14M',
      '-maxrate', '18M',
      '-bufsize', '28M',
      '-preset', 'medium',
      '-c:a', 'aac',
      '-b:a', '256k',
      '-ar', '48000',
      '-ac', '2',
      '-movflags', '+faststart',
      '-shortest',
      OUT_MP4,
    ],
    { stdio: 'pipe' }
  );

  // Export 2 visual QA contact sheets covering all 5 scenes + QR download finale
  const sheet1 = path.join(WORK_DIR, 'contact_sheet_1.png');
  const sheet2 = path.join(WORK_DIR, 'contact_sheet_2.png');
  execFileSync(
    'ffmpeg',
    ['-y', '-v', 'error', '-ss', '1.0', '-i', OUT_MP4, '-vf', 'fps=1/1.75,scale=320:-1,tile=4x2:padding=10:color=#0B0A09', '-frames:v', '1', sheet1],
    { stdio: 'pipe' }
  );
  execFileSync(
    'ffmpeg',
    ['-y', '-v', 'error', '-ss', '14.5', '-i', OUT_MP4, '-vf', 'fps=1/1.75,scale=320:-1,tile=4x2:padding=10:color=#0B0A09', '-frames:v', '1', sheet2],
    { stdio: 'pipe' }
  );

  if (!args.keepFrames) fs.rmSync(FRAMES_DIR, { recursive: true, force: true });

  const probe = JSON.parse(
    execFileSync('ffprobe', ['-v', 'quiet', '-print_format', 'json', '-show_streams', '-show_format', OUT_MP4], { encoding: 'utf8' })
  );
  const vs = probe.streams.find((s) => s.codec_type === 'video');
  const as = probe.streams.find((s) => s.codec_type === 'audio');
  const mb = (fs.statSync(OUT_MP4).size / (1024 * 1024)).toFixed(2);
  console.log(`\n✓ Master Social Ad Created: ${OUT_MP4}`);
  console.log(`  Video: ${vs.width}x${vs.height} | ${vs.codec_name} (${vs.profile}) | ${vs.pix_fmt} | ${vs.r_frame_rate} fps | ${Number(probe.format.duration).toFixed(2)}s | ${mb} MB`);
  console.log(`  Audio: ${as.codec_name} ${as.sample_rate}Hz ${as.channels}ch @ ${Math.round(Number(as.bit_rate) / 1000)} kbps (Warm 92 BPM, No VO)`);
  console.log(`  Sheets: ${sheet1} | ${sheet2}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
