// 기준 그림·프레임 정리: AI나 그림 도구로 만든 「도트처럼 보이는 큰 그림」을 진짜 도트(한 화소 = 그림 한 점)로 되돌린다.
// 1) 배경 지우기 2) 도트 격자(한 점이 몇 화소인지·어디서 시작하는지) 찾기 3) 격자 칸마다 한 색으로 줄이기
// 4) 칸에 맞게 정수 배로 더 줄이기 5) 색 수 제한(장수 한 명의 모든 프레임이 같은 팔레트) 6) 외톨이 점 지우기 7) 발 위치 찾기.
// 그림을 새로 그리거나 보태지 않는다. 있는 그림의 화소만 고른다.

/** 이미지: { w, h, data: Uint8ClampedArray(RGBA) } */
export const blank = (w, h) => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
const dist = (d, i, e, j) => Math.hypot(d[i] - e[j], d[i + 1] - e[j + 1], d[i + 2] - e[j + 2]);

/** 투명한 곳이 충분히 있으면(알파가 진짜다) 알파만 0/255로 가른다. 없으면 테두리에 닿은 바탕색(체크무늬 두 색까지)을 지운다. */
export function removeBackground(img, mode = 'auto') {
  const { w, h, data } = img, out = { w, h, data: new Uint8ClampedArray(data) };
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 128) clear++;
  if (mode === 'transparent' || (mode === 'auto' && clear > w * h * 0.05)) {
    for (let i = 3; i < out.data.length; i += 4) out.data[i] = out.data[i] < 128 ? 0 : 255;
    return { img: out, how: 'alpha' };
  }
  // 바탕색 후보: 테두리 화소에서 가장 흔한 두 색(체크무늬 대비). mode가 #rrggbb면 그 색.
  let keys;
  if (/^#[0-9a-f]{6}$/i.test(mode)) keys = [[parseInt(mode.slice(1, 3), 16), parseInt(mode.slice(3, 5), 16), parseInt(mode.slice(5, 7), 16)]];
  else {
    const count = new Map();
    const at = (x, y) => { const o = (y * w + x) * 4, k = ((data[o] >> 3) << 10) | ((data[o + 1] >> 3) << 5) | (data[o + 2] >> 3); count.set(k, (count.get(k) ?? 0) + 1); };
    for (let x = 0; x < w; x++) { at(x, 0); at(x, h - 1); }
    for (let y = 0; y < h; y++) { at(0, y); at(w - 1, y); }
    const top = [...count.entries()].sort((a, b) => b[1] - a[1]);
    const edge = 2 * (w + h);
    keys = top.filter(([, n], i) => i === 0 || n > edge * 0.2).slice(0, 2).map(([k]) => [((k >> 10) & 31) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4]);
  }
  // 허용 폭: 테두리 바탕 화소가 바탕색에서 흩어진 정도(잡음)에 맞춘다. 넓게 잡으면 은빛 갑옷이 회색 체크무늬와 함께 지워진다.
  const gap = o => Math.min(...keys.map(c => Math.hypot(data[o] - c[0], data[o + 1] - c[1], data[o + 2] - c[2])));
  const spread = [];
  for (let x = 0; x < w; x++) spread.push(gap(x * 4), gap(((h - 1) * w + x) * 4));
  for (let y = 0; y < h; y++) spread.push(gap(y * w * 4), gap((y * w + w - 1) * 4));
  spread.sort((a, b) => a - b);
  const tol = Math.max(10, Math.min(40, spread[Math.floor(spread.length * 0.9)] + 6));
  const near = o => gap(o) < tol;
  // 테두리에서 이어진 바탕만 지운다(인물 안의 같은 색은 남긴다).
  const seen = new Uint8Array(w * h), stack = [];
  const push = (x, y) => { const i = y * w + x; if (!seen[i] && near(i * 4)) { seen[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const i = stack.pop(), x = i % w, y = (i / w) | 0;
    if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1);
  }
  for (let i = 0; i < w * h; i++) out.data[i * 4 + 3] = seen[i] ? 0 : 255;
  return { img: out, how: `bg ${keys.map(c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')).join(',')}` };
}

/**
 * 도트 격자 찾기: 같은 색이 이어지는 길이(가로·세로)가 어떤 s의 배수에 가장 잘 맞는가. 그런 s 중 가장 큰 것.
 * 한 점 = 한 화소인 그림이면 s = 1. 위치(ox, oy)는 색이 바뀌는 자리가 가장 많이 모이는 곳.
 */
export function detectGrid(img, fixed = 0) {
  const { w, h, data } = img, runs = [];
  const scan = (n, m, idx) => {
    for (let a = 0; a < m; a++) {
      let start = 0;
      for (let b = 1; b <= n; b++) {
        const i = idx(a, b - 1) * 4, j = b < n ? idx(a, b) * 4 : -1;
        const cut = j < 0 || data[i + 3] !== data[j + 3] || (data[i + 3] && dist(data, idx(a, start) * 4, data, j) > 28);
        if (cut) { if (data[i + 3] && b - start >= 2) runs.push(b - start); start = b; }
      }
    }
  };
  scan(w, h, (y, x) => y * w + x);
  scan(h, w, (x, y) => y * w + x);
  if (!runs.length && !fixed) return { s: 1, ox: 0, oy: 0, fit: 1 };
  // 길이가 s의 배수에 맞는 run의 몫. 작은 s(2~4)는 딱 배수만(허용 폭을 두면 아무 길이나 3의 배수에 「맞는다」),
  // 큰 s는 번짐 몫으로 15%까지 봐준다. s보다 눈에 띄게 짧은 run은 그 격자가 아니라는 뜻이라 맞지 않는 것으로 센다.
  const score = s => runs.reduce((t, len) => {
    const r = Math.round(len / s), tol = s >= 5 ? Math.round(s * 0.15) : 0;
    return t + (len >= s * 0.85 && r >= 1 && Math.abs(len - r * s) <= tol ? len : 0);
  }, 0);
  const base = score(1) || 1;
  let s = 1, fit = 1;
  if (fixed) { s = fixed; fit = score(fixed) / base; }
  else for (let k = 2; k <= 64; k++) { const f = score(k) / base; if (f >= 0.75) { s = k; fit = f; } }
  // 위치: 색이 바뀌는 자리를 s로 나눈 나머지가 가장 많이 모이는 곳.
  const phase = (n, m, idx) => {
    const hist = new Array(s).fill(0);
    for (let a = 0; a < m; a++) for (let b = 1; b < n; b++) {
      const i = idx(a, b - 1) * 4, j = idx(a, b) * 4;
      if (data[i + 3] !== data[j + 3] || (data[i + 3] && dist(data, i, data, j) > 28)) hist[b % s]++;
    }
    return hist.indexOf(Math.max(...hist));
  };
  return { s, ox: s > 1 ? phase(w, h, (y, x) => y * w + x) : 0, oy: s > 1 ? phase(h, w, (x, y) => y * w + x) : 0, fit };
}

/**
 * 격자 칸마다 한 색으로 줄인다. 칸 가운데(inner 비율)만 보아 칸 가장자리의 번짐을 피한다.
 * 칸의 반 넘게 투명하면 투명, 아니면 가장 흔한 색(5비트로 묶어 세고 그 묶음의 평균).
 */
export function downsample(img, s, ox = 0, oy = 0, inner = 0.5) {
  if (s === 1) return img;
  const x0 = ox % s ? (ox % s) - s : 0, y0 = oy % s ? (oy % s) - s : 0;
  const nw = Math.ceil((img.w - x0) / s), nh = Math.ceil((img.h - y0) / s), out = blank(nw, nh);
  const pad = Math.floor((s * (1 - inner)) / 2);
  for (let cy = 0; cy < nh; cy++) for (let cx = 0; cx < nw; cx++) {
    const xa = Math.max(0, x0 + cx * s + pad), xb = Math.min(img.w, x0 + (cx + 1) * s - pad);
    const ya = Math.max(0, y0 + cy * s + pad), yb = Math.min(img.h, y0 + (cy + 1) * s - pad);
    let total = 0, opaque = 0;
    const bins = new Map();
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      const o = (y * img.w + x) * 4;
      total++;
      if (img.data[o + 3] < 128) continue;
      opaque++;
      const k = ((img.data[o] >> 3) << 10) | ((img.data[o + 1] >> 3) << 5) | (img.data[o + 2] >> 3);
      const b = bins.get(k) ?? [0, 0, 0, 0];
      b[0]++; b[1] += img.data[o]; b[2] += img.data[o + 1]; b[3] += img.data[o + 2];
      bins.set(k, b);
    }
    if (!total || opaque * 2 <= total) continue;
    let best = null;
    for (const b of bins.values()) if (!best || b[0] > best[0]) best = b;
    const o = (cy * nw + cx) * 4;
    out.data[o] = Math.round(best[1] / best[0]); out.data[o + 1] = Math.round(best[2] / best[0]); out.data[o + 2] = Math.round(best[3] / best[0]); out.data[o + 3] = 255;
  }
  return out;
}

/** 불투명한 곳을 감싸는 상자. 비었으면 null. */
export function bbox(img) {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.data[(y * img.w + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export function crop(img, b) {
  const out = blank(b.w, b.h);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const sx = b.x + x, sy = b.y + y;
    if (sx < 0 || sy < 0 || sx >= img.w || sy >= img.h) continue;
    out.data.set(img.data.subarray((sy * img.w + sx) * 4, (sy * img.w + sx) * 4 + 4), (y * b.w + x) * 4);
  }
  return out;
}

/** 이웃 여덟 칸이 모두 투명한 외톨이 점을 지운다(AI 그림의 번짐 찌꺼기). 눈동자 같은 한 점은 이웃이 있어 남는다. */
export function despeckle(img) {
  const out = { w: img.w, h: img.h, data: new Uint8ClampedArray(img.data) };
  let removed = 0;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (!img.data[(y * img.w + x) * 4 + 3]) continue;
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy;
      if ((dx || dy) && X >= 0 && Y >= 0 && X < img.w && Y < img.h && img.data[(Y * img.w + X) * 4 + 3]) n++;
    }
    if (!n) { out.data[(y * img.w + x) * 4 + 3] = 0; removed++; }
  }
  return { img: out, removed };
}

/** 여러 그림의 불투명한 색을 모아 max 색 이하 팔레트를 만든다(같은 장수의 모든 프레임이 같은 색을 쓰게). */
export function buildPalette(imgs, max) {
  const count = new Map();
  for (const img of imgs) for (let i = 0; i < img.data.length; i += 4) {
    if (!img.data[i + 3]) continue;
    const k = (img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2];
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  const cols = [...count.entries()].map(([k, n]) => ({ c: [(k >> 16) & 255, (k >> 8) & 255, k & 255], n })).sort((a, b) => b.n - a.n);
  if (cols.length <= max) return cols.map(e => e.c);
  // 가장 흔한 색부터, 이미 고른 색과 먼 색을 고른다(멀수록·흔할수록 먼저). 그다음 k-평균으로 다듬는다.
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const pal = [cols[0].c.slice()];
  const near = cols.map(e => d2(e.c, pal[0]));
  while (pal.length < max) {
    let bi = 0, bv = -1;
    for (let i = 0; i < cols.length; i++) { const v = near[i] * Math.sqrt(cols[i].n); if (v > bv) { bv = v; bi = i; } }
    pal.push(cols[bi].c.slice());
    for (let i = 0; i < cols.length; i++) near[i] = Math.min(near[i], d2(cols[i].c, pal[pal.length - 1]));
  }
  for (let it = 0; it < 8; it++) {
    const sum = pal.map(() => [0, 0, 0, 0]);
    for (const e of cols) {
      let bi = 0, bv = Infinity;
      for (let j = 0; j < pal.length; j++) { const v = d2(e.c, pal[j]); if (v < bv) { bv = v; bi = j; } }
      sum[bi][0] += e.c[0] * e.n; sum[bi][1] += e.c[1] * e.n; sum[bi][2] += e.c[2] * e.n; sum[bi][3] += e.n;
    }
    for (let j = 0; j < pal.length; j++) if (sum[j][3]) pal[j] = [0, 1, 2].map(c => Math.round(sum[j][c] / sum[j][3]));
  }
  return pal;
}

export function applyPalette(img, pal) {
  const out = { w: img.w, h: img.h, data: new Uint8ClampedArray(img.data) };
  for (let i = 0; i < out.data.length; i += 4) {
    if (!out.data[i + 3]) { out.data[i] = out.data[i + 1] = out.data[i + 2] = 0; continue; }
    let best = pal[0], bv = Infinity;
    for (const c of pal) { const v = (out.data[i] - c[0]) ** 2 + (out.data[i + 1] - c[1]) ** 2 + (out.data[i + 2] - c[2]) ** 2; if (v < bv) { bv = v; best = c; } }
    out.data[i] = best[0]; out.data[i + 1] = best[1]; out.data[i + 2] = best[2];
  }
  return out;
}

/** 쓰인 색 수(불투명한 것만). */
export function colorCount(img) {
  const set = new Set();
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3]) set.add((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]);
  return set.size;
}

/**
 * 발 위치: 아래에서부터 불투명한 점이 3개 이상인 첫 줄이 발바닥(창끝처럼 가는 것은 건너뛴다).
 * 가로는 그 줄과 위 두 줄에서 폭 4점 이상인 덩어리(발·신)들이 차지한 너비의 가운데. 땅에 닿은 창대처럼 가는 것은 세지 않는다
 * (가운데값을 쓰면 창대 쪽으로 끌려 인물이 옆으로 밀린다). 넓은 덩어리가 없으면 모든 점으로.
 */
export function footOf(img) {
  for (let y = img.h - 1; y >= 0; y--) {
    let n = 0;
    for (let x = 0; x < img.w; x++) if (img.data[(y * img.w + x) * 4 + 3]) n++;
    if (n < 3) continue;
    const runs = [];
    for (let yy = Math.max(0, y - 2); yy <= y; yy++) {
      let start = -1;
      for (let x = 0; x <= img.w; x++) {
        const on = x < img.w && img.data[(yy * img.w + x) * 4 + 3];
        if (on && start < 0) start = x;
        if (!on && start >= 0) { runs.push([start, x - 1]); start = -1; }
      }
    }
    const wide = runs.filter(([a, b]) => b - a + 1 >= 4), use = wide.length ? wide : runs;
    const lo = Math.min(...use.map(r => r[0])), hi = Math.max(...use.map(r => r[1]));
    return { x: Math.round((lo + hi) / 2), y };
  }
  return null;
}

/**
 * 한 장 정리: 배경 → 격자 → 줄이기 → 잘라내기. 칸(maxW×maxH)을 넘으면 정수 배로 더 묶는다.
 * pixel·merge를 주면(기준 그림에서 찾은 값) 그 크기를 그대로 쓴다: 같은 장수의 프레임이 모두 같은 도트 크기가 되게. 격자 위치는 장마다 찾는다.
 */
export function normalize(img, { background = 'auto', pixel = 'auto', merge = 0, maxW = Infinity, maxH = Infinity } = {}) {
  const bg = removeBackground(img, background);
  const grid = detectGrid(bg.img, pixel === 'auto' ? 0 : Number(pixel));
  let out = downsample(bg.img, grid.s, grid.ox, grid.oy);
  let b = bbox(out);
  if (!b) throw new Error('그림에서 인물을 찾지 못했어요(배경을 지우니 아무것도 남지 않음)');
  out = crop(out, b);
  // 잘라낸 그림의 왼쪽 위가 원본의 어디였나. 한 점 = 한 화소이고 묶지 않았을 때만 원본 좌표와 같다.
  const at = grid.s === 1 ? [b.x, b.y] : null;
  let merged = merge || 1;
  if (!merge && (out.w > maxW || out.h > maxH)) merged = Math.max(Math.ceil(out.w / maxW), Math.ceil(out.h / maxH));
  if (merged > 1) {
    out = downsample(out, merged, 0, out.h % merged, 1); // 칸을 발바닥 줄에 맞춰 묶는다(발이 반 칸으로 잘리지 않게)
    b = bbox(out);
    out = crop(out, b);
  }
  const sp = despeckle(out);
  return { img: sp.img, origin: merged === 1 ? at : null, notes: { background: bg.how, pixel: grid.s, phase: [grid.ox, grid.oy], fit: Math.round(grid.fit * 100) / 100, merged, removed: sp.removed } };
}
