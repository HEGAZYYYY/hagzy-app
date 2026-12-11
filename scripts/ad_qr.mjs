/**
 * Pure-JS ISO/IEC 18004 QR Code Generator (Version 3-M, 29x29 modules, Byte mode).
 * Generates a real, scannable crisp SVG QR matrix for Hagzy Check-In Passes.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const msg = [...data, ...new Array(ecCount).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const coef = msg[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        msg[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return msg.slice(data.length);
}

// Version 3-M: 29x29, 44 data codewords, 26 EC codewords (1 block)
export function encodeQrV3M(text) {
  const bytes = Buffer.from(text, 'utf8');
  if (bytes.length > 42) {
    throw new Error(`QR V3-M max 42 bytes, got ${bytes.length}`);
  }
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = 44 * 8;
  const term = Math.min(4, maxBits - bits.length);
  pushBits(0, term);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }
  const pads = [0xec, 0x11];
  let pi = 0;
  while (data.length < 44) data.push(pads[pi++ % 2]);

  const ec = rsRemainder(data, 26);
  const allBytes = [...data, ...ec];
  const bitStream = [];
  for (const b of allBytes) {
    for (let i = 7; i >= 0; i--) bitStream.push((b >>> i) & 1);
  }
  while (bitStream.length < 567) bitStream.push(0);

  const N = 29;
  const grid = Array.from({ length: N }, () => new Int8Array(N).fill(-1));
  const isFunc = Array.from({ length: N }, () => new Uint8Array(N));

  const setFunc = (r, c, v) => {
    if (r >= 0 && r < N && c >= 0 && c < N) {
      grid[r][c] = v;
      isFunc[r][c] = 1;
    }
  };

  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= N || c < 0 || c >= N) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter && (onBorder || inCore) ? 1 : 0);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, N - 7);
  drawFinder(N - 7, 0);

  // Alignment pattern for V3 at (22, 22) -> center (22, 22)
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
      setFunc(22 + dr, 22 + dc, dark ? 1 : 0);
    }
  }

  // Timing patterns
  for (let i = 8; i < N - 8; i++) {
    const v = i % 2 === 0 ? 1 : 0;
    if (!isFunc[6][i]) setFunc(6, i, v);
    if (!isFunc[i][6]) setFunc(i, 6, v);
  }
  // Dark module
  setFunc(N - 8, 8, 1);

  // Reserve format info areas
  for (let i = 0; i < 9; i++) {
    if (!isFunc[8][i]) setFunc(8, i, 0);
    if (!isFunc[i][8]) setFunc(i, 8, 0);
  }
  for (let i = 0; i < 8; i++) {
    if (!isFunc[8][N - 1 - i]) setFunc(8, N - 1 - i, 0);
    if (!isFunc[N - 1 - i][8]) setFunc(N - 1 - i, 8, 0);
  }

  // Place data bits (zigzag)
  let bitIdx = 0;
  let upward = true;
  for (let col = N - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < N; step++) {
      const row = upward ? N - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!isFunc[row][c]) {
          grid[row][c] = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
        }
      }
    }
    upward = !upward;
  }

  // Use Mask 2: (col % 3) === 0
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (!isFunc[r][c] && c % 3 === 0) {
        grid[r][c] ^= 1;
      }
    }
  }

  // Format info: EC Level M (00) + Mask 2 (010) -> compute exact BCH(15,5) + mask 0x5412
  const fmtData = (0b00 << 3) | 0b010;
  let rem = fmtData << 10;
  const poly = 0x537;
  for (let b = 14; b >= 10; b--) {
    if ((rem >>> b) & 1) rem ^= poly << (b - 10);
  }
  const fmtVal = ((fmtData << 10) | rem) ^ 0x5412;
  const fmtBits = [];
  for (let b = 14; b >= 0; b--) fmtBits.push((fmtVal >>> b) & 1);
  const coordsA = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const coordsB = [
    [N - 1, 8], [N - 2, 8], [N - 3, 8], [N - 4, 8], [N - 5, 8], [N - 6, 8], [N - 7, 8],
    [8, N - 8], [8, N - 7], [8, N - 6], [8, N - 5], [8, N - 4], [8, N - 3], [8, N - 2], [8, N - 1],
  ];
  for (let i = 0; i < 15; i++) {
    grid[coordsA[i][0]][coordsA[i][1]] = fmtBits[i];
    grid[coordsB[i][0]][coordsB[i][1]] = fmtBits[i];
  }

  return grid;
}

export function buildQrSvg(text, { dark = '#171614', light = '#FFFFFF' } = {}) {
  const grid = encodeQrV3M(text);
  const N = grid.length;
  const pad = 2;
  const total = N + pad * 2;
  let rects = '';
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (grid[r][c] === 1) {
        rects += `<rect x="${c + pad}" y="${r + pad}" width="1.03" height="1.03" rx="0.18"/>`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="geometricPrecision"><rect width="${total}" height="${total}" fill="${light}"/> <g fill="${dark}">${rects}</g></svg>`;
}
