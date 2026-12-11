import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Hagzy — 28.00s, 92 BPM Warm Cinematic Acoustic-Waveguide & Ambient Felt Pulse
 *
 * Calm, warm, modern brand-film soundtrack (Apple / Airbnb / Wise feel).
 * Uses Karplus-Strong physical plucked-string modeling, multi-voice warm detuned
 * analog pads, smooth sustained sub-warmth, and soft felt-mallet pulse.
 * Zero funk bass, zero TR-909 claps, zero darbuka, zero MIDI chimes, zero VO.
 */

export const DURATION_SEC = 28.0;
export const SAMPLE_RATE = 48000;
const NUM_SAMPLES = Math.round(DURATION_SEC * SAMPLE_RATE);

const BPM = 92;
const BEAT = 60 / BPM;     // 0.65217s
const EIGHTH = BEAT * 0.5; // 0.32609s
const BAR = BEAT * 4;      // 2.60870s

function createStereoBuffer(len = NUM_SAMPLES) {
  return {
    L: new Float64Array(len),
    R: new Float64Array(len),
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function makeRng(seed = 20261212) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

function addSample(buf, idx, l, r) {
  if (idx >= 0 && idx < buf.L.length) {
    buf.L[idx] += l;
    buf.R[idx] += r;
  }
}

function panGains(pan) {
  const theta = (clamp(pan, -1, 1) + 1) * 0.25 * Math.PI;
  return [Math.cos(theta), Math.sin(theta)];
}

function warmSat(x, drive = 1.18) {
  return Math.tanh(x * drive) / Math.tanh(drive);
}

// 1. Karplus-Strong Physical Plucked Acoustic String (velvet nylon/harp timbre)
function addKarplusString(dry, wet, startSec, durSec, midi, brightness = 0.42, vel = 0.24, pan = 0, rng) {
  const freq = midiToHz(midi);
  const exactDelay = SAMPLE_RATE / freq - 0.5;
  const N = Math.max(16, Math.floor(exactDelay));
  const frac = clamp(exactDelay - N, 0.0, 0.999);
  // First-order Thiran allpass tuning coeff for exact pitch accuracy
  const apC = (1 - frac) / (1 + frac);

  // Build warm velvet low-passed noise excitation (feels like thumb / soft felt pluck)
  const buf = new Float64Array(N);
  let lpInit = 0;
  const initAlpha = clamp(0.16 + brightness * 0.34, 0.12, 0.55);
  for (let i = 0; i < N; i++) {
    const u = i / N;
    const win = Math.sin(Math.PI * u);
    lpInit += initAlpha * (rng() - lpInit);
    // Gentle fundamental blend adds wooden acoustic guitar body warmth
    buf[i] = (lpInit * 0.82 + Math.sin(2 * Math.PI * u) * 0.18) * (0.45 + 0.55 * win);
  }
  // Second smoothing pass + DC removal
  let mean = 0;
  for (let pass = 0; pass < 2; pass++) {
    let prev = buf[N - 1];
    for (let i = 0; i < N; i++) {
      const v = 0.62 * buf[i] + 0.38 * prev;
      prev = buf[i];
      buf[i] = v;
    }
  }
  for (let i = 0; i < N; i++) mean += buf[i];
  mean /= N;
  let peak = 1e-6;
  for (let i = 0; i < N; i++) {
    buf[i] -= mean;
    const a = Math.abs(buf[i]);
    if (a > peak) peak = a;
  }
  for (let i = 0; i < N; i++) buf[i] /= peak;

  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const totalSec = durSec + 0.85;
  const len = Math.floor(totalSec * SAMPLE_RATE);
  const [gL, gR] = panGains(pan);

  // Bridge damping lowpass coefficient & natural harmonic sustain
  const damp = clamp(0.56 - brightness * 0.24, 0.26, 0.62);
  const cycles = Math.max(8, (durSec + 0.5) * freq);
  const rho = clamp(Math.pow(0.025, 1 / cycles), 0.986, 0.9978);

  let ptr = 0;
  let prevSample = 0;
  let apPrevIn = 0;
  let apPrevOut = 0;
  let bodyLp = 0;
  let dcX = 0;
  let dcY = 0;

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= NUM_SAMPLES) continue;
    const t = i / SAMPLE_RATE;

    const raw = buf[ptr];
    const lp = (1 - damp) * raw + damp * prevSample;
    prevSample = raw;
    const apOut = apC * (lp - apPrevOut) + apPrevIn;
    apPrevIn = lp;
    apPrevOut = apOut;
    buf[ptr] = apOut * rho;
    ptr = (ptr + 1) % N;

    // Gentle acoustic soundboard body resonance filter + DC blocker
    bodyLp += 0.28 * (raw - bodyLp);
    const sig = raw * 0.68 + bodyLp * 0.42;
    dcY = sig - dcX + 0.996 * dcY;
    dcX = sig;

    const atk = clamp(t / 0.008, 0, 1);
    const rel = t < durSec ? 1 : Math.exp(-(t - durSec) / 0.26);
    const out = dcY * atk * rel * vel;
    addSample(dry, idx, out * gL, out * gR);
    addSample(wet, idx, out * gL * 0.44, out * gR * 0.44);
  }
}

// 2. Warm Lush Multi-Voice Analog String / Felt Pad Swell (Apple/Airbnb brand film bed)
function addWarmPad(dry, wet, startSec, durSec, midiNotes, vel = 0.085, cutoffHz = 620) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const relSec = 1.25;
  const len = Math.floor((durSec + relSec) * SAMPLE_RATE);
  const dt = 1 / SAMPLE_RATE;
  const detuneCents = [-5.5, 0, 5.5];

  midiNotes.forEach((midi, ni) => {
    const baseHz = midiToHz(midi);
    const pan = (ni / Math.max(1, midiNotes.length - 1) - 0.5) * 0.68;
    const [gL, gR] = panGains(pan);
    const phases = [0, 0.31, 0.67];
    let lp1 = 0;
    let lp2 = 0;

    for (let i = 0; i < len; i++) {
      const idx = s0 + i;
      if (idx < 0 || idx >= NUM_SAMPLES) continue;
      const t = i * dt;

      let sum = 0;
      for (let d = 0; d < 3; d++) {
        const hz = baseHz * Math.pow(2, detuneCents[d] / 1200);
        phases[d] += hz * dt;
        if (phases[d] >= 1) phases[d] -= 1;
        const p = phases[d];
        // Soft hybrid triangle + warm fundamental (zero harsh buzz)
        const tri = 1 - 4 * Math.abs(p - 0.5);
        const softSaw = Math.sin(2 * Math.PI * p) + 0.24 * Math.sin(4 * Math.PI * p) + 0.09 * Math.sin(6 * Math.PI * p);
        sum += tri * 0.48 + softSaw * 0.52;
      }
      sum /= 3;

      // Gentle slow swell filter (non-resonant)
      const atkU = clamp(t / 0.68, 0, 1);
      const atk = 0.5 - 0.5 * Math.cos(Math.PI * atkU);
      const rel = t < durSec ? 1 : Math.pow(clamp(1 - (t - durSec) / relSec, 0, 1), 1.65);
      const fc = clamp(cutoffHz * (0.68 + 0.38 * atk), 180, 1400);
      const a = clamp((2 * Math.PI * fc * dt) / (1 + 2 * Math.PI * fc * dt), 0.005, 0.5);
      lp1 += a * (sum - lp1);
      lp2 += a * (lp1 - lp2);

      const out = lp2 * atk * rel * vel;
      addSample(dry, idx, out * gL * 0.58, out * gR * 0.58);
      addSample(wet, idx, out * gL * 0.58, out * gR * 0.58);
    }
  });
}

// 3. Smooth Sustained Deep Sub-Warmth (pure low-passed warmth, zero funk slap!)
function addDeepSubWarmth(dry, startSec, durSec, midi, vel = 0.28) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const relSec = 0.45;
  const len = Math.floor((durSec + relSec) * SAMPLE_RATE);
  const dt = 1 / SAMPLE_RATE;
  const hz = midiToHz(midi);
  let phase = 0;
  let lp = 0;
  const a = clamp((2 * Math.PI * 190 * dt) / (1 + 2 * Math.PI * 190 * dt), 0.005, 0.4);

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= NUM_SAMPLES) continue;
    const t = i * dt;
    phase += 2 * Math.PI * hz * dt;
    const raw = Math.sin(phase) * 0.86 + Math.sin(phase * 2) * 0.14;
    lp += a * (raw - lp);
    const atk = 0.5 - 0.5 * Math.cos(Math.PI * clamp(t / 0.14, 0, 1));
    const rel = t < durSec ? 1 : Math.exp(-(t - durSec) / 0.18);
    const out = warmSat(lp * atk * rel * vel, 1.15);
    addSample(dry, idx, out * 0.707, out * 0.707);
  }
}

// 4. Soft Cinematic Felt-Mallet Heartbeat / Concert Kick (warm & muffled, zero click)
function addFeltPulseKick(dry, wet, startSec, vel = 0.34) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(0.32 * SAMPLE_RATE);
  const dt = 1 / SAMPLE_RATE;
  let phase = 0;
  let lp = 0;
  const a = clamp((2 * Math.PI * 240 * dt) / (1 + 2 * Math.PI * 240 * dt), 0.005, 0.5);

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= NUM_SAMPLES) continue;
    const t = i * dt;
    const hz = 42 + 48 * Math.exp(-t / 0.032);
    phase += 2 * Math.PI * hz * dt;
    const atk = clamp(t / 0.010, 0, 1);
    const env = atk * Math.exp(-t / 0.115);
    lp += a * (Math.sin(phase) * env - lp);
    const out = lp * vel;
    addSample(dry, idx, out * 0.707, out * 0.707);
    addSample(wet, idx, out * 0.14, out * 0.14);
  }
}

// 5. Delicate Soft Brushed Shaker Whisper
function addSoftBrushWhisper(dry, wet, startSec, vel = 0.042, pan = 0, rng) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(0.11 * SAMPLE_RATE);
  const [gL, gR] = panGains(pan);
  const dt = 1 / SAMPLE_RATE;
  let lp = 0;
  let prev = 0;
  const a = clamp((2 * Math.PI * 3600 * dt) / (1 + 2 * Math.PI * 3600 * dt), 0.01, 0.6);

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= NUM_SAMPLES) continue;
    const t = i * dt;
    const n = rng();
    lp += a * (n - lp);
    const bp = lp - prev * 0.86;
    prev = lp;
    const env = Math.sin(Math.PI * clamp(t / 0.035, 0, 0.5)) * Math.exp(-t / 0.036);
    const out = bp * env * vel;
    addSample(dry, idx, out * gL, out * gR);
    addSample(wet, idx, out * gL * 0.25, out * gR * 0.25);
  }
}

// 6. Subtle Muffled Egyptian/European Telephone Ringback Pulse (425 Hz soft filtered)
function addSoftRingback(dry, wet, startSec, durSec = 0.52, vel = 0.048) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  const dt = 1 / SAMPLE_RATE;
  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= NUM_SAMPLES) continue;
    const t = i * dt;
    const fadeIn = clamp(t / 0.03, 0, 1);
    const fadeOut = clamp((durSec - t) / 0.05, 0, 1);
    const sig = Math.sin(2 * Math.PI * 425 * t) * 0.82 + Math.sin(2 * Math.PI * 448 * t) * 0.18;
    const out = sig * fadeIn * fadeOut * vel;
    addSample(dry, idx, out * 0.55, out * 0.55);
    addSample(wet, idx, out * 0.42, out * 0.42);
  }
}

// 7. Warm Low-Q Wooden Tactile UI Tap (for chat message pops & slot selection)
function addSoftWoodTap(dry, wet, startSec, freqHz = 360, vel = 0.14, pan = 0) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(0.065 * SAMPLE_RATE);
  const [gL, gR] = panGains(pan);
  const dt = 1 / SAMPLE_RATE;
  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= NUM_SAMPLES) continue;
    const t = i * dt;
    const f = freqHz * (1 + 0.18 * Math.exp(-t / 0.008));
    const sig = Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.015);
    const out = sig * clamp(t / 0.003, 0, 1) * vel;
    addSample(dry, idx, out * gL, out * gR);
    addSample(wet, idx, out * gL * 0.28, out * gR * 0.28);
  }
}

// 8. Soft Warm Air Swell Whoosh (for the Scene 1 -> Scene 2 paper curtain reveal)
function addAirSwell(dry, wet, centerSec, durSec = 0.72, vel = 0.085, rng) {
  const s0 = Math.floor((centerSec - durSec * 0.5) * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  const dt = 1 / SAMPLE_RATE;
  let lp1 = 0;
  let lp2 = 0;
  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= NUM_SAMPLES) continue;
    const u = i / len;
    const env = Math.sin(Math.PI * u);
    const fc = 180 + 780 * env;
    const a = clamp((2 * Math.PI * fc * dt) / (1 + 2 * Math.PI * fc * dt), 0.005, 0.4);
    lp1 += a * (rng() - lp1);
    lp2 += a * (lp1 - lp2);
    const out = lp2 * env * env * vel;
    addSample(dry, idx, out * 0.65, out * 0.65);
    addSample(wet, idx, out * 0.45, out * 0.45);
  }
}

// Lush warm studio plate/hall stereo reverb (6 damped prime delay lines)
function applyWarmStudioReverb(wetSend) {
  const out = createStereoBuffer();
  const tapsL = [1601, 2089, 2677, 3307, 4093, 4931];
  const tapsR = [1693, 2179, 2789, 3449, 4219, 5077];
  const gains = [0.22, 0.19, 0.16, 0.13, 0.10, 0.08];

  const bufsL = tapsL.map((n) => new Float64Array(n));
  const bufsR = tapsR.map((n) => new Float64Array(n));
  const pL = tapsL.map(() => 0);
  const pR = tapsR.map(() => 0);
  const lpL = tapsL.map(() => 0);
  const lpR = tapsR.map(() => 0);

  for (let i = 0; i < NUM_SAMPLES; i++) {
    const inL = wetSend.L[i];
    const inR = wetSend.R[i];
    let sL = 0;
    let sR = 0;
    for (let k = 0; k < 6; k++) {
      lpL[k] += 0.34 * (bufsL[k][pL[k]] - lpL[k]);
      lpR[k] += 0.34 * (bufsR[k][pR[k]] - lpR[k]);
      bufsL[k][pL[k]] = inL + lpR[k] * 0.60;
      bufsR[k][pR[k]] = inR + lpL[k] * 0.60;
      pL[k] = (pL[k] + 1) % tapsL[k];
      pR[k] = (pR[k] + 1) % tapsR[k];
      sL += lpL[k] * gains[k];
      sR += lpR[k] * gains[k];
    }
    out.L[i] = sL;
    out.R[i] = sR;
  }
  return out;
}

function writeWav24(filePath, L, R) {
  const channels = 2;
  const bytesPerSample = 3;
  const blockAlign = channels * bytesPerSample;
  const byteRate = SAMPLE_RATE * blockAlign;
  const dataSize = L.length * blockAlign;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(24, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < L.length; i++) {
    const sL = Math.round(clamp(L[i], -0.9999, 0.9999) * 8388607);
    const sR = Math.round(clamp(R[i], -0.9999, 0.9999) * 8388607);
    buf.writeIntLE(sL, offset, 3);
    buf.writeIntLE(sR, offset + 3, 3);
    offset += 6;
  }
  fs.writeFileSync(filePath, buf);
}

export function generateWarmCinematicScore(outMasterWavPath) {
  const rng = makeRng(20261212);
  const dry = createStereoBuffer();
  const wet = createStereoBuffer();

  // =========================================================================
  // SCENE 1 (0.00 - 6.20s): Quiet Relatable Tension (Calls & Waiting)
  // =========================================================================
  // Subtle warm low D2-A2 suspended ambient tension bed
  addWarmPad(dry, wet, 0.0, 5.85, [50, 57, 60], 0.055, 360);
  addDeepSubWarmth(dry, 0.0, 5.75, 38, 0.16);

  // Sparse muted felt clock pulse at 92 BPM
  for (let t = 0.0; t < 5.7; t += BEAT) {
    addFeltPulseKick(dry, wet, t, 0.14);
  }
  // Tasteful muffled telephone ringback pulses while handset rings (0.60s, 1.45s)
  addSoftRingback(dry, wet, 0.58, 0.48, 0.044);
  addSoftRingback(dry, wet, 1.40, 0.48, 0.042);
  // Subtle muted message pops matching WhatsApp thread
  addSoftWoodTap(dry, wet, 2.58, 420, 0.11, -0.18); // outgoing "فاضي الساعة ٨؟"
  addSoftWoodTap(dry, wet, 3.78, 290, 0.13, 0.18);  // incoming "للأسف لسه محجوزة"

  // Warm curtain swell transition into Scene 2 (Hagzy reveal at 6.20s)
  addAirSwell(dry, wet, 6.20, 0.85, 0.095, rng);

  // =========================================================================
  // SCENES 2 - 5 (6.20 - 28.00s): Uplifting, Warm Acoustic-Ambient Progression
  // Key of F Major (warm, hopeful, calm Apple/Airbnb brand film vibe):
  //   Bar 1: Fmaj7    (bass F1/F2=41, notes F3=53, A3=57, C4=60, E4=64, G4=67)
  //   Bar 2: Csus2/E  (bass E2=40,    notes E3=52, G3=55, C4=60, D4=62, G4=67)
  //   Bar 3: Dm9      (bass D2=38,    notes D3=50, F3=53, A3=57, C4=60, E4=64)
  //   Bar 4: Bbmaj7   (bass Bb1=34,   notes Bb2=46, F3=53, A3=57, C4=60, D4=62)
  // =========================================================================
  const progression = [
    // Scene 2 (6.20 - 11.42s): Warm open reveal
    { t: 6.20, dur: BAR, bass: 41, pad: [53, 57, 60, 64], arp: [53, 60, 64, 60, 57, 64, 67, 64], vel: 0.22, strum: true },
    { t: 6.20 + BAR, dur: BAR, bass: 40, pad: [52, 55, 60, 62], arp: [52, 60, 62, 60, 55, 62, 67, 62], vel: 0.21 },
    // Scene 3 (11.42 - 16.63s): Effortless live slots
    { t: 6.20 + BAR * 2, dur: BAR, bass: 38, pad: [50, 53, 57, 64], arp: [50, 57, 60, 57, 53, 60, 64, 60], vel: 0.23 },
    { t: 6.20 + BAR * 3, dur: BAR, bass: 34, pad: [46, 53, 57, 62], arp: [46, 53, 57, 60, 62, 60, 57, 53], vel: 0.23 },
    // Scene 4 (16.63 - 21.85s): Confirmed & peaceful
    { t: 6.20 + BAR * 4, dur: BAR, bass: 41, pad: [53, 57, 60, 64], arp: [53, 60, 64, 69, 67, 64, 60, 57], vel: 0.24, strum: true },
    { t: 6.20 + BAR * 5, dur: BAR, bass: 40, pad: [52, 55, 60, 64], arp: [52, 59, 60, 64, 67, 64, 60, 55], vel: 0.23 },
    // Scene 5 (21.85 - 28.00s): QR Download Finale — warm resolving bloom
    { t: 21.80, dur: BAR, bass: 38, pad: [50, 53, 57, 64], arp: [50, 57, 64, 60, 57, 62, 64, 60], vel: 0.22 },
    { t: 21.80 + BAR, dur: 3.45, bass: 41, pad: [53, 57, 60, 64, 69], arp: [53, 60, 64, 69], vel: 0.25, strum: true, finale: true },
  ];

  progression.forEach((ch, bi) => {
    addWarmPad(dry, wet, ch.t, ch.dur, ch.pad, ch.finale ? 0.11 : 0.088, ch.finale ? 740 : 600);
    addDeepSubWarmth(dry, ch.t, ch.dur * 0.96, ch.bass, ch.finale ? 0.30 : 0.27);

    // Gentle acoustic guitar/harp rolled chord strum on key scene arrivals
    if (ch.strum) {
      ch.pad.forEach((m, si) => {
        const pan = -0.36 + (si / Math.max(1, ch.pad.length - 1)) * 0.72;
        addKarplusString(dry, wet, ch.t + si * 0.048, ch.finale ? 2.6 : 1.7, m, 0.44, 0.20, pan, rng);
      });
    }

    // Smooth, unhurried 8th-note Karplus-Strong plucked acoustic motif
    const arpCount = ch.finale ? 4 : 8;
    for (let s = 0; s < arpCount; s++) {
      const noteTime = ch.t + s * EIGHTH;
      if (noteTime > 26.2) break;
      const midi = ch.arp[s % ch.arp.length];
      const pan = (s % 2 === 0 ? -0.26 : 0.26) * (0.7 + 0.3 * Math.sin(s));
      const dyn = s === 0 || s === 4 ? 1.0 : 0.74;
      addKarplusString(dry, wet, noteTime, ch.finale ? 2.2 : 1.35, midi, 0.38, ch.vel * dyn, pan, rng);
    }

    // Soft minimalist felt-mallet heartbeat pulse (beats 1 & 3) + gentle brush whisper (beats 2 & 4)
    if (!ch.finale) {
      for (let b = 0; b < 4; b++) {
        const bt = ch.t + b * BEAT;
        if (bt >= 24.4) break;
        if (b === 0 || b === 2) {
          addFeltPulseKick(dry, wet, bt, bi >= 2 ? 0.34 : 0.26);
        }
        if (b === 1 || b === 3) {
          addSoftBrushWhisper(dry, wet, bt, bi >= 2 ? 0.052 : 0.036, b === 1 ? -0.2 : 0.2, rng);
        }
        // Very subtle soft off-beat brush whisper during active booking scenes 3 & 4
        if (bi >= 2 && bi <= 5) {
          addSoftBrushWhisper(dry, wet, bt + EIGHTH, 0.022, b % 2 === 0 ? 0.25 : -0.25, rng);
        }
      }
    } else {
      // Single warm heartbeat settle on final Fmaj9 resolve
      addFeltPulseKick(dry, wet, ch.t, 0.28);
    }
  });

  // Subtle tactile editorial UI moments synced to visual interactions
  addSoftWoodTap(dry, wet, 14.10, 480, 0.14, 0.0); // Selecting 08:00 PM slot
  // Warm acoustic fifth confirm interval when Scene 4 checkmark draws (17.35s)
  addKarplusString(dry, wet, 17.35, 1.5, 69, 0.45, 0.19, -0.18, rng); // A4
  addKarplusString(dry, wet, 17.44, 1.8, 72, 0.46, 0.19, 0.18, rng);  // C5
  // Gentle high harmonic ring on QR download finale arrival (21.85s)
  addKarplusString(dry, wet, 21.85, 2.1, 76, 0.40, 0.14, 0.22, rng);  // E5
  addAirSwell(dry, wet, 21.80, 0.65, 0.06, rng);

  // Mix dry + lush warm stereo studio reverb + smooth edge fades
  const rev = applyWarmStudioReverb(wet);
  const rawL = new Float64Array(NUM_SAMPLES);
  const rawR = new Float64Array(NUM_SAMPLES);

  for (let i = 0; i < NUM_SAMPLES; i++) {
    const t = i / SAMPLE_RATE;
    const fadeIn = clamp(t / 0.12, 0, 1);
    const fadeOut = t > DURATION_SEC - 1.35 ? Math.pow(clamp((DURATION_SEC - t) / 1.35, 0, 1), 1.4) : 1;
    const env = fadeIn * fadeOut;
    rawL[i] = warmSat((dry.L[i] + rev.L[i]) * env * 0.92, 1.16);
    rawR[i] = warmSat((dry.R[i] + rev.R[i]) * env * 0.92, 1.16);
  }

  fs.mkdirSync(path.dirname(outMasterWavPath), { recursive: true });
  const rawPath = outMasterWavPath.replace(/\.wav$/i, '.raw.wav');
  writeWav24(rawPath, rawL, rawR);

  // Warm cinematic broadcast mastering chain (-15 LUFS, smooth headroom, zero harshness)
  execFileSync(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      '-i', rawPath,
      '-af', 'highpass=f=28,lowpass=f=15000,equalizer=f=240:t=q:w=1.0:g=1.2,acompressor=threshold=-16dB:ratio=2.2:attack=18:release=180:makeup=2dB,loudnorm=I=-15:TP=-1.2:LRA=7',
      '-t', String(DURATION_SEC),
      '-ar', String(SAMPLE_RATE),
      '-ac', '2',
      '-c:a', 'pcm_s24le',
      outMasterWavPath,
    ],
    { stdio: 'pipe' }
  );
  fs.rmSync(rawPath, { force: true });
  return outMasterWavPath;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const out = path.join(process.cwd(), 'build', 'social_ad_eg', 'master_mix.wav');
  console.log('Synthesizing 28.00s 92 BPM warm cinematic acoustic-ambient score...');
  generateWarmCinematicScore(out);
  console.log(`✓ Warm score mastered (-15 LUFS, 48kHz 24-bit stereo): ${out}`);
}
