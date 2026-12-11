import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/**
 * Hagzy Motion Ad — Original 120 BPM Studio Score & Frame-Locked Foley Synthesizer
 * Outputs a 28.00s 48kHz 24-bit stereo WAV + loudness-mastered WAV via FFmpeg.
 */

export const DURATION_SEC = 28.0;
export const SAMPLE_RATE = 48000;
const NUM_SAMPLES = Math.round(DURATION_SEC * SAMPLE_RATE);

function createStereoBuffer() {
  return {
    L: new Float64Array(NUM_SAMPLES),
    R: new Float64Array(NUM_SAMPLES),
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Deterministic PRNG for clean, repeatable noise/shakers/reverb
function makeRng(seed = 20261205) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

function addSample(buf, idx, l, r) {
  if (idx >= 0 && idx < NUM_SAMPLES) {
    buf.L[idx] += l;
    buf.R[idx] += r;
  }
}

function panGains(pan) {
  // pan in [-1, 1], constant-power law
  const theta = ((clamp(pan, -1, 1) + 1) * 0.25) * Math.PI;
  return [Math.cos(theta), Math.sin(theta)];
}

// Soft analog saturation
function softSat(x, drive = 1.2) {
  const v = x * drive;
  return Math.tanh(v) / Math.tanh(drive);
}

// Warm Rhodes / Wurli electric piano note with bell tine + filtered harmonics
function addRhodesNote(dry, wetSend, startSec, durSec, midi, vel = 0.25, pan = 0) {
  const freq = midiToHz(midi);
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor((durSec + 0.65) * SAMPLE_RATE);
  const [gL, gR] = panGains(pan);

  let lp = 0;
  let phase1 = 0;
  let phase2 = 0;
  let phase3 = 0;
  let tinePhase = 0;
  const dt = 1 / SAMPLE_RATE;

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i * dt;

    // Attack + sustain/release envelope
    const atk = clamp(t / 0.012, 0, 1);
    let env;
    if (t < durSec) {
      env = atk * Math.exp(-t * 1.15);
    } else {
      const relT = t - durSec;
      env = atk * Math.exp(-durSec * 1.15) * Math.exp(-relT * 6.5);
    }

    // Subtle chorus pitch drift for stereo warmth
    const vib = 1 + 0.0012 * Math.sin(2 * Math.PI * 3.8 * t);
    phase1 += 2 * Math.PI * freq * vib * dt;
    phase2 += 2 * Math.PI * freq * 2 * vib * dt;
    phase3 += 2 * Math.PI * freq * 3 * vib * dt;
    tinePhase += 2 * Math.PI * freq * 7.0 * dt;

    const tineEnv = Math.exp(-t * 28.0);
    const body =
      Math.sin(phase1) * 0.78 +
      Math.sin(phase2) * 0.19 * Math.exp(-t * 2.2) +
      Math.sin(phase3) * 0.06 * Math.exp(-t * 4.5) +
      Math.sin(tinePhase) * 0.09 * tineEnv;

    // Warm 1-pole lowpass (opens slightly on attack)
    const fc = 950 + 1800 * Math.exp(-t * 6.0);
    const alpha = clamp((2 * Math.PI * fc * dt) / (1 + 2 * Math.PI * fc * dt), 0.01, 0.99);
    lp += alpha * (body - lp);

    const out = lp * env * vel;
    addSample(dry, idx, out * gL, out * gR);
    addSample(wetSend, idx, out * gL * 0.36, out * gR * 0.36);
  }
}

// Warm analog sub bass
function addSubBass(dry, startSec, durSec, midi, vel = 0.38, prevMidi = null) {
  const targetHz = midiToHz(midi);
  const startHz = prevMidi != null ? midiToHz(prevMidi) : targetHz;
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor((durSec + 0.14) * SAMPLE_RATE);
  let phase = 0;
  const dt = 1 / SAMPLE_RATE;

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i * dt;

    const glide = Math.exp(-t * 26.0);
    const hz = targetHz + (startHz - targetHz) * glide;
    phase += 2 * Math.PI * hz * dt;

    const atk = clamp(t / 0.016, 0, 1);
    const rel = t < durSec ? 1 : Math.exp(-(t - durSec) * 18.0);
    const dec = 0.65 + 0.35 * Math.exp(-t * 2.4);
    const sig = Math.sin(phase) + 0.16 * Math.sin(2 * phase) + 0.04 * Math.sin(3 * phase);
    const out = softSat(sig * 0.85, 1.35) * atk * rel * dec * vel;
    addSample(dry, idx, out * 0.707, out * 0.707);
  }
}

// Plucked Kalimba / Marimba tech motif with ping-pong delay
function addKalimbaPluck(dry, wetSend, startSec, midi, vel = 0.19, pan = 0.15) {
  const freq = midiToHz(midi);
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const dur = 0.55;
  const len = Math.floor(dur * SAMPLE_RATE);
  const [gL, gR] = panGains(pan);
  const [d1L, d1R] = panGains(-pan * 0.85);
  const [d2L, d2R] = panGains(pan * 0.65);

  const delay1 = Math.floor(0.375 * SAMPLE_RATE); // dotted 8th
  const delay2 = Math.floor(0.75 * SAMPLE_RATE);

  let phase = 0;
  const dt = 1 / SAMPLE_RATE;
  let lp = 0;

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i * dt;
    const pitchEnv = 1 + 0.016 * Math.exp(-t * 140);
    phase += 2 * Math.PI * freq * pitchEnv * dt;

    const env = clamp(t / 0.003, 0, 1) * Math.exp(-t * 9.5);
    const raw =
      Math.sin(phase) * 0.82 +
      Math.sin(phase * 2) * 0.22 * Math.exp(-t * 24) +
      Math.sin(phase * 4) * 0.08 * Math.exp(-t * 55);

    const alpha = 0.22;
    lp += alpha * (raw - lp);
    const out = lp * env * vel;

    addSample(dry, idx, out * gL, out * gR);
    addSample(wetSend, idx, out * gL * 0.30, out * gR * 0.30);
    // Stereo dotted-8th ping-pong echoes
    addSample(dry, idx + delay1, out * 0.30 * d1L, out * 0.30 * d1R);
    addSample(wetSend, idx + delay1, out * 0.14 * d1L, out * 0.14 * d1R);
    addSample(dry, idx + delay2, out * 0.13 * d2L, out * 0.13 * d2R);
  }
}

// Soft tight modern kick drum
function addKick(dry, startSec, vel = 0.52) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(0.28 * SAMPLE_RATE);
  let phase = 0;
  const dt = 1 / SAMPLE_RATE;

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i * dt;
    const freq = 46 + 108 * Math.exp(-t * 42);
    phase += 2 * Math.PI * freq * dt;
    const click = Math.sin(2 * Math.PI * 1900 * t) * Math.exp(-t * 280) * 0.16;
    const body = Math.sin(phase) * Math.exp(-t * 13.5);
    const out = softSat((body + click) * clamp(t / 0.002, 0, 1), 1.3) * vel;
    addSample(dry, idx, out * 0.707, out * 0.707);
  }
}

// Crisp minimal rimshot / organic snap
function addRimSnap(dry, wetSend, startSec, vel = 0.24, rng) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(0.11 * SAMPLE_RATE);
  const dt = 1 / SAMPLE_RATE;
  let lp = 0;

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i * dt;
    const tone =
      Math.sin(2 * Math.PI * 840 * t) * Math.exp(-t * 62) * 0.65 +
      Math.sin(2 * Math.PI * 1820 * t) * Math.exp(-t * 95) * 0.45;
    const n = rng() * Math.exp(-t * 140) * 0.45;
    lp += 0.35 * (n - lp);
    const out = (tone + lp) * vel;
    addSample(dry, idx, out * 0.68, out * 0.73);
    addSample(wetSend, idx, out * 0.28, out * 0.32);
  }
}

// High-passed silky 16th-note shaker / closed hat
function addShaker(dry, startSec, vel = 0.07, open = false, pan = -0.18, rng) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const dur = open ? 0.16 : 0.055;
  const len = Math.floor(dur * SAMPLE_RATE);
  const [gL, gR] = panGains(pan);
  const dt = 1 / SAMPLE_RATE;
  let prev = 0;
  let hp = 0;

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i * dt;
    const white = rng();
    // 1-pole highpass around 6.5 kHz
    hp = 0.58 * (hp + white - prev);
    prev = white;
    const env = clamp(t / 0.003, 0, 1) * Math.exp(-t * (open ? 24 : 78));
    const out = hp * env * vel;
    addSample(dry, idx, out * gL, out * gR);
  }
}

// --- FOLEY SOUND EFFECTS (Synced to exact animation keyframes) ---

// Soft silk transition whoosh
function addWhoosh(dry, wetSend, centerSec, durSec = 0.36, pan = 0, gain = 0.14, rng) {
  const half = durSec * 0.5;
  const s0 = Math.floor((centerSec - half) * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  const [gL, gR] = panGains(pan);
  const dt = 1 / SAMPLE_RATE;
  let lp1 = 0;
  let lp2 = 0;
  let prev = 0;

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= NUM_SAMPLES) continue;
    const u = i / len; // 0..1
    const env = Math.sin(Math.PI * u);
    const envCurve = env * env;
    const fc = 240 + 1350 * Math.sin(Math.PI * u);
    const a = clamp((2 * Math.PI * fc * dt) / (1 + 2 * Math.PI * fc * dt), 0.01, 0.85);
    const n = rng();
    // gentle pink-ish double lowpass + mild highpass
    lp1 += a * (n - lp1);
    lp2 += a * (lp1 - lp2);
    const hp = lp2 - prev * 0.72;
    prev = lp2;
    const out = hp * envCurve * gain;
    addSample(dry, idx, out * gL, out * gR);
    addSample(wetSend, idx, out * gL * 0.35, out * gR * 0.35);
  }
}

// Crisp Apple-style tactile UI click (woody-glass micro-pop)
function addUiTap(dry, wetSend, startSec, gain = 0.22, pitchMul = 1.0, pan = 0) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(0.032 * SAMPLE_RATE);
  const [gL, gR] = panGains(pan);
  const dt = 1 / SAMPLE_RATE;

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i * dt;
    const sig =
      Math.sin(2 * Math.PI * 980 * pitchMul * t) * Math.exp(-t * 210) * 0.70 +
      Math.sin(2 * Math.PI * 2250 * pitchMul * t) * Math.exp(-t * 320) * 0.35;
    const out = sig * clamp(t / 0.0008, 0, 1) * gain;
    addSample(dry, idx, out * gL, out * gR);
    addSample(wetSend, idx, out * gL * 0.16, out * gR * 0.16);
  }
}

// Minimalist alert tick for Act I hook messages
function addHookPop(dry, wetSend, startSec, freqHz, gain = 0.16, pan = 0) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(0.075 * SAMPLE_RATE);
  const [gL, gR] = panGains(pan);
  const dt = 1 / SAMPLE_RATE;

  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= NUM_SAMPLES) break;
    const t = i * dt;
    const f = freqHz * (1 + 0.12 * Math.exp(-t * 95));
    const sig = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 58);
    const out = sig * clamp(t / 0.002, 0, 1) * gain;
    addSample(dry, idx, out * gL, out * gR);
    addSample(wetSend, idx, out * gL * 0.35, out * gR * 0.35);
  }
}

// Harmonic bell chime (for Chrono-Sun lock, InstaPay verified, QR checked-in, Brand mnemonic)
function addBellChime(dry, wetSend, startSec, midiNotes, stepSec = 0.055, gain = 0.15) {
  midiNotes.forEach((midi, idxNote) => {
    const s0 = Math.floor((startSec + idxNote * stepSec) * SAMPLE_RATE);
    const len = Math.floor(1.4 * SAMPLE_RATE);
    const freq = midiToHz(midi);
    const pan = (idxNote - (midiNotes.length - 1) / 2) * 0.24;
    const [gL, gR] = panGains(pan);
    const dt = 1 / SAMPLE_RATE;
    for (let i = 0; i < len; i++) {
      const idx = s0 + i;
      if (idx >= NUM_SAMPLES) break;
      const t = i * dt;
      const env = clamp(t / 0.005, 0, 1) * Math.exp(-t * 3.8);
      const sig =
        Math.sin(2 * Math.PI * freq * t) * 0.80 +
        Math.sin(2 * Math.PI * freq * 2.0 * t) * 0.22 * Math.exp(-t * 8.0);
      const out = sig * env * gain;
      addSample(dry, idx, out * gL, out * gR);
      addSample(wetSend, idx, out * gL * 0.55, out * gR * 0.55);
    }
  });
}

// Clean laser scan shimmer sweep
function addScanSweep(dry, wetSend, startSec, durSec = 0.95, gain = 0.08) {
  const s0 = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  const dt = 1 / SAMPLE_RATE;
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = s0 + i;
    if (idx >= NUM_SAMPLES) break;
    const u = i / len;
    const hz = 520 + 680 * Math.sin(Math.PI * u);
    phase += 2 * Math.PI * hz * dt;
    const env = Math.sin(Math.PI * u);
    const out = Math.sin(phase) * env * env * gain;
    addSample(dry, idx, out * 0.707, out * 0.707);
    addSample(wetSend, idx, out * 0.4, out * 0.4);
  }
}

// Smooth stereo algorithmic reverb (6 prime delay lines with damping)
function applyStereoReverb(wetSend) {
  const out = createStereoBuffer();
  const tapsL = [1481, 1873, 2293, 2819, 3499, 4211];
  const tapsR = [1559, 1949, 2383, 2909, 3581, 4339];
  const gains = [0.22, 0.19, 0.16, 0.13, 0.10, 0.08];

  const bufsL = tapsL.map((n) => new Float64Array(n));
  const bufsR = tapsR.map((n) => new Float64Array(n));
  const posL = tapsL.map(() => 0);
  const posR = tapsR.map(() => 0);
  const lpL = tapsL.map(() => 0);
  const lpR = tapsR.map(() => 0);

  for (let i = 0; i < NUM_SAMPLES; i++) {
    const inL = wetSend.L[i];
    const inR = wetSend.R[i];
    let sumL = 0;
    let sumR = 0;

    for (let k = 0; k < tapsL.length; k++) {
      const pL = posL[k];
      const pR = posR[k];
      const dL = bufsL[k][pL];
      const dR = bufsR[k][pR];

      // Lowpass damping inside feedback loop for warm studio tail
      lpL[k] += 0.42 * (dL - lpL[k]);
      lpR[k] += 0.42 * (dR - lpR[k]);

      // Cross-feedback stereo diffusion
      bufsL[k][pL] = inL + lpR[k] * 0.56;
      bufsR[k][pR] = inR + lpL[k] * 0.56;

      posL[k] = (pL + 1) % tapsL[k];
      posR[k] = (pR + 1) % tapsR[k];

      sumL += lpL[k] * gains[k];
      sumR += lpR[k] * gains[k];
    }
    out.L[i] = sumL;
    out.R[i] = sumR;
  }
  return out;
}

function writeWav24(filePath, L, R) {
  const channels = 2;
  const bytesPerSample = 3;
  const blockAlign = channels * bytesPerSample;
  const byteRate = SAMPLE_RATE * blockAlign;
  const dataSize = NUM_SAMPLES * blockAlign;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(24, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < NUM_SAMPLES; i++) {
    const sL = Math.round(clamp(L[i], -0.9999, 0.9999) * 8388607);
    const sR = Math.round(clamp(R[i], -0.9999, 0.9999) * 8388607);
    buf.writeIntLE(sL, offset, 3);
    buf.writeIntLE(sR, offset + 3, 3);
    offset += 6;
  }
  fs.writeFileSync(filePath, buf);
}

export function generateAdAudio(outWavPath) {
  const rng = makeRng(20261205);
  const dry = createStereoBuffer();
  const wetSend = createStereoBuffer();

  const beat = 0.5; // 120 BPM
  const bar = 2.0;

  // =========================================================================
  // 1. HARMONIC PROGRESSION (Warm Neo-Soul / Editorial Tech Rhodes Chords)
  // =========================================================================
  // Fmaj9 = [53, 60, 64, 67, 69] | G6 = [55, 62, 64, 67, 71]
  // Em9   = [52, 59, 62, 66, 67] | Am11 = [57, 64, 67, 71, 72]
  // D9    = [50, 57, 60, 64, 66]
  const chords = [
    // Act I drop at 2.00s
    { t: 2.0, dur: 1.9, bass: 41, notes: [53, 60, 64, 67, 69], vel: 0.21 }, // Fmaj9
    // Act II: Product Reveal (4.00 - 9.00)
    { t: 4.0, dur: 1.9, bass: 43, notes: [55, 62, 64, 67, 71], vel: 0.19 }, // G6
    { t: 6.0, dur: 1.9, bass: 40, notes: [52, 59, 62, 66, 67], vel: 0.19 }, // Em9
    { t: 8.0, dur: 0.95, bass: 45, notes: [57, 64, 67, 71, 72], vel: 0.18 }, // Am11
    // Act III: Dark Mode Live Slots (9.00 - 14.50)
    { t: 9.0, dur: 1.9, bass: 45, notes: [57, 64, 67, 71, 72], vel: 0.18 }, // Am11
    { t: 11.0, dur: 1.9, bass: 38, notes: [50, 57, 60, 64, 66], vel: 0.18 }, // D9
    { t: 13.0, dur: 1.4, bass: 43, notes: [55, 62, 64, 67, 71], vel: 0.18 }, // G6
    // Act IV: Payments, Success & QR Scan (14.50 - 21.00)
    { t: 14.5, dur: 1.4, bass: 41, notes: [53, 60, 64, 67, 69], vel: 0.20 }, // Fmaj9
    { t: 16.0, dur: 1.9, bass: 43, notes: [55, 62, 64, 67, 71], vel: 0.22 }, // G6 (Success Bloom)
    { t: 18.0, dur: 1.9, bass: 40, notes: [52, 59, 62, 66, 67], vel: 0.20 }, // Em9
    { t: 20.0, dur: 0.95, bass: 45, notes: [57, 64, 67, 71, 72], vel: 0.21 }, // Am11
    // Act V: Bilingual & Finale (21.00 - 28.00)
    { t: 21.0, dur: 1.4, bass: 43, notes: [55, 62, 64, 67, 71], vel: 0.20 }, // G6
    { t: 22.5, dur: 1.4, bass: 40, notes: [52, 59, 62, 66, 67], vel: 0.20 }, // Em9
    { t: 24.0, dur: 3.4, bass: 41, notes: [53, 60, 64, 67, 69], vel: 0.23 }, // Final Fmaj9 resolve
  ];

  let prevBass = null;
  for (const c of chords) {
    addSubBass(dry, c.t, Math.min(c.dur, 1.45), c.bass, 0.36, prevBass);
    if (c.dur > 1.7 && c.t < 23.0) {
      // Rhythmic syncopated bass octave bounce
      addSubBass(dry, c.t + 1.25, 0.35, c.bass + 12, 0.22, c.bass);
    }
    prevBass = c.bass;

    c.notes.forEach((n, idx) => {
      const pan = -0.32 + (idx / (c.notes.length - 1)) * 0.64;
      // Subtle finger roll on key strike (10ms stagger)
      addRhodesNote(dry, wetSend, c.t + idx * 0.011, c.dur, n, c.vel, pan);
    });
  }

  // =========================================================================
  // 2. HOOK INTRO (0.00 - 1.95s): Minimalist Tension Pulse
  // =========================================================================
  for (let i = 0; i < 7; i++) {
    const t = i * 0.25;
    addShaker(dry, t, i % 2 === 0 ? 0.055 : 0.03, false, (i % 2 === 0 ? -0.2 : 0.2), rng);
  }
  addHookPop(dry, wetSend, 0.14, 660, 0.13, -0.25); // "Calling..."
  addHookPop(dry, wetSend, 0.64, 740, 0.13, 0.25);  // "8 PM free?"
  addHookPop(dry, wetSend, 1.14, 490, 0.15, 0.0);   // "Booked."
  addWhoosh(dry, wetSend, 1.72, 0.42, 0, 0.12, rng);

  // =========================================================================
  // 3. GROOVE PERCUSSION (2.00 - 24.00s)
  // =========================================================================
  for (let b = 4; b < 48; b++) {
    const t = b * beat;
    const inBar = b % 4;
    // Drop beat slightly during 14.50-15.80 payment tension & bring back huge at 16.00
    const isTension = t >= 14.5 && t < 15.95;

    if (!isTension) {
      if (inBar === 0 || inBar === 2) {
        addKick(dry, t, 0.46);
      }
      if (inBar === 2) {
        // subtle ghost kick before bar turnaround
        if ((b % 8) === 6) addKick(dry, t + 0.375, 0.26);
      }
      if (inBar === 1 || inBar === 3) {
        addRimSnap(dry, wetSend, t, 0.21, rng);
      }
    }

    // Swung 16th shaker pocket
    const subVel = isTension ? 0.045 : 0.075;
    addShaker(dry, t + 0.00, subVel * 1.0, false, -0.22, rng);
    addShaker(dry, t + 0.13, subVel * 0.42, false, 0.18, rng);
    addShaker(dry, t + 0.25, subVel * 0.78, inBar === 3 && !isTension, -0.15, rng);
    addShaker(dry, t + 0.38, subVel * 0.46, false, 0.22, rng);
  }
  // Final impact kick on 24.00s
  addKick(dry, 24.0, 0.44);

  // =========================================================================
  // 4. KALIMBA / MARIMBA MELODIC MOTIFS (Editorial Tech Signature)
  // =========================================================================
  const motifBars = [
    { start: 4.0, notes: [72, 76, 79, 81, 79, 76] },   // C5 E5 G5 A5 G5 E5
    { start: 6.0, notes: [71, 74, 79, 83, 79, 74] },   // B4 D5 G5 B5 G5 D5
    { start: 10.0, notes: [72, 74, 76, 79, 76] },      // C5 D5 E5 G5 E5
    { start: 16.5, notes: [72, 76, 79, 84, 83, 79] },  // Uplift
    { start: 21.0, notes: [74, 79, 83, 86, 83, 79] },
  ];
  const stepOffsets = [0.0, 0.25, 0.5, 0.875, 1.25, 1.625];
  for (const m of motifBars) {
    m.notes.forEach((midi, idx) => {
      const t = m.start + stepOffsets[idx];
      if (t < 23.6) {
        addKalimbaPluck(dry, wetSend, t, midi, 0.15, idx % 2 === 0 ? 0.22 : -0.22);
      }
    });
  }

  // =========================================================================
  // 5. EXACT SCENE-LOCKED FOLEY & CHIMES
  // =========================================================================
  // 2.00s: Chrono-Sun impact & logo lock
  addBellChime(dry, wetSend, 2.0, [72, 79, 84], 0.04, 0.12);
  // 4.00s: Morph into Home Launchpad phone
  addWhoosh(dry, wetSend, 4.0, 0.38, 0, 0.12, rng);
  // 5.80s: Tap "Sports" card inside phone
  addUiTap(dry, wetSend, 5.80, 0.24, 1.05, 0);
  // 7.20s - 7.50s: Map pins dropping across Egypt
  addUiTap(dry, wetSend, 7.20, 0.15, 1.25, -0.25);
  addUiTap(dry, wetSend, 7.36, 0.15, 1.38, 0.15);
  addUiTap(dry, wetSend, 7.52, 0.16, 1.50, -0.1);
  // 8.35s: Tap Smash Padel Club card
  addUiTap(dry, wetSend, 8.35, 0.24, 0.96, 0);
  // 9.00s: Rotate into Dark Mode Live Slots
  addWhoosh(dry, wetSend, 9.0, 0.36, 0.15, 0.12, rng);
  // 10.10s: Select Court 1
  addUiTap(dry, wetSend, 10.10, 0.22, 1.08, 0);
  // 11.25s: Select 90 min duration
  addUiTap(dry, wetSend, 11.25, 0.22, 1.15, 0);
  // 12.40s: Lock 20:00 Evening Slot + Hold Locked ping
  addUiTap(dry, wetSend, 12.40, 0.25, 1.22, 0);
  addHookPop(dry, wetSend, 12.58, 880, 0.11, 0.15);
  // 14.10s: Tap Confirm & Pay Deposit CTA
  addUiTap(dry, wetSend, 14.10, 0.26, 0.94, 0);
  // 14.50s: Transition to Unified Payment (InstaPay)
  addWhoosh(dry, wetSend, 14.5, 0.34, -0.15, 0.11, rng);
  // 16.00s: HagzySuccessSeal InstaPay Verified Chime!
  addBellChime(dry, wetSend, 16.00, [72, 76, 79, 83, 86], 0.048, 0.16);
  // 17.50s: QR Pass lifts in 3D
  addWhoosh(dry, wetSend, 17.5, 0.36, 0, 0.12, rng);
  // 18.60s - 19.70s: Partner Portal laser scanner sweep
  addScanSweep(dry, wetSend, 18.65, 1.10, 0.075);
  // 20.00s: Arrival Checked In ✓ confirmation chime!
  addBellChime(dry, wetSend, 20.00, [76, 81, 88], 0.055, 0.16);
  // 21.00s: Bilingual EN -> AR flip
  addWhoosh(dry, wetSend, 21.0, 0.36, 0.15, 0.12, rng);
  // 24.00s: Finale transition + Hagzy 3-note sonic mnemonic (C5 -> G5 -> F5)
  addWhoosh(dry, wetSend, 24.0, 0.42, 0, 0.12, rng);
  addBellChime(dry, wetSend, 25.00, [72, 79, 77], 0.19, 0.15);

  // =========================================================================
  // 6. MIX DRY + STEREO REVERB + SOFT MASTER LIMIT + FADE OUT
  // =========================================================================
  const wet = applyStereoReverb(wetSend);
  const rawL = new Float64Array(NUM_SAMPLES);
  const rawR = new Float64Array(NUM_SAMPLES);

  for (let i = 0; i < NUM_SAMPLES; i++) {
    const t = i / SAMPLE_RATE;
    // Gentle 20ms fade-in and clean 1.1s end fade-out
    const fadeIn = clamp(t / 0.02, 0, 1);
    const fadeOut = t > DURATION_SEC - 1.1 ? clamp((DURATION_SEC - t) / 1.1, 0, 1) : 1;
    const env = fadeIn * fadeOut;

    const mixL = (dry.L[i] + wet.L[i]) * env;
    const mixR = (dry.R[i] + wet.R[i]) * env;
    rawL[i] = softSat(mixL, 1.15) * 0.92;
    rawR[i] = softSat(mixR, 1.15) * 0.92;
  }

  const rawPath = outWavPath.replace(/\.wav$/i, '.raw.wav');
  writeWav24(rawPath, rawL, rawR);

  // Studio mastering chain in FFmpeg: highpass 28Hz -> warm glue compressor -> -14 LUFS loudnorm
  execFileSync('ffmpeg', [
    '-y', '-i', rawPath,
    '-af', 'highpass=f=28,acompressor=threshold=-16dB:ratio=2.5:attack=12:release=140:makeup=2dB,loudnorm=I=-14:TP=-1.5:LRA=7',
    '-ar', String(SAMPLE_RATE), '-ac', '2', '-c:a', 'pcm_s24le',
    outWavPath,
  ], { stdio: 'pipe' });
  fs.rmSync(rawPath, { force: true });
  return outWavPath;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const outDir = path.join(process.cwd(), 'build', 'ad_assets');
  fs.mkdirSync(outDir, { recursive: true });
  const out = path.join(outDir, 'hagzy_ad_audio.wav');
  generateAdAudio(out);
  console.log('Generated mastered audio:', out);
}
