import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { buildQrSvg } from './ad_qr.mjs';
import { generateAdAudio, DURATION_SEC } from './ad_audio.mjs';

const ROOT = process.cwd();
const ASSETS_DIR = path.join(ROOT, 'build', 'ad_assets');
const FRAMES_DIR = path.join(ROOT, 'build', 'tmp_ad_frames');
const OUT_DIR = path.join(ROOT, 'store_assets', 'promotional');
const OUT_MP4 = path.join(OUT_DIR, 'hagzy_ad_9x16_1080x1920.mp4');
const AUDIO_WAV = path.join(ASSETS_DIR, 'hagzy_ad_audio.wav');
const PROFILE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hagzy-ad-'));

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
].filter(Boolean);

const browserExe = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!browserExe) {
  console.error('Chrome/Edge executable not found.');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};

function startAssetServer(htmlContent) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const clean = (req.url || '/').split('?')[0];
      if (clean === '/' || clean === '/stage.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
        res.end(htmlContent);
        return;
      }
      const filePath = path.join(ASSETS_DIR, decodeURIComponent(clean.replace(/^\//, '')));
      if (!filePath.startsWith(ASSETS_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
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
    try { this.ws.close(); } catch {}
  }
}

function buildStageHtml() {
  const qrSvg = buildQrSvg('https://hagzy.shop/partner?scan=bk001', { dark: '#171614', light: '#FFFFFF' });

  // Clean Lucide-style crisp inline SVGs matching Flutter Material Icons used in Hagzy
  const icPin = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z"/><circle cx="12" cy="11" r="2.2" fill="currentColor" stroke="none"/></svg>`;
  const icSearch = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;
  const icMap = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>`;
  const icSports = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5.5 5.5"/><circle cx="18" cy="6" r="2.2" fill="currentColor" stroke="none"/></svg>`;
  const icSalon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="2.6"/><circle cx="6" cy="18" r="2.6"/><path d="M20 4 8.12 15.88"/><path d="M14.47 14.48 20 20"/><path d="M8.12 8.12 12 12"/></svg>`;
  const icGaming = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4"/><circle cx="15.5" cy="10.5" r="1" fill="currentColor" stroke="none"/><circle cx="17.5" cy="13.5" r="1" fill="currentColor" stroke="none"/></svg>`;
  const icWork = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7" r="3"/><circle cx="7" cy="16" r="3"/><circle cx="17" cy="16" r="3"/></svg>`;
  const icGym = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/></svg>`;
  const icHome = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.3 3 10.5v9.8c0 .6.4 1 1 1h5.5v-6h5v6H20c.6 0 1-.4 1-1v-9.8L12 3.3Z"/></svg>`;
  const icExplore = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5" fill="currentColor" stroke="none"/></svg>`;
  const icCal = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="17" rx="3"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="3" y1="9.5" x2="21" y2="9.5"/></svg>`;
  const icUser = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>`;
  const icCheck = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 12.5 9.8 17.2 19 7.8"/></svg>`;
  const icLock = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/></svg>`;
  const icShield = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M12 2.8 4.5 6v5.5c0 4.8 3.2 9.1 7.5 10.4 4.3-1.3 7.5-5.6 7.5-10.4V6L12 2.8Z"/><polyline points="8.8 12.2 11 14.4 15.4 10"/></svg>`;
  const icTimer = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M9.5 2.5h5"/></svg>`;
  const icQr = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1.2"/><rect x="14" y="3" width="7" height="7" rx="1.2"/><rect x="3" y="14" width="7" height="7" rx="1.2"/><path d="M14 14h3v3h-3zM19 14v3M14 19h7v2"/></svg>`;

  const hagzyMarkInline = (archColor = '#171614', sunColor = '#E8381C', size = 32) => `
    <svg width="${size}" height="${size}" viewBox="0 0 256 256" fill="none">
      <path d="M48 188 V92 A54 54 0 0 1 156 92" stroke="${archColor}" stroke-width="32" stroke-linecap="butt"/>
      <path d="M208 68 V164 A54 54 0 0 1 100 164" stroke="${archColor}" stroke-width="32" stroke-linecap="butt"/>
      <circle cx="128" cy="128" r="20" fill="${sunColor}"/>
    </svg>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<link rel="stylesheet" href="/fonts.css" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px;
    height: 1920px;
    overflow: hidden;
    background: #121110;
    font-family: 'Plus Jakarta Sans', 'Readex Pro', sans-serif;
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }
  .stage {
    position: relative;
    width: 1080px;
    height: 1920px;
    overflow: hidden;
    perspective: 2400px;
    perspective-origin: 540px 1040px;
  }

  /* Layered studio backgrounds */
  .bg-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  #bg-dark {
    background:
      radial-gradient(960px 960px at 50% 62%, rgba(232,56,28,0.16) 0%, rgba(232,56,28,0.03) 45%, transparent 74%),
      linear-gradient(170deg, #161412 0%, #11100E 55%, #0D0C0B 100%);
  }
  #bg-light {
    background:
      radial-gradient(980px 980px at 50% 64%, rgba(232,56,28,0.09) 0%, rgba(232,56,28,0.02) 45%, transparent 72%),
      linear-gradient(175deg, #F9F7F3 0%, #F7F5F0 55%, #EEE9DF 100%);
    clip-path: circle(0px at 540px 960px);
  }
  .court-geo {
    position: absolute;
    inset: 0;
    width: 1080px;
    height: 1920px;
    pointer-events: none;
  }
  .grain {
    position: absolute;
    inset: 0;
    opacity: 0.036;
    pointer-events: none;
    background-image: url('/grain.png');
    background-repeat: repeat;
  }

  /* ACT I: HOOK & CHRONO-SUN */
  #act1-hook {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    z-index: 5;
  }
  .hook-stack {
    display: flex;
    flex-direction: column;
    gap: 22px;
    width: 780px;
  }
  .hook-msg {
    background: rgba(28,26,24,0.92);
    border: 1.5px solid #35312C;
    border-radius: 26px;
    padding: 28px 34px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    box-shadow: 0 28px 60px rgba(0,0,0,0.45);
    opacity: 0;
  }
  .hook-msg-title {
    color: #F5F2EB;
    font-size: 38px;
    font-weight: 700;
    letter-spacing: -0.9px;
  }
  .hook-pill {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 10px 20px;
    border-radius: 999px;
    font-size: 21px;
    font-weight: 700;
    background: #25221F;
    color: #BEB7AD;
    border: 1px solid #3D3832;
  }
  .hook-pill.alert {
    background: rgba(232,56,28,0.16);
    color: #FF6B52;
    border-color: rgba(232,56,28,0.42);
  }
  .dot-live {
    width: 11px;
    height: 11px;
    border-radius: 999px;
    background: #E8381C;
  }

  /* CHRONO-SUN BRAND REVEAL (2.00s - 4.00s) */
  #brand-reveal {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    z-index: 6;
    pointer-events: none;
    opacity: 0;
  }
  .reveal-lockup {
    display: flex;
    align-items: center;
    gap: 30px;
  }
  .reveal-word {
    font-size: 118px;
    font-weight: 800;
    letter-spacing: -4.2px;
    color: #171614;
    line-height: 1;
    overflow: hidden;
  }
  .reveal-word .dot { color: #E8381C; }
  .reveal-ar {
    font-family: 'Readex Pro', sans-serif;
    font-size: 46px;
    font-weight: 700;
    color: #E8381C;
    margin-top: 14px;
    letter-spacing: 0;
  }
  .reveal-headline {
    margin-top: 56px;
    text-align: center;
    font-size: 74px;
    font-weight: 800;
    letter-spacing: -2.4px;
    line-height: 1.06;
    color: #171614;
  }
  .reveal-headline span { color: #E8381C; }

  /* EDITORIAL HEADLINE STAGE (Top Safe Band y: 140 - 430) */
  #editorial-header {
    position: absolute;
    top: 140px;
    left: 84px;
    right: 84px;
    z-index: 20;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    pointer-events: none;
  }
  .ed-eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 10px 22px;
    border-radius: 999px;
    font-size: 20px;
    font-weight: 800;
    letter-spacing: 1.8px;
    text-transform: uppercase;
  }
  .ed-title {
    margin-top: 18px;
    font-size: 82px;
    font-weight: 800;
    letter-spacing: -3px;
    line-height: 1.02;
  }
  .ed-title .acc { color: #E8381C; }
  .ed-sub {
    margin-top: 14px;
    font-size: 28px;
    font-weight: 600;
    letter-spacing: -0.3px;
    line-height: 1.28;
  }
  .ed-sub-ar {
    font-family: 'Readex Pro', sans-serif;
    letter-spacing: 0;
    font-size: 31px;
  }

  /* 3D TITANIUM PHONE RIG */
  #phone-stage {
    position: absolute;
    left: 0;
    top: 0;
    width: 1080px;
    height: 1920px;
    z-index: 12;
    transform-style: preserve-3d;
    pointer-events: none;
  }
  .phone-rig {
    position: absolute;
    left: 540px;
    top: 1188px;
    transform-style: preserve-3d;
  }
  .phone-shadow {
    position: absolute;
    left: -380px;
    top: -710px;
    width: 760px;
    height: 1520px;
    border-radius: 140px;
    background: radial-gradient(ellipse 68% 78% at 50% 50%, rgba(14,12,10,0.42) 0%, rgba(14,12,10,0.18) 55%, rgba(14,12,10,0) 78%);
    transform: translateZ(-90px) translateY(56px);
  }
  .phone-chassis {
    position: relative;
    width: 696px;
    height: 1476px;
    margin-left: -348px;
    margin-top: -738px;
    border-radius: 104px;
    padding: 19px;
    background: linear-gradient(145deg, #3A3631 0%, #1A1816 42%, #2B2824 78%, #151311 100%);
    box-shadow:
      0 0 0 2.5px rgba(255,255,255,0.16),
      inset 0 0 0 2px rgba(255,255,255,0.12),
      0 42px 96px rgba(0,0,0,0.42);
    transform-style: preserve-3d;
  }
  /* Side hardware rail accent */
  .phone-btn {
    position: absolute;
    right: -4px;
    top: 340px;
    width: 4px;
    height: 112px;
    border-radius: 0 3px 3px 0;
    background: linear-gradient(180deg, #5A544C, #2A2622);
  }
  .phone-btn-vol1 {
    position: absolute;
    left: -4px;
    top: 290px;
    width: 4px;
    height: 74px;
    border-radius: 3px 0 0 3px;
    background: linear-gradient(180deg, #5A544C, #2A2622);
  }
  .phone-btn-vol2 {
    position: absolute;
    left: -4px;
    top: 382px;
    width: 4px;
    height: 74px;
    border-radius: 3px 0 0 3px;
    background: linear-gradient(180deg, #5A544C, #2A2622);
  }
  .phone-oled {
    position: relative;
    width: 658px;
    height: 1438px;
    border-radius: 86px;
    overflow: hidden;
    background: #F7F5F0;
  }
  /* Logical 412x900 app canvas scaled 1.597x cleanly into 658x1438 */
  .app-viewport {
    position: relative;
    width: 412px;
    height: 900px;
    transform-origin: top left;
    transform: scale(1.597087);
    overflow: hidden;
  }
  .screen-glint {
    position: absolute;
    inset: -200px;
    background: linear-gradient(112deg, transparent 36%, rgba(255,255,255,0.11) 48%, rgba(255,255,255,0.03) 54%, transparent 66%);
    pointer-events: none;
    z-index: 60;
  }

  /* Secondary depth phone for Act V bilingual showcase */
  #phone-secondary {
    position: absolute;
    left: 245px;
    top: 1170px;
    transform-style: preserve-3d;
    z-index: 9;
    opacity: 0;
  }
  .phone-chassis-sm {
    width: 560px;
    height: 1188px;
    margin-left: -280px;
    margin-top: -594px;
    border-radius: 84px;
    padding: 15px;
    background: linear-gradient(145deg, #3A3631 0%, #191715 50%, #272420 100%);
    box-shadow: 0 0 0 2px rgba(255,255,255,0.14), 0 42px 90px rgba(0,0,0,0.48);
  }
  .phone-oled-sm {
    width: 530px;
    height: 1158px;
    border-radius: 70px;
    overflow: hidden;
    background: #F7F5F0;
  }
  .app-viewport-sm {
    width: 412px;
    height: 900px;
    transform-origin: top left;
    transform: scale(1.2864);
    overflow: hidden;
  }

  /* Status Bar inside logical 412px app */
  .ios-status {
    position: absolute;
    top: 0; left: 0; right: 0;
    height: 44px;
    padding: 10px 24px 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    z-index: 55;
    pointer-events: none;
  }
  .ios-time { font-size: 14px; font-weight: 700; letter-spacing: -0.3px; }
  .ios-island {
    position: absolute; left: 50%; top: 10px; transform: translateX(-50%);
    width: 104px; height: 26px; border-radius: 999px; background: #070707;
  }
  .ios-icons { display: flex; align-items: center; gap: 5px; }
  .ios-home {
    position: absolute; bottom: 7px; left: 50%; transform: translateX(-50%);
    width: 132px; height: 4.5px; border-radius: 999px; z-index: 55; pointer-events: none;
  }

  /* APP SCREEN LAYERS (412 x 900) */
  .app-screen {
    position: absolute;
    inset: 0;
    padding-top: 44px;
    overflow: hidden;
  }

  /* Shared Flutter App Shell Header */
  .app-topbar {
    height: 52px;
    padding: 0 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .brand-lock { display: flex; align-items: center; gap: 8px; }
  .brand-txt { font-size: 19px; font-weight: 800; letter-spacing: -0.6px; }
  .brand-txt-ar { font-family: 'Readex Pro', sans-serif; font-size: 20px; font-weight: 700; letter-spacing: 0; }
  .hdr-actions { display: flex; align-items: center; gap: 6px; }
  .hdr-btn {
    height: 32px; min-width: 32px; padding: 0 9px;
    border-radius: 10px;
    display: flex; align-items: center; justify-content: center;
    font-size: 11px; font-weight: 800;
  }

  /* Floating Bottom Nav Dock */
  .dock {
    position: absolute;
    left: 12px; right: 12px; bottom: 18px;
    height: 62px;
    border-radius: 20px;
    padding: 6px 8px;
    display: flex;
    align-items: center;
    justify-content: space-around;
    z-index: 40;
  }
  .dock-item {
    flex: 1; height: 48px; border-radius: 14px;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 2px; font-size: 10px; font-weight: 700;
  }
  .dock-item svg { width: 18px; height: 18px; }

  /* HOME SCREEN (Light) */
  .area-chip {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 6px 11px; border-radius: 999px;
    background: #FFFFFF; border: 1px solid #E5E0D7;
    font-size: 12px; font-weight: 700; color: #171614;
  }
  .area-chip svg { width: 14px; height: 14px; color: #E8381C; }
  .wallet-chip {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 6px 11px; border-radius: 999px;
    background: #FFFFFF; border: 1px solid #E5E0D7;
    font-size: 12px; font-weight: 800; color: #171614;
  }
  .home-h1 { font-size: 22px; font-weight: 800; letter-spacing: -0.5px; color: #171614; margin-top: 10px; }
  .home-sub { font-size: 12.5px; font-weight: 500; color: #6B655C; margin-top: 3px; line-height: 1.35; }
  .cmd-row { display: flex; gap: 8px; margin-top: 12px; }
  .search-box {
    flex: 1; height: 44px; border-radius: 13px;
    background: #FFFFFF; border: 1px solid #E5E0D7;
    padding: 0 12px; display: flex; align-items: center; gap: 8px;
    font-size: 12.5px; color: #6B655C; font-weight: 500;
  }
  .search-box svg { width: 17px; height: 17px; color: #E8381C; flex-shrink: 0; }
  .map-btn {
    height: 44px; padding: 0 13px; border-radius: 13px;
    background: #171614; color: #FFFFFF;
    display: flex; align-items: center; gap: 6px;
    font-size: 12px; font-weight: 800;
  }
  .map-btn svg { width: 16px; height: 16px; }
  .sec-hd { font-size: 17px; font-weight: 800; letter-spacing: -0.35px; color: #171614; margin-top: 14px; }
  .sec-sub { font-size: 11.5px; color: #6B655C; font-weight: 500; margin-top: 1px; }
  .cat-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; margin-top: 9px; }
  .cat-card {
    background: #FFFFFF; border: 1px solid #E5E0D7; border-radius: 14px;
    padding: 11px 12px; box-shadow: 0 2px 10px rgba(23,22,20,0.04);
    transform-origin: center;
  }
  .cat-card.wide { grid-column: span 2; display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; }
  .cat-top { display: flex; align-items: center; justify-content: space-between; }
  .cat-ic {
    width: 34px; height: 34px; border-radius: 10px;
    background: #FDF0ED; color: #E8381C;
    display: flex; align-items: center; justify-content: center;
  }
  .cat-ic svg { width: 18px; height: 18px; }
  .cat-cnt {
    padding: 2px 7px; border-radius: 999px;
    background: #F0ECE4; color: #1D6F48; font-size: 10px; font-weight: 800;
  }
  .cat-title { font-size: 13.5px; font-weight: 800; color: #171614; margin-top: 8px; }
  .cat-sub { font-size: 11px; color: #6B655C; font-weight: 500; margin-top: 1px; }
  .venue-rail { display: flex; gap: 10px; margin-top: 9px; }
  .venue-mini {
    width: 210px; flex-shrink: 0;
    background: #FFFFFF; border: 1px solid #E5E0D7; border-radius: 14px; overflow: hidden;
  }
  .venue-mini-img {
    position: relative; height: 82px; width: 100%; overflow: hidden;
  }
  .venue-mini-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .open-tag {
    position: absolute; top: 7px; left: 7px;
    padding: 2px 7px; border-radius: 7px;
    background: rgba(23,22,20,0.82); color: #4ADE80;
    font-size: 9.5px; font-weight: 800;
  }
  .venue-mini-body { padding: 8px 10px; }
  .venue-mini-name { font-size: 12.5px; font-weight: 800; color: #171614; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .venue-mini-meta { display: flex; justify-content: space-between; margin-top: 2px; font-size: 10.5px; }

  /* Tap Ripple Indicator */
  .tap-cursor {
    position: absolute;
    width: 54px; height: 54px;
    border-radius: 999px;
    border: 3px solid #E8381C;
    background: rgba(232,56,28,0.22);
    transform: translate(-50%, -50%) scale(0);
    pointer-events: none;
    z-index: 50;
  }

  /* SCREEN B: MAP & NEAR ME */
  .map-canvas {
    position: relative;
    width: 100%; height: 100%;
    background: #EAE5DC;
    overflow: hidden;
  }
  .map-pin {
    position: absolute;
    padding: 6px 11px;
    border-radius: 999px;
    background: #171614;
    color: #FAF8F4;
    font-size: 11.5px;
    font-weight: 800;
    box-shadow: 0 10px 24px rgba(0,0,0,0.24);
    border: 1.5px solid rgba(255,255,255,0.2);
    display: flex; align-items: center; gap: 5px;
    transform-origin: bottom center;
  }
  .map-pin.featured { background: #E8381C; color: #FFFFFF; border-color: #FFFFFF; }
  .map-pin .pin-dot { width: 7px; height: 7px; border-radius: 999px; background: #4ADE80; }
  .map-sheet {
    position: absolute;
    left: 12px; right: 12px; bottom: 92px;
    background: #FFFFFF;
    border: 1px solid #E5E0D7;
    border-radius: 20px;
    overflow: hidden;
    box-shadow: 0 18px 44px rgba(23,22,20,0.18);
  }

  /* SCREEN C: LIVE SLOTS DARK MODE */
  .dark-bg { background: #121110; color: #F5F2EB; }
  .venue-hdr-card {
    background: #1C1A18; border: 1px solid #35312C; border-radius: 14px;
    padding: 13px;
  }
  .stepper { display: flex; align-items: center; gap: 7px; margin-top: 12px; }
  .step-box {
    flex: 1; background: #1C1A18; border: 1px solid #35312C; border-radius: 10px;
    padding: 7px 8px; font-size: 11px; font-weight: 700;
  }
  .step-box.done { border-color: rgba(74,222,128,0.4); }
  .step-box.active { background: #D93016; border-color: #FF5C40; color: #FFFFFF; }
  .chip-row { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 8px; }
  .unit-chip {
    padding: 8px 11px; border-radius: 10px;
    background: #1C1A18; border: 1px solid #35312C;
    color: #F5F2EB; font-size: 11.5px; font-weight: 700;
    display: inline-flex; align-items: center; gap: 6px;
  }
  .unit-chip.sel { background: #D93016; border-color: #FF5C40; color: #FFFFFF; }
  .dur-card {
    background: #1C1A18; border: 1px solid #35312C; border-radius: 12px;
    padding: 10px 13px; display: flex; align-items: center; justify-content: space-between;
    margin-top: 7px;
  }
  .dur-card.sel { border: 1.5px solid #FF5C40; background: #261B18; }
  .slot-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; margin-top: 9px; }
  .slot-pill {
    height: 44px; border-radius: 10px;
    background: #1C1A18; border: 1px solid #35312C;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    font-size: 11.5px; font-weight: 700; color: #F5F2EB;
  }
  .slot-pill.booked { background: #1B1917; color: #6B655C; border-color: #2A2622; }
  .slot-pill.held { background: #221D15; color: #FBBF24; border-color: rgba(251,191,36,0.28); }
  .slot-pill.sel { background: #D93016; border-color: #FF5C40; color: #FFFFFF; font-weight: 800; }
  .cta-primary {
    width: 100%; height: 48px; border-radius: 14px;
    background: #D93016; color: #FFFFFF;
    display: flex; align-items: center; justify-content: center; gap: 8px;
    font-size: 14px; font-weight: 800;
  }

  /* FLOATING 3D CALLOUTS OUTSIDE PHONE */
  .float-callout {
    position: absolute;
    z-index: 30;
    border-radius: 26px;
    padding: 20px 28px;
    display: flex;
    align-items: center;
    gap: 16px;
    pointer-events: none;
    box-shadow: 0 32px 72px rgba(0,0,0,0.34), 0 0 0 1.5px rgba(255,255,255,0.14);
    opacity: 0;
  }

  /* ACT IV: 3D QR PASS & SCANNER */
  #hero-qr-stage {
    position: absolute;
    inset: 0;
    z-index: 25;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    opacity: 0;
    transform-style: preserve-3d;
  }
  .qr-pass-card {
    position: relative;
    width: 720px;
    border-radius: 40px;
    background: #171614;
    border: 2px solid rgba(255,92,64,0.45);
    box-shadow: 0 56px 130px rgba(0,0,0,0.75), 0 0 0 1px rgba(255,255,255,0.08);
    overflow: hidden;
  }
  .qr-pass-hdr {
    background: #1C1A18;
    border-bottom: 1.5px solid #2E2A25;
    padding: 30px 36px;
    display: flex;
    align-items: center;
    gap: 20px;
  }
  .qr-box-wrap {
    position: relative;
    margin: 34px auto 26px;
    width: 440px;
    height: 440px;
    padding: 22px;
    border-radius: 30px;
    background: #FFFFFF;
    border: 2.5px solid rgba(255,92,64,0.45);
    overflow: hidden;
  }
  .qr-box-wrap svg { width: 100%; height: 100%; display: block; }
  .qr-glint {
    position: absolute;
    inset: -120px;
    background: linear-gradient(115deg, transparent 35%, rgba(255,255,255,0.22) 48%, transparent 62%);
    pointer-events: none;
  }

  /* Partner Scanner Reticle overlay over QR Pass */
  #scanner-overlay {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 492px;
    height: 492px;
    margin-left: -246px;
    margin-top: -246px;
    pointer-events: none;
    opacity: 0;
  }
  .scan-laser {
    position: absolute;
    left: 36px;
    right: 36px;
    height: 5px;
    border-radius: 4px;
    background: linear-gradient(90deg, rgba(232,56,28,0) 0%, #FF5C40 20%, #FFFFFF 50%, #FF5C40 80%, rgba(232,56,28,0) 100%);
    box-shadow: 0 0 24px #E8381C, 0 0 8px #FF5C40;
  }
  .verified-banner {
    position: absolute;
    left: 50%;
    bottom: 240px;
    transform: translateX(-50%);
    background: #14261C;
    border: 2px solid #4ADE80;
    color: #FAF8F4;
    padding: 22px 38px;
    border-radius: 999px;
    display: flex;
    align-items: center;
    gap: 16px;
    font-size: 32px;
    font-weight: 800;
    box-shadow: 0 28px 70px rgba(0,0,0,0.65);
    white-space: nowrap;
    opacity: 0;
  }

  /* ACT V: FINALE END CARD */
  #finale-stage {
    position: absolute;
    inset: 0;
    z-index: 35;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 0 84px;
    text-align: center;
    opacity: 0;
    pointer-events: none;
  }
  .finale-icon {
    width: 210px;
    height: 210px;
    border-radius: 50px;
    background: #F6F3EC;
    border: 2px solid rgba(255,255,255,0.16);
    box-shadow: 0 36px 84px rgba(0,0,0,0.62), 0 0 0 1px rgba(20,19,17,0.14);
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 48px;
  }
  .finale-brand {
    font-size: 116px;
    font-weight: 800;
    letter-spacing: -4.2px;
    color: #FAF8F4;
    line-height: 1;
  }
  .finale-brand span { color: #E8381C; }
  .finale-ar {
    font-family: 'Readex Pro', sans-serif;
    font-size: 52px;
    font-weight: 700;
    color: #FF5C40;
    margin-top: 10px;
  }
  .finale-rule {
    width: 104px;
    height: 6px;
    border-radius: 999px;
    background: #E8381C;
    margin: 40px 0 34px;
  }
  .finale-tag {
    font-size: 46px;
    font-weight: 800;
    letter-spacing: -1.3px;
    color: #FAF8F4;
    line-height: 1.18;
  }
  .finale-cats {
    margin-top: 18px;
    font-size: 25px;
    font-weight: 600;
    color: #BEB7AD;
  }
  .finale-cta {
    margin-top: 56px;
    padding: 24px 54px;
    border-radius: 999px;
    background: #E8381C;
    color: #FFFFFF;
    font-size: 31px;
    font-weight: 800;
    letter-spacing: -0.5px;
    box-shadow: 0 22px 54px rgba(232,56,28,0.42);
  }
  .finale-stores {
    margin-top: 28px;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: 1.4px;
    color: #8E877D;
    text-transform: uppercase;
  }
</style>
</head>
<body>
<div class="stage">
  <div id="bg-dark" class="bg-layer"></div>
  <svg id="geo-dark" class="court-geo" viewBox="0 0 1080 1920" fill="none">
    <rect x="64" y="420" width="952" height="1220" rx="56" stroke="rgba(255,255,255,0.05)" stroke-width="2"/>
    <line x1="540" y1="420" x2="540" y2="1640" stroke="rgba(255,255,255,0.04)" stroke-width="2"/>
    <circle cx="540" cy="1030" r="240" stroke="rgba(232,56,28,0.12)" stroke-width="2"/>
  </svg>

  <div id="bg-light" class="bg-layer">
    <svg id="geo-light" class="court-geo" viewBox="0 0 1080 1920" fill="none">
      <rect x="64" y="420" width="952" height="1220" rx="56" stroke="rgba(23,22,20,0.055)" stroke-width="2"/>
      <line x1="540" y1="420" x2="540" y2="1640" stroke="rgba(23,22,20,0.045)" stroke-width="2"/>
      <circle cx="540" cy="1030" r="240" stroke="rgba(232,56,28,0.10)" stroke-width="2"/>
    </svg>
  </div>

  <!-- ACT I: FRICTION HOOK -->
  <div id="act1-hook">
    <div id="hk-eyebrow" style="margin-bottom:28px;padding:9px 22px;border-radius:999px;background:#1C1A18;border:1px solid #35312C;color:#FF5C40;font-size:20px;font-weight:800;letter-spacing:1.8px;opacity:0;">FRIDAY NIGHT IN CAIRO · 7:45 PM</div>
    <div class="hook-stack">
      <div id="hk-1" class="hook-msg">
        <span class="hook-msg-title">Calling the padel court...</span>
        <span class="hook-pill">No answer</span>
      </div>
      <div id="hk-2" class="hook-msg">
        <span class="hook-msg-title">“Wait—is 8:00 PM free?”</span>
        <span class="hook-pill">Seen 14m ago</span>
      </div>
      <div id="hk-3" class="hook-msg">
        <span class="hook-msg-title">“Sorry, just got booked.”</span>
        <span class="hook-pill alert"><span class="dot-live"></span>Slot gone</span>
      </div>
    </div>
  </div>

  <!-- CHRONO-SUN DROP & BRAND REVEAL -->
  <div id="chrono-drop" style="position:absolute;left:540px;top:960px;z-index:7;pointer-events:none;opacity:0;">
    <svg id="chrono-svg" width="220" height="220" viewBox="0 0 256 256" style="margin-left:-110px;margin-top:-110px;" fill="none">
      <circle id="chrono-ring" cx="128" cy="128" r="28" stroke="#E8381C" stroke-width="3" opacity="0"/>
      <path id="chrono-arch-1" d="M48 188 V92 A54 54 0 0 1 156 92" stroke="#171614" stroke-width="32" stroke-linecap="butt" stroke-dasharray="266" stroke-dashoffset="266"/>
      <path id="chrono-arch-2" d="M208 68 V164 A54 54 0 0 1 100 164" stroke="#171614" stroke-width="32" stroke-linecap="butt" stroke-dasharray="266" stroke-dashoffset="266"/>
      <circle id="chrono-sun" cx="128" cy="128" r="20" fill="#E8381C"/>
    </svg>
  </div>

  <div id="brand-reveal">
    <div class="reveal-lockup">
      <div style="width:128px;height:128px;"></div>
      <div>
        <div class="reveal-word">Hagzy<span class="dot">.</span></div>
      </div>
    </div>
    <div class="reveal-ar" dir="rtl">حجزي</div>
    <div class="reveal-headline">Skip the calls.<br/>Book in <span>seconds.</span></div>
  </div>

  <!-- TOP EDITORIAL COPY STAGE -->
  <div id="editorial-header" style="opacity:0;">
    <div id="ed-eyebrow" class="ed-eyebrow"></div>
    <div id="ed-title" class="ed-title"></div>
    <div id="ed-sub" class="ed-sub"></div>
  </div>

  <!-- SECONDARY PHONE (ACT V DEPTH) -->
  <div id="phone-secondary">
    <div class="phone-chassis-sm">
      <div class="phone-oled-sm">
        <div class="app-viewport-sm" style="background:#F7F5F0;color:#171614;padding:54px 16px 16px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <div style="display:flex;align-items:center;gap:8px;">
              ${hagzyMarkInline('#171614', '#E8381C', 28)}
              <span style="font-size:18px;font-weight:800;letter-spacing:-0.5px;">Hagzy<span style="color:#E8381C;">.</span></span>
            </div>
            <span style="padding:5px 10px;border-radius:10px;background:#FFFFFF;border:1px solid #E5E0D7;font-size:11px;font-weight:800;">EN · Light</span>
          </div>
          <div style="font-size:18px;font-weight:800;letter-spacing:-0.4px;">Explore Venues</div>
          <div style="font-size:11.5px;color:#6B655C;margin-bottom:12px;">All 27 Egyptian Governorates</div>
          <div style="background:#FFFFFF;border:1px solid #E5E0D7;border-radius:16px;overflow:hidden;margin-bottom:12px;">
            <img src="/images/barber.jpg" style="width:100%;height:164px;object-fit:cover;display:block;"/>
            <div style="padding:12px 14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:14.5px;font-weight:800;">The Gentleman Barbershop</span>
                <span style="font-size:11px;font-weight:800;color:#1D6F48;">★ 4.89</span>
              </div>
              <div style="font-size:11.5px;color:#6B655C;margin-top:2px;">Sheikh Zayed, Giza · Chairs & Services</div>
              <div style="font-size:13px;font-weight:800;color:#E8381C;margin-top:8px;">180 EGP / hr</div>
            </div>
          </div>
          <div style="background:#FFFFFF;border:1px solid #E5E0D7;border-radius:16px;overflow:hidden;">
            <img src="/images/workspace.jpg" style="width:100%;height:142px;object-fit:cover;display:block;"/>
            <div style="padding:11px 14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:14px;font-weight:800;">The Hive Coworking</span>
                <span style="font-size:11px;font-weight:800;color:#1D6F48;">★ 4.91</span>
              </div>
              <div style="font-size:11.5px;color:#6B655C;margin-top:2px;">New Cairo · Meeting Rooms & Desks</div>
              <div style="font-size:12.5px;font-weight:800;color:#E8381C;margin-top:6px;">From 250 EGP / hr</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- HERO 3D PHONE RIG -->
  <div id="phone-stage">
    <div id="phone-rig" class="phone-rig">
      <div id="phone-shadow" class="phone-shadow"></div>
      <div id="phone-chassis" class="phone-chassis">
        <div class="phone-btn"></div>
        <div class="phone-btn-vol1"></div>
        <div class="phone-btn-vol2"></div>
        <div id="phone-oled" class="phone-oled">
          <div class="app-viewport" id="app-viewport">
            <!-- Status Bar -->
            <div id="ios-status" class="ios-status" style="color:#171614;">
              <span class="ios-time">9:41</span>
              <div class="ios-island"></div>
              <div class="ios-icons">
                <svg width="16" height="11" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="4.5" y="5.5" width="3" height="6.5" rx="1"/><rect x="9" y="3" width="3" height="9" rx="1"/><rect x="13.5" y="0" width="3" height="12" rx="1"/></svg>
                <svg width="15" height="11" viewBox="0 0 16 12" fill="none"><path d="M8 10.5a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Z" fill="currentColor"/><path d="M4.8 7.6a4.5 4.5 0 0 1 6.4 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M2.2 5a8.2 8.2 0 0 1 11.6 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
                <svg width="23" height="11" viewBox="0 0 26 13" fill="none"><rect x="1" y="1" width="21" height="11" rx="3" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.5"/><rect x="2.8" y="2.8" width="17.4" height="7.4" rx="1.6" fill="currentColor"/><path d="M23.5 4.5v4a1.5 1.5 0 0 0 0-4Z" fill="currentColor" fill-opacity="0.5"/></svg>
              </div>
            </div>

            <!-- SCREEN 1: HOME LAUNCHPAD (Light Mode) -->
            <div id="scr-home" class="app-screen" style="background:#F7F5F0;color:#171614;">
              <div class="app-topbar" style="position:relative;z-index:5;background:#F7F5F0;">
                <div class="brand-lock">
                  ${hagzyMarkInline('#171614', '#E8381C', 28)}
                  <span class="brand-txt">Hagzy<span style="color:#E8381C;">.</span></span>
                </div>
                <div class="hdr-actions">
                  <div class="hdr-btn" style="background:#FFFFFF;border:1px solid #E5E0D7;color:#171614;">AR</div>
                  <div class="hdr-btn" style="background:#FFFFFF;border:1px solid #E5E0D7;color:#171614;">☀</div>
                  <div class="hdr-btn" style="background:#FFFFFF;border:1px solid #E5E0D7;color:#171614;">K</div>
                </div>
              </div>
              <div style="overflow:hidden;height:804px;">
              <div id="home-scroll" style="padding:4px 16px 100px;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <div class="area-chip">${icPin} <span>All Egypt ▾</span></div>
                  <div class="wallet-chip"><span style="color:#E8381C;">●</span> 1,000 EGP</div>
                </div>
                <div class="home-h1">Welcome back, Karim</div>
                <div class="home-sub">Book courts, gyms & trainers, salons, lounges & workspaces.</div>
                <div class="cmd-row">
                  <div class="search-box">${icSearch} <span>Search padel, salons, gaming, study...</span></div>
                  <div class="map-btn">${icMap} <span>Map</span></div>
                </div>
                <div class="sec-hd">Pick a Category</div>
                <div class="sec-sub">Live open / total spots in All Egypt</div>
                <div class="cat-grid">
                  <div id="cat-sports" class="cat-card">
                    <div class="cat-top"><div class="cat-ic">${icSports}</div><span class="cat-cnt">4/4</span></div>
                    <div class="cat-title">Sports</div>
                    <div class="cat-sub">Padel & Football</div>
                  </div>
                  <div id="cat-salon" class="cat-card">
                    <div class="cat-top"><div class="cat-ic">${icSalon}</div><span class="cat-cnt">2/2</span></div>
                    <div class="cat-title">Grooming</div>
                    <div class="cat-sub">Salons & Barbers</div>
                  </div>
                  <div id="cat-lounge" class="cat-card">
                    <div class="cat-top"><div class="cat-ic">${icGaming}</div><span class="cat-cnt">3/3</span></div>
                    <div class="cat-title">Gaming & Escape</div>
                    <div class="cat-sub">Lounges & Rooms</div>
                  </div>
                  <div id="cat-work" class="cat-card">
                    <div class="cat-top"><div class="cat-ic">${icWork}</div><span class="cat-cnt">3/3</span></div>
                    <div class="cat-title">Workspaces</div>
                    <div class="cat-sub">Study & Studios</div>
                  </div>
                  <div id="cat-gym" class="cat-card wide">
                    <div style="display:flex;align-items:center;gap:10px;">
                      <div class="cat-ic">${icGym}</div>
                      <div>
                        <div class="cat-title" style="margin-top:0;">Gym & PT</div>
                        <div class="cat-sub">Gyms & Personal Trainers</div>
                      </div>
                    </div>
                    <span class="cat-cnt">2/2</span>
                  </div>
                </div>
                <div class="sec-hd">Available Tonight</div>
                <div class="sec-sub">Jump straight into instant slot booking</div>
                <div class="venue-rail">
                  <div class="venue-mini">
                    <div class="venue-mini-img">
                      <img src="/images/padel.jpg"/>
                      <span class="open-tag">Open Now</span>
                    </div>
                    <div class="venue-mini-body">
                      <div class="venue-mini-name">Smash Padel Club</div>
                      <div class="venue-mini-meta"><span style="color:#6B655C;">5th Settlement</span><span style="color:#E8381C;font-weight:800;">400 EGP</span></div>
                    </div>
                  </div>
                  <div class="venue-mini">
                    <div class="venue-mini-img">
                      <img src="/images/barber.jpg"/>
                      <span class="open-tag">Open Now</span>
                    </div>
                    <div class="venue-mini-body">
                      <div class="venue-mini-name">The Gentleman Barber</div>
                      <div class="venue-mini-meta"><span style="color:#6B655C;">Sheikh Zayed</span><span style="color:#E8381C;font-weight:800;">180 EGP</span></div>
                    </div>
                  </div>
                </div>
              </div>
              </div>
              <div id="home-tap-cursor" class="tap-cursor" style="left:110px;top:372px;"></div>
              <div class="dock" style="background:rgba(255,255,255,0.96);border:1px solid #E5E0D7;box-shadow:0 8px 24px rgba(23,22,20,0.08);">
                <div class="dock-item" style="background:#FDF0ED;color:#E8381C;">${icHome}<span>Home</span></div>
                <div class="dock-item" style="color:#6B655C;">${icExplore}<span>Explore</span></div>
                <div class="dock-item" style="color:#6B655C;">${icCal}<span>Bookings</span></div>
                <div class="dock-item" style="color:#6B655C;">${icUser}<span>Profile</span></div>
              </div>
            </div>

            <!-- SCREEN 2: INTERACTIVE MAP & VENUE PICKER -->
            <div id="scr-map" class="app-screen" style="background:#F7F5F0;opacity:0;pointer-events:none;">
              <div class="map-canvas">
                <!-- Clean Architectural Nile & Cairo Street Vector Cartography -->
                <svg viewBox="0 0 412 856" style="position:absolute;inset:0;width:100%;height:100%;" fill="none">
                  <rect width="412" height="856" fill="#EDE7DC"/>
                  <path d="M136 -20 C164 140 112 280 142 460 C168 620 120 750 135 880" stroke="#C9D8E4" stroke-width="26" stroke-linecap="round"/>
                  <path d="M0 165 H412 M0 310 H412 M0 475 H412 M85 0 V856 M245 0 V856 M340 0 V856" stroke="#DFD8CB" stroke-width="2"/>
                  <path d="M35 90 L380 280 M40 420 L395 215" stroke="#E4DDD1" stroke-width="4"/>
                  <circle cx="290" cy="240" r="70" fill="rgba(232,56,28,0.07)" stroke="rgba(232,56,28,0.22)" stroke-dasharray="5 5"/>
                  <text x="155" y="135" fill="#787166" font-size="11" font-weight="700" font-family="Plus Jakarta Sans">ZAMALEK</text>
                  <text x="242" y="210" fill="#787166" font-size="11" font-weight="700" font-family="Plus Jakarta Sans">NEW CAIRO</text>
                  <text x="58" y="340" fill="#787166" font-size="11" font-weight="700" font-family="Plus Jakarta Sans">SHEIKH ZAYED</text>
                  <text x="165" y="420" fill="#787166" font-size="11" font-weight="700" font-family="Plus Jakarta Sans">MAADI</text>
                </svg>
                <div style="position:absolute;top:14px;left:14px;right:14px;background:#FFFFFF;border:1px solid #E5E0D7;border-radius:14px;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;box-shadow:0 8px 22px rgba(23,22,20,0.08);">
                  <div style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:800;color:#171614;">
                    <span style="color:#E8381C;width:16px;height:16px;display:inline-flex;">${icPin}</span>
                    <span>Near Me · Cairo & Giza</span>
                  </div>
                  <span style="padding:4px 9px;border-radius:999px;background:#FDF0ED;color:#E8381C;font-size:10.5px;font-weight:800;">GPS Live</span>
                </div>
                <div id="mp-pin-1" class="map-pin featured" style="left:235px;top:216px;"><span class="pin-dot"></span>400 EGP</div>
                <div id="mp-pin-2" class="map-pin" style="left:54px;top:290px;">380 EGP</div>
                <div id="mp-pin-3" class="map-pin" style="left:162px;top:372px;">280 EGP</div>

                <div id="map-sheet" class="map-sheet">
                  <div style="position:relative;height:152px;">
                    <img src="/images/padel.jpg" style="width:100%;height:100%;object-fit:cover;display:block;"/>
                    <span style="position:absolute;top:10px;left:10px;padding:4px 10px;border-radius:999px;background:rgba(23,22,20,0.84);color:#4ADE80;font-size:10.5px;font-weight:800;">● Open Now · 3 Courts</span>
                    <span style="position:absolute;top:10px;right:10px;padding:4px 10px;border-radius:999px;background:#FFFFFF;color:#171614;font-size:11px;font-weight:800;">★ 4.90</span>
                  </div>
                  <div style="padding:14px 16px;">
                    <div style="font-size:17px;font-weight:800;color:#171614;">Smash Padel Club</div>
                    <div style="font-size:12px;color:#6B655C;margin-top:2px;">5th Settlement, New Cairo · 1.8 km away</div>
                    <div style="display:flex;align-items:center;justify-content:space-between;margin-top:12px;">
                      <div>
                        <span style="font-size:18px;font-weight:800;color:#171614;">400 EGP</span>
                        <span style="font-size:11.5px;color:#6B655C;"> / hr · 25% deposit</span>
                      </div>
                      <div id="map-book-btn" style="padding:10px 18px;border-radius:12px;background:#E8381C;color:#FFFFFF;font-size:12.5px;font-weight:800;">Book Instant</div>
                    </div>
                  </div>
                </div>
                <div id="map-tap-cursor" class="tap-cursor" style="left:316px;top:694px;"></div>
              </div>
              <div class="dock" style="background:rgba(255,255,255,0.96);border:1px solid #E5E0D7;">
                <div class="dock-item" style="color:#6B655C;">${icHome}<span>Home</span></div>
                <div class="dock-item" style="background:#FDF0ED;color:#E8381C;">${icExplore}<span>Explore</span></div>
                <div class="dock-item" style="color:#6B655C;">${icCal}<span>Bookings</span></div>
                <div class="dock-item" style="color:#6B655C;">${icUser}<span>Profile</span></div>
              </div>
            </div>

            <!-- SCREEN 3: LIVE SLOTS & DURATION (Dark Mode) -->
            <div id="scr-slots" class="app-screen dark-bg" style="opacity:0;pointer-events:none;">
              <div class="app-topbar">
                <div class="brand-lock">
                  ${hagzyMarkInline('#F5F2EB', '#FF5C40', 26)}
                  <span class="brand-txt" style="color:#F5F2EB;">Hagzy<span style="color:#FF5C40;">.</span></span>
                </div>
                <div class="hdr-actions">
                  <div class="hdr-btn" style="background:#1C1A18;border:1px solid #35312C;color:#F5F2EB;">AR</div>
                  <div class="hdr-btn" style="background:#1C1A18;border:1px solid #35312C;color:#FF5C40;">☾</div>
                </div>
              </div>
              <div style="padding:6px 16px;">
                <div class="venue-hdr-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <div style="font-size:16.5px;font-weight:800;color:#F5F2EB;">Smash Padel Club</div>
                    <span style="padding:3px 9px;border-radius:999px;background:rgba(255,92,64,0.16);color:#FF5C40;font-size:10.5px;font-weight:800;">Instant Hold</span>
                  </div>
                  <div style="font-size:11.5px;color:#BEB7AD;margin-top:3px;">5th Settlement, New Cairo · Panoramic WPT</div>
                  <div class="stepper">
                    <div class="step-box done"><span style="color:#4ADE80;">✓ Space</span><div style="font-size:10px;color:#BEB7AD;margin-top:1px;">Court 1</div></div>
                    <div class="step-box active">2 Time<div style="font-size:10px;opacity:0.9;margin-top:1px;">Pick slot</div></div>
                    <div class="step-box">3 Reserve<div style="font-size:10px;color:#BEB7AD;margin-top:1px;">Confirm</div></div>
                  </div>
                </div>

                <div style="font-size:13px;font-weight:800;margin-top:13px;color:#F5F2EB;">Choose Your Court</div>
                <div class="chip-row">
                  <div id="sl-court1" class="unit-chip">Court 1 · 400 EGP/h</div>
                  <div class="unit-chip">Court 2 · 400</div>
                  <div class="unit-chip">Court 3 · 350</div>
                </div>

                <div style="font-size:13px;font-weight:800;margin-top:13px;color:#F5F2EB;">Select Match Duration</div>
                <div id="sl-dur60" class="dur-card">
                  <div><div style="font-size:12.5px;font-weight:700;">1 Hour (60 min)</div><div style="font-size:10.5px;color:#BEB7AD;">Standard match</div></div>
                  <div style="font-size:13px;font-weight:800;color:#BEB7AD;">400 EGP</div>
                </div>
                <div id="sl-dur90" class="dur-card">
                  <div><div style="font-size:12.5px;font-weight:700;">1.5 Hours (90 min)</div><div style="font-size:10.5px;color:#BEB7AD;">Extended padel session</div></div>
                  <div style="font-size:13px;font-weight:800;color:#FF5C40;">550 EGP</div>
                </div>

                <div style="display:flex;align-items:center;justify-content:space-between;margin-top:14px;">
                  <div style="font-size:13px;font-weight:800;">Evening · 5 PM+</div>
                  <span style="padding:3px 9px;border-radius:999px;background:#1C1A18;border:1px solid #35312C;font-size:10.5px;color:#BEB7AD;font-weight:700;">Tonight · Fri</span>
                </div>
                <div class="slot-grid">
                  <div class="slot-pill booked">18:30 · Booked</div>
                  <div class="slot-pill held">19:00 · Held</div>
                  <div class="slot-pill">19:30</div>
                  <div id="sl-slot-20" class="slot-pill">20:00</div>
                  <div class="slot-pill">20:30</div>
                  <div class="slot-pill">21:00</div>
                </div>

                <div id="sl-cta" class="cta-primary" style="margin-top:16px;">
                  <span>Lock Slot & Pay Deposit · 138 EGP</span>
                </div>
              </div>
              <div id="slots-tap-cursor" class="tap-cursor" style="left:82px;top:636px;"></div>
              <div class="dock" style="background:rgba(28,26,24,0.96);border:1px solid #35312C;">
                <div class="dock-item" style="color:#BEB7AD;">${icHome}<span>Home</span></div>
                <div class="dock-item" style="background:#2C1B18;color:#FF5C40;">${icExplore}<span>Explore</span></div>
                <div class="dock-item" style="color:#BEB7AD;">${icCal}<span>Bookings</span></div>
                <div class="dock-item" style="color:#BEB7AD;">${icUser}<span>Profile</span></div>
              </div>
            </div>

            <!-- SCREEN 4: UNIFIED PAYMENT & HAGZY SUCCESS SEAL -->
            <div id="scr-pay" class="app-screen dark-bg" style="opacity:0;pointer-events:none;">
              <div class="app-topbar">
                <div class="brand-lock">
                  ${hagzyMarkInline('#F5F2EB', '#FF5C40', 26)}
                  <span class="brand-txt" style="color:#F5F2EB;">Instant Checkout</span>
                </div>
                <div style="padding:5px 10px;border-radius:999px;background:#2C1B18;border:1px solid rgba(255,92,64,0.4);color:#FF5C40;font-size:11px;font-weight:800;font-variant-numeric:tabular-nums;">
                  Hold 14:57
                </div>
              </div>

              <div id="pay-transfer-pane" style="padding:10px 16px;">
                <div style="display:flex;gap:8px;background:#1C1A18;border:1px solid #35312C;border-radius:14px;padding:5px;">
                  <div style="flex:1;height:36px;border-radius:10px;background:#D93016;color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;">InstaPay</div>
                  <div style="flex:1;height:36px;border-radius:10px;color:#BEB7AD;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;">Vodafone Cash</div>
                  <div style="flex:1;height:36px;border-radius:10px;color:#BEB7AD;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;">Wallet</div>
                </div>

                <div style="margin-top:14px;background:#1C1A18;border:1px solid #35312C;border-radius:18px;padding:18px;">
                  <div style="font-size:11px;font-weight:800;color:#FF5C40;letter-spacing:0.8px;">EXACT DISAMBIGUATED AMOUNT</div>
                  <div style="font-size:38px;font-weight:800;color:#F5F2EB;letter-spacing:-1.2px;margin-top:6px;font-variant-numeric:tabular-nums;">138.14 <span style="font-size:18px;color:#BEB7AD;">EGP</span></div>
                  <div style="font-size:11.5px;color:#BEB7AD;margin-top:4px;line-height:1.4;">Unique piaster fraction auto-confirms your booking the second your transfer arrives.</div>
                  <div style="margin-top:14px;padding:12px;border-radius:12px;background:#25221F;border:1px solid #35312C;display:flex;justify-content:space-between;align-items:center;">
                    <div>
                      <div style="font-size:10.5px;color:#BEB7AD;">Send via InstaPay IPA</div>
                      <div style="font-size:13.5px;font-weight:800;color:#F5F2EB;margin-top:2px;">smash.padel@instapay</div>
                    </div>
                    <span style="padding:5px 10px;border-radius:8px;background:#171614;color:#FF5C40;font-size:11px;font-weight:800;">Copy</span>
                  </div>
                </div>

                <div style="margin-top:14px;background:#1C1A18;border:1px solid #35312C;border-radius:16px;padding:15px;">
                  <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px;"><span style="color:#BEB7AD;">Venue</span><span style="font-weight:700;">Smash Padel · Court 1</span></div>
                  <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px;"><span style="color:#BEB7AD;">Time</span><span style="font-weight:700;">Tonight · 20:00 (90 min)</span></div>
                  <div style="display:flex;justify-content:space-between;font-size:12px;"><span style="color:#BEB7AD;">Due at Venue</span><span style="font-weight:700;">412 EGP</span></div>
                </div>

                <div style="margin-top:18px;display:flex;align-items:center;justify-content:center;gap:10px;font-size:12.5px;font-weight:700;color:#BEB7AD;">
                  <span style="width:9px;height:9px;border-radius:999px;background:#FF5C40;display:inline-block;"></span>
                  <span>Listening for InstaPay verification...</span>
                </div>
              </div>

              <!-- Verified Success Seal Overlay (16.00s) -->
              <div id="pay-verified-pane" style="position:absolute;inset:44px 0 0;padding:22px 18px;background:#121110;display:flex;flex-direction:column;align-items:center;opacity:0;">
                <svg id="seal-svg" width="128" height="128" viewBox="0 0 128 128" style="margin-top:34px;" fill="none">
                  <circle id="seal-halo" cx="64" cy="64" r="46" stroke="#E8381C" stroke-width="2" opacity="0"/>
                  <circle id="seal-disc" cx="64" cy="64" r="46" fill="#171614"/>
                  <circle id="seal-ring" cx="64" cy="64" r="46" stroke="#E8381C" stroke-width="5" stroke-linecap="round" transform="rotate(-90 64 64)" stroke-dasharray="290" stroke-dashoffset="290"/>
                  <path id="seal-chk" d="M47 65 L59 77 L82 52" stroke="#FFFFFF" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="60" stroke-dashoffset="60"/>
                </svg>
                <div style="font-size:24px;font-weight:800;color:#F5F2EB;margin-top:14px;letter-spacing:-0.6px;">Booking Confirmed!</div>
                <div style="font-size:13px;color:#BEB7AD;margin-top:4px;">Smash Padel Club · Court 1 · 20:00</div>

                <!-- 10-Min Grace Period Banner (Real Widget) -->
                <div style="width:100%;margin-top:24px;background:#0E241C;border:1px solid rgba(74,222,128,0.38);border-radius:16px;padding:14px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;">
                    <div style="display:flex;align-items:center;gap:8px;color:#4ADE80;font-size:13px;font-weight:800;">
                      <span style="width:18px;height:18px;display:inline-flex;">${icTimer}</span>
                      <span>10-Min Grace Period: 09:59</span>
                    </div>
                    <span style="font-size:11px;font-weight:800;color:#FB7185;">Cancel Free</span>
                  </div>
                  <div style="font-size:11.5px;color:rgba(255,255,255,0.82);line-height:1.42;margin-top:8px;">
                    Coordinate with your squad on WhatsApp! Cancel within 10 minutes for an instant 100% refund to Hagzy Wallet.
                  </div>
                </div>

                <!-- Mini QR Pass preview ready to lift in 3D -->
                <div style="width:100%;margin-top:16px;background:#1C1A18;border:1px solid #35312C;border-radius:16px;padding:14px;display:flex;align-items:center;justify-content:space-between;">
                  <div style="display:flex;align-items:center;gap:10px;">
                    <div style="width:36px;height:36px;border-radius:10px;background:#2C1B18;color:#FF5C40;display:flex;align-items:center;justify-content:center;">${icQr}</div>
                    <div>
                      <div style="font-size:12.5px;font-weight:800;color:#F5F2EB;">QR Check-In Pass Ready</div>
                      <div style="font-size:11px;color:#4ADE80;font-weight:700;">● HMAC Verified</div>
                    </div>
                  </div>
                  <span style="padding:7px 12px;border-radius:10px;background:#E8381C;color:#FFFFFF;font-size:11.5px;font-weight:800;">Show Pass</span>
                </div>
              </div>
            </div>

            <!-- SCREEN 5: ARABIC RTL DARK MODE (ACT V) -->
            <div id="scr-ar" class="app-screen dark-bg" dir="rtl" style="opacity:0;pointer-events:none;font-family:'Readex Pro','Plus Jakarta Sans',sans-serif;">
              <div class="app-topbar" dir="rtl">
                <div class="brand-lock">
                  ${hagzyMarkInline('#F5F2EB', '#FF5C40', 26)}
                  <span class="brand-txt-ar" style="color:#F5F2EB;">حجزي<span style="color:#FF5C40;">.</span></span>
                </div>
                <div class="hdr-actions">
                  <div class="hdr-btn" style="background:#1C1A18;border:1px solid #35312C;color:#F5F2EB;">EN</div>
                  <div class="hdr-btn" style="background:#1C1A18;border:1px solid #35312C;color:#FF5C40;">☾</div>
                  <div class="hdr-btn" style="background:#1C1A18;border:1px solid #35312C;color:#F5F2EB;">ك</div>
                </div>
              </div>
              <div style="padding:6px 16px;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <div class="area-chip" style="background:#1C1A18;border-color:#35312C;color:#F5F2EB;">${icPin} <span>كل محافظات مصر ▾</span></div>
                  <div class="wallet-chip" style="background:#1C1A18;border-color:#35312C;color:#F5F2EB;">1,000 ج.م</div>
                </div>
                <div style="font-size:22px;font-weight:700;color:#F5F2EB;margin-top:10px;">أهلاً بك، كريم</div>
                <div style="font-size:12.5px;color:#BEB7AD;margin-top:3px;">احجز ملاعب، جيم، صالونات، ألعاب ومساحات عمل.</div>

                <div style="display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:14px;">
                  <div style="background:#1C1A18;border:1px solid #35312C;border-radius:14px;padding:12px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <div class="cat-ic" style="background:#2C1B18;">${icSports}</div>
                      <span style="font-size:10.5px;color:#4ADE80;font-weight:700;">4/4</span>
                    </div>
                    <div style="font-size:13.5px;font-weight:700;color:#F5F2EB;margin-top:8px;">ملاعب ورياضة</div>
                    <div style="font-size:11px;color:#BEB7AD;">بادل وكرة قدم</div>
                  </div>
                  <div style="background:#1C1A18;border:1px solid #35312C;border-radius:14px;padding:12px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <div class="cat-ic" style="background:#2C1B18;">${icSalon}</div>
                      <span style="font-size:10.5px;color:#4ADE80;font-weight:700;">2/2</span>
                    </div>
                    <div style="font-size:13.5px;font-weight:700;color:#F5F2EB;margin-top:8px;">حلاقة وعناية</div>
                    <div style="font-size:11px;color:#BEB7AD;">صالونات وحلاقة</div>
                  </div>
                </div>

                <!-- Promo Code WELCOME -->
                <div style="margin-top:14px;background:#1C1A18;border:1px solid #35312C;border-radius:14px;padding:12px 14px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;">
                    <span style="padding:3px 9px;border-radius:7px;background:#2C1B18;border:1px solid rgba(255,92,64,0.4);color:#FF5C40;font-size:12px;font-weight:800;font-family:'Plus Jakarta Sans';">WELCOME</span>
                    <span style="font-size:12px;font-weight:700;color:#4ADE80;">خصم ٢٥٪ ترحيبي</span>
                  </div>
                  <div style="font-size:11.5px;color:#BEB7AD;margin-top:6px;">خصم ٢٥٪ على أول حجز (حتى ١٢٠ ج.م)</div>
                </div>

                <!-- Lifestyle Passport 100% -->
                <div style="margin-top:12px;background:#1C1A18;border:1px solid #35312C;border-radius:14px;padding:14px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;">
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span style="width:18px;height:18px;color:#4ADE80;display:inline-flex;">${icShield}</span>
                      <span style="font-size:13.5px;font-weight:700;color:#F5F2EB;">باسبور حجزي لايف ستايل</span>
                    </div>
                    <span style="font-size:13px;font-weight:800;color:#4ADE80;">100%</span>
                  </div>
                  <div style="height:6px;border-radius:999px;background:#262320;margin-top:9px;overflow:hidden;">
                    <div style="width:100%;height:100%;background:#4ADE80;border-radius:999px;"></div>
                  </div>
                  <div style="font-size:11px;color:#BEB7AD;margin-top:7px;">ميزة الحجز بدون عربون أيام الأسبوع مفعّلة ✓</div>
                </div>
              </div>
              <div class="dock" dir="rtl" style="background:rgba(28,26,24,0.96);border:1px solid #35312C;">
                <div class="dock-item" style="background:#2C1B18;color:#FF5C40;">${icHome}<span>الرئيسية</span></div>
                <div class="dock-item" style="color:#BEB7AD;">${icExplore}<span>استكشف</span></div>
                <div class="dock-item" style="color:#BEB7AD;">${icCal}<span>حجوزاتي</span></div>
                <div class="dock-item" style="color:#BEB7AD;">${icUser}<span>حسابي</span></div>
              </div>
            </div>

            <div id="ios-home" class="ios-home" style="background:rgba(23,22,20,0.28);"></div>
            <div id="screen-glint" class="screen-glint"></div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- FLOATING Z-DEPTH CALLOUTS -->
  <div id="float-sports" class="float-callout" style="right:48px;top:418px;background:#171614;color:#FAF8F4;padding:14px 22px;border-radius:20px;">
    <span style="width:12px;height:12px;border-radius:999px;background:#E8381C;"></span>
    <div>
      <div style="font-size:13px;font-weight:800;color:#FF5C40;letter-spacing:1.2px;">INSTANT BOOKING</div>
      <div style="font-size:20px;font-weight:800;">Zero Calls · 24/7 Live</div>
    </div>
  </div>

  <div id="float-hold" class="float-callout" style="right:48px;top:416px;background:#1C1A18;color:#FAF8F4;border:1.5px solid rgba(255,92,64,0.5);padding:14px 22px;border-radius:20px;">
    <span style="width:13px;height:13px;border-radius:999px;background:#4ADE80;"></span>
    <div>
      <div style="font-size:13px;font-weight:800;color:#FF5C40;letter-spacing:1px;">GUARANTEED HOLD</div>
      <div id="hold-clock" style="font-size:24px;font-weight:800;font-variant-numeric:tabular-nums;">14:59 LOCKED</div>
    </div>
  </div>

  <!-- ACT IV: 3D QR CHECK-IN PASS + PARTNER SCANNER -->
  <div id="hero-qr-stage">
    <div id="qr-pass-card" class="qr-pass-card">
      <div class="qr-pass-hdr">
        ${hagzyMarkInline('#FAF8F4', '#FF5C40', 56)}
        <div>
          <div style="font-size:17px;font-weight:800;letter-spacing:1.5px;color:#FF5C40;">HAGZY CHECK-IN PASS · VERIFIED ✓</div>
          <div style="font-size:32px;font-weight:800;color:#FAF8F4;margin-top:3px;">Smash Padel Club</div>
        </div>
      </div>
      <div class="qr-box-wrap">
        ${qrSvg}
        <div id="qr-glint" class="qr-glint"></div>
      </div>
      <div style="text-align:center;padding:0 36px 34px;">
        <div style="font-size:28px;font-weight:800;color:#FAF8F4;">Court 1 (Panoramic) · 20:00</div>
        <div style="font-size:19px;color:#BEB7AD;margin-top:6px;">REF: bk_hagzy_001 · Karim Hassan</div>
        <div style="display:flex;justify-content:center;gap:14px;margin-top:20px;">
          <span style="padding:10px 22px;border-radius:999px;background:#E8381C;color:#FFFFFF;font-size:18px;font-weight:800;">● CONFIRMED PASS</span>
          <span style="padding:10px 22px;border-radius:999px;background:#14261C;border:1.5px solid #4ADE80;color:#4ADE80;font-size:18px;font-weight:800;">HMAC VERIFIED</span>
        </div>
        <div style="margin-top:22px;background:#22201D;border:1px solid #35312C;border-radius:20px;padding:18px 24px;display:flex;justify-content:space-between;font-size:21px;">
          <span style="color:#BEB7AD;">Deposit Paid <strong style="color:#FF5C40;margin-left:8px;">138 EGP</strong></span>
          <span style="color:#BEB7AD;">Due at Venue <strong style="color:#FAF8F4;margin-left:8px;">412 EGP</strong></span>
        </div>
      </div>
    </div>

    <!-- Partner Portal Scanner Reticle -->
    <div id="scanner-overlay">
      <svg viewBox="0 0 492 492" width="492" height="492" fill="none">
        <path d="M12 72 V34 Q12 12 34 12 H72" stroke="#FAF8F4" stroke-width="7" stroke-linecap="round"/>
        <path d="M420 12 H458 Q480 12 480 34 V72" stroke="#FAF8F4" stroke-width="7" stroke-linecap="round"/>
        <path d="M480 420 V458 Q480 480 458 480 H420" stroke="#FAF8F4" stroke-width="7" stroke-linecap="round"/>
        <path d="M72 480 H34 Q12 480 12 458 V420" stroke="#FAF8F4" stroke-width="7" stroke-linecap="round"/>
      </svg>
      <div id="scan-laser" class="scan-laser" style="top:34px;left:28px;right:28px;"></div>
    </div>

    <div id="verified-banner" class="verified-banner">
      <span style="width:42px;height:42px;border-radius:999px;background:#4ADE80;color:#121110;display:flex;align-items:center;justify-content:center;padding:8px;">${icCheck}</span>
      <span>PARTNER POS · CHECKED IN</span>
    </div>
  </div>

  <!-- ACT V: ICONIC BRANDED FINALE -->
  <div id="finale-stage">
    <svg id="finale-orbit" viewBox="0 0 1080 1920" style="position:absolute;inset:0;width:1080px;height:1920px;pointer-events:none;z-index:-1;" fill="none">
      <circle id="fin-ring-1" cx="540" cy="692" r="240" stroke="rgba(232,56,28,0.18)" stroke-width="2"/>
      <circle id="fin-ring-2" cx="540" cy="692" r="360" stroke="rgba(255,255,255,0.06)" stroke-width="1.5" stroke-dasharray="10 14"/>
    </svg>
    <div id="finale-icon" class="finale-icon">
      ${hagzyMarkInline('#141311', '#E8381C', 140)}
    </div>
    <div id="finale-brand" class="finale-brand">Hagzy<span>.</span></div>
    <div id="finale-ar" class="finale-ar" dir="rtl">حجزي</div>
    <div id="finale-rule" class="finale-rule"></div>
    <div id="finale-tag" class="finale-tag">Egypt’s spots.<br/>Locked in seconds.</div>
    <div id="finale-cats" class="finale-cats">Padel · Football · Salons · Escape Rooms · Workspaces · Gym</div>
    <div id="finale-cta" class="finale-cta">Get Hagzy Free · hagzy.shop</div>
    <div id="finale-stores" class="finale-stores">App Store &nbsp;·&nbsp; Google Play &nbsp;·&nbsp; Web</div>
  </div>

  <div class="grain"></div>
</div>

<script>
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, u) => a + (b - a) * u;
const invLerp = (a, b, v) => clamp((v - a) / (b - a));
const easeOutCubic = (u) => 1 - Math.pow(1 - clamp(u), 3);
const easeOutQuart = (u) => 1 - Math.pow(1 - clamp(u), 4);
const easeInOutCubic = (u) => {
  u = clamp(u);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};
const easeSpring = (u) => {
  u = clamp(u);
  if (u === 0 || u === 1) return u;
  return 1 - Math.exp(-7.2 * u) * Math.cos(11.5 * u);
};

const el = (id) => document.getElementById(id);

const COPY_STATES = [
  { t0: 4.05, t1: 8.95, dark: false, ey: 'ALL 27 GOVERNORATES', title: 'Every spot.<br/>Live & <span class="acc">instant.</span>', sub: 'Sports · Salons · Gaming · Workspaces · Gym' },
  { t0: 9.05, t1: 14.45, dark: true, ey: 'ZERO PHONE CALLS', title: 'Pick your slot.<br/><span class="acc">Lock</span> it now.', sub: 'Real-time availability with a 15-min hold' },
  { t0: 14.55, t1: 17.55, dark: true, ey: 'INSTAPAY · VODAFONE CASH', title: 'Pay in a tap.<br/>Cancel <span class="acc">free.</span>', sub: '10-min 100% grace refund to Hagzy Wallet' },
  { t0: 17.65, t1: 21.05, dark: true, ey: 'QR PASS & PARTNER POS', title: 'Scan & walk<br/>straight <span class="acc">in.</span>', sub: 'Verified digital entry & instant venue check-in' },
  { t0: 21.15, t1: 23.95, dark: true, ey: 'BILINGUAL · RTL READY', title: 'Crafted for<br/><span class="acc">Egypt.</span>', sub: 'عربي وإنجليزي · وضع نهاري وليلي', ar: true },
];

let lastCopyIdx = -1;

window.setTimelineTime = function(t) {
  // -------------------------------------------------------------------------
  // 1. ACT I: HOOK MESSAGES (0.00 - 2.05s)
  // -------------------------------------------------------------------------
  const hookWrap = el('act1-hook');
  if (t < 2.15) {
    const out = invLerp(1.82, 2.08, t);
    hookWrap.style.opacity = String(1 - out);
    hookWrap.style.transform = 'scale(' + lerp(1, 0.86, easeInOutCubic(out)) + ')';
    const eyU = easeOutCubic(invLerp(0.05, 0.35, t));
    el('hk-eyebrow').style.opacity = String(eyU);
    el('hk-eyebrow').style.transform = 'translateY(' + lerp(16, 0, eyU) + 'px)';
    const pops = [
      { id: 'hk-1', t0: 0.14 },
      { id: 'hk-2', t0: 0.64 },
      { id: 'hk-3', t0: 1.14 },
    ];
    for (const p of pops) {
      const u = easeSpring(invLerp(p.t0, p.t0 + 0.36, t));
      el(p.id).style.opacity = String(clamp(u * 1.4));
      el(p.id).style.transform = 'translate3d(0,' + lerp(44, 0, u) + 'px,' + lerp(-60, 0, u) + 'px)';
    }
  } else {
    hookWrap.style.opacity = '0';
  }

  // -------------------------------------------------------------------------
  // 2. LIGHT ALABASTER SHOCKWAVE WIPE (2.00s -> 9.00s)
  // -------------------------------------------------------------------------
  let lightRadius = 0;
  if (t >= 2.0 && t < 9.05) {
    const uIn = easeOutCubic(invLerp(2.0, 2.55, t));
    lightRadius = uIn * 2350;
  } else if (t >= 9.05 && t < 9.65) {
    const uOut = easeInOutCubic(invLerp(9.05, 9.60, t));
    lightRadius = (1 - uOut) * 2350;
  }
  el('bg-light').style.clipPath = 'circle(' + lightRadius.toFixed(1) + 'px at 540px 960px)';

  // Subtle parallax drift on architectural court geometry
  const geoDrift = Math.sin(t * 0.35) * 18;
  el('geo-dark').style.transform = 'translateY(' + geoDrift.toFixed(2) + 'px)';
  el('geo-light').style.transform = 'translateY(' + geoDrift.toFixed(2) + 'px)';

  // -------------------------------------------------------------------------
  // 3. CHRONO-SUN & BRAND REVEAL (1.95s - 4.15s)
  // -------------------------------------------------------------------------
  const chrono = el('chrono-drop');
  const brandRev = el('brand-reveal');
  if (t >= 1.92 && t <= 4.15) {
    const enter = easeSpring(invLerp(1.92, 2.28, t));
    const exit = easeInOutCubic(invLerp(3.75, 4.12, t));
    const archDraw = easeOutCubic(invLerp(2.15, 2.75, t));
    const ringU = easeOutCubic(invLerp(2.0, 2.70, t));

    // Move emblem from center (540,960) to exact centered lockup left slot (334, 816)
    const moveLock = easeInOutCubic(invLerp(2.45, 2.95, t));
    const cx = lerp(540, 334, moveLock);
    const cy = lerp(960, 818, moveLock);
    const sc = lerp(1.0, 0.56, moveLock) * lerp(0.1, 1.0, enter) * (1 - 0.15 * exit);

    chrono.style.opacity = String(clamp(enter * (1 - exit)));
    chrono.style.transform = 'translate3d(' + (cx - 540) + 'px,' + (cy - 960) + 'px,0) scale(' + sc + ')';

    const off = (266 * (1 - archDraw)).toFixed(1);
    el('chrono-arch-1').setAttribute('stroke-dashoffset', off);
    el('chrono-arch-2').setAttribute('stroke-dashoffset', off);

    const ringEl = el('chrono-ring');
    ringEl.setAttribute('r', (28 + 86 * ringU).toFixed(1));
    ringEl.setAttribute('opacity', (ringU > 0.01 && ringU < 0.99 ? 0.55 * (1 - ringU) : 0).toFixed(3));

    const wordU = easeOutQuart(invLerp(2.55, 3.15, t));
    brandRev.style.opacity = String(wordU * (1 - exit));
    brandRev.style.transform = 'translateY(' + lerp(28, 0, wordU) + 'px) scale(' + (1 - 0.05 * exit) + ')';
  } else {
    chrono.style.opacity = '0';
    brandRev.style.opacity = '0';
  }

  // -------------------------------------------------------------------------
  // 4. EDITORIAL TOP HEADER (4.05s - 23.95s)
  // -------------------------------------------------------------------------
  const edHdr = el('editorial-header');
  let activeCopyIdx = -1;
  for (let i = 0; i < COPY_STATES.length; i++) {
    if (t >= COPY_STATES[i].t0 && t <= COPY_STATES[i].t1) {
      activeCopyIdx = i;
      break;
    }
  }
  if (activeCopyIdx !== -1) {
    const c = COPY_STATES[activeCopyIdx];
    if (activeCopyIdx !== lastCopyIdx) {
      lastCopyIdx = activeCopyIdx;
      const ey = el('ed-eyebrow');
      const ti = el('ed-title');
      const su = el('ed-sub');
      ey.innerHTML = '<span style="width:10px;height:10px;border-radius:999px;background:#E8381C;"></span>' + c.ey;
      ey.style.background = c.dark ? '#22201D' : '#EAE4DA';
      ey.style.color = c.dark ? '#FF755D' : '#3A352F';
      ey.style.border = c.dark ? '1.5px solid rgba(255,255,255,0.12)' : '1.5px solid rgba(23,22,20,0.08)';
      ti.innerHTML = c.title;
      ti.style.color = c.dark ? '#FAF8F4' : '#171614';
      su.innerHTML = c.sub;
      su.className = c.ar ? 'ed-sub ed-sub-ar' : 'ed-sub';
      su.style.color = c.dark ? '#BEB7AD' : '#5E584F';
    }
    const uIn = easeOutCubic(invLerp(c.t0, c.t0 + 0.34, t));
    const uOut = easeInOutCubic(invLerp(c.t1 - 0.28, c.t1, t));
    const op = uIn * (1 - uOut);
    edHdr.style.opacity = String(op);
    edHdr.style.transform = 'translateY(' + (lerp(24, 0, uIn) + lerp(0, -16, uOut)) + 'px)';
  } else {
    edHdr.style.opacity = '0';
  }

  // -------------------------------------------------------------------------
  // 5. 3D TITANIUM PHONE RIG CAMERA & VISIBILITY (4.00s - 24.40s)
  // -------------------------------------------------------------------------
  const phoneStage = el('phone-stage');
  const phoneRig = el('phone-rig');
  const phoneOled = el('phone-oled');
  const statusEl = el('ios-status');
  const homeBarEl = el('ios-home');
  const glintEl = el('screen-glint');

  let phoneOp = 0;
  let px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, pScale = 1.0;

  if (t >= 3.95 && t <= 24.45) {
    const enter = easeOutQuart(invLerp(3.95, 4.60, t));
    const finaleExit = easeInOutCubic(invLerp(23.85, 24.45, t));

    // Base continuous organic float
    const breathY = Math.sin(t * 1.4) * 7;

    if (t < 7.0) {
      // Act IIa: Home Launchpad hero 3D pose
      px = lerp(0, 12, easeInOutCubic(invLerp(4.4, 7.0, t)));
      py = lerp(650, 0, enter) + breathY;
      ry = lerp(16, 8, easeOutCubic(invLerp(4.0, 5.4, t)));
      rx = lerp(8, 2.5, enter);
      pScale = lerp(0.88, 0.94, enter);
      phoneOp = enter;
    } else if (t < 9.0) {
      // Act IIb: Rotate gently opposite to reveal Map & Near Me
      const u = easeInOutCubic(invLerp(7.0, 7.8, t));
      px = lerp(12, -8, u);
      py = breathY;
      ry = lerp(8, -7, u);
      rx = 2;
      pScale = lerp(0.94, 0.96, u);
      phoneOp = 1;
    } else if (t < 14.5) {
      // Act III: Dark Mode Live Slots zoom focus
      const u = easeInOutCubic(invLerp(9.0, 9.65, t));
      const zPush = easeOutCubic(invLerp(10.0, 13.8, t));
      px = lerp(-8, 6, u);
      py = lerp(0, -10, zPush) + breathY;
      ry = lerp(-7, 7, u);
      rx = lerp(2, 3, u);
      pScale = lerp(0.96, 0.97, zPush);
      phoneOp = 1;
    } else if (t < 17.55) {
      // Act IVa: InstaPay Checkout & Success Seal
      const u = easeInOutCubic(invLerp(14.5, 15.1, t));
      px = lerp(6, 0, u);
      py = lerp(-10, 0, u) + breathY;
      ry = lerp(7, -4, u);
      rx = 2;
      pScale = 0.96;
      phoneOp = 1;
    } else if (t < 21.05) {
      // Act IVb: Phone glides smoothly downward & out of focus as 3D QR Pass extracts
      const uOut = easeInOutCubic(invLerp(17.55, 18.25, t));
      px = 0;
      py = lerp(0, 820, uOut);
      ry = lerp(-4, 0, uOut);
      rx = lerp(2, 18, uOut);
      pScale = lerp(0.96, 0.80, uOut);
      phoneOp = 1 - uOut;
    } else {
      // Act V: Bilingual RTL Flip & Dual-Phone composition
      const uIn = easeOutQuart(invLerp(21.00, 21.65, t));
      px = lerp(115, 122, uIn) + lerp(0, 320, finaleExit);
      py = lerp(680, 18, uIn) + lerp(0, 560, finaleExit) + breathY * 0.6;
      ry = lerp(-24, -12, uIn) - finaleExit * 18;
      rx = 3;
      pScale = lerp(0.84, 0.90, uIn) * (1 - 0.14 * finaleExit);
      phoneOp = uIn * (1 - finaleExit);
    }

    phoneStage.style.opacity = String(phoneOp);
    phoneRig.style.transform =
      'translate3d(' + px.toFixed(2) + 'px,' + py.toFixed(2) + 'px,' + pz.toFixed(2) + 'px) ' +
      'rotateY(' + ry.toFixed(2) + 'deg) rotateX(' + rx.toFixed(2) + 'deg) scale(' + pScale.toFixed(4) + ')';

    // Dynamic screen glass glint responds to phone rotation
    glintEl.style.transform = 'translateX(' + (ry * 16 - 40).toFixed(1) + 'px)';
  } else {
    phoneStage.style.opacity = '0';
  }

  // Secondary Phone in Act V (21.00 - 24.40s)
  const phone2 = el('phone-secondary');
  if (t >= 21.05 && t <= 24.45) {
    const uIn = easeOutQuart(invLerp(21.10, 21.75, t));
    const uOut = easeInOutCubic(invLerp(23.85, 24.40, t));
    phone2.style.opacity = String(uIn * (1 - uOut));
    phone2.style.transform =
      'translate3d(' + (lerp(-180, -34, uIn) - uOut * 280).toFixed(1) + 'px,' +
      (lerp(240, -48, uIn) + uOut * 420).toFixed(1) + 'px, -160px) ' +
      'rotateY(' + lerp(22, 14, uIn).toFixed(2) + 'deg) scale(' + (0.91 * (1 - 0.1 * uOut)).toFixed(3) + ')';
  } else {
    phone2.style.opacity = '0';
  }

  // -------------------------------------------------------------------------
  // 6. INSIDE-THE-PHONE UI SCREEN ROUTING & MICRO-INTERACTIONS
  // -------------------------------------------------------------------------
  const sHome = el('scr-home');
  const sMap = el('scr-map');
  const sSlots = el('scr-slots');
  const sPay = el('scr-pay');
  const sAr = el('scr-ar');

  const isDarkUi = t >= 9.0;
  statusEl.style.color = isDarkUi ? '#FAF8F4' : '#171614';
  homeBarEl.style.background = isDarkUi ? 'rgba(250,248,244,0.34)' : 'rgba(23,22,20,0.28)';
  phoneOled.style.background = isDarkUi ? '#121110' : '#F7F5F0';

  // Screen A: Home Launchpad (4.00 - 7.15s)
  if (t >= 3.9 && t < 7.25) {
    const exit = easeInOutCubic(invLerp(6.85, 7.18, t));
    sHome.style.opacity = String(1 - exit);
    sHome.style.transform = 'scale(' + lerp(1, 0.96, exit) + ')';
    // Gentle vertical scroll showcase so Available Tonight cards rise clearly
    const scrollY = easeInOutCubic(invLerp(4.45, 5.45, t)) * 98;
    el('home-scroll').style.transform = 'translateY(-' + scrollY.toFixed(1) + 'px)';

    // Tap Sports card at 5.80s (65ms press -> spring release, real HagzyTap spec!)
    const tapDt = t - 5.80;
    let cardScale = 1.0;
    let curScale = 0;
    let curOp = 0;
    if (tapDt >= 0 && tapDt < 0.45) {
      if (tapDt < 0.07) cardScale = lerp(1, 0.965, tapDt / 0.07);
      else cardScale = lerp(0.965, 1.0, easeSpring((tapDt - 0.07) / 0.24));
      const r = easeOutCubic(tapDt / 0.36);
      curScale = lerp(0.4, 1.35, r);
      curOp = 1 - r;
    }
    const sportsCard = el('cat-sports');
    sportsCard.style.transform = 'scale(' + cardScale.toFixed(4) + ')';
    sportsCard.style.borderColor = tapDt >= 0 ? '#E8381C' : '#E5E0D7';
    el('home-tap-cursor').style.opacity = String(curOp);
    el('home-tap-cursor').style.transform = 'translate(-50%,-50%) scale(' + curScale.toFixed(3) + ')';
  } else {
    sHome.style.opacity = '0';
  }

  // Floating Instant Booking Callout (4.70 - 6.95s)
  const flSports = el('float-sports');
  if (t >= 4.70 && t <= 6.95) {
    const uIn = easeSpring(invLerp(4.70, 5.15, t));
    const uOut = easeInOutCubic(invLerp(6.55, 6.90, t));
    flSports.style.opacity = String(uIn * (1 - uOut));
    flSports.style.transform = 'translate3d(' + lerp(48, 0, uIn) + 'px,' + lerp(16, 0, uIn) + 'px, 70px)';
  } else {
    flSports.style.opacity = '0';
  }

  // Screen B: Near-Me Egypt Map (6.85 - 9.15s)
  if (t >= 6.85 && t < 9.20) {
    const enter = easeOutCubic(invLerp(6.85, 7.20, t));
    const exit = easeInOutCubic(invLerp(8.90, 9.18, t));
    sMap.style.opacity = String(enter * (1 - exit));
    sMap.style.transform = 'translateY(' + lerp(36, 0, enter) + 'px)';

    const pinTimes = [7.20, 7.36, 7.52];
    pinTimes.forEach((pt, idx) => {
      const pu = easeSpring(invLerp(pt, pt + 0.32, t));
      const pin = el('mp-pin-' + (idx + 1));
      pin.style.opacity = String(clamp(pu * 2));
      pin.style.transform = 'translateY(' + lerp(-34, 0, pu) + 'px) scale(' + lerp(0.5, 1, pu) + ')';
    });

    const shU = easeOutQuart(invLerp(7.45, 7.95, t));
    el('map-sheet').style.transform = 'translateY(' + lerp(160, 0, shU) + 'px)';

    // Tap Book Instant at 8.35s
    const mTap = t - 8.35;
    let btnS = 1, mCurS = 0, mCurO = 0;
    if (mTap >= 0 && mTap < 0.45) {
      btnS = mTap < 0.07 ? lerp(1, 0.95, mTap / 0.07) : lerp(0.95, 1, easeSpring((mTap - 0.07) / 0.22));
      const r = easeOutCubic(mTap / 0.36);
      mCurS = lerp(0.4, 1.35, r);
      mCurO = 1 - r;
    }
    el('map-book-btn').style.transform = 'scale(' + btnS.toFixed(4) + ')';
    el('map-tap-cursor').style.opacity = String(mCurO);
    el('map-tap-cursor').style.transform = 'translate(-50%,-50%) scale(' + mCurS.toFixed(3) + ')';
  } else {
    sMap.style.opacity = '0';
  }

  // Screen C: Dark Mode Live Slots (8.95 - 14.60s)
  if (t >= 8.95 && t < 14.65) {
    const enter = easeOutCubic(invLerp(8.95, 9.30, t));
    const exit = easeInOutCubic(invLerp(14.35, 14.62, t));
    sSlots.style.opacity = String(enter * (1 - exit));

    // Court 1 locks at 10.10s
    const c1 = t >= 10.10;
    el('sl-court1').className = c1 ? 'unit-chip sel' : 'unit-chip';
    el('sl-court1').textContent = (c1 ? '✓ ' : '') + 'Court 1 · 400 EGP/h';
    if (t >= 10.10 && t < 10.35) {
      const dt = t - 10.10;
      const sc = dt < 0.065 ? lerp(1, 0.96, dt / 0.065) : lerp(0.96, 1, easeSpring((dt - 0.065) / 0.22));
      el('sl-court1').style.transform = 'scale(' + sc.toFixed(4) + ')';
    } else {
      el('sl-court1').style.transform = 'scale(1)';
    }

    // Duration 90m locks at 11.25s
    const d90 = t >= 11.25;
    el('sl-dur60').className = d90 ? 'dur-card' : 'dur-card sel';
    el('sl-dur90').className = d90 ? 'dur-card sel' : 'dur-card';
    if (t >= 11.25 && t < 11.50) {
      const dt = t - 11.25;
      const sc = dt < 0.065 ? lerp(1, 0.97, dt / 0.065) : lerp(0.97, 1, easeSpring((dt - 0.065) / 0.22));
      el('sl-dur90').style.transform = 'scale(' + sc.toFixed(4) + ')';
    } else {
      el('sl-dur90').style.transform = 'scale(1)';
    }

    // 20:00 Slot locks at 12.40s
    const s20 = t >= 12.40;
    el('sl-slot-20').className = s20 ? 'slot-pill sel' : 'slot-pill';
    el('sl-slot-20').textContent = s20 ? '✓ 20:00' : '20:00';
    if (t >= 12.40 && t < 12.68) {
      const dt = t - 12.40;
      const sc = dt < 0.065 ? lerp(1, 0.95, dt / 0.065) : lerp(0.95, 1, easeSpring((dt - 0.065) / 0.22));
      el('sl-slot-20').style.transform = 'scale(' + sc.toFixed(4) + ')';
    } else {
      el('sl-slot-20').style.transform = 'scale(1)';
    }

    // CTA tap at 14.10s
    if (t >= 14.10 && t < 14.40) {
      const dt = t - 14.10;
      const sc = dt < 0.07 ? lerp(1, 0.96, dt / 0.07) : lerp(0.96, 1, easeSpring((dt - 0.07) / 0.22));
      el('sl-cta').style.transform = 'scale(' + sc.toFixed(4) + ')';
    } else {
      el('sl-cta').style.transform = 'scale(1)';
    }

    // Tap ripple on 20:00 slot
    const slTap = t - 12.40;
    if (slTap >= 0 && slTap < 0.4) {
      const r = easeOutCubic(slTap / 0.36);
      el('slots-tap-cursor').style.opacity = String(1 - r);
      el('slots-tap-cursor').style.transform = 'translate(-50%,-50%) scale(' + lerp(0.4, 1.35, r) + ')';
    } else {
      el('slots-tap-cursor').style.opacity = '0';
    }
  } else {
    sSlots.style.opacity = '0';
  }

  // Floating Guaranteed Hold Callout (12.55 - 14.45s)
  const flHold = el('float-hold');
  if (t >= 12.55 && t <= 14.45) {
    const uIn = easeSpring(invLerp(12.55, 12.95, t));
    const uOut = easeInOutCubic(invLerp(14.15, 14.42, t));
    flHold.style.opacity = String(uIn * (1 - uOut));
    flHold.style.transform = 'translate3d(' + lerp(48, 0, uIn) + 'px,' + lerp(18, 0, uIn) + 'px, 75px)';
    const secs = 59 - Math.floor(Math.max(0, t - 12.55));
    el('hold-clock').textContent = '14:' + String(secs).padStart(2, '0') + ' LOCKED';
  } else {
    flHold.style.opacity = '0';
  }

  // Screen D: Unified Payment & HagzySuccessSeal (14.45 - 17.65s)
  if (t >= 14.45 && t < 17.75) {
    const enter = easeOutCubic(invLerp(14.45, 14.78, t));
    sPay.style.opacity = String(enter);
    const vU = easeOutCubic(invLerp(15.95, 16.30, t));
    el('pay-transfer-pane').style.opacity = String(1 - vU);
    el('pay-verified-pane').style.opacity = String(vU);

    // Exact HagzySuccessSeal SVG choreography at 16.00s!
    if (t >= 16.00) {
      const p = clamp((t - 16.00) / 0.72);
      const discT = easeOutCubic(clamp(p / 0.42));
      const ringT = easeOutCubic(clamp((p - 0.10) / 0.50));
      const chkT = easeOutCubic(clamp((p - 0.40) / 0.45));
      const haloT = clamp((p - 0.18) / 0.80);

      el('seal-disc').setAttribute('r', (46 * discT).toFixed(2));
      el('seal-ring').setAttribute('stroke-dashoffset', (290 * (1 - ringT)).toFixed(2));
      el('seal-chk').setAttribute('stroke-dashoffset', (60 * (1 - chkT)).toFixed(2));
      el('seal-halo').setAttribute('r', (46 + 18 * haloT).toFixed(2));
      el('seal-halo').setAttribute('opacity', (haloT > 0 && haloT < 0.99 ? 0.55 * (1 - haloT) : 0).toFixed(3));
    }
  } else {
    sPay.style.opacity = '0';
  }

  // Screen E: Arabic RTL Dark Mode inside hero phone (21.00 - 24.45s)
  if (t >= 20.95 && t <= 24.50) {
    sAr.style.opacity = '1';
  } else {
    sAr.style.opacity = '0';
  }

  // -------------------------------------------------------------------------
  // 7. HERO 3D QR PASS EXTRACTION & PARTNER PORTAL SCANNER (17.50 - 21.15s)
  // -------------------------------------------------------------------------
  const qrStage = el('hero-qr-stage');
  const qrCard = el('qr-pass-card');
  const scanOv = el('scanner-overlay');
  const laser = el('scan-laser');
  const verBan = el('verified-banner');

  if (t >= 17.50 && t <= 21.15) {
    const enter = easeOutQuart(invLerp(17.50, 18.25, t));
    const exit = easeInOutCubic(invLerp(20.65, 21.10, t));

    qrStage.style.opacity = String(clamp(enter * (1 - exit)));
    const qRotX = lerp(18, 0, enter) + exit * -10;
    const qRotY = lerp(-14, 0, enter) + exit * 16;
    const qScale = lerp(0.62, 1.0, enter) * (1 - 0.08 * exit);
    const qY = lerp(220, 48, enter) - exit * 80;

    qrCard.style.transform =
      'translate3d(0,' + qY.toFixed(1) + 'px,0) rotateX(' + qRotX.toFixed(2) + 'deg) rotateY(' + qRotY.toFixed(2) + 'deg) scale(' + qScale.toFixed(4) + ')';

    // Specular glint sweeping across QR card
    const glintX = lerp(-420, 420, easeInOutCubic(invLerp(17.70, 18.60, t)));
    el('qr-glint').style.transform = 'translateX(' + glintX.toFixed(1) + 'px)';

    // Partner Portal Scanner Reticle (18.45 - 20.65s)
    const scIn = easeOutCubic(invLerp(18.45, 18.75, t));
    const scOut = easeInOutCubic(invLerp(20.00, 20.30, t));
    scanOv.style.opacity = String(scIn * (1 - scOut));
    // Match exact vertical center of QR box inside card (-56px from card center)
    scanOv.style.transform = 'translateY(' + (qY - 56).toFixed(1) + 'px) scale(' + lerp(1.08, 1.0, scIn) + ')';

    // Smooth laser sweep down & up across QR matrix
    const sweepU = clamp((t - 18.65) / 1.15);
    const sweepPos = 0.5 - 0.5 * Math.cos(Math.PI * 1.5 * sweepU);
    laser.style.top = lerp(34, 456, sweepPos).toFixed(1) + 'px';

    // Arrival Verified Snap at 20.00s!
    const verIn = easeSpring(invLerp(19.95, 20.32, t));
    verBan.style.opacity = String(verIn * (1 - exit));
    verBan.style.transform = 'translateX(-50%) translateY(' + lerp(36, 0, verIn) + 'px) scale(' + lerp(0.86, 1, verIn) + ')';
    qrCard.style.borderColor = t >= 19.95 ? 'rgba(74,222,128,0.85)' : 'rgba(255,92,64,0.45)';
  } else {
    qrStage.style.opacity = '0';
  }

  // -------------------------------------------------------------------------
  // 8. ACT V: ICONIC FINALE END CARD (24.00 - 28.00s)
  // -------------------------------------------------------------------------
  const fin = el('finale-stage');
  if (t >= 23.95) {
    const fIn = easeOutQuart(invLerp(23.95, 24.65, t));
    const ctaPulse = 1 + 0.032 * Math.exp(-Math.pow((t - 25.35) * 4.5, 2));

    fin.style.opacity = String(fIn);
    el('finale-icon').style.transform = 'scale(' + lerp(0.74, 1.0, easeSpring(invLerp(24.0, 24.65, t))).toFixed(4) + ')';
    el('finale-brand').style.transform = 'translateY(' + lerp(32, 0, easeOutCubic(invLerp(24.10, 24.65, t))).toFixed(1) + 'px)';
    el('finale-ar').style.transform = 'translateY(' + lerp(26, 0, easeOutCubic(invLerp(24.20, 24.75, t))).toFixed(1) + 'px)';
    el('finale-rule').style.width = (104 * easeOutCubic(invLerp(24.30, 24.80, t))).toFixed(1) + 'px';
    const tagU = easeOutCubic(invLerp(24.35, 24.95, t));
    el('finale-tag').style.opacity = String(tagU);
    el('finale-tag').style.transform = 'translateY(' + lerp(24, 0, tagU).toFixed(1) + 'px)';
    const catU = easeOutCubic(invLerp(24.55, 25.05, t));
    el('finale-cats').style.opacity = String(catU);
    const ctaU = easeSpring(invLerp(24.68, 25.25, t));
    el('finale-cta').style.opacity = String(clamp(ctaU));
    el('finale-cta').style.transform = 'scale(' + (lerp(0.84, 1.0, ctaU) * ctaPulse).toFixed(4) + ')';
    el('finale-stores').style.opacity = String(easeOutCubic(invLerp(24.90, 25.45, t)));
    const ringBreath = 1 + 0.03 * Math.sin((t - 24.0) * 2.1);
    el('fin-ring-1').setAttribute('r', (235 * ringBreath).toFixed(1));
    el('fin-ring-2').setAttribute('transform', 'rotate(' + ((t - 24.0) * 14).toFixed(2) + ' 540 692)');
  } else {
    fin.style.opacity = '0';
  }
};
</script>
</body>
</html>`;
}

async function launchWorkerBrowser(stageUrl, idx) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), `hagzy-ad-w${idx}-`));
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
    const timer = setTimeout(() => reject(new Error('Chrome startup timeout')), 15000);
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
      await Promise.all(Array.from(document.images).map(img => img.complete ? null : new Promise(r => { img.onload = r; img.onerror = r; })));
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    })`,
    awaitPromise: true,
  });

  return {
    cdp,
    close: async () => {
      await cdp.close();
      chrome.kill('SIGKILL');
      setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} }, 400);
    },
  };
}

async function main() {
  const isPreview = process.argv.includes('--preview');
  const startMs = Date.now();
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
  fs.mkdirSync(FRAMES_DIR, { recursive: true });

  if (!isPreview) {
    console.log('1/4 Generating mastered 48kHz stereo audio + foley...');
    generateAdAudio(AUDIO_WAV);
  }

  const stageHtml = buildStageHtml();
  const { server, port } = await startAssetServer(stageHtml);
  const stageUrl = `http://127.0.0.1:${port}/stage.html`;
  console.log(`2/4 Motion stage server live at ${stageUrl}`);

  const workerCount = isPreview ? 1 : WORKERS;
  const workers = await Promise.all(
    Array.from({ length: workerCount }, (_, idx) => launchWorkerBrowser(stageUrl, idx))
  );

  if (isPreview) {
    const keyTimes = [1.4, 2.35, 3.3, 5.2, 6.2, 8.0, 10.4, 13.0, 15.2, 16.55, 18.2, 19.25, 20.3, 22.5, 24.5, 26.5];
    console.log(`Rendering ${keyTimes.length} preview keyframes...`);
    try {
      for (let i = 0; i < keyTimes.length; i++) {
        const t = keyTimes[i];
        await workers[0].cdp.send('Runtime.evaluate', { expression: `window.setTimelineTime(${t})` });
        const { data } = await workers[0].cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
        fs.writeFileSync(path.join(FRAMES_DIR, `kf_${String(i).padStart(2, '0')}.png`), Buffer.from(data, 'base64'));
      }
    } finally {
      await Promise.all(workers.map((w) => w.close()));
      server.close();
      try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
    }
    execFileSync('ffmpeg', [
      '-y', '-i', path.join(FRAMES_DIR, 'kf_%02d.png'),
      '-vf', 'scale=300:-1,tile=4x4:padding=10:color=#141311',
      '-frames:v', '1',
      path.join(ROOT, 'build', 'ad_preview_keyframes.png'),
    ], { stdio: 'pipe' });
    console.log('Preview contact sheet saved to build/ad_preview_keyframes.png');
    return;
  }

  console.log(`3/4 Rendering ${TOTAL_FRAMES} frames (${W}x${H} @ ${FPS}fps) across ${WORKERS} parallel Chrome processes...`);
  let doneCount = 0;
  let nextFrame = 0;

  async function workerLoop(w) {
    const { cdp } = w;
    while (true) {
      const frameIdx = nextFrame++;
      if (frameIdx >= TOTAL_FRAMES) break;
      const t = frameIdx / FPS;
      await cdp.send('Runtime.evaluate', { expression: `window.setTimelineTime(${t.toFixed(5)})` });
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, optimizeForSpeed: true });
      const outPath = path.join(FRAMES_DIR, `frame_${String(frameIdx).padStart(5, '0')}.png`);
      fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
      doneCount++;
      if (doneCount % 240 === 0 || doneCount === TOTAL_FRAMES) {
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
    try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
  }

  console.log('4/4 Mastering H.264 High@4.1 60fps MP4 + AAC 256kbps stereo...');
  execFileSync('ffmpeg', [
    '-y',
    '-framerate', String(FPS),
    '-i', path.join(FRAMES_DIR, 'frame_%05d.png'),
    '-i', AUDIO_WAV,
    '-map', '0:v:0',
    '-map', '1:a:0',
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-level:v', '4.1',
    '-pix_fmt', 'yuv420p',
    '-r', String(FPS),
    '-fps_mode', 'cfr',
    '-b:v', '18M',
    '-maxrate', '22M',
    '-bufsize', '36M',
    '-preset', 'slow',
    '-c:a', 'aac',
    '-b:a', '256k',
    '-ar', '48000',
    '-ac', '2',
    '-movflags', '+faststart',
    '-shortest',
    OUT_MP4,
  ], { stdio: 'pipe' });

  // Export 2 visual inspection contact sheets covering every 2.0s beat
  const sheet1 = path.join(ROOT, 'build', 'ad_contact_sheet_part1.png');
  const sheet2 = path.join(ROOT, 'build', 'ad_contact_sheet_part2.png');
  execFileSync('ffmpeg', [
    '-y', '-ss', '0.5', '-i', OUT_MP4,
    '-vf', 'fps=1/2,scale=320:-1,tile=4x2:padding=10:color=#141311',
    '-frames:v', '1', sheet1,
  ], { stdio: 'pipe' });
  execFileSync('ffmpeg', [
    '-y', '-ss', '14.5', '-i', OUT_MP4,
    '-vf', 'fps=1/2,scale=320:-1,tile=4x2:padding=10:color=#141311',
    '-frames:v', '1', sheet2,
  ], { stdio: 'pipe' });

  const probe = JSON.parse(execFileSync('ffprobe', [
    '-v', 'quiet', '-print_format', 'json', '-show_streams', '-show_format', OUT_MP4,
  ], { encoding: 'utf8' }));
  if (!process.argv.includes('--keep-frames')) {
    fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
  }
  const vs = probe.streams.find((s) => s.codec_type === 'video');
  const as = probe.streams.find((s) => s.codec_type === 'audio');
  const mb = (fs.statSync(OUT_MP4).size / (1024 * 1024)).toFixed(2);
  console.log(`\n✓ Master Ad Created: ${OUT_MP4}`);
  console.log(`  Video: ${vs.width}x${vs.height} | ${vs.codec_name} (${vs.profile}) | ${vs.pix_fmt} | ${vs.r_frame_rate} fps | ${Number(probe.format.duration).toFixed(2)}s | ${mb} MB`);
  console.log(`  Audio: ${as.codec_name} ${as.sample_rate}Hz ${as.channels}ch @ ${Math.round(Number(as.bit_rate) / 1000)} kbps`);
}

main().catch((err) => {
  console.error(err);
  try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
  process.exit(1);
});
