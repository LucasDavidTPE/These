/**
 * QR codes for the printed reading sheets (a link back to the reference in the Carnet). Byte mode,
 * error correction L or M, versions 1 to 10 (up to 213 bytes at M): enough for a link. Written after
 * the ISO/IEC 18004 algorithm; checked module by module against another encoder (tests).
 */

export type Ecc = "L" | "M";

// Index 0 unused; versions 1..10.
const ECC_PER_BLOCK: Record<Ecc, number[]> = {
  L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
  M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
};
const BLOCKS: Record<Ecc, number[]> = {
  L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4],
  M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
};
const FORMAT_ECC: Record<Ecc, number> = { L: 1, M: 0 };
export const MAX_VERSION = 10;

function rawModules(ver: number): number {
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const n = Math.floor(ver / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (ver >= 7) r -= 36;
  }
  return r;
}

const dataCodewords = (ver: number, ecc: Ecc) => Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[ecc][ver]! * BLOCKS[ecc][ver]!;
const countBits = (ver: number) => (ver <= 9 ? 8 : 16);

/** Smallest version that holds `bytes` bytes, or null. */
export function versionFor(bytes: number, ecc: Ecc = "M"): number | null {
  for (let v = 1; v <= MAX_VERSION; v++) if (4 + countBits(v) + bytes * 8 <= dataCodewords(v, ecc) * 8) return v;
  return null;
}

// ---- Reed-Solomon over GF(256), polynomial 0x11D ------------------------------------------

function mul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function divisor(degree: number): number[] {
  const r = new Array<number>(degree).fill(0);
  r[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = mul(r[j]!, root);
      if (j + 1 < r.length) r[j] = r[j]! ^ r[j + 1]!;
    }
    root = mul(root, 0x02);
  }
  return r;
}

function remainder(data: readonly number[], div: readonly number[]): number[] {
  const r = new Array<number>(div.length).fill(0);
  for (const b of data) {
    const factor = b ^ r.shift()!;
    r.push(0);
    div.forEach((c, i) => (r[i] = r[i]! ^ mul(c, factor)));
  }
  return r;
}

function withEcc(data: number[], ver: number, ecc: Ecc): number[] {
  const nBlocks = BLOCKS[ecc][ver]!;
  const eccLen = ECC_PER_BLOCK[ecc][ver]!;
  const raw = Math.floor(rawModules(ver) / 8);
  const nShort = nBlocks - (raw % nBlocks);
  const shortLen = Math.floor(raw / nBlocks);
  const div = divisor(eccLen);
  const blocks: number[][] = [];
  for (let i = 0, k = 0; i < nBlocks; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1));
    k += dat.length;
    const e = remainder(dat, div);
    if (i < nShort) dat.push(0);
    blocks.push([...dat, ...e]);
  }
  const out: number[] = [];
  for (let i = 0; i < blocks[0]!.length; i++) {
    blocks.forEach((b, j) => {
      if (i !== shortLen - eccLen || j >= nShort) out.push(b[i]!);
    });
  }
  return out;
}

// ---- Matrix -------------------------------------------------------------------------------

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

class Matrix {
  readonly m: boolean[][];
  readonly fn: boolean[][];
  constructor(readonly size: number) {
    this.m = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    this.fn = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  }
  set(x: number, y: number, dark: boolean) {
    this.m[y]![x] = dark;
    this.fn[y]![x] = true;
  }
}

function alignmentPositions(ver: number, size: number): number[] {
  if (ver === 1) return [];
  const n = Math.floor(ver / 7) + 2;
  const step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
  const r = [6];
  for (let pos = size - 7; r.length < n; pos -= step) r.splice(1, 0, pos);
  return r;
}

function drawFormat(q: Matrix, ecc: Ecc, mask: number) {
  const data = (FORMAT_ECC[ecc] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  const bit = (i: number) => ((bits >>> i) & 1) !== 0;
  const s = q.size;
  for (let i = 0; i <= 5; i++) q.set(8, i, bit(i));
  q.set(8, 7, bit(6));
  q.set(8, 8, bit(7));
  q.set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) q.set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) q.set(s - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) q.set(8, s - 15 + i, bit(i));
  q.set(8, s - 8, true);
}

function drawFunctions(q: Matrix, ver: number, ecc: Ecc) {
  const s = q.size;
  for (let i = 0; i < s; i++) {
    q.set(6, i, i % 2 === 0);
    q.set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [s - 4, 3],
    [3, s - 4],
  ] as const) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < s && y >= 0 && y < s) q.set(x, y, d !== 2 && d !== 4);
      }
    }
  }
  const al = alignmentPositions(ver, s);
  const last = al.length - 1;
  al.forEach((ax, i) =>
    al.forEach((ay, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) q.set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );
  drawFormat(q, ecc, 0); // reserved; drawn for real once the mask is chosen
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const b = ((bits >>> i) & 1) !== 0;
      const a = s - 11 + (i % 3);
      const c = Math.floor(i / 3);
      q.set(a, c, b);
      q.set(c, a, b);
    }
  }
}

function drawCodewords(q: Matrix, data: readonly number[]) {
  const s = q.size;
  let i = 0;
  for (let right = s - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < s; v++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const up = ((right + 1) & 2) === 0;
        const y = up ? s - 1 - v : v;
        if (!q.fn[y]![x] && i < data.length * 8) {
          q.m[y]![x] = ((data[i >>> 3]! >>> (7 - (i & 7))) & 1) !== 0;
          i++;
        }
      }
    }
  }
}

function applyMask(q: Matrix, mask: number) {
  const f = MASKS[mask]!;
  for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (!q.fn[y]![x] && f(x, y)) q.m[y]![x] = !q.m[y]![x];
}

/** Penalty of ISO/IEC 18004 §7.8.3 (the lowest wins). */
export function penalty(m: readonly (readonly boolean[])[]): number {
  const s = m.length;
  let p = 0;
  const line = (get: (i: number) => boolean) => {
    let run = 1;
    for (let i = 1; i <= s; i++) {
      if (i < s && get(i) === get(i - 1)) run++;
      else {
        if (run >= 5) p += 3 + run - 5;
        run = 1;
      }
    }
    // 1:1:3:1:1 finder-like pattern with four light modules on one side.
    const pat = [true, false, true, true, true, false, true];
    for (let i = 0; i + 7 <= s; i++) {
      if (!pat.every((b, k) => get(i + k) === b)) continue;
      const lightBefore = i >= 4 && [1, 2, 3, 4].every((k) => !get(i - k));
      const lightAfter = i + 11 <= s && [7, 8, 9, 10].every((k) => !get(i + k));
      if (lightBefore || lightAfter) p += 40;
    }
  };
  for (let y = 0; y < s; y++) line((i) => m[y]![i]!);
  for (let x = 0; x < s; x++) line((i) => m[i]![x]!);
  let dark = 0;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      if (m[y]![x]) dark++;
      if (x + 1 < s && y + 1 < s) {
        const c = m[y]![x];
        if (m[y]![x + 1] === c && m[y + 1]![x] === c && m[y + 1]![x + 1] === c) p += 3;
      }
    }
  }
  const total = s * s;
  p += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
  return p;
}

export interface QrOptions {
  ecc?: Ecc;
  /** Forced mask 0–7 (tests); by default the one with the lowest penalty. */
  mask?: number;
  /** Forced version (at least the smallest that fits). */
  version?: number;
}

/** The QR code of a text (UTF-8, byte mode): rows of modules, true = dark. */
export function qrMatrix(text: string, o: QrOptions = {}): boolean[][] {
  const ecc = o.ecc ?? "M";
  const bytes = [...new TextEncoder().encode(text)];
  const min = versionFor(bytes.length, ecc);
  if (min === null) throw new Error("Texte trop long pour un code QR.");
  const ver = Math.max(min, o.version ?? 0);
  const cap = dataCodewords(ver, ecc) * 8;
  const bits: number[] = [];
  const put = (v: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1);
  };
  put(4, 4);
  put(bytes.length, countBits(ver));
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

  const size = ver * 4 + 17;
  const base = new Matrix(size);
  drawFunctions(base, ver, ecc);
  drawCodewords(base, withEcc(data, ver, ecc));
  const tryMask = (mask: number) => {
    const q = new Matrix(size);
    for (let y = 0; y < size; y++) {
      q.m[y] = [...base.m[y]!];
      q.fn[y] = [...base.fn[y]!];
    }
    applyMask(q, mask);
    drawFormat(q, ecc, mask);
    return q.m;
  };
  if (o.mask !== undefined) return tryMask(o.mask);
  let best: boolean[][] | null = null;
  let bestScore = Infinity;
  for (let k = 0; k < 8; k++) {
    const m = tryMask(k);
    const sc = penalty(m);
    if (sc < bestScore) {
      best = m;
      bestScore = sc;
    }
  }
  return best!;
}

/** Dark modules as one SVG path (one unit per module), shifted by the quiet zone; horizontal runs merged. */
export function qrPath(m: readonly (readonly boolean[])[], quiet = 4): string {
  let d = "";
  m.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let w = 1;
      while (row[x + w]) w++;
      d += `M${x + quiet} ${y + quiet}h${w}v1h-${w}z`;
      x += w - 1;
    }
  });
  return d;
}

/** The QR code as a standalone SVG (dark modules as one path, quiet zone of 4 modules). */
export function qrSvg(text: string, o: QrOptions & { size?: number } = {}): string {
  const m = qrMatrix(text, o);
  const n = m.length + 8;
  const d = qrPath(m);
  const px = o.size ?? n * 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
