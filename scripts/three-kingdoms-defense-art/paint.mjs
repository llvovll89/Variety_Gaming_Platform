// 도트 바탕: 색 섞기, 화소 캔버스(색 문자열 → RGBA), PNG 인코더, 시트 묶기·검토용 미리보기.
import { deflateSync } from 'node:zlib';

export const INK = '#1b1214';

// ── 색 ──
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1, 7), 16), pb = parseInt(b.slice(1, 7), 16);
  const ch = s => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${[ch(16), ch(8), ch(0)].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

// ── 캔버스 ──
export class Canvas {
  constructor(w, h) { this.w = w; this.h = h; this.col = new Array(w * h).fill(null); }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) { return this.in(x, y) ? this.col[y * this.w + x] : null; }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (this.in(x, y)) this.col[y * this.w + x] = c; }
  rgba(alpha = 1) {
    const out = new Uint8Array(this.w * this.h * 4);
    this.col.forEach((c, i) => {
      if (!c) return;
      const n = parseInt(c.slice(1, 7), 16), a = c.length === 9 ? parseInt(c.slice(7), 16) / 255 : 1;
      out[i * 4] = n >> 16; out[i * 4 + 1] = (n >> 8) & 255; out[i * 4 + 2] = n & 255; out[i * 4 + 3] = Math.round(255 * alpha * a);
    });
    return out;
  }
}

// ── PNG ──
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
export function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
/** 팔레트 PNG(색 번호 한 바이트/화소). pal: [r, g, b, a][] (256색까지). RGBA PNG의 1/3~1/4 크기다. */
export function pngIndexed(w, h, index, pal) {
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w + 1)] = 0; Buffer.from(index.buffer, index.byteOffset + y * w, w).copy(raw, y * (w + 1) + 1); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 3; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const plte = Buffer.from(pal.flatMap(c => [c[0], c[1], c[2]])), trns = Buffer.from(pal.map(c => c[3]));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', plte), chunk('tRNS', trns), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
/** 여러 프레임(RGBA)을 한 장으로: rows[i][j]. */
export function sheet(rows, fw, fh) {
  const cols = Math.max(...rows.map(r => r.length));
  const W = cols * fw, H = rows.length * fh, out = new Uint8Array(W * H * 4);
  rows.forEach((row, ry) => row.forEach((f, cx) => {
    for (let y = 0; y < fh; y++) out.set(f.subarray(y * fw * 4, (y + 1) * fw * 4), ((ry * fh + y) * W + cx * fw) * 4);
  }));
  return { W, H, data: out };
}
/** 검토용: 배경을 깔고 n배로 키운다. */
export function preview(sh, n, bgA = [104, 132, 68], bgB = [118, 146, 80], cell = [96, 120]) {
  const W = sh.W * n, H = sh.H * n, out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.floor(x / n), sy = Math.floor(y / n), i = (sy * sh.W + sx) * 4, o = (y * W + x) * 4;
    const a = sh.data[i + 3] / 255;
    const bg = (Math.floor(sx / cell[0]) + Math.floor(sy / cell[1])) % 2 ? bgA : bgB;
    for (let k = 0; k < 3; k++) out[o + k] = Math.round(sh.data[i + k] * a + bg[k] * (1 - a));
    out[o + 3] = 255;
  }
  return png(W, H, out);
}
