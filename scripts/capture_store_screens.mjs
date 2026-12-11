import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const WEB_DIR = path.join(ROOT, 'build', 'web');
const OUT_DIR = path.join(ROOT, 'build', 'tmp_raw_screens');
const PROFILE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hagzy-cdp-'));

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
if (!fs.existsSync(path.join(WEB_DIR, 'index.html'))) {
  console.error('build/web/index.html missing. Run flutter build web --release first.');
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.ico': 'image/x-icon',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      let filePath = path.join(WEB_DIR, decodeURIComponent(cleanUrl === '/' ? '/index.html' : cleanUrl));
      if (!filePath.startsWith(WEB_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(WEB_DIR, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
      } else if (msg.method && this.eventHandlers.has(msg.method)) {
        for (const fn of this.eventHandlers.get(msg.method)) {
          Promise.resolve(fn(msg.params)).catch(() => {});
        }
      }
    });
    this.eventHandlers = new Map();
  }

  on(method, fn) {
    if (!this.eventHandlers.has(method)) this.eventHandlers.set(method, []);
    this.eventHandlers.get(method).push(fn);
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Eval error');
    }
    return res.result?.value;
  }

  async setViewport(width, height, deviceScaleFactor = 3, mobile = true) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor,
      mobile,
    });
  }

  async click(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(40);
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await sleep(45);
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }

  async scroll(x, y, deltaY, steps = 10) {
    const perStep = deltaY / steps;
    for (let i = 0; i < steps; i++) {
      await this.send('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x,
        y,
        deltaX: 0,
        deltaY: perStep,
      });
      await sleep(55);
    }
    await sleep(350);
  }

  async shot(filename) {
    await sleep(350);
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const outPath = path.join(OUT_DIR, filename);
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    console.log(`Captured ${filename} (${Math.round(fs.statSync(outPath).size / 1024)} KB)`);
  }

  async enableFlutterSemantics() {
    await this.eval(`(() => {
      const ph = document.querySelector('flt-semantics-placeholder') ||
        document.querySelector('[aria-label="Enable accessibility"]');
      if (ph) ph.click();
      return Boolean(ph);
    })()`);
    await sleep(450);
  }

  async listLabels() {
    return await this.eval(`(() => {
      const nodes = Array.from(document.querySelectorAll('flt-semantics, [role="button"], [role="tab"], button, a'));
      const out = [];
      for (const el of nodes) {
        const ownAria = (el.getAttribute('aria-label') || '').trim();
        const childSemantics = el.querySelectorAll('flt-semantics').length;
        const rawText = ownAria || (childSemantics === 0 ? (el.textContent || '').trim() : '');
        const label = rawText.replace(/\\s+/g, ' ');
        if (!label) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) continue;
        out.push({
          label,
          x: Math.round(r.left + r.width / 2),
          y: Math.round(r.top + r.height / 2),
          w: Math.round(r.width),
          h: Math.round(r.height),
          area: Math.round(r.width * r.height),
          children: childSemantics,
        });
      }
      return out;
    })()`);
  }

  async clickLabel(pattern, { index = 0, exact = false, minY = 0, maxY = 9999, maxArea = 180000 } = {}) {
    await this.enableFlutterSemantics();
    const labels = await this.listLabels();
    const rx = pattern instanceof RegExp ? pattern : new RegExp(pattern, 'i');
    const matches = labels
      .filter((item) => {
        if (item.y < minY || item.y > maxY) return false;
        if (item.area > maxArea) return false;
        return exact ? item.label === pattern : rx.test(item.label);
      })
      .sort((a, b) => a.area - b.area);
    if (matches.length === 0) {
      const leafSample = labels.filter((l) => l.area < 90000).slice(0, 28);
      console.warn(`  [WARN] Label not found: ${pattern}. Leaf labels:`, leafSample.map((l) => `${l.label.slice(0, 32)}@(${l.x},${l.y})`));
      return false;
    }
    const target = matches[Math.min(index, matches.length - 1)];
    console.log(`  [CLICK] "${target.label.slice(0, 50)}" (${target.w}x${target.h}) at (${target.x}, ${target.y})`);
    await this.click(target.x, target.y);
    await sleep(950);
    return true;
  }

  async close() {
    try { this.ws.close(); } catch {}
  }
}

async function waitForFlutterReady(cdp, expectedPattern, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await cdp.enableFlutterSemantics();
    const labels = await cdp.listLabels();
    if (labels.length > 4) {
      if (!expectedPattern || labels.some((l) => expectedPattern.test(l.label))) {
        await sleep(1100);
        return labels;
      }
    }
    await sleep(600);
  }
  return await cdp.listLabels();
}

function buildShowcaseBookings() {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  tomorrow.setHours(20, 0, 0, 0);
  const dayAfter = new Date(Date.now() + 48 * 60 * 60 * 1000);
  dayAfter.setHours(18, 30, 0, 0);
  const nowIso = new Date().toISOString();

  return [
    {
      id: 'bk_hagzy_x3_001',
      venueId: 'v_1796245410021',
      itemId: 'unit_1796245353364000',
      venueName: 'X3 Padel Club',
      unitName: 'Court 2 · Panoramic',
      customer: 'Karim Hassan',
      phone: '01012345678',
      email: 'reviewer@hagzy.app',
      startsAt: tomorrow.toISOString(),
      durationMinutes: 90,
      price: 450,
      totalPrice: 450,
      depositAmount: 115,
      dueNow: 0,
      actualPaidAmount: 115,
      paymentMethod: 'instapay',
      paymentReference: 'INSTAPAY-VENUE-8842',
      status: 'confirmed',
      confirmed: true,
      cancelled: false,
      checkedIn: false,
      reminderOffsetMinutes: 120,
      qrSignature: 'hagzy-demo-qr-pass-2026',
      qrCheckInUrl: 'https://hagzy.shop/partner?scanBooking=bk_hagzy_x3_001&sig=hagzy-demo-qr-pass-2026',
      confirmedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'bk_hagzy_pp_002',
      venueId: 'ven_993e9db6',
      itemId: 'unit_1796246865582000',
      venueName: 'padel planet',
      unitName: 'Court 1',
      customer: 'Karim Hassan',
      phone: '01012345678',
      email: 'reviewer@hagzy.app',
      startsAt: dayAfter.toISOString(),
      durationMinutes: 60,
      price: 250,
      totalPrice: 250,
      depositAmount: 75,
      dueNow: 0,
      actualPaidAmount: 75,
      paymentMethod: 'instapay',
      paymentReference: 'IPN-904122',
      status: 'confirmed',
      confirmed: true,
      cancelled: false,
      checkedIn: false,
      reminderOffsetMinutes: 60,
      qrSignature: 'hagzy-demo-qr-pass-2026',
      qrCheckInUrl: 'https://hagzy.shop/partner?scanBooking=bk_hagzy_pp_002&sig=hagzy-demo-qr-pass-2026',
      confirmedAt: nowIso,
      createdAt: nowIso,
    },
  ];
}

async function seedStateAndReload(
  cdp,
  baseUrl,
  { language = 'EN', darkMode = false, area = 'All Egypt', partnerMode = false } = {}
) {
  const profile = {
    id: 'usr_reviewer_2026',
    name: language === 'AR' ? 'كريم حسن' : 'Karim Hassan',
    email: partnerMode ? 'partner-showcase@hagzy.app' : 'reviewer@hagzy.app',
    phone: '01012345678',
    token: 'demo_reviewer_token_2026',
    isSignedIn: true,
    isAdmin: false,
    isPartner: partnerMode,
    role: partnerMode ? 'partner' : 'customer',
    partnerStatus: partnerMode ? 'approved' : 'none',
  };
  const appData = {
    venues: [],
    bookings: buildShowcaseBookings(),
  };

  await cdp.send('Page.navigate', { url: baseUrl });
  await sleep(600);
  await cdp.eval(`(() => {
    localStorage.clear();
    localStorage.setItem('flutter.hagzy_language_v1', ${JSON.stringify(JSON.stringify(language))});
    localStorage.setItem('flutter.hagzy_dark_mode_v1', ${JSON.stringify(JSON.stringify(darkMode))});
    localStorage.setItem('flutter.hagzy_customer_area', ${JSON.stringify(JSON.stringify(area))});
    localStorage.setItem('flutter.hagzy_customer_wallet_balance', '0.0');
    localStorage.setItem('flutter.hagzy_favorite_venues_v1', ${JSON.stringify(JSON.stringify(['v_1796245410021', 'ven_993e9db6']))});
    localStorage.setItem('flutter.hagzy_customer_profile_v1', ${JSON.stringify(JSON.stringify(JSON.stringify(profile)))});
    localStorage.setItem('flutter.hagzy_app_data_v1', ${JSON.stringify(JSON.stringify(JSON.stringify(appData)))});
  })()`);
  await cdp.send('Page.reload', { ignoreCache: false });
  const readyRx = partnerMode
    ? /POS|Scan QR|Manage|الكاشير|مسح|الأماكن|الحجوزات/
    : language === 'AR'
      ? /استكشف|الرئيسية|حجوزاتي/
      : /Explore|Bookings|Sports/;
  await waitForFlutterReady(cdp, readyRx, 30000);
  // Extra wait for live Supabase /api/venues & images to settle
  await sleep(2600);
}

async function main() {
  const { server, port } = await startStaticServer();
  const baseUrl = `http://127.0.0.1:${port}/`;
  console.log(`Serving build/web at ${baseUrl}`);

  const chrome = spawn(
    browserExe,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${PROFILE_DIR}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-extensions',
      '--disable-sync',
      '--hide-scrollbars',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--window-size=412,892',
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let debugPort = null;
  const stderrLines = [];
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for Chrome DevTools port\n' + stderrLines.join('\n'))), 15000);
    chrome.stderr.on('data', (chunk) => {
      const s = chunk.toString();
      stderrLines.push(s);
      const m = s.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        debugPort = Number(m[1]);
        clearTimeout(timer);
        resolve();
      }
    });
    chrome.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}): ${stderrLines.join('\n')}`));
    });
  });

  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  const cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');

  const partnerOnly = process.argv.includes('--partner-only');

  // Pre-fetch the real public venues once so partner POS showcase captures render
  // the real collapsible venue tiles + upcoming bookings locally (no admin secrets needed).
  let publicVenuesCache = [];
  try {
    const r = await fetch('https://qgimngblsrfgzavuxpde.supabase.co/functions/v1/hagzy-api/api/venues');
    if (r.ok) {
      const j = await r.json();
      publicVenuesCache = (j.venues || []).map((v) => ({
        ...v,
        ownerId: 'usr_reviewer_2026',
        ownerEmail: 'partner-showcase@hagzy.app',
        ownerPhone: '01012345678',
      }));
    }
  } catch {}

  await cdp.send('Fetch.enable', {
    patterns: [
      { urlPattern: '*/api/admin/venues*', requestStage: 'Request' },
      { urlPattern: '*/api/admin/bookings*', requestStage: 'Request' },
    ],
  });
  cdp.on('Fetch.requestPaused', async ({ requestId, request }) => {
    const url = request.url || '';
    const corsHeaders = [
      { name: 'Content-Type', value: 'application/json; charset=utf-8' },
      { name: 'Access-Control-Allow-Origin', value: '*' },
      { name: 'Access-Control-Allow-Headers', value: '*' },
      { name: 'Access-Control-Allow-Methods', value: 'GET,POST,PUT,DELETE,OPTIONS' },
    ];
    if (request.method === 'OPTIONS') {
      await cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 204, responseHeaders: corsHeaders, body: '' });
      return;
    }
    if (url.includes('/api/admin/venues')) {
      const sorted = [...publicVenuesCache].sort((a, b) =>
        a.id === 'v_1796245410021' ? -1 : b.id === 'v_1796245410021' ? 1 : 0
      );
      const payload = JSON.stringify({ success: true, venues: sorted });
      await cdp.send('Fetch.fulfillRequest', {
        requestId,
        responseCode: 200,
        responseHeaders: corsHeaders,
        body: Buffer.from(payload, 'utf8').toString('base64'),
      });
      return;
    }
    if (url.includes('/api/admin/bookings')) {
      const base = buildShowcaseBookings();
      const extraPos = [
        base[0],
        {
          ...base[1],
          id: 'bk_hagzy_x3_002',
          venueId: 'v_1796245410021',
          itemId: 'unit_1796245337708000',
          venueName: 'X3 Padel Club',
          unitName: 'Court 1',
          customer: 'Omar Adel',
          phone: '01098765432',
          status: 'pending_payment',
          confirmed: false,
          dueNow: 65,
          depositAmount: 65,
          actualPaidAmount: 0,
          paymentMethod: 'instapay',
          holdExpiresAt: new Date(Date.now() + 12 * 60 * 1000).toISOString(),
        },
      ];
      const payload = JSON.stringify({ success: true, bookings: extraPos });
      await cdp.send('Fetch.fulfillRequest', {
        requestId,
        responseCode: 200,
        responseHeaders: corsHeaders,
        body: Buffer.from(payload, 'utf8').toString('base64'),
      });
      return;
    }
    await cdp.send('Fetch.continueRequest', { requestId });
  });

  try {
    if (partnerOnly) {
      await cdp.setViewport(412, 892, 3, true);
      console.log('\n--- Partner-only + Promos quick capture ---');
      await seedStateAndReload(cdp, baseUrl, { language: 'EN', darkMode: false });
      await cdp.scroll(206, 480, 4200, 18);
      await sleep(500);
      await cdp.shot('01b_home_promos_light.png');

      await seedStateAndReload(cdp, baseUrl, { language: 'AR', darkMode: false });
      await cdp.scroll(206, 480, 4200, 18);
      await sleep(500);
      await cdp.shot('ar_01b_home_promos_light.png');

      await seedStateAndReload(cdp, baseUrl, { language: 'EN', darkMode: true, partnerMode: true });
      await cdp.shot('07_partner_pos_dark.png');

      await seedStateAndReload(cdp, baseUrl, { language: 'AR', darkMode: true, partnerMode: true });
      await cdp.shot('ar_07_partner_pos_dark.png');

      await cdp.setViewport(834, 1112, 2, true);
      await seedStateAndReload(cdp, baseUrl, { language: 'EN', darkMode: true, partnerMode: true });
      await cdp.shot('ipad_03_partner_pos_dark.png');
      console.log('\nPartner + promos capture done!');
      return;
    }

    // =========================================================================
    // PHONE ENGLISH (412x892 @ 3x = 1236x2676)
    // =========================================================================
    await cdp.setViewport(412, 892, 3, true);
    console.log('\n--- EN Light Mode ---');
    await seedStateAndReload(cdp, baseUrl, { language: 'EN', darkMode: false });
    await cdp.shot('01_home_light.png');

    // Scroll Home down to show Available Tonight + Promo Codes
    await cdp.scroll(206, 480, 620, 12);
    await sleep(500);
    await cdp.shot('01b_home_promos_light.png');

    // Switch to Explore tab in bottom FloatingDock
    await cdp.clickLabel(/Explore/i, { minY: 800 });
    await sleep(1000);
    await cdp.shot('02_explore_light.png');

    // Scroll Explore slightly down to showcase photo venue cards cleanly
    await cdp.scroll(206, 500, 300, 10);
    await sleep(500);
    await cdp.shot('02b_explore_cards_light.png');

    // Switch to Bookings tab in Light Mode
    await cdp.clickLabel(/Bookings/i, { minY: 800 });
    await sleep(1000);
    await cdp.shot('05_bookings_light.png');

    // =========================================================================
    // PHONE ENGLISH DARK MODE (Live Slots, QR Pass, Partner POS)
    // =========================================================================
    console.log('\n--- EN Dark Mode ---');
    await seedStateAndReload(cdp, baseUrl, { language: 'EN', darkMode: true });
    await cdp.shot('01c_home_dark.png');

    // Open QR Check-In Pass directly from Home priority pass banner!
    const openedQr = await cdp.clickLabel(/Show QR Pass/i, { minY: 160, maxY: 360 });
    if (openedQr) {
      await sleep(900);
      await cdp.shot('04_qr_pass_dark.png');
    }

    // Re-open clean Dark Mode for Live Slots capture
    await seedStateAndReload(cdp, baseUrl, { language: 'EN', darkMode: true });
    await cdp.clickLabel(/Sports/i, { minY: 340, maxY: 640 });
    await sleep(1200);
    await cdp.scroll(206, 500, 340, 10);
    await sleep(400);
    // Tap X3 Padel Club or padel planet card
    let tappedVenue = await cdp.clickLabel(/X3 Padel Club/i, { minY: 140, maxY: 800 });
    if (!tappedVenue) {
      tappedVenue = await cdp.clickLabel(/padel planet|CHILLOUT|Smart/i, { minY: 140, maxY: 800 });
    }
    await sleep(1100);
    await cdp.scroll(206, 520, 460, 10);
    await sleep(600);
    await cdp.shot('03_booking_slots_dark.png');

    // Bookings tab Dark Mode
    await cdp.clickLabel(/Bookings/i, { minY: 800 });
    await sleep(900);
    await cdp.shot('05b_bookings_dark.png');

    // Open Partner Portal directly in showcase partner mode
    await seedStateAndReload(cdp, baseUrl, { language: 'EN', darkMode: true, partnerMode: true });
    await cdp.shot('07_partner_pos_dark.png');

    // Open Partner QR Scanner sheet too!
    const openedScanner = await cdp.clickLabel(/Scan QR/i, { minY: 60, maxY: 780 });
    if (openedScanner) {
      await sleep(900);
      await cdp.shot('08_partner_qr_scanner_dark.png');
    }

    // =========================================================================
    // PHONE ARABIC RTL (412x892 @ 3x = 1236x2676)
    // =========================================================================
    console.log('\n--- AR Light & Dark Mode ---');
    await seedStateAndReload(cdp, baseUrl, { language: 'AR', darkMode: false });
    await cdp.shot('ar_01_home_light.png');

    await cdp.scroll(206, 480, 620, 12);
    await sleep(450);
    await cdp.shot('ar_01b_home_promos_light.png');

    await cdp.clickLabel(/استكشف/i, { minY: 800 });
    await sleep(1000);
    await cdp.shot('ar_02_explore_light.png');

    await cdp.clickLabel(/حجوزاتي/i, { minY: 800 });
    await sleep(900);
    await cdp.shot('ar_05_bookings_light.png');

    await seedStateAndReload(cdp, baseUrl, { language: 'AR', darkMode: true });
    await cdp.shot('06_arabic_home_dark.png');

    const openedArQr = await cdp.clickLabel(/عرض التذكرة/i, { minY: 160, maxY: 360 });
    if (openedArQr) {
      await sleep(900);
      await cdp.shot('ar_04_qr_pass_dark.png');
    }

    await seedStateAndReload(cdp, baseUrl, { language: 'AR', darkMode: true });
    await cdp.clickLabel(/ملاعب ورياضة/i, { minY: 340, maxY: 640 });
    await sleep(1100);
    await cdp.scroll(206, 500, 340, 10);
    await sleep(400);
    let arVenue = await cdp.clickLabel(/X3/i, { minY: 140, maxY: 800 });
    if (!arVenue) {
      await cdp.clickLabel(/padel planet|CHILLOUT|بادل/i, { minY: 140, maxY: 800 });
    }
    await sleep(1000);
    await cdp.scroll(206, 520, 460, 10);
    await sleep(550);
    await cdp.shot('ar_03_booking_slots_dark.png');

    // Arabic Partner POS
    await seedStateAndReload(cdp, baseUrl, { language: 'AR', darkMode: true, partnerMode: true });
    await cdp.shot('ar_07_partner_pos_dark.png');

    // =========================================================================
    // IPAD 13" (834x1112 @ 2x = 1668x2224)
    // =========================================================================
    console.log('\n--- iPad 13" ---');
    await cdp.setViewport(834, 1112, 2, true);
    await seedStateAndReload(cdp, baseUrl, { language: 'EN', darkMode: false });
    await cdp.shot('ipad_01_home_light.png');

    await seedStateAndReload(cdp, baseUrl, { language: 'EN', darkMode: true });
    await cdp.clickLabel(/Bookings/i, { minY: 980 });
    await sleep(900);
    await cdp.shot('ipad_02_bookings_dark.png');

    await seedStateAndReload(cdp, baseUrl, { language: 'EN', darkMode: true, partnerMode: true });
    await cdp.shot('ipad_03_partner_pos_dark.png');

    console.log('\nAll raw screenshots captured in build/tmp_raw_screens!');
  } finally {
    await cdp.close();
    chrome.kill('SIGKILL');
    server.close();
    setTimeout(() => {
      try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
    }, 600);
  }
}

main().catch((err) => {
  console.error(err);
  try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
  process.exit(1);
});
