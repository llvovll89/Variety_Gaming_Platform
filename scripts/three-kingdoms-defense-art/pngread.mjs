// PNG 읽기(외부 의존 없이). 사람이 그리거나 AI로 만든 기준 그림·프레임을 읽는 데 쓴다.
// 8비트 회색·RGB·팔레트·회색+알파·RGBA, 1·2·4비트 팔레트/회색, 16비트를 읽는다. 인터레이스(Adam7)는 읽지 않는다(다시 저장해 달라고 알린다).
import { inflateSync } from 'node:zlib';

const SIG = [137, 80, 78, 71, 13, 10, 26, 10];

/** PNG 버퍼 → { w, h, data: Uint8ClampedArray(RGBA) }. */
export function readPng(buf) {
  for (let i = 0; i < 8; i++) if (buf[i] !== SIG[i]) throw new Error('PNG 파일이 아니에요');
  let p = 8, w = 0, h = 0, depth = 0, type = 0, interlace = 0, plte = null, trns = null;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), kind = buf.toString('latin1', p + 4, p + 8), body = buf.subarray(p + 8, p + 8 + len);
    if (kind === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); depth = body[8]; type = body[9]; interlace = body[12]; }
    else if (kind === 'PLTE') plte = body;
    else if (kind === 'tRNS') trns = body;
    else if (kind === 'IDAT') idat.push(body);
    else if (kind === 'IEND') break;
    p += 12 + len;
  }
  if (interlace) throw new Error('인터레이스 PNG는 읽지 않아요. 그림 도구에서 인터레이스 없이 다시 저장해 주세요');
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!ch) throw new Error(`모르는 PNG 색 형식(${type})`);
  const bpp = Math.max(1, (ch * depth) / 8), stride = Math.ceil((w * ch * depth) / 8);
  const raw = inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(stride * h);
  // 줄마다 필터를 푼다.
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[dst + x - bpp] : 0, b = y ? px[dst - stride + x] : 0, c = x >= bpp && y ? px[dst - stride + x - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[dst + x] = v & 255;
    }
  }
  const sample = (y, i) => {
    // i번째 표본(채널 단위)을 0~255로.
    if (depth === 8) return px[y * stride + i];
    if (depth === 16) return px[y * stride + i * 2];
    const bit = i * depth, byte = px[y * stride + (bit >> 3)], shift = 8 - depth - (bit & 7);
    return (byte >> shift) & ((1 << depth) - 1);
  };
  // tRNS 값(16비트)을 표본과 같은 자리수로: 8비트 이하는 아래 바이트, 16비트는 위 바이트(sample이 위 바이트를 읽는다).
  const trnsKey = i => (depth === 16 ? trns[i * 2] : trns[i * 2 + 1]);
  const out = new Uint8ClampedArray(w * h * 4);
  const scale = depth < 8 ? 255 / ((1 << depth) - 1) : 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    if (type === 3) {
      const k = sample(y, x);
      out[o] = plte[k * 3]; out[o + 1] = plte[k * 3 + 1]; out[o + 2] = plte[k * 3 + 2];
      out[o + 3] = trns && k < trns.length ? trns[k] : 255;
    } else if (type === 0 || type === 4) {
      const g = sample(y, x * ch);
      out[o] = out[o + 1] = out[o + 2] = g * scale;
      // 회색 PNG의 tRNS = 투명으로 칠 회색 값 하나(16비트로 적혀 있다).
      out[o + 3] = type === 4 ? sample(y, x * ch + 1) : trns && trnsKey(0) === g ? 0 : 255;
    } else {
      out[o] = sample(y, x * ch); out[o + 1] = sample(y, x * ch + 1); out[o + 2] = sample(y, x * ch + 2);
      // RGB PNG의 tRNS = 투명으로 칠 색 하나.
      out[o + 3] = type === 6 ? sample(y, x * ch + 3) : trns && trnsKey(0) === out[o] && trnsKey(1) === out[o + 1] && trnsKey(2) === out[o + 2] ? 0 : 255;
    }
  }
  return { w, h, data: out };
}
