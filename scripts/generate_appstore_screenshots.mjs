import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'build', 'tmp_raw_screens');
const TMP_DIR = path.join(ROOT, 'build', 'tmp_rendered_shots');
const PROFILE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hagzy-render-'));

const OUT_IOS_EN = path.join(ROOT, 'store_assets', 'app_store', 'iphone_6_9');
const OUT_IOS_AR = path.join(ROOT, 'store_assets', 'app_store', 'iphone_6_9_ar');
const OUT_IPAD = path.join(ROOT, 'store_assets', 'app_store', 'ipad_13');
const OUT_PLAY_PHONE = path.join(ROOT, 'store_assets', 'google_play', 'phone');
const OUT_PLAY_PHONE_AR = path.join(ROOT, 'store_assets', 'google_play', 'phone_ar');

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
if (!fs.existsSync(RAW_DIR) || !fs.existsSync(path.join(RAW_DIR, '01_home_light.png'))) {
  console.error('Missing build/tmp_raw_screens/. Run `node scripts/capture_store_screens.mjs` first.');
  process.exit(1);
}

for (const d of [TMP_DIR, OUT_IOS_EN, OUT_IOS_AR, OUT_IPAD, OUT_PLAY_PHONE, OUT_PLAY_PHONE_AR]) {
  fs.mkdirSync(d, { recursive: true });
}

const rawUri = (name) => pathToFileURL(path.join(RAW_DIR, name)).href;
const existsRaw = (name) => fs.existsSync(path.join(RAW_DIR, name));
const pickRaw = (...names) => names.find(existsRaw) || names[0];

const EN_SLIDES = [
  {
    file: '01_explore_light.png',
    raw: pickRaw('01_home_light.png'),
    theme: 'alabaster',
    align: 'left',
    layout: 'standard',
    screenMode: 'light',
    topBarBg: '#F7F5F0',
    botBarBg: '#F7F5F0',
    eyebrow: "EGYPT'S BOOKING APP",
    line1: 'Book any spot',
    line2: 'in ',
    accent: 'seconds.',
    sub: 'Padel · Football · Salons · Gaming',
    badge: { text: '15-min instant hold', side: 'left', bottom: 420 },
    offsetY: 0,
  },
  {
    file: '02_booking_slots_dark.png',
    raw: pickRaw('02_explore_light.png'),
    theme: 'vermilion',
    align: 'left',
    layout: 'standard',
    screenMode: 'light',
    topBarBg: '#F7F5F0',
    botBarBg: '#F7F5F0',
    eyebrow: 'LIVE ACROSS EGYPT',
    line1: 'Padel, salons',
    line2: '& ',
    accent: 'lounges.',
    sub: 'Real venues, ratings & nearby map',
    badge: { text: 'All 27 governorates', side: 'right', bottom: 460 },
    offsetY: 28,
  },
  {
    file: '03_bookings_dark.png',
    raw: pickRaw('03_booking_slots_dark.png'),
    theme: 'charcoal',
    align: 'left',
    layout: 'standard',
    screenMode: 'dark',
    topBarBg: '#121110',
    botBarBg: '#121110',
    eyebrow: 'ZERO PHONE CALLS',
    line1: 'Live slots.',
    line2: 'Instant ',
    accent: 'lock.',
    sub: 'Pick your court, duration & time',
    badge: { text: 'From 250 EGP / hr', side: 'left', bottom: 440 },
    offsetY: 0,
  },
  {
    file: '04_qr_pass_dark.png',
    raw: pickRaw('04_qr_pass_dark.png'),
    theme: 'espresso',
    align: 'center',
    layout: 'standard',
    screenMode: 'dark',
    topBarBg: '#090808',
    botBarBg: '#090808',
    eyebrow: 'VERIFIED DIGITAL TICKET',
    line1: 'Scan & walk',
    line2: 'straight ',
    accent: 'in.',
    sub: 'No paper receipts. Directions included.',
    badge: { text: 'HMAC verified pass', side: 'right', bottom: 380 },
    offsetY: 10,
  },
  {
    file: '05_passport_wallet.png',
    raw: pickRaw('05_bookings_light.png'),
    theme: 'stone',
    align: 'center',
    layout: 'phoneTop',
    screenMode: 'light',
    topBarBg: '#F7F5F0',
    botBarBg: '#F7F5F0',
    eyebrow: 'INSTANT BOOKING · FLEXIBLE',
    line1: 'Book your way.',
    line2: 'Cancel ',
    accent: 'free.',
    sub: '10-min free grace window & instant reschedule',
    pills: ['Live Slots', 'Direct to Venue', 'QR Check-In', '10-Min Free Cancel'],
    offsetY: 0,
  },
  {
    file: '06_arabic_rtl_dark.png',
    raw: pickRaw('06_arabic_home_dark.png'),
    theme: 'charcoal',
    align: 'center',
    layout: 'standard',
    screenMode: 'dark',
    topBarBg: '#121110',
    botBarBg: '#121110',
    eyebrow: 'BILINGUAL · RTL READY',
    line1: 'English & Arabic.',
    line2: 'Light & ',
    accent: 'Dark.',
    sub: 'Crafted natively for Egypt in both languages',
    badge: { text: 'عربي + English', side: 'left', bottom: 430 },
    offsetY: 12,
  },
  {
    file: '07_partner_portal.png',
    raw: pickRaw('07_partner_pos_dark.png'),
    theme: 'partner',
    align: 'left',
    layout: 'standard',
    screenMode: 'dark',
    topBarBg: '#121110',
    botBarBg: '#121110',
    eyebrow: 'FOR VENUE OWNERS',
    line1: 'Run your venue',
    line2: 'in ',
    accent: 'one app.',
    sub: 'Live POS bookings, slot blocker & QR scanner',
    badge: { text: '1-tap QR check-in', side: 'right', bottom: 430 },
    offsetY: 0,
  },
];

const AR_SLIDES = [
  {
    file: '01_explore_light.png',
    raw: pickRaw('ar_01_home_light.png', '01_home_light.png'),
    theme: 'alabaster',
    align: 'right',
    layout: 'standard',
    rtl: true,
    screenMode: 'light',
    topBarBg: '#F7F5F0',
    botBarBg: '#F7F5F0',
    eyebrow: 'تطبيق الحجز الأول في مصر',
    line1: 'احجز مكانك',
    line2: 'في ',
    accent: 'ثوانٍ.',
    sub: 'بادل · كرة قدم · صالونات · ألعاب',
    badge: { text: 'حجز مؤقت 15 دقيقة', side: 'right', bottom: 420 },
    offsetY: 0,
  },
  {
    file: '02_booking_slots_dark.png',
    raw: pickRaw('ar_02_explore_light.png', '02_explore_light.png'),
    theme: 'vermilion',
    align: 'right',
    layout: 'standard',
    rtl: true,
    screenMode: 'light',
    topBarBg: '#F7F5F0',
    botBarBg: '#F7F5F0',
    eyebrow: 'متاح في كل مصر',
    line1: 'بادل، صالونات',
    line2: 'وغرف ',
    accent: 'هروب.',
    sub: 'صور حقيقية وخريطة لأقرب الأماكن',
    badge: { text: 'جميع الـ 27 محافظة', side: 'left', bottom: 460 },
    offsetY: 28,
  },
  {
    file: '03_bookings_dark.png',
    raw: pickRaw('ar_03_booking_slots_dark.png', '03_booking_slots_dark.png'),
    theme: 'charcoal',
    align: 'right',
    layout: 'standard',
    rtl: true,
    screenMode: 'dark',
    topBarBg: '#121110',
    botBarBg: '#121110',
    eyebrow: 'بدون أي مكالمات',
    line1: 'مواعيد لحظية.',
    line2: 'تثبيت ',
    accent: 'فوري.',
    sub: 'اختر الملعب والمدة والوقت المناسب',
    badge: { text: 'تبدأ من 250 ج.م / ساعة', side: 'right', bottom: 440 },
    offsetY: 0,
  },
  {
    file: '04_qr_pass_dark.png',
    raw: pickRaw('ar_04_qr_pass_dark.png', '04_qr_pass_dark.png'),
    theme: 'espresso',
    align: 'center',
    layout: 'standard',
    rtl: true,
    screenMode: 'dark',
    topBarBg: '#090808',
    botBarBg: '#090808',
    eyebrow: 'تذكرة دخول موثقة',
    line1: 'امسح الـ QR',
    line2: 'وادخل ',
    accent: 'فوراً.',
    sub: 'بدون إيصالات ورقية ومع الاتجاهات',
    badge: { text: 'تذكرة QR مشفّرة', side: 'left', bottom: 380 },
    offsetY: 10,
  },
  {
    file: '05_passport_wallet.png',
    raw: pickRaw('ar_05_bookings_light.png', '05_bookings_light.png'),
    theme: 'stone',
    align: 'center',
    layout: 'phoneTop',
    rtl: true,
    screenMode: 'light',
    topBarBg: '#F7F5F0',
    botBarBg: '#F7F5F0',
    eyebrow: 'حجز فوري · مرونة كاملة',
    line1: 'احجز براحتك.',
    line2: 'وألغِ ',
    accent: 'مجاناً.',
    sub: 'فترة سماح 10 دقائق مجاناً وتغيير الموعد بضغطة',
    pills: ['مواعيد مباشرة', 'حجز مباشر', 'تذكرة QR', 'إلغاء مجاني'],
    offsetY: 0,
  },
  {
    file: '06_arabic_rtl_dark.png',
    raw: pickRaw('06_arabic_home_dark.png'),
    theme: 'charcoal',
    align: 'center',
    layout: 'standard',
    rtl: true,
    screenMode: 'dark',
    topBarBg: '#121110',
    botBarBg: '#121110',
    eyebrow: 'وضع نهاري وليلي',
    line1: 'عربي بالكامل.',
    line2: 'تصميم ',
    accent: 'مريح.',
    sub: 'تبديل فوري بين العربية والإنجليزية',
    badge: { text: 'واجهة RTL أصلية', side: 'right', bottom: 430 },
    offsetY: 12,
  },
  {
    file: '07_partner_portal.png',
    raw: pickRaw('ar_07_partner_pos_dark.png', '07_partner_pos_dark.png'),
    theme: 'partner',
    align: 'right',
    layout: 'standard',
    rtl: true,
    screenMode: 'dark',
    topBarBg: '#121110',
    botBarBg: '#121110',
    eyebrow: 'لأصحاب الأماكن والشركاء',
    line1: 'أدِر مكانك',
    line2: 'في ',
    accent: 'تطبيق واحد.',
    sub: 'جدول الحجوزات وماسح QR مباشر بالكاميرا',
    badge: { text: 'تسجيل حضور فوري', side: 'left', bottom: 430 },
    offsetY: 0,
  },
];

const IPAD_SLIDES = [
  {
    file: '01_ipad_explore_light.png',
    raw: pickRaw('ipad_01_home_light.png'),
    theme: 'alabaster',
    screenMode: 'light',
    topBarBg: '#F7F5F0',
    eyebrow: "EGYPT'S BOOKING APP",
    line1: 'Book any spot in ',
    accent: 'seconds.',
    sub: 'Padel courts, football pitches, grooming salons, gaming lounges & escape rooms',
  },
  {
    file: '02_ipad_bookings_dark.png',
    raw: pickRaw('ipad_02_bookings_dark.png'),
    theme: 'vermilion',
    screenMode: 'dark',
    topBarBg: '#121110',
    eyebrow: 'RESERVATIONS & INSTANT PASSES',
    line1: 'Track every ',
    accent: 'reservation.',
    sub: 'Verified QR check-in passes, instant rescheduling & 10-minute free cancel',
  },
  {
    file: '03_ipad_partner_portal.png',
    raw: pickRaw('ipad_03_partner_pos_dark.png'),
    theme: 'charcoal',
    screenMode: 'dark',
    topBarBg: '#121110',
    eyebrow: 'BUILT-IN PARTNER PORTAL',
    line1: 'Run your venue in ',
    accent: 'one app.',
    sub: 'Live POS bookings timeline, per-venue slot blocker & camera QR check-in',
  },
];

function getThemeTokens(theme) {
  switch (theme) {
    case 'alabaster':
      return {
        bg: '#F7F5F0',
        title: '#161412',
        accent: '#E8381C',
        sub: '#5E584F',
        pillBg: '#EAE4DA',
        pillText: '#3A352F',
        pillBorder: 'rgba(22,20,18,0.08)',
        brandText: '#161412',
        brandDot: '#E8381C',
        lineStroke: 'rgba(22,20,18,0.055)',
        bezel: 'linear-gradient(155deg, #2D2A26 0%, #161412 52%, #292522 100%)',
        bezelRing: 'rgba(22,20,18,0.18)',
        shadow: '0 44px 100px rgba(22,18,12,0.22), 0 12px 30px rgba(22,18,12,0.12)',
        badgeBg: '#161412',
        badgeText: '#FAF8F4',
        badgeDot: '#E8381C',
      };
    case 'stone':
      return {
        bg: '#ECE7DD',
        title: '#161412',
        accent: '#E8381C',
        sub: '#5A544B',
        pillBg: '#FFFFFF',
        pillText: '#2A2621',
        pillBorder: 'rgba(22,20,18,0.10)',
        brandText: '#161412',
        brandDot: '#E8381C',
        lineStroke: 'rgba(22,20,18,0.06)',
        bezel: 'linear-gradient(155deg, #2D2A26 0%, #161412 52%, #292522 100%)',
        bezelRing: 'rgba(22,20,18,0.20)',
        shadow: '0 38px 92px rgba(22,18,12,0.22), 0 10px 26px rgba(22,18,12,0.11)',
        badgeBg: '#FFFFFF',
        badgeText: '#161412',
        badgeDot: '#E8381C',
      };
    case 'vermilion':
      return {
        bg: '#E8381C',
        title: '#FFFFFF',
        accent: '#171513',
        sub: 'rgba(255,250,245,0.90)',
        pillBg: 'rgba(23,21,19,0.20)',
        pillText: '#FFFFFF',
        pillBorder: 'rgba(255,255,255,0.22)',
        brandText: '#FFFFFF',
        brandDot: '#171513',
        lineStroke: 'rgba(255,255,255,0.14)',
        bezel: 'linear-gradient(155deg, #2B2825 0%, #141210 52%, #262320 100%)',
        bezelRing: 'rgba(255,255,255,0.22)',
        shadow: '0 48px 115px rgba(72,14,4,0.44), 0 14px 32px rgba(72,14,4,0.26)',
        badgeBg: '#FAF8F4',
        badgeText: '#161412',
        badgeDot: '#E8381C',
      };
    case 'espresso':
      return {
        bg: '#181614',
        title: '#FAF8F4',
        accent: '#FF5B3F',
        sub: '#BEB7AC',
        pillBg: '#25221E',
        pillText: '#EAE4DA',
        pillBorder: 'rgba(255,255,255,0.10)',
        brandText: '#FAF8F4',
        brandDot: '#FF5B3F',
        lineStroke: 'rgba(255,255,255,0.06)',
        bezel: 'linear-gradient(155deg, #4B4640 0%, #24211E 48%, #3B3732 100%)',
        bezelRing: 'rgba(255,255,255,0.18)',
        shadow: '0 52px 125px rgba(0,0,0,0.68), 0 14px 34px rgba(0,0,0,0.42)',
        badgeBg: '#FAF8F4',
        badgeText: '#161412',
        badgeDot: '#16A34A',
      };
    case 'partner':
      return {
        bg: '#141311',
        title: '#FAF8F4',
        accent: '#FF5B3F',
        sub: '#BEB7AC',
        pillBg: 'rgba(232,56,28,0.18)',
        pillText: '#FF8670',
        pillBorder: 'rgba(232,56,28,0.42)',
        brandText: '#FAF8F4',
        brandDot: '#FF5B3F',
        lineStroke: 'rgba(255,255,255,0.055)',
        bezel: 'linear-gradient(155deg, #4C4741 0%, #22201D 48%, #3A3631 100%)',
        bezelRing: 'rgba(255,255,255,0.18)',
        shadow: '0 52px 125px rgba(0,0,0,0.72), 0 14px 34px rgba(0,0,0,0.45)',
        badgeBg: '#E8381C',
        badgeText: '#FFFFFF',
        badgeDot: '#FFFFFF',
      };
    case 'charcoal':
    default:
      return {
        bg: '#141311',
        title: '#FAF8F4',
        accent: '#FF5B3F',
        sub: '#BEB7AC',
        pillBg: '#22201D',
        pillText: '#E7E1D7',
        pillBorder: 'rgba(255,255,255,0.10)',
        brandText: '#FAF8F4',
        brandDot: '#FF5B3F',
        lineStroke: 'rgba(255,255,255,0.055)',
        bezel: 'linear-gradient(155deg, #4B4640 0%, #22201D 48%, #3A3631 100%)',
        bezelRing: 'rgba(255,255,255,0.17)',
        shadow: '0 52px 125px rgba(0,0,0,0.70), 0 14px 34px rgba(0,0,0,0.42)',
        badgeBg: '#24211E',
        badgeText: '#FAF8F4',
        badgeDot: '#FF5B3F',
      };
  }
}

function courtLinesSvg(slide, t, w, h) {
  if (slide.theme === 'vermilion') {
    return `<svg class="bg-geo" viewBox="0 0 ${w} ${h}" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${w * 0.92}" cy="${h * 0.16}" r="${w * 0.42}" stroke="${t.lineStroke}" stroke-width="2"/>
      <circle cx="${w * 0.92}" cy="${h * 0.16}" r="${w * 0.27}" stroke="${t.lineStroke}" stroke-width="2"/>
      <line x1="0" y1="${h * 0.48}" x2="${w}" y2="${h * 0.48}" stroke="${t.lineStroke}" stroke-width="2"/>
      <rect x="${w * 0.06}" y="${h * 0.36}" width="${w * 0.88}" height="${h * 0.60}" rx="48" stroke="${t.lineStroke}" stroke-width="2"/>
    </svg>`;
  }
  if (slide.theme === 'partner') {
    return `<svg class="bg-geo" viewBox="0 0 ${w} ${h}" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="${w}" height="14" fill="#E8381C"/>
      <line x1="0" y1="${h * 0.34}" x2="${w}" y2="${h * 0.24}" stroke="rgba(232,56,28,0.22)" stroke-width="2"/>
      <line x1="0" y1="${h * 0.72}" x2="${w}" y2="${h * 0.62}" stroke="${t.lineStroke}" stroke-width="2"/>
      <circle cx="${w * 0.12}" cy="${h * 0.86}" r="${w * 0.34}" stroke="${t.lineStroke}" stroke-width="2"/>
    </svg>`;
  }
  return `<svg class="bg-geo" viewBox="0 0 ${w} ${h}" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="${w * 0.055}" y="${h * 0.32}" width="${w * 0.89}" height="${h * 0.62}" rx="48" stroke="${t.lineStroke}" stroke-width="2"/>
    <line x1="${w * 0.5}" y1="${h * 0.32}" x2="${w * 0.5}" y2="${h * 0.94}" stroke="${t.lineStroke}" stroke-width="2"/>
    <circle cx="${w * 0.5}" cy="${h * 0.63}" r="${w * 0.18}" stroke="${t.lineStroke}" stroke-width="2"/>
  </svg>`;
}

function buildPhoneSlideHtml(slide, { width = 1320, height = 2868 } = {}) {
  const t = getThemeTokens(slide.theme);
  const scale = width / 1320;
  const isPlay = height / width < 1.95; // 1080x1920 Google Play (1.778) vs 1320x2868 iOS (2.173)
  const isRtl = Boolean(slide.rtl);
  const statusInk = slide.screenMode === 'light' ? '#171614' : '#FAF8F4';
  const homeInk = slide.screenMode === 'light' ? 'rgba(23,22,20,0.28)' : 'rgba(250,248,244,0.34)';
  const fontFamily = isRtl
    ? "'Readex Pro', 'Plus Jakarta Sans', Tahoma, Arial, sans-serif"
    : "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

  const px = (n) => `${Math.round(n * scale * 10) / 10}px`;

  // Careful sizing so the entire 4-tab FloatingDock stays visible on both iOS (1320x2868) and Play (1080x1920)
  const phoneScreenW = isPlay
    ? slide.layout === 'phoneTop' ? 560 : 596
    : slide.layout === 'phoneTop' ? 892 : 956;
  const rawImgH = Math.round(phoneScreenW * (892 / 412));
  const statusH = isPlay ? 54 : 88;
  const homeH = isPlay ? 26 : 40;
  const bezelPad = isPlay ? 14 : 21;
  const outerR = isPlay ? 78 : 126;
  const innerR = outerR - bezelPad;
  const islandW = isPlay ? 138 : 232;
  const islandH = isPlay ? 34 : 58;

  const h1Size = isPlay
    ? isRtl ? 74 : 78
    : isRtl ? 98 : 108;
  const subSize = isPlay
    ? isRtl ? 28 : 28
    : isRtl ? 35 : 36;
  const padX = isPlay ? 64 : 84;
  const topPad = isPlay ? 52 : 84;

  const alignItems = slide.align === 'center'
    ? 'center'
    : isRtl ? 'flex-start' : 'flex-start'; // flex-start respects dir="rtl"!
  const textAlign = slide.align;

  const phoneMarkup = `
    <div class="phone-wrap" style="transform: translateY(${px(isPlay ? slide.offsetY * 0.45 : slide.offsetY)});">
      <div class="iphone-outer" style="width:${phoneScreenW + bezelPad * 2}px; padding:${bezelPad}px; border-radius:${outerR}px; background:${t.bezel}; box-shadow:${t.shadow}, 0 0 0 ${isPlay ? 2 : 3}px ${t.bezelRing}, inset 0 0 0 ${isPlay ? 1.5 : 2.5}px rgba(255,255,255,0.10);">
        <div class="iphone-screen" style="width:${phoneScreenW}px; border-radius:${innerR}px; background:${slide.topBarBg};">
          <div class="status-bar" style="height:${statusH}px; background:${slide.topBarBg}; padding:${isPlay ? '8px 34px 0' : '14px 58px 0'};" dir="ltr">
            <span class="sb-time" style="color:${statusInk}; font-size:${isPlay ? 18 : 28}px;">9:41</span>
            <div class="dynamic-island" style="width:${islandW}px; height:${islandH}px; top:${isPlay ? 12 : 18}px;"></div>
            <div class="sb-icons" style="color:${statusInk}; gap:${isPlay ? 7 : 12}px;">
              <svg width="${isPlay ? 20 : 32}" height="${isPlay ? 14 : 21}" viewBox="0 0 18 12" fill="currentColor">
                <rect x="0" y="8" width="3" height="4" rx="1"/>
                <rect x="4.5" y="5.5" width="3" height="6.5" rx="1"/>
                <rect x="9" y="3" width="3" height="9" rx="1"/>
                <rect x="13.5" y="0" width="3" height="12" rx="1"/>
              </svg>
              <svg width="${isPlay ? 18 : 28}" height="${isPlay ? 14 : 21}" viewBox="0 0 16 12" fill="none">
                <path d="M8 10.5a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Z" fill="currentColor"/>
                <path d="M4.8 7.6a4.5 4.5 0 0 1 6.4 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
                <path d="M2.2 5a8.2 8.2 0 0 1 11.6 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
              </svg>
              <svg width="${isPlay ? 28 : 44}" height="${isPlay ? 14 : 22}" viewBox="0 0 26 13" fill="none">
                <rect x="1" y="1" width="21" height="11" rx="3" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.5"/>
                <rect x="2.8" y="2.8" width="17.4" height="7.4" rx="1.6" fill="currentColor"/>
                <path d="M23.5 4.5v4a1.5 1.5 0 0 0 0-4Z" fill="currentColor" fill-opacity="0.5"/>
              </svg>
            </div>
          </div>
          <img class="app-shot" src="${rawUri(slide.raw)}" style="width:${phoneScreenW}px; height:${rawImgH}px;" />
          <div class="home-area" style="height:${homeH}px; background:${slide.botBarBg};">
            <div class="home-bar" style="width:${isPlay ? 190 : 316}px; height:${isPlay ? 6 : 10}px; background:${homeInk};"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  const headerMarkup = `
    <div class="copy-block" style="align-items:${alignItems}; text-align:${textAlign}; padding: 0 ${padX}px;">
      <div class="eyebrow-row" style="justify-content:${slide.align === 'center' ? 'center' : 'space-between'};">
        <span class="eyebrow" style="background:${t.pillBg}; color:${t.pillText}; border:1.5px solid ${t.pillBorder}; font-size:${isPlay ? 18 : 23}px; padding:${isPlay ? '9px 18px' : '12px 24px'}; letter-spacing:${isRtl ? '0px' : '1.8px'};">
          ${slide.eyebrow}
        </span>
        ${
          slide.align !== 'center' && slide.layout !== 'phoneTop'
            ? isRtl
              ? `<span class="wordmark wordmark-ar" style="color:${t.brandText}; font-size:${isPlay ? 26 : 36}px;">حجزي<span style="color:${t.brandDot};">.</span></span>`
              : `<span class="wordmark" style="color:${t.brandText}; font-size:${isPlay ? 26 : 34}px;" dir="ltr">Hagzy<span style="color:${t.brandDot};">.</span></span>`
            : ''
        }
      </div>
      <h1 style="color:${t.title}; font-size:${h1Size}px; line-height:${isRtl ? 1.24 : 1.02}; letter-spacing:${isRtl ? '-0.4px' : '-3.2px'}; margin-top:${isPlay ? 20 : 28}px;">
        ${slide.line1}<br/>${slide.line2}<span style="color:${t.accent};">${slide.accent}</span>
      </h1>
      <p class="sub" style="color:${t.sub}; font-size:${subSize}px; margin-top:${isPlay ? (isRtl ? 22 : 14) : (isRtl ? 38 : 22)}px;">
        ${slide.sub}
      </p>
      ${
        slide.pills
          ? `<div class="pills-row" style="margin-top:${isPlay ? 22 : 34}px;">
               ${slide.pills.map((p) => `<span class="rail-pill" style="background:${t.pillBg}; color:${t.pillText}; border:1.5px solid ${t.pillBorder}; font-size:${isPlay ? 19 : 25}px; padding:${isPlay ? '10px 18px' : '13px 26px'};">${p}</span>`).join('')}
             </div>`
          : ''
      }
    </div>
  `;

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
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: ${t.bg};
    font-family: ${fontFamily};
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }
  .canvas {
    position: relative;
    width: ${width}px;
    height: ${height}px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: ${slide.layout === 'phoneTop' ? 'space-between' : 'flex-start'};
    padding-top: ${slide.layout === 'phoneTop' ? (isPlay ? 34 : 62) : topPad}px;
    padding-bottom: ${slide.layout === 'phoneTop' ? (isPlay ? 54 : 84) : 0}px;
  }
  .bg-geo {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 0;
  }
  .copy-block {
    position: relative;
    z-index: 2;
    width: 100%;
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
  }
  .eyebrow-row {
    width: 100%;
    display: flex;
    align-items: center;
  }
  .eyebrow {
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    font-weight: 700;
  }
  .wordmark {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-weight: 800;
    letter-spacing: -1px;
  }
  .wordmark-ar {
    font-family: 'Readex Pro', Tahoma, sans-serif;
    font-weight: 700;
    letter-spacing: 0px;
  }
  h1 {
    font-weight: ${isRtl ? 700 : 800};
  }
  .sub {
    font-weight: 500;
    line-height: 1.3;
  }
  .pills-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 14px;
  }
  .rail-pill {
    border-radius: 999px;
    font-weight: 600;
  }
  .phone-wrap {
    position: relative;
    z-index: 2;
    margin-top: ${slide.layout === 'phoneTop' ? 0 : (isPlay ? (isRtl ? 26 : 36) : (isRtl ? 38 : 56))}px;
    flex-shrink: 0;
  }
  .iphone-outer {
    position: relative;
  }
  .iphone-screen {
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .status-bar {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-shrink: 0;
  }
  .sb-time {
    font-family: 'Plus Jakarta Sans', -apple-system, sans-serif;
    font-weight: 700;
    letter-spacing: -0.4px;
  }
  .dynamic-island {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    border-radius: 999px;
    background: #060606;
    box-shadow: inset 0 0 0 2px rgba(255,255,255,0.06);
  }
  .sb-icons {
    display: flex;
    align-items: center;
  }
  .app-shot {
    display: block;
    object-fit: cover;
    object-position: top center;
    flex-shrink: 0;
  }
  .home-area {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .home-bar {
    border-radius: 999px;
  }
  .float-badge {
    position: absolute;
    z-index: 5;
    display: inline-flex;
    align-items: center;
    gap: 14px;
    padding: 20px 30px;
    border-radius: 999px;
    font-size: 27px;
    font-weight: 700;
    box-shadow: 0 22px 48px rgba(0,0,0,0.28), 0 0 0 1.5px rgba(255,255,255,0.12);
    white-space: nowrap;
  }
  .badge-dot {
    width: 13px;
    height: 13px;
    border-radius: 999px;
    flex-shrink: 0;
  }
</style>
</head>
<body>
  <div class="canvas">
    ${courtLinesSvg(slide, t, width, height)}
    ${slide.layout === 'phoneTop' ? phoneMarkup + headerMarkup : headerMarkup + phoneMarkup}
  </div>
</body>
</html>`;
}

function buildIpadSlideHtml(slide) {
  const w = 2064;
  const h = 2752;
  const t = getThemeTokens(slide.theme);
  const statusInk = slide.screenMode === 'light' ? '#171614' : '#FAF8F4';
  const screenW = 1560;
  const screenH = Math.round(screenW * (1112 / 834)); // 2080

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
    width: ${w}px; height: ${h}px; overflow: hidden;
    background: ${t.bg};
    font-family: 'Plus Jakarta Sans', -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .canvas {
    position: relative; width: ${w}px; height: ${h}px;
    display: flex; flex-direction: column; align-items: center;
    padding: 96px 120px 0;
  }
  .bg-geo { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; }
  .copy {
    position: relative; z-index: 2; width: 100%; text-align: center;
    display: flex; flex-direction: column; align-items: center;
  }
  .eyebrow {
    background: ${t.pillBg}; color: ${t.pillText}; border: 1.5px solid ${t.pillBorder};
    padding: 13px 28px; border-radius: 999px; font-size: 25px; font-weight: 700; letter-spacing: 2px;
  }
  h1 {
    margin-top: 28px; color: ${t.title}; font-size: 112px; font-weight: 800;
    letter-spacing: -3.2px; line-height: 1.04;
  }
  .sub {
    margin-top: 20px; color: ${t.sub}; font-size: 38px; font-weight: 500;
    max-width: 1520px; line-height: 1.32;
  }
  .ipad-outer {
    position: relative; z-index: 2; margin-top: 66px;
    width: ${screenW + 64}px; padding: 32px; border-radius: 76px;
    background: ${t.bezel};
    box-shadow: ${t.shadow}, 0 0 0 3px ${t.bezelRing};
  }
  .ipad-screen {
    width: ${screenW}px; border-radius: 46px; overflow: hidden;
    background: ${slide.topBarBg}; display: flex; flex-direction: column;
  }
  .ipad-status {
    height: 48px; padding: 0 40px; background: ${slide.topBarBg}; color: ${statusInk};
    display: flex; align-items: center; justify-content: space-between;
    font-size: 22px; font-weight: 700;
  }
  .ipad-shot {
    width: ${screenW}px; height: ${screenH}px; display: block; object-fit: cover; object-position: top;
  }
</style>
</head>
<body>
  <div class="canvas">
    ${courtLinesSvg(slide, t, w, h)}
    <div class="copy">
      <span class="eyebrow">${slide.eyebrow}</span>
      <h1>${slide.line1}<span style="color:${t.accent};">${slide.accent}</span></h1>
      <p class="sub">${slide.sub}</p>
    </div>
    <div class="ipad-outer">
      <div class="ipad-screen">
        <div class="ipad-status">
          <span>9:41 &nbsp;&nbsp; Fri Dec 4</span>
          <span>100% ▮</span>
        </div>
        <img class="ipad-shot" src="${rawUri(slide.raw)}" />
      </div>
    </div>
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
  async renderHtmlToPng(html, tmpHtmlPath, tmpPngPath, width, height) {
    fs.writeFileSync(tmpHtmlPath, html, 'utf8');
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await this.send('Page.navigate', { url: pathToFileURL(tmpHtmlPath).href });
    await this.send('Runtime.evaluate', {
      expression: `new Promise(async (resolve) => {
        if (document.readyState !== 'complete') {
          await new Promise(r => window.addEventListener('load', r, { once: true }));
        }
        try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 3500))]); } catch {}
        const imgs = Array.from(document.images);
        await Promise.all(imgs.map(img => img.complete ? null : new Promise(r => { img.onload = r; img.onerror = r; })));
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      })`,
      awaitPromise: true,
    });
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(tmpPngPath, Buffer.from(data, 'base64'));
  }
  async close() {
    try { this.ws.close(); } catch {}
  }
}

function convertToOpaque24BitRgb(jobs) {
  const manifestPath = path.join(TMP_DIR, 'convert_manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(jobs), 'utf8');
  const ps = `
Add-Type -AssemblyName System.Drawing
$jobs = Get-Content -Raw -Path '${manifestPath.replace(/'/g, "''")}' | ConvertFrom-Json
foreach ($j in $jobs) {
  $src = [System.Drawing.Bitmap]::FromFile($j.src)
  $rgb = New-Object System.Drawing.Bitmap([int]$j.w, [int]$j.h, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($rgb)
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.DrawImage($src, 0, 0, [int]$j.w, [int]$j.h)
  $g.Dispose()
  $rgb.Save($j.dst, [System.Drawing.Imaging.ImageFormat]::Png)
  $rgb.Dispose()
  $src.Dispose()
}
Write-Output ("Converted " + $jobs.Count + " PNGs to 24-bit opaque RGB.")
`;
  execFileSync('powershell', ['-NoProfile', '-Command', ps], { stdio: 'inherit' });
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
    const timer = setTimeout(() => reject(new Error('Chrome DevTools timeout')), 15000);
    chrome.stderr.on('data', (chunk) => {
      const m = chunk.toString().match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        debugPort = Number(m[1]);
        clearTimeout(timer);
        resolve();
      }
    });
  });

  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  const cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  const convertJobs = [];

  try {
    console.log('\n[1/4] Rendering iPhone 6.9" English (1320x2868)...');
    for (const s of EN_SLIDES) {
      const htmlPath = path.join(TMP_DIR, `ios_en_${s.file}.html`);
      const pngPath = path.join(TMP_DIR, `ios_en_${s.file}`);
      await cdp.renderHtmlToPng(buildPhoneSlideHtml(s, { width: 1320, height: 2868 }), htmlPath, pngPath, 1320, 2868);
      convertJobs.push({ src: pngPath, dst: path.join(OUT_IOS_EN, s.file), w: 1320, h: 2868 });
      console.log(`  ✓ ${s.file}`);
    }

    console.log('\n[2/4] Rendering iPhone 6.9" Arabic RTL (1320x2868)...');
    for (const s of AR_SLIDES) {
      const htmlPath = path.join(TMP_DIR, `ios_ar_${s.file}.html`);
      const pngPath = path.join(TMP_DIR, `ios_ar_${s.file}`);
      await cdp.renderHtmlToPng(buildPhoneSlideHtml(s, { width: 1320, height: 2868 }), htmlPath, pngPath, 1320, 2868);
      convertJobs.push({ src: pngPath, dst: path.join(OUT_IOS_AR, s.file), w: 1320, h: 2868 });
      console.log(`  ✓ ${s.file}`);
    }

    console.log('\n[3/4] Rendering iPad 13" English (2064x2752)...');
    for (const s of IPAD_SLIDES) {
      const htmlPath = path.join(TMP_DIR, `ipad_${s.file}.html`);
      const pngPath = path.join(TMP_DIR, `ipad_${s.file}`);
      await cdp.renderHtmlToPng(buildIpadSlideHtml(s), htmlPath, pngPath, 2064, 2752);
      convertJobs.push({ src: pngPath, dst: path.join(OUT_IPAD, s.file), w: 2064, h: 2752 });
      console.log(`  ✓ ${s.file}`);
    }

    console.log('\n[4/5] Rendering Google Play Phone English (1080x1920)...');
    for (const s of EN_SLIDES) {
      const htmlPath = path.join(TMP_DIR, `play_${s.file}.html`);
      const pngPath = path.join(TMP_DIR, `play_${s.file}`);
      await cdp.renderHtmlToPng(buildPhoneSlideHtml(s, { width: 1080, height: 1920 }), htmlPath, pngPath, 1080, 1920);
      convertJobs.push({ src: pngPath, dst: path.join(OUT_PLAY_PHONE, s.file), w: 1080, h: 1920 });
      console.log(`  ✓ ${s.file}`);
    }

    console.log('\n[5/5] Rendering Google Play Phone Arabic RTL (1080x1920)...');
    for (const s of AR_SLIDES) {
      const htmlPath = path.join(TMP_DIR, `play_ar_${s.file}.html`);
      const pngPath = path.join(TMP_DIR, `play_ar_${s.file}`);
      await cdp.renderHtmlToPng(buildPhoneSlideHtml(s, { width: 1080, height: 1920 }), htmlPath, pngPath, 1080, 1920);
      convertJobs.push({ src: pngPath, dst: path.join(OUT_PLAY_PHONE_AR, s.file), w: 1080, h: 1920 });
      console.log(`  ✓ ${s.file}`);
    }
  } finally {
    await cdp.close();
    chrome.kill('SIGKILL');
    setTimeout(() => {
      try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
    }, 500);
  }

  console.log('\nStripping alpha channel (24-bit opaque RGB PNG)...');
  convertToOpaque24BitRgb(convertJobs);
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  console.log('Done! Generated 24 store screenshots across iPhone 6.9" (EN & AR), iPad 13", and Google Play Phone.');
}

main().catch((err) => {
  console.error(err);
  try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
  process.exit(1);
});
