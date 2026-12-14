/**
 * 전장 배경 그림(2026-12-10 아트 디렉션: 반사실적 역사 전략 게임 결). 그림 파일 없이 코드로 그린다.
 * 규칙: 둥근 덩어리 금지(잎은 작은 붓자국의 불규칙한 모임, 가지 구조가 보인다), 재질마다 결(판축 성벽의 다짐층·나뭇결·기왓골),
 *       채도는 낮게(깊은 녹색·흙색·석회색·바랜 목재), 빛은 왼쪽 위 한 방향, 모든 개체가 난수로 달라진다(복제 없음).
 * 단위: 한 칸 = C(84). 부르는 쪽이 캔버스 배율을 맞춘다. 화소를 직접 계산하는 재질은 임시 캔버스에 만든 뒤 그려 넣는다.
 * 규칙·길·격자 위치는 render.ts가 넘긴 값을 그대로 쓴다(게임 로직과 무관한 그림일 뿐이다).
 *
 * 좌표는 진지 칸 (0,0)의 왼쪽 위가 원점이고, 그림은 자리만으로 정해진다(2026-12-14): 지형 잡음은 좌표로, 풀·나무는 칸마다 따로 낸 난수로 그린다.
 * 그래서 세계의 어느 네모(MapRect)를 따로 그려도 이웃한 네모와 이음매 없이 맞는다. 화면 크기가 바뀌어도(메뉴 → 전장) 이미 그린 곳은 그대로 두고
 * 모자란 가장자리만 더 그린다(render.ts). 그리기는 오래 걸려(한 화면에 1.5초쯤) 워커(mapWorker.ts)에서 돌리고, 화면이 멈추지 않게 잘게 끊을 수 있도록 제너레이터로 짰다.
 * 문서(document)가 없는 워커에서도 돌아야 하므로 임시 캔버스는 scratch로만 만든다.
 */
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Rng = () => number;
interface Pt { x: number; y: number }
export const MAP_CELL = 84;
const C = MAP_CELL;
/** 전장의 자리(모두 진지 칸 (0,0) 기준 칸). 화면 크기와 무관하게 늘 같다. */
export interface MapGeo {
  /** 진지 크기(칸). */ gcols: number; grows: number;
  /** 적이 들어오는 줄의 가운데와 성문 높이. */ entryY: number; doorY: number;
  /** 성 상자. */ castle: { left: number; right: number; top: number; bottom: number };
  /** 길 위 방향 표시(자리와 방향). */ arrows: { x: number; y: number; dx: number; dy: number }[];
}
/** 그릴 네모(진지 칸 (0,0) 기준 정수 칸, x1·y1은 포함하지 않는다). */
export interface MapRect { x0: number; y0: number; x1: number; y1: number }
function rng(seed: number): Rng { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** 칸 (tx, ty)의 난수 씨앗. 칸마다 따로 내야 어느 네모를 그리든 그 칸의 풀·나무가 같다. */
const tileSeed = (tx: number, ty: number, salt: number) => (Math.imul(tx, 73856093) ^ Math.imul(ty, 19349663) ^ Math.imul(salt, 83492791) ^ 20261210) >>> 0;
// 아래 자리 값은 MapGeo에서만 나온다(그리는 네모와 무관). 한 판에서 늘 같아 여러 네모를 번갈아 그려도 섞이지 않는다.
let G = { x: 0, y: 0, c: C, cols: 0, rows: 0, w: 0, h: 0 };
let RING = { x0: 0, y0: 0, x1: 0, y1: 0, w: 70 };
let ENTRY_Y = 0, DOOR_Y = 0;
let CASTLE = { x0: 0, y0: 0, x1: 0, y1: 0 };
type Scratch = HTMLCanvasElement | OffscreenCanvas;
/** 임시 캔버스. 워커에는 document가 없어 OffscreenCanvas로 만든다. */
const scratch = (w: number, h: number): Scratch => {
  const cw = Math.max(1, Math.ceil(w)), ch = Math.max(1, Math.ceil(h));
  if (typeof document === 'undefined') return new OffscreenCanvas(cw, ch);
  const c = document.createElement('canvas'); c.width = cw; c.height = ch; return c;
};
const ctxOf = (c: Scratch) => (c as HTMLCanvasElement).getContext('2d') as Ctx;

// ── 잡음 ──
const hash = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function vnoise(x: number, y: number) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x: number, y: number, o: number) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); n += a; x = x * 2.03 + 17.3; y = y * 2.03 + 9.1; a *= 0.5; } return s / n; }
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** 길: 진지를 감는 고리와, 오른쪽 황건 진영으로 끝없이 뻗는 들어오는 길(right까지 긋는다). */
function roadPath(right: number) {
  const p = new Path2D();
  p.roundRect(RING.x0, RING.y0, RING.x1 - RING.x0, RING.y1 - RING.y0, 34);
  p.moveTo(RING.x1, ENTRY_Y); p.lineTo(Math.max(RING.x1, right), ENTRY_Y);
  return p;
}
/** 네모(화소). */
interface Box { x0: number; y0: number; x1: number; y1: number }
/**
 * 지형: 풀밭(짙은 풀·마른 풀·맨흙이 섞임)과 흙길을 화소마다 계산한다. 길 가장자리는 잡음으로 흐트러뜨린다.
 * 부드러운 재질이라 절반 해상도로 계산해 늘리고(지도를 짓는 시간을 줄인다), 풀잎·자갈은 제 해상도로 덧그린다.
 * b만 그린다(잘라 내기는 부르는 쪽). 화소 값은 좌표로만 정해지고 풀잎은 칸마다 따로 낸 난수로 그려, 이웃한 네모와 그대로 이어진다.
 */
function* terrain(ctx: Ctx, b: Box): Generator<boolean> {
  // 길 마스크는 한 칸 넉넉히(이웃 칸에서 넘어오는 풀잎도 길 위인지 본다), 화소 계산은 늘릴 때 가장자리가 번지지 않을 만큼만 넉넉히.
  const M = C, E = 8, mx0 = b.x0 - M, my0 = b.y0 - M;
  const mw = (b.x1 - b.x0 + M * 2) / 2, mh = (b.y1 - b.y0 + M * 2) / 2;
  const m = scratch(mw, mh), mc = ctxOf(m);
  mc.scale(0.5, 0.5); mc.translate(-mx0, -my0); mc.filter = 'blur(7px)'; mc.strokeStyle = '#fff'; mc.lineJoin = 'round'; mc.lineCap = 'round'; mc.lineWidth = RING.w; mc.stroke(roadPath(b.x1 + M + 80));
  const mask = mc.getImageData(0, 0, mw, mh).data;
  /** 길인 정도(0~1). 마스크 안쪽 좌표만 묻는다. */
  const road = (x: number, y: number) => mask[(((y - my0) >> 1) * mw + ((x - mx0) >> 1)) * 4 + 3] / 255;
  const hw = (b.x1 - b.x0 + E * 2) / 2, hh = (b.y1 - b.y0 + E * 2) / 2, tx0 = b.x0 - E, ty0 = b.y0 - E;
  const tcv = scratch(hw, hh), tc = ctxOf(tcv), img = tc.createImageData(hw, hh), d = img.data;
  for (let py = 0; py < hh; py++) {
    for (let px = 0; px < hw; px++) {
      const i = (py * hw + px) * 4, x = tx0 + px * 2, y = ty0 + py * 2;
      const big = fbm(x / 240, y / 240, 4), mid = fbm(x / 46 + 40, y / 46, 3), fine = hash(x, y), bare = fbm(x / 130 + 90, y / 130 + 30, 3);
      // 풀: 짙은 숲빛 ↔ 풀빛 ↔ 마른 풀빛.
      const g1 = sstep(0.3, 0.6, big), g2 = sstep(0.6, 0.85, big);
      let R = mix(mix(44, 78, g1), 108, g2), Gc = mix(mix(62, 96, g1), 106, g2), B = mix(mix(36, 50, g1), 58, g2);
      const bt = sstep(0.58, 0.7, bare + (mid - 0.5) * 0.3) * 0.8;
      R = mix(R, 112, bt); Gc = mix(Gc, 96, bt); B = mix(B, 66, bt);
      // 길: 번진 마스크에 잡음을 더해 경계를 불규칙하게.
      const a = road(x, y);
      if (a > 0.02) {
        const e = a + (fbm(x / 20, y / 20, 3) - 0.5) * 0.6, t = sstep(0.4, 0.6, e);
        if (t > 0) {
          const dn = fbm(x / 70 + 7, y / 70 + 3, 3), rut = fbm(x / 9, y / 90 + 5, 2);
          const worn = sstep(0.75, 1, a), damp = (1 - sstep(0.6, 0.95, e)) * 26, rr = (rut - 0.5) * 14;
          R = mix(R, mix(128, 158, dn) + worn * 10 - damp + rr, t); Gc = mix(Gc, mix(108, 136, dn) + worn * 9 - damp + rr, t); B = mix(B, mix(76, 98, dn) + worn * 6 - damp * 0.8 + rr, t);
        }
      }
      const k = 0.84 + mid * 0.32, gr = (fine - 0.5) * 16;
      d[i] = R * k + gr; d[i + 1] = Gc * k + gr; d[i + 2] = B * k + gr * 0.8; d[i + 3] = 255;
    }
    if (py % 48 === 47) yield false;
  }
  tc.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(tcv, tx0, ty0, hw * 2, hh * 2);
  // 풀잎 붓자국(길 위는 드물게)과 길 위 자갈. 풀잎이 칸 밖으로 조금 넘치므로 둘레 한 칸까지 그린다.
  ctx.lineCap = 'round';
  const per = Math.round(C * C / 55);
  for (let ty = b.y0 / C - 1; ty < b.y1 / C + 1; ty++) {
    for (let tx = b.x0 / C - 1; tx < b.x1 / C + 1; tx++) {
      const r = rng(tileSeed(tx, ty, 1));
      for (let i = 0; i < per; i++) {
        const x = (tx + r()) * C, y = (ty + r()) * C, on = road(x, y);
        if (on > 0.55) { if (r() < 0.08) { const s = 0.8 + r() * 2.2; ctx.fillStyle = r() < 0.5 ? `rgba(70,58,40,${0.25 + r() * 0.3})` : `rgba(200,188,160,${0.25 + r() * 0.3})`; ctx.beginPath(); ctx.ellipse(x, y, s * 1.3, s, r() * 3, 0, 7); ctx.fill(); } continue; }
        const l = 3 + r() * 7, lean = (r() - 0.5) * 4, v = r();
        ctx.strokeStyle = v < 0.45 ? `rgba(24,40,22,${0.2 + r() * 0.3})` : v < 0.85 ? `rgba(120,140,76,${0.14 + r() * 0.24})` : `rgba(160,150,90,${0.14 + r() * 0.2})`;
        ctx.lineWidth = 0.8 + r() * 0.8;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + lean * 0.4, y - l * 0.6, x + lean, y - l); ctx.stroke();
      }
    }
    yield false;
  }
}

/**
 * 진지 바닥: 다진 흙 위에 깐 닳은 판석. 칸(격자)은 줄눈으로 또렷이 읽히되, 판석마다 모서리·빛깔·닳은 정도가 달라 찍어 낸 타일처럼 보이지 않는다.
 * 가장자리는 길의 흙이 판석 위로 번지고 풀이 덮어 지형과 이어진다.
 */
function board(ctx: Ctx, r: Rng) {
  const m = 10, tex = scratch(G.w + m * 2, G.h + m * 2);
  const tc = ctxOf(tex), img = tc.createImageData(tex.width, tex.height), d = img.data;
  for (let y = 0; y < tex.height; y++) for (let x = 0; x < tex.width; x++) {
    const i = (y * tex.width + x) * 4, n = fbm(x / 34, y / 34, 4), big = 0.84 + fbm(x / 170 + 3, y / 170 + 9, 3) * 0.32, f = (hash(x + 900, y) - 0.5) * 16, p = fbm(x / 6, y / 6, 2) * 14;
    d[i] = (mix(120, 152, n) + f + p) * big; d[i + 1] = (mix(106, 134, n) + f + p) * big; d[i + 2] = (mix(82, 104, n) + f * 0.8 + p) * big; d[i + 3] = 255;
  }
  tc.putImageData(img, 0, 0);
  // 판석 밑의 다진 흙(줄눈으로 비친다)과 둘레의 옅은 그늘.
  ctx.save(); ctx.shadowColor = 'rgba(26,18,8,0.5)'; ctx.shadowBlur = 14; ctx.shadowOffsetX = 2; ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#4c3f2c'; ctx.fillRect(G.x - 4, G.y - 4, G.w + 8, G.h + 8); ctx.restore();
  for (let ry = 0; ry < G.rows; ry++) for (let cx = 0; cx < G.cols; cx++) {
    const x = G.x + cx * G.c, y = G.y + ry * G.c, s = G.c, j = () => 1.6 + r() * 1.9;
    const pts = [[x + j(), y + j()], [x + s - j(), y + j()], [x + s - j(), y + s - j()], [x + j(), y + s - j()]];
    // 가끔 귀가 떨어져 나간 판석.
    if (r() < 0.14) {
      const k = (r() * 4) | 0, p = pts[k], a = pts[(k + 3) % 4], b = pts[(k + 1) % 4], ca = (6 + r() * 9) / s, cb = (6 + r() * 9) / s;
      pts.splice(k, 1, [p[0] + (a[0] - p[0]) * ca, p[1] + (a[1] - p[1]) * ca], [p[0] + (b[0] - p[0]) * cb, p[1] + (b[1] - p[1]) * cb]);
    }
    const path = () => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
    ctx.save(); path(); ctx.clip();
    ctx.drawImage(tex, x - G.x + m, y - G.y + m, s, s, x, y, s, s);
    const tone = (r() - 0.5) * 0.2; ctx.fillStyle = tone > 0 ? `rgba(255,238,204,${tone})` : `rgba(18,20,26,${-tone})`; ctx.fillRect(x, y, s, s);
    // 가운데가 발길에 닳아 조금 밝다.
    const wg = ctx.createRadialGradient(x + s * (0.4 + r() * 0.2), y + s * (0.4 + r() * 0.2), 4, x + s / 2, y + s / 2, s * 0.62); wg.addColorStop(0, 'rgba(255,244,220,0.09)'); wg.addColorStop(1, 'rgba(20,14,6,0.1)');
    ctx.fillStyle = wg; ctx.fillRect(x, y, s, s);
    const what = r();
    if (what < 0.2) {
      // 실금: 한쪽 변에서 들어와 꺾이며 잦아든다.
      let px = x + 8 + r() * (s - 16), py = y + 2; const dir = (r() - 0.5) * 1.2, len = s * (0.3 + r() * 0.5);
      ctx.strokeStyle = 'rgba(36,27,16,0.5)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(px, py);
      while (py < y + len) { px += dir * 6 + (r() - 0.5) * 9; py += 5 + r() * 8; ctx.lineTo(px, py); }
      ctx.stroke();
    } else if (what < 0.42) {
      ctx.fillStyle = `rgba(32,26,16,${0.07 + r() * 0.08})`; ctx.beginPath(); ctx.ellipse(x + r() * s, y + r() * s, 8 + r() * 16, 5 + r() * 10, r() * 3, 0, 7); ctx.fill();
    }
    ctx.restore();
    // 모서리의 두께: 위·왼쪽은 빛, 아래·오른쪽은 그늘.
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(244,230,196,0.26)'; ctx.beginPath(); ctx.moveTo(x + 7, y + 3.4); ctx.lineTo(x + s - 7, y + 3.4); ctx.stroke();
    ctx.strokeStyle = 'rgba(16,11,5,0.42)'; ctx.beginPath(); ctx.moveTo(x + s - 3.2, y + 7); ctx.lineTo(x + s - 3.2, y + s - 3.2); ctx.lineTo(x + 7, y + s - 3.2); ctx.stroke();
  }
  // 줄눈의 이끼·잡풀: 가장자리로 갈수록 많다.
  for (let i = 0; i < 1100; i++) {
    const onV = r() < 0.5, k = (r() * (onV ? G.cols + 1 : G.rows + 1)) | 0;
    const x = onV ? G.x + k * G.c + (r() - 0.5) * 5 : G.x + r() * G.w, y = onV ? G.y + r() * G.h : G.y + k * G.c + (r() - 0.5) * 5;
    const edge = Math.min(x - G.x, G.x + G.w - x, y - G.y, G.y + G.h - y) / (G.h / 2);
    if (r() < edge * 0.75) continue;
    ctx.fillStyle = `rgba(${52 + r() * 30},${70 + r() * 30},${36 + r() * 14},${0.35 + r() * 0.4})`; ctx.beginPath(); ctx.ellipse(x, y, 1 + r() * 2.4, 0.8 + r() * 1.4, r() * 3, 0, 7); ctx.fill();
  }
  // 둘레: 길의 흙이 번지고 풀이 덮는다.
  for (let i = 0, per = (G.w + G.h) * 2; i < per / 5; i++) {
    const t = r() * per, o = (r() - 0.35) * 9;
    const x = t < G.w ? G.x + t : t < G.w + G.h ? G.x + G.w + o : t < G.w * 2 + G.h ? G.x + t - G.w - G.h : G.x - o;
    const y = t < G.w ? G.y - o : t < G.w + G.h ? G.y + t - G.w : t < G.w * 2 + G.h ? G.y + G.h + o : G.y + t - G.w * 2 - G.h;
    ctx.fillStyle = `rgba(${130 + r() * 26},${110 + r() * 22},${78 + r() * 16},${0.3 + r() * 0.4})`; ctx.beginPath(); ctx.ellipse(x, y, 3 + r() * 7, 2 + r() * 4, r() * 3, 0, 7); ctx.fill();
    if (r() < 0.22) { ctx.strokeStyle = `rgba(${66 + r() * 40},${90 + r() * 30},${46 + r() * 10},0.75)`; ctx.lineWidth = 0.9; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x + k * 1.6, y + 1); ctx.lineTo(x + k * 1.6 + (r() - 0.5) * 4, y - 3 - r() * 5); ctx.stroke(); } }
  }
}

// ── 나무 ──
const LEAF = {
  oak: ['#16261a', '#223922', '#2c4a2a', '#3f6236', '#5d7f48', '#86a05c'],
  elm: ['#1c2a18', '#2a3c20', '#3a5228', '#55703a', '#778f4c', '#9aaa62'],
  dry: ['#2a2a16', '#3c3a1e', '#55522a', '#726a36', '#8f8244', '#a89a58'],
  pine: ['#0f1f1a', '#172c22', '#213d2c', '#2f5238', '#44694a', '#5f8258'],
};
/** 잎 붓자국 하나: 방향이 제각각인 길쭉한 잎 모양. */
function dab(ctx: Ctx, r: Rng, x: number, y: number, s: number, col: string, a: number) { ctx.fillStyle = col; ctx.globalAlpha = a; ctx.beginPath(); ctx.ellipse(x, y, s * (1 + r() * 0.5), s * (0.5 + r() * 0.25), r() * 3.14, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
function limb(ctx: Ctx, a: Pt, b: Pt, w0: number, w1: number) {
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.moveTo(a.x + nx * w0 / 2, a.y + ny * w0 / 2); ctx.lineTo(b.x + nx * w1 / 2, b.y + ny * w1 / 2); ctx.lineTo(b.x - nx * w1 / 2, b.y - ny * w1 / 2); ctx.lineTo(a.x - nx * w0 / 2, a.y - ny * w0 / 2); ctx.fill();
  if (w0 > 2) { ctx.strokeStyle = 'rgba(150,128,100,0.55)'; ctx.lineWidth = Math.max(0.7, w0 * 0.22); ctx.beginPath(); ctx.moveTo(a.x - Math.abs(nx) * w0 * 0.25 - w0 * 0.12, a.y); ctx.lineTo(b.x - Math.abs(nx) * w1 * 0.25 - w1 * 0.12, b.y); ctx.stroke(); }
}
/** 활엽수 수종별 꼴: 줄기 길이, 가지가 벌어지는 정도, 흔들림, 잎의 양, 잎 달린 가지 비율, 잎 무리 크기. */
const SPECIES = {
  oak: { trunk: 0.44, spread: 0.62, wob: 1.3, up: 0, leaf: 30, keep: 0.92, crown: 0.19 },   // 낮고 옆으로 넓게 퍼진다
  elm: { trunk: 0.72, spread: 0.34, wob: 0.8, up: 0.3, leaf: 26, keep: 0.9, crown: 0.155 },   // 줄기가 길고 위로 모인다
  dry: { trunk: 0.52, spread: 0.5, wob: 1.6, up: 0, leaf: 12, keep: 0.58, crown: 0.15 },   // 잎이 성겨 가지가 드러난다
  pine: { trunk: 0.5, spread: 0.5, wob: 1, up: 0, leaf: 24, keep: 0.9, crown: 0.17 },
};
/** 활엽수: 줄기에서 가지가 갈라지고, 가지 끝마다 작은 잎 붓자국이 불규칙하게 모인다. 잎 사이로 가지가 보인다. 수종마다 실루엣이 다르다. */
function broadleaf(ctx: Ctx, r: Rng, x: number, y: number, s: number, kind: keyof typeof LEAF) {
  const pal = LEAF[kind], sp = SPECIES[kind], segs: [Pt, Pt, number, number][] = [], tips: Pt[] = [];
  const grow = (p: Pt, ang: number, len: number, w: number, depth: number) => {
    const q = { x: p.x + Math.cos(ang) * len, y: p.y + Math.sin(ang) * len };
    segs.push([p, q, w, w * 0.62]);
    if (depth === 0) { tips.push(q); return; }
    const n = depth > 2 ? 2 + (r() < 0.5 ? 1 : 0) : 2 + ((r() * 2) | 0);
    for (let i = 0; i < n; i++) { const a = ang + (r() - 0.5) * sp.wob + (i - (n - 1) / 2) * sp.spread; grow(q, a + (-Math.PI / 2 - a) * sp.up, len * (0.58 + r() * 0.22), w * 0.6, depth - 1); }
    if (r() < 0.3) tips.push(q);
  };
  const th = s * (sp.trunk + r() * 0.16);
  grow({ x, y }, -Math.PI / 2 + (r() - 0.5) * 0.3, th, s * 0.15, 4);
  const cr = s * sp.crown;
  // 그림자: 줄기와 수관이 땅 위 오른쪽 아래로 눕는다.
  ctx.strokeStyle = 'rgba(8,12,8,0.2)'; ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + th * SHX, y + th * SHY); ctx.stroke();
  ctx.fillStyle = 'rgba(8,12,8,0.2)'; ctx.beginPath();
  for (const t of tips) { const hgt = y - t.y, ex = t.x + hgt * SHX, ey = y + hgt * SHY; ctx.moveTo(ex + cr * 1.5, ey); ctx.ellipse(ex, ey, cr * 1.5, cr * 0.75, 0.2, 0, 7); }
  ctx.fill();
  const leafy = tips.filter(() => r() < sp.keep);
  for (const t of leafy) for (let i = 0; i < sp.leaf * 0.4; i++) { const an = r() * 6.28, d = Math.sqrt(r()) * cr * 1.15; dab(ctx, r, t.x + Math.cos(an) * d + cr * 0.25, t.y + Math.sin(an) * d * 0.85 + cr * 0.3, 2.2 + r() * 2.6, pal[r() < 0.6 ? 0 : 2], 0.95); }
  for (const g of segs) limb(ctx, g[0], g[1], g[2], g[3]);
  for (const t of leafy) for (let i = 0; i < sp.leaf; i++) {
    const an = r() * 6.28, d = Math.sqrt(r()) * cr, dx = Math.cos(an) * d, dy = Math.sin(an) * d * 0.85;
    const lit = (-dx * 0.8 - dy * 1.1) / cr + (r() - 0.5) * 0.9 + (x - t.x) / s * 0.5, tone = lit > 0.75 ? 5 : lit > 0.3 ? 4 : lit > -0.15 ? 3 : lit > -0.6 ? 2 : 0;
    dab(ctx, r, t.x + dx, t.y + dy, 1.6 + r() * 2.4, pal[tone], 0.92);
  }
}
/** 소나무: 곧지 않은 줄기, 층마다 길이가 다른 가지가 옆으로 뻗고 그 위에 바늘잎 다발이 얹힌다. 층 사이로 줄기가 보인다. */
function pine(ctx: Ctx, r: Rng, x: number, y: number, s: number) {
  const pal = LEAF.pine, top = { x: x + (r() - 0.5) * s * 0.2, y: y - s * 1.9 }, bend = (r() - 0.5) * s * 0.16;
  const at = (t: number): Pt => ({ x: x + (top.x - x) * t + Math.sin(t * 3.1) * bend, y: y + (top.y - y) * t });
  { const hh = s * 1.9; ctx.fillStyle = 'rgba(8,12,8,0.2)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + hh * 0.3 * SHX, y + hh * 0.3 * SHY - s * 0.26); ctx.lineTo(x + hh * SHX, y + hh * SHY); ctx.lineTo(x + hh * 0.3 * SHX, y + hh * 0.3 * SHY + s * 0.26); ctx.fill(); }
  for (let i = 0; i < 10; i++) limb(ctx, at(i / 10), at((i + 1) / 10), s * 0.11 * (1 - i / 12), s * 0.11 * (1 - (i + 1) / 12));
  const levels = 6 + ((r() * 3) | 0);
  for (let L = 0; L < levels; L++) {
    const t = 0.3 + (L / levels) * 0.7, p = at(t), reach = s * (0.62 - t * 0.48) * (0.75 + r() * 0.5);
    for (const side of [-1, 1]) {
      if (r() < 0.12) continue;
      const len = reach * (0.6 + r() * 0.6), droop = s * (0.05 + r() * 0.1), q = { x: p.x + side * len, y: p.y + droop };
      limb(ctx, p, q, 2.2, 1);
      for (let k = 0; k < 26; k++) { const u = 0.2 + r() * 0.85, bx = p.x + side * len * u, by = p.y + droop * u * u - 2 - r() * 5, l = 4 + r() * 6; const lit = (side < 0 ? 0.5 : -0.2) + (r() - 0.5) + (1 - u) * 0.1; ctx.strokeStyle = pal[lit > 0.6 ? 5 : lit > 0.25 ? 4 : lit > -0.1 ? 3 : lit > -0.4 ? 2 : 1]; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(bx, by + 3); ctx.lineTo(bx + side * l * (0.3 + r() * 0.7), by - l * (0.2 + r() * 0.5) + 3); ctx.stroke(); }
    }
  }
  for (let k = 0; k < 18; k++) { ctx.strokeStyle = pal[2 + ((r() * 3) | 0)]; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(top.x, top.y + 6); ctx.lineTo(top.x + (r() - 0.5) * 10, top.y - r() * 10); ctx.stroke(); }
}
/** 측백·버드나무류의 좁고 높은 나무: 가장자리가 들쭉날쭉한 기둥꼴. */
function cypress(ctx: Ctx, r: Rng, x: number, y: number, s: number) {
  const pal = LEAF.pine, h = s * 2.1;
  ctx.fillStyle = 'rgba(8,12,8,0.2)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + h * 0.4 * SHX, y + h * 0.4 * SHY - s * 0.2); ctx.lineTo(x + h * SHX, y + h * SHY); ctx.lineTo(x + h * 0.4 * SHX, y + h * 0.4 * SHY + s * 0.2); ctx.fill();
  limb(ctx, { x, y }, { x, y: y - h * 0.35 }, s * 0.1, s * 0.06);
  for (let i = 0; i < 260; i++) { const t = r(), wv = s * 0.3 * Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI) * (0.6 + r() * 0.6), dx = (r() - 0.5) * 2 * wv, py = y - h * 0.16 - t * h * 0.84; const lit = -dx / (s * 0.3) + (r() - 0.5) * 0.8; ctx.strokeStyle = pal[lit > 0.6 ? 5 : lit > 0.2 ? 4 : lit > -0.2 ? 3 : lit > -0.6 ? 2 : 1]; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x + dx, py); ctx.lineTo(x + dx + (r() - 0.5) * 3, py - 4 - r() * 5); ctx.stroke(); }
}
function shrub(ctx: Ctx, r: Rng, x: number, y: number, s: number) {
  const pal = LEAF[r() < 0.5 ? 'elm' : 'dry'];
  ctx.fillStyle = 'rgba(8,14,10,0.22)'; ctx.beginPath(); ctx.ellipse(x + s * 0.4, y + 1, s * 1.1, s * 0.3, 0, 0, 7); ctx.fill();
  for (let i = 0; i < 7; i++) { ctx.strokeStyle = '#2b2118'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * s * 1.8, y - r() * s); ctx.stroke(); }
  for (let i = 0; i < 70; i++) { const dx = (r() - 0.5) * s * 2, dy = -r() * s * (1 - Math.abs(dx) / (s * 1.3)); const lit = -dx / s + (-dy / s) * 0.8 - 0.4 + (r() - 0.5) * 0.8; dab(ctx, r, x + dx, y + dy, 1.4 + r() * 2, pal[lit > 0.6 ? 5 : lit > 0.2 ? 4 : lit > -0.2 ? 3 : 1], 0.92); }
}
function reeds(ctx: Ctx, r: Rng, x: number, y: number) { for (let i = 0; i < 14; i++) { const l = 8 + r() * 14, lean = (r() - 0.5) * 9; ctx.strokeStyle = r() < 0.5 ? '#5d6a3c' : '#8c8650'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + (r() - 0.5) * 12, y); ctx.quadraticCurveTo(x + lean * 0.3, y - l * 0.6, x + lean, y - l); ctx.stroke(); } }
function rock(ctx: Ctx, r: Rng, x: number, y: number, s: number) {
  const n = 6 + ((r() * 3) | 0), pts: number[][] = []; for (let i = 0; i < n; i++) { const an = Math.PI + (i / (n - 1)) * Math.PI, rr = s * (0.7 + r() * 0.5); pts.push([x + Math.cos(an) * rr * 1.25, y + Math.sin(an) * rr * 0.85]); }
  ctx.fillStyle = 'rgba(8,12,8,0.26)'; ctx.beginPath(); ctx.ellipse(x + s * 0.5, y + s * 0.14, s * 1.4, s * 0.36, 0.2, 0, 7); ctx.fill();
  ctx.fillStyle = '#5a5850'; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill();
  const mid = [x + (r() - 0.5) * s * 0.4, y - s * 0.42];
  for (let i = 0; i < n - 1; i++) { const lit = 1 - i / (n - 2); ctx.fillStyle = `rgb(${70 + lit * 80},${68 + lit * 76},${62 + lit * 66})`; ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[i + 1][0], pts[i + 1][1]); ctx.lineTo(mid[0], mid[1]); ctx.fill(); }
  for (let i = 0; i < s * 2; i++) { ctx.fillStyle = r() < 0.4 ? 'rgba(60,78,44,0.5)' : 'rgba(30,28,24,0.3)'; ctx.fillRect(x + (r() - 0.5) * s * 2, y - r() * s * 0.8, 1 + r() * 2, 1); }
}

// ── 목책 ──
const rgb = (r: number, g: number, b: number) => `rgb(${r | 0},${g | 0},${b | 0})`;
/** 빛은 왼쪽 위에서 온다. 높이 h인 것의 그림자는 땅 위에서 (h×SHX, h×SHY)만큼 오른쪽 아래로 눕는다. 모든 에셋이 이 값을 쓴다. */
const SHX = 0.5, SHY = 0.2;
const SHADOW = 'rgba(8,12,8,0.26)';

/**
 * 말뚝 하나: 껍질 벗긴 통나무. 위는 도끼로 두 면을 쳐서 뾰족하고(가끔 부러져 있다), 볕에 바래 위쪽이 희끗하며 밑동은 젖어 어둡다.
 * 나뭇결·옹이·마르며 갈라진 금이 저마다 다르다.
 */
function stake(ctx: Ctx, r: Rng, x: number, y: number, w: number, h: number) {
  const lean = (r() - 0.5) * 0.09, tip = Math.min(h * 0.32, w * (1 + r() * 0.9)), apex = (r() - 0.5) * w * 0.5;
  const tipR = tip * (0.55 + r() * 0.6), b = 90 + r() * 32, broken = r() < 0.05;
  ctx.save(); ctx.translate(x, y); ctx.rotate(lean);
  const body = () => {
    ctx.beginPath(); ctx.moveTo(-w / 2, 1.5); ctx.lineTo(-w / 2, -h + tip);
    if (broken) { ctx.lineTo(-w * 0.2, -h + tip * 0.35); ctx.lineTo(0, -h + tip * 0.9); ctx.lineTo(w * 0.24, -h + tip * 0.2); } else ctx.lineTo(apex, -h);
    ctx.lineTo(w / 2, -h + tipR); ctx.lineTo(w / 2, 1.5); ctx.closePath();
  };
  // 둥근 통나무의 명암.
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, rgb(b + 30, b + 14, b - 14)); g.addColorStop(0.28, rgb(b + 4, b - 12, b - 36)); g.addColorStop(0.72, rgb(b - 28, b - 40, b - 58)); g.addColorStop(1, rgb(b - 54, b - 62, b - 74));
  ctx.fillStyle = g; body(); ctx.fill();
  ctx.save(); body(); ctx.clip();
  const wg = ctx.createLinearGradient(0, -h, 0, 0);
  wg.addColorStop(0, 'rgba(206,200,186,0.42)'); wg.addColorStop(0.4, 'rgba(206,200,186,0)'); wg.addColorStop(0.78, 'rgba(20,14,8,0)'); wg.addColorStop(1, 'rgba(20,14,8,0.55)');
  ctx.fillStyle = wg; ctx.fillRect(-w, -h - 2, w * 2, h + 4);
  ctx.lineWidth = 0.6;
  for (let i = 0, n = 2 + ((w / 3) | 0); i < n; i++) {
    const gx = -w / 2 + 1 + r() * (w - 2);
    ctx.strokeStyle = r() < 0.7 ? 'rgba(24,16,8,0.42)' : 'rgba(226,206,170,0.22)';
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.bezierCurveTo(gx + (r() - 0.5) * 2.4, -h * 0.3, gx + (r() - 0.5) * 2.4, -h * 0.62, gx + (r() - 0.5) * 1.6, -h + tip * 0.6); ctx.stroke();
  }
  if (r() < 0.28) {
    const kx = (r() - 0.5) * w * 0.4, ky = -h * (0.25 + r() * 0.4);
    ctx.fillStyle = 'rgba(22,14,8,0.7)'; ctx.beginPath(); ctx.ellipse(kx, ky, 1.3, 2, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(22,14,8,0.35)'; ctx.beginPath(); ctx.ellipse(kx, ky, 2.6, 3.8, 0, 0, 7); ctx.stroke();
  }
  if (r() < 0.38) {
    const cx = (r() - 0.5) * w * 0.5, len = h * (0.2 + r() * 0.35), cy = -h + tip * 0.5;
    ctx.strokeStyle = 'rgba(10,6,2,0.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + (r() - 0.5) * 1.6, cy + len * 0.5); ctx.lineTo(cx + (r() - 0.5) * 2, cy + len); ctx.stroke();
    ctx.strokeStyle = 'rgba(230,214,180,0.3)'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(cx - 0.9, cy); ctx.lineTo(cx - 0.9, cy + len * 0.8); ctx.stroke();
  }
  if (r() < 0.3) for (let i = 0; i < 4; i++) { ctx.fillStyle = `rgba(${60 + r() * 24},${78 + r() * 24},${42 + r() * 10},0.6)`; ctx.fillRect(-w / 2 + r() * w, -r() * 7, 1 + r() * 2.5, 1 + r() * 1.5); }
  ctx.restore();
  // 도끼로 친 두 면: 빛을 받는 면과 그늘진 면.
  if (!broken) {
    const mx = apex * 0.5 + w * 0.06, my = -h + Math.max(tip, tipR) * 1.05;
    ctx.fillStyle = 'rgba(232,214,176,0.6)'; ctx.beginPath(); ctx.moveTo(-w / 2, -h + tip); ctx.lineTo(apex, -h); ctx.lineTo(mx, my); ctx.fill();
    ctx.fillStyle = 'rgba(26,16,8,0.34)'; ctx.beginPath(); ctx.moveTo(apex, -h); ctx.lineTo(w / 2, -h + tipR); ctx.lineTo(mx, my); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(14,9,4,0.55)'; ctx.lineWidth = 0.7; body(); ctx.stroke();
  ctx.restore();
}
/** 띠장: 반으로 쪼갠 통나무를 말뚝 앞에 가로로 대어 묶는다. 한 토막씩 길이와 기울기가 다르고 끝이 겹친다. */
function ledger(ctx: Ctx, r: Rng, x0: number, x1: number, y: number, th: number) {
  for (let x = x0; x < x1;) {
    const xe = Math.min(x1, x + 90 + r() * 90), ya = y + (r() - 0.5) * 3, yb = y + (r() - 0.5) * 3, v = r() * 20;
    ctx.fillStyle = 'rgba(8,6,2,0.4)'; ctx.beginPath(); ctx.moveTo(x, ya + th / 2); ctx.lineTo(xe, yb + th / 2); ctx.lineTo(xe, yb + th / 2 + 2); ctx.lineTo(x, ya + th / 2 + 2); ctx.fill();
    const g = ctx.createLinearGradient(0, y - th / 2, 0, y + th / 2);
    g.addColorStop(0, rgb(142 + v, 120 + v, 88 + v)); g.addColorStop(0.35, rgb(96 + v, 76 + v, 50 + v)); g.addColorStop(1, rgb(44 + v, 32 + v, 20 + v));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, ya - th / 2); ctx.lineTo(xe, yb - th / 2); ctx.lineTo(xe, yb + th / 2); ctx.lineTo(x, ya + th / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,12,6,0.4)'; ctx.lineWidth = 0.5;
    for (let k = 0; k < 2; k++) { const o = (r() - 0.5) * th * 0.6; ctx.beginPath(); ctx.moveTo(x + 2, ya + o); ctx.lineTo(xe - 2, yb + o + (r() - 0.5)); ctx.stroke(); }
    ctx.fillStyle = 'rgba(196,174,134,0.8)'; ctx.fillRect(xe - 1.6, yb - th / 2, 1.6, th);
    if (xe >= x1) break;
    x = xe - 7 - r() * 6;
  }
}
/** 밧줄 매듭: 띠장을 말뚝에 여러 번 감아 묶은 자리. */
function lashing(ctx: Ctx, r: Rng, x: number, y: number, th: number) {
  for (let k = -2; k <= 2; k++) {
    ctx.strokeStyle = 'rgba(20,14,8,0.55)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(x + k * 1.7 - 1.6, y - th / 2 - 1.5); ctx.lineTo(x + k * 1.7 + 1.6, y + th / 2 + 2); ctx.stroke();
    ctx.strokeStyle = rgb(176 + r() * 24, 158 + r() * 20, 116 + r() * 16); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + k * 1.7 - 1.6, y - th / 2 - 2); ctx.lineTo(x + k * 1.7 + 1.6, y + th / 2 + 1.5); ctx.stroke();
  }
}
/**
 * 목책 한 줄. 가로줄은 말뚝 앞면과 띠장 두 줄이 보이고, 세로줄은 뒤로 물러나는 말뚝 머리가 겹쳐 보인다.
 * 말뚝 높이는 완만하게 오르내리고(잡음) 군데군데 굵고 높은 기둥 말뚝이 선다. 띠장은 그 기둥에 밧줄로 묶는다.
 */
function palisadeRun(ctx: Ctx, r: Rng, x0: number, y0: number, x1: number, y1: number) {
  const horiz = y0 === y1, H = 40;
  ctx.fillStyle = SHADOW; ctx.beginPath();
  if (horiz) { ctx.moveTo(x0, y0 - 1); ctx.lineTo(x1 + 4, y0 - 1); ctx.lineTo(x1 + 4 + H * SHX, y0 + H * SHY + 2); ctx.lineTo(x0 + H * SHX, y0 + H * SHY + 2); }
  else { ctx.moveTo(x0, y0 - H * 0.6); ctx.lineTo(x0 + H * SHX + 5, y0 - H * 0.6 + H * SHY); ctx.lineTo(x0 + H * SHX + 5, y1 + H * SHY); ctx.lineTo(x0, y1 + 1); }
  ctx.fill();
  const posts: number[] = [];
  if (horiz) {
    // 말뚝 사이 틈으로는 뒤쪽 어둠이 비친다.
    ctx.fillStyle = 'rgba(18,12,6,0.85)'; ctx.fillRect(x0 - 1, y0 - 26, x1 - x0 + 2, 26);
    for (let x = x0; x <= x1;) {
      const main = r() < 0.13, w = main ? 11 + r() * 3 : 6.5 + r() * 5;
      const h = (main ? 47 : 36) + (fbm(x / 70 + y0, 3.3, 2) - 0.5) * 16 + r() * 9;
      stake(ctx, r, x + w / 2, y0 + (r() - 0.5) * 2.4, w, h);
      if (main) posts.push(x + w / 2);
      x += w * (0.9 + r() * 0.12) + (r() < 0.07 ? 2.5 : 0);
    }
    ledger(ctx, r, x0 - 4, x1 + 4, y0 - 28, 3.8); ledger(ctx, r, x0 - 4, x1 + 4, y0 - 13, 5.4);
    for (const px of posts) { lashing(ctx, r, px, y0 - 28, 3.8); lashing(ctx, r, px, y0 - 13, 5.4); }
  } else {
    for (let y = y0; y <= y1;) {
      const main = r() < 0.13, w = main ? 12 + r() * 3 : 8 + r() * 4.5;
      stake(ctx, r, x0 + (r() - 0.5) * 3, y, w, (main ? 46 : 37) + (fbm(y / 70 + x0, 7.1, 2) - 0.5) * 14 + r() * 8);
      y += 10 + r() * 4.5;
    }
  }
  // 밑동: 파낸 흙과 그 틈에 난 풀.
  const len = horiz ? x1 - x0 : y1 - y0;
  for (let i = 0; i < len / 7; i++) {
    const px = horiz ? x0 + r() * len : x0 + (r() - 0.5) * 12, py = horiz ? y0 + 1 + r() * 2.5 : y0 + r() * len;
    ctx.fillStyle = `rgba(${78 + r() * 34},${64 + r() * 28},${42 + r() * 18},0.75)`; ctx.beginPath(); ctx.ellipse(px, py, 2 + r() * 4, 1 + r() * 1.3, 0, 0, 7); ctx.fill();
    if (r() < 0.3) { ctx.strokeStyle = `rgba(${70 + r() * 40},${96 + r() * 30},${50 + r() * 10},0.8)`; ctx.lineWidth = 0.9; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(px + k * 1.5, py + 1); ctx.lineTo(px + k * 1.5 + (r() - 0.5) * 4, py - 3 - r() * 5); ctx.stroke(); } }
  }
}

// ── 한대 건축 ──
/**
 * 기와지붕(우진각): 한대 지붕은 곡선이 거의 없이 곧고 낮다. 앞 지붕면은 사다리꼴이고 기왓골이 위에서 아래로 나란히 내려온다.
 * 양 끝의 내림마루, 굵은 용마루와 살짝 들린 마루 끝, 처마 끝 막새 줄, 처마 밑 서까래 마구리까지 구조를 그린다.
 */
function roof(ctx: Ctx, r: Rng, cx: number, eaveY: number, w: number, h: number) {
  const rw = w * 0.5, x0 = cx - w / 2, x1 = cx + w / 2, ry = eaveY - h, drop = 5;
  ctx.fillStyle = 'rgba(6,8,8,0.3)'; ctx.beginPath(); ctx.moveTo(x0 + 14, eaveY + drop); ctx.lineTo(x1 + 8, eaveY + drop); ctx.lineTo(x1 + 8 + h * SHX, eaveY + drop + 8 + h * SHY); ctx.lineTo(x0 + 14 + h * SHX, eaveY + drop + 8 + h * SHY); ctx.fill();
  // 처마 밑 서까래 마구리.
  ctx.fillStyle = '#17110c'; ctx.fillRect(x0 + 5, eaveY + drop - 1, w - 10, 4);
  for (let x = x0 + 7; x < x1 - 8; x += 5) { ctx.fillStyle = rgb(96 + r() * 20, 66 + r() * 14, 42 + r() * 10); ctx.fillRect(x, eaveY + drop, 2.6, 2.6); }
  const slope = () => { ctx.beginPath(); ctx.moveTo(x0, eaveY); ctx.lineTo(cx - rw / 2, ry); ctx.lineTo(cx + rw / 2, ry); ctx.lineTo(x1, eaveY); ctx.lineTo(x1 - 1, eaveY + drop); ctx.lineTo(x0 + 1, eaveY + drop); ctx.closePath(); };
  const g = ctx.createLinearGradient(0, ry, 0, eaveY + drop); g.addColorStop(0, '#565a5c'); g.addColorStop(1, '#3d4144');
  ctx.fillStyle = g; slope(); ctx.fill();
  ctx.save(); slope(); ctx.clip();
  // 기왓골: 암키와 골(어두운 줄)과 수키와 등(밝은 줄).
  for (let x = x0 + (r() * 2); x <= x1; x += 4.6) {
    ctx.fillStyle = 'rgba(12,14,16,0.5)'; ctx.fillRect(x, ry, 1.7, h + drop);
    ctx.fillStyle = 'rgba(206,212,214,0.2)'; ctx.fillRect(x - 1.5, ry, 0.9, h + drop);
  }
  // 기와가 겹친 가로 이음.
  for (let y = ry + 2.5; y < eaveY + drop; y += 3.4) { ctx.fillStyle = 'rgba(8,10,12,0.17)'; ctx.fillRect(x0, y, w, 1); }
  // 풍화: 얼룩과 처마 쪽 이끼, 깨져서 색이 다른 기와.
  for (let i = 0; i < w * h / 30; i++) { ctx.fillStyle = r() < 0.5 ? `rgba(20,22,22,${r() * 0.28})` : `rgba(160,168,160,${r() * 0.16})`; ctx.fillRect(x0 + r() * w, eaveY - r() * h, 2 + r() * 5, 1.5 + r() * 2); }
  for (let i = 0; i < w / 22; i++) { ctx.fillStyle = `rgba(78,96,60,${0.18 + r() * 0.25})`; ctx.fillRect(x0 + r() * w, eaveY + drop - r() * h * 0.45, 3 + r() * 7, 2 + r() * 2); }
  // 빛: 왼쪽은 밝고 오른쪽은 그늘, 용마루 바로 밑은 어둡다.
  const lg = ctx.createLinearGradient(x0, 0, x1, 0); lg.addColorStop(0, 'rgba(255,240,210,0.16)'); lg.addColorStop(0.45, 'rgba(255,240,210,0)'); lg.addColorStop(1, 'rgba(0,0,0,0.26)');
  ctx.fillStyle = lg; ctx.fillRect(x0, ry, w, h + drop);
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(x0, ry, w, 3);
  ctx.restore();
  // 내림마루: 지붕면 양 끝을 따라 내려오는 굵은 마루.
  for (const sx of [-1, 1]) {
    const ax = cx + sx * rw / 2, bx = cx + sx * w / 2;
    ctx.strokeStyle = '#1f2325'; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(ax, ry); ctx.lineTo(bx, eaveY + 1); ctx.stroke();
    ctx.strokeStyle = sx < 0 ? 'rgba(206,212,214,0.5)' : 'rgba(150,156,158,0.22)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax - 1.2, ry); ctx.lineTo(bx - 1.2, eaveY); ctx.stroke();
    // 마루 끝: 살짝 들린 망새.
    ctx.fillStyle = '#1f2325'; ctx.beginPath(); ctx.moveTo(bx - sx * 5, eaveY - 2); ctx.lineTo(bx + sx * 3, eaveY - 6); ctx.lineTo(bx + sx * 2, eaveY + 2); ctx.fill();
  }
  // 처마: 연함(어두운 띠)과 막새.
  ctx.fillStyle = '#191c1e'; ctx.fillRect(x0 + 1, eaveY + 1.5, w - 2, 3.5);
  for (let x = x0 + 3.5; x < x1 - 2; x += 4.6) { ctx.fillStyle = '#868b8d'; ctx.beginPath(); ctx.arc(x, eaveY + 3, 1.5, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(20,22,24,0.6)'; ctx.fillRect(x - 0.4, eaveY + 2.6, 0.8, 0.8); }
  // 용마루: 기와를 여러 겹 쌓은 굵은 마루와 양 끝의 치미.
  const ml = cx - rw / 2 - 5, mw = rw + 10;
  ctx.fillStyle = '#202426'; ctx.fillRect(ml, ry - 5, mw, 7);
  ctx.fillStyle = 'rgba(196,202,204,0.45)'; ctx.fillRect(ml, ry - 5, mw, 1.3);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; for (let x = ml + 3; x < ml + mw; x += 3.4) ctx.fillRect(x, ry - 3, 0.8, 4.5);
  for (const sx of [-1, 1]) { const ex = cx + sx * (rw / 2 + 5); ctx.fillStyle = '#202426'; ctx.beginPath(); ctx.moveTo(ex, ry + 2); ctx.lineTo(ex + sx * 1.5, ry - 6); ctx.lineTo(ex - sx * 1, ry - 12); ctx.lineTo(ex - sx * 6, ry - 5); ctx.fill(); ctx.fillStyle = 'rgba(196,202,204,0.4)'; ctx.fillRect(ex - sx * 3 - 1, ry - 9, 2, 1.2); }
}
/**
 * 목조 전각 한 층: 주춧돌 위의 기둥, 기둥머리를 잇는 창방, 기둥 위 공포(한대의 일두이승: 주두 하나에 소로 둘), 중방,
 * 기둥 사이 회벽과 세로 살창(직령창), 널문. 처마 밑은 그늘이 깊다.
 */
function storey(ctx: Ctx, r: Rng, cx: number, baseY: number, w: number, h: number, bays: number, door: boolean) {
  const x0 = cx - w / 2, bw = w / bays, top = baseY - h, bk = 9;
  // 공포 띠의 바탕(처마 밑 어둠).
  ctx.fillStyle = '#1b1410'; ctx.fillRect(x0 - 3, top - bk, w + 6, bk);
  // 회벽: 위는 밝고 아래는 빗물이 튀어 얼룩졌다.
  const pg = ctx.createLinearGradient(0, top, 0, baseY); pg.addColorStop(0, '#cdc2a6'); pg.addColorStop(0.7, '#bdb195'); pg.addColorStop(1, '#9c907a');
  ctx.fillStyle = pg; ctx.fillRect(x0, top, w, h);
  for (let i = 0; i < w * h / 12; i++) { ctx.fillStyle = r() < 0.55 ? `rgba(84,74,56,${r() * 0.15})` : `rgba(255,250,232,${r() * 0.12})`; ctx.fillRect(x0 + r() * w, baseY - r() * h, 1 + r() * 4, 1 + r() * 2); }
  const wy = top + 7, wh = h * 0.42;
  for (let b = 0; b < bays; b++) {
    const bx = x0 + b * bw;
    if (door && b === (bays - 1) / 2) {
      // 널문 두 짝: 세로 널, 가로 띠장, 문고리.
      ctx.fillStyle = '#2c1a12'; ctx.fillRect(bx + 3, top + 5, bw - 6, h - 5);
      ctx.fillStyle = '#573624'; ctx.fillRect(bx + 4.5, top + 6.5, bw - 9, h - 6.5);
      ctx.fillStyle = 'rgba(18,10,6,0.5)'; for (let x = bx + 8; x < bx + bw - 5; x += 3.6) ctx.fillRect(x, top + 6.5, 0.8, h - 6.5);
      ctx.fillStyle = 'rgba(18,10,6,0.45)'; ctx.fillRect(bx + 4.5, top + h * 0.36, bw - 9, 1.6); ctx.fillRect(bx + 4.5, top + h * 0.74, bw - 9, 1.6);
      ctx.fillStyle = '#140c08'; ctx.fillRect(bx + bw / 2 - 0.7, top + 6.5, 1.4, h - 6.5);
      ctx.fillStyle = '#9a8452'; ctx.fillRect(bx + bw / 2 - 3.4, top + h * 0.55, 1.7, 1.7); ctx.fillRect(bx + bw / 2 + 1.7, top + h * 0.55, 1.7, 1.7);
    } else {
      // 세로 살창: 나무 틀 안에 굵은 살이 촘촘하다.
      ctx.fillStyle = '#4a2e20'; ctx.fillRect(bx + 5, wy - 1.5, bw - 10, wh + 3);
      ctx.fillStyle = '#15100c'; ctx.fillRect(bx + 6.5, wy, bw - 13, wh);
      for (let lx = bx + 8.4; lx < bx + bw - 7.5; lx += 3.1) { ctx.fillStyle = '#7d6a4e'; ctx.fillRect(lx, wy, 1.2, wh); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(lx + 1.2, wy, 0.6, wh); }
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(bx + 6.5, wy, bw - 13, 2);
    }
  }
  // 중방.
  ctx.fillStyle = '#55301f'; ctx.fillRect(x0, top + h * 0.66, w, 2.4); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x0, top + h * 0.66 + 2.4, w, 1);
  if (door) { const bx = x0 + ((bays - 1) / 2) * bw; ctx.fillStyle = '#573624'; ctx.fillRect(bx + 4.5, top + h * 0.66 - 0.5, bw - 9, 4); ctx.fillStyle = '#140c08'; ctx.fillRect(bx + bw / 2 - 0.7, top + h * 0.66 - 0.5, 1.4, 4); }
  // 기둥과 주춧돌.
  for (let b = 0; b <= bays; b++) {
    const px = x0 + b * bw, cg = ctx.createLinearGradient(px - 3, 0, px + 3, 0);
    cg.addColorStop(0, '#8c4c36'); cg.addColorStop(0.4, '#64301f'); cg.addColorStop(1, '#30140e');
    ctx.fillStyle = cg; ctx.fillRect(px - 3, top, 6, h - 2);
    ctx.fillStyle = '#a19b8c'; ctx.fillRect(px - 4.5, baseY - 2.6, 9, 2.6); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(px + 1.5, baseY - 2.6, 3, 2.6);
  }
  // 창방.
  const bg = ctx.createLinearGradient(0, top, 0, top + 4.6); bg.addColorStop(0, '#70402c'); bg.addColorStop(1, '#3e1f17');
  ctx.fillStyle = bg; ctx.fillRect(x0 - 3, top, w + 6, 4.6);
  // 공포: 주두, 첨차, 소로 둘.
  for (let b = 0; b <= bays; b++) {
    const px = x0 + b * bw;
    ctx.fillStyle = '#5c3826'; ctx.fillRect(px - 2.6, top - 3, 5.2, 3);
    ctx.fillStyle = '#6a432e'; ctx.fillRect(px - 7, top - 5.6, 14, 2.6);
    ctx.fillStyle = '#5c3826'; ctx.fillRect(px - 7, top - 8.6, 3.6, 3); ctx.fillRect(px + 3.4, top - 8.6, 3.6, 3);
    ctx.fillStyle = 'rgba(214,180,140,0.25)'; ctx.fillRect(px - 7, top - 5.6, 14, 0.8);
  }
  // 처마 그늘.
  const sg = ctx.createLinearGradient(0, top - bk, 0, top + 10); sg.addColorStop(0, 'rgba(0,0,0,0.5)'); sg.addColorStop(0.5, 'rgba(0,0,0,0.3)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sg; ctx.fillRect(x0 - 3, top - bk, w + 6, bk + 10);
}
/** 다듬은 돌을 줄 맞춰 쌓은 면(기단·지대석). 돌마다 길이와 빛깔이 다르다. */
function ashlar(ctx: Ctx, r: Rng, x: number, y: number, w: number, h: number, course: number) {
  for (let cy = y, k = 0; cy < y + h - 0.5; cy += course, k++) {
    const ch = Math.min(course, y + h - cy);
    for (let px = x - (k % 2 ? r() * 10 : 0); px < x + w;) {
      const bw = 11 + r() * 15, v = r() * 30, a = Math.max(px, x), b = Math.min(px + bw, x + w);
      ctx.fillStyle = rgb(112 + v, 109 + v, 100 + v); ctx.fillRect(a, cy, b - a, ch);
      ctx.fillStyle = 'rgba(236,232,220,0.28)'; ctx.fillRect(a, cy, b - a, 1.1);
      ctx.fillStyle = 'rgba(22,20,16,0.45)'; ctx.fillRect(b - 0.9, cy, 0.9, ch); ctx.fillRect(a, cy + ch - 0.8, b - a, 0.8);
      px += bw;
    }
  }
}
/** 전각: 돌 기단과 계단 위에 층을 올린다. 위층은 좁아지고, 층마다 지붕이 얹힌다(겹처마). */
function hall(ctx: Ctx, r: Rng, cx: number, baseY: number, w: number, tiers: number) {
  const ph = 12, px0 = cx - w / 2 - 11, pw = w + 22;
  ctx.fillStyle = 'rgba(6,8,8,0.28)'; ctx.beginPath(); ctx.moveTo(px0 + 6, baseY); ctx.lineTo(px0 + pw, baseY - ph); ctx.lineTo(px0 + pw + 22, baseY - ph + 9); ctx.lineTo(px0 + pw + 22, baseY + 9); ctx.lineTo(px0 + 24, baseY + 9); ctx.fill();
  ashlar(ctx, r, px0, baseY - ph, pw, ph, 6);
  ctx.fillStyle = '#bdb7a8'; ctx.fillRect(px0 - 1, baseY - ph - 1, pw + 2, 2.6);
  // 계단: 디딤돌 넷과 양옆 소맷돌.
  for (let k = 0; k < 4; k++) { ctx.fillStyle = rgb(170 - k * 9, 164 - k * 9, 150 - k * 9); ctx.fillRect(cx - 13 - k * 1.5, baseY - ph + k * 3, 26 + k * 3, 3); ctx.fillStyle = 'rgba(20,18,14,0.4)'; ctx.fillRect(cx - 13 - k * 1.5, baseY - ph + k * 3 + 2.3, 26 + k * 3, 0.7); }
  for (const sx of [-1, 1]) { ctx.fillStyle = '#8d877a'; ctx.beginPath(); ctx.moveTo(cx + sx * 14, baseY - ph - 1); ctx.lineTo(cx + sx * 19, baseY - ph - 1); ctx.lineTo(cx + sx * 22, baseY); ctx.lineTo(cx + sx * 17.5, baseY); ctx.fill(); }
  let y = baseY - ph, cw = w;
  for (let t = 0; t < tiers; t++) {
    const last = t === tiers - 1, h = t === 0 ? 29 : 16;
    storey(ctx, r, cx, y, cw, h, t === 0 ? 5 : 3, t === 0);
    roof(ctx, r, cx, y - h - 12, cw + 46, last ? 30 : 14);
    y -= h + 24; cw *= 0.66;
  }
}
/**
 * 판축 성벽: 틀 안에 흙을 한 켜씩 다져 쌓은 결이 가로로 보이고, 틀을 받치던 나무가 빠진 구멍이 줄지어 남는다.
 * 빗물 자국이 세로로 흐르고, 밑은 다듬은 돌 두 켜가 받친다.
 */
function wallFace(ctx: Ctx, r: Rng, x: number, y: number, w: number, h: number) {
  const sc = scratch(w, h), sx = ctxOf(sc), img = sx.createImageData(sc.width, sc.height), d = img.data;
  for (let py = 0; py < img.height; py++) for (let px = 0; px < img.width; px++) {
    const i = (py * img.width + px) * 4, layer = Math.sin((py + fbm((px + x) / 70, 3, 2) * 5) * 1.15) * 7, n = fbm((px + x) / 26, (py + y) / 9, 3), streak = fbm((px + x) / 5, (py + y) / 80, 2), shade = 1 - (py / img.height) * 0.22, f = (hash(px + x, py + y) - 0.5) * 14;
    const v = layer + (n - 0.5) * 34 - sstep(0.62, 0.8, streak) * 20 + f;
    d[i] = (164 + v) * shade; d[i + 1] = (142 + v) * shade; d[i + 2] = (106 + v * 0.8) * shade; d[i + 3] = 255;
  }
  sx.putImageData(img, 0, 0); ctx.drawImage(sc, x, y);
  for (let py = y + 9, k = 0; py < y + h - 16; py += 13, k++) for (let px = x + 8 + (k % 2) * 13 + r() * 5; px < x + w - 4; px += 24 + r() * 6) { ctx.fillStyle = 'rgba(38,28,16,0.55)'; ctx.fillRect(px, py, 2.4, 1.8); ctx.fillStyle = 'rgba(240,220,180,0.2)'; ctx.fillRect(px, py + 1.8, 2.4, 0.7); }
  ashlar(ctx, r, x, y + h - 12, w, 12, 6);
  for (let i = 0; i < w / 6; i++) { ctx.fillStyle = `rgba(${56 + r() * 30},${74 + r() * 30},${40 + r() * 12},${0.4 + r() * 0.4})`; ctx.beginPath(); ctx.ellipse(x + r() * w, y + h - r() * 5, 2 + r() * 5, 1 + r() * 2.5, 0, 0, 7); ctx.fill(); }
}
/** 성가퀴(여장): 벽돌을 쌓은 낮은 담에 일정한 간격으로 타구(트인 자리)가 있다. */
function parapet(ctx: Ctx, r: Rng, x0: number, x1: number, y: number) {
  ctx.fillStyle = '#8a8378'; ctx.fillRect(x0, y - 5, x1 - x0, 5); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x0, y - 1, x1 - x0, 1);
  for (let x = x0; x < x1 - 6;) {
    const v = r() * 16;
    ctx.fillStyle = rgb(150 + v, 144 + v, 130 + v); ctx.fillRect(x, y - 14, 15, 10);
    ctx.fillStyle = 'rgba(245,240,226,0.4)'; ctx.fillRect(x, y - 14, 15, 1.5);
    ctx.fillStyle = 'rgba(20,18,14,0.35)'; ctx.fillRect(x + 15, y - 12, 2.5, 8);
    ctx.fillStyle = 'rgba(40,36,30,0.32)'; ctx.fillRect(x, y - 10.6, 15, 0.7); ctx.fillRect(x, y - 7.4, 15, 0.7); ctx.fillRect(x + 5 + r() * 2, y - 14, 0.7, 3.4); ctx.fillRect(x + 9 + r() * 2, y - 10.6, 0.7, 3.2); ctx.fillRect(x + 4 + r() * 2, y - 7.4, 0.7, 3);
    x += 23;
  }
}
/** 각루: 성벽 모서리의 돌출부 위에 선 작은 목조 망루. */
function tower(ctx: Ctx, r: Rng, cx: number, baseY: number) {
  wallFace(ctx, r, cx - 29, baseY - 62, 58, 62); parapet(ctx, r, cx - 29, cx + 31, baseY - 62);
  ctx.fillStyle = 'rgba(10,10,8,0.3)'; ctx.fillRect(cx + 29, baseY - 58, 7, 58);
  storey(ctx, r, cx, baseY - 66, 38, 18, 3, false); roof(ctx, r, cx, baseY - 96, 64, 19);
}
function castle(ctx: Ctx, r: Rng) {
  const c = CASTLE, wh = 50, tk = 24, cw = c.x1 - c.x0, ch = c.y1 - c.y0;
  // 안마당: 다진 흙. 성문으로 이어지는 박석 길.
  const sc = scratch(cw, ch), sx = ctxOf(sc), img = sx.createImageData(sc.width, sc.height), d = img.data;
  for (let y = 0; y < sc.height; y++) for (let x = 0; x < sc.width; x++) { const i = (y * sc.width + x) * 4, n = fbm(x / 60, y / 60, 4), f = (hash(x + 400, y + 77) - 0.5) * 14, p = fbm(x / 7, y / 7, 2) * 12; d[i] = mix(146, 176, n) + f + p; d[i + 1] = mix(128, 156, n) + f + p; d[i + 2] = mix(96, 118, n) + f * 0.8 + p; d[i + 3] = 255; }
  sx.putImageData(img, 0, 0); ctx.drawImage(sc, c.x0, c.y0);
  for (let x = c.x0 + 96; x < c.x1; x += 21) for (let k = 0; k < 2; k++) { const v = r() * 22; ctx.fillStyle = `rgb(${128 + v},${124 + v},${112 + v})`; ctx.fillRect(x + r() * 2, DOOR_Y - 15 + k * 16, 19, 14); ctx.fillStyle = 'rgba(20,16,10,0.3)'; ctx.fillRect(x + r() * 2, DOOR_Y - 2 + k * 16, 19, 1.5); }
  ctx.fillStyle = 'rgba(10,8,4,0.25)'; ctx.fillRect(c.x0, c.y0, cw, 16); ctx.fillRect(c.x0, c.y0, 12, ch);
  // 뒤 성벽: 윗면(성가퀴)과 안쪽 면.
  ctx.fillStyle = '#a89e88'; ctx.fillRect(c.x0 - tk, c.y0 - tk, cw + tk * 2, tk); wallFace(ctx, r, c.x0, c.y0, cw, 20); parapet(ctx, r, c.x0 - tk, c.x1 + tk, c.y0 - tk);
  // 옆 성벽: 위에서 비스듬히 보아 윗길과 성가퀴가 보인다.
  for (const [x, outer] of [[c.x0 - tk, 0], [c.x1, tk - 7]]) {
    const top = ctx.createLinearGradient(x, 0, x + tk, 0); top.addColorStop(0, '#b2a892'); top.addColorStop(1, '#948a76'); ctx.fillStyle = top; ctx.fillRect(x, c.y0 - tk, tk, ch + tk);
    for (let i = 0; i < ch / 3; i++) { ctx.fillStyle = `rgba(60,50,34,${r() * 0.2})`; ctx.fillRect(x + r() * tk, c.y0 + r() * ch, 2 + r() * 5, 1.5); }
    for (let y = c.y0 - tk + 4; y < c.y1; y += 23) { if (x > c.x0 && y > DOOR_Y - 60 && y < DOOR_Y + 40) continue; const v = r() * 16; ctx.fillStyle = `rgb(${150 + v},${144 + v},${130 + v})`; ctx.fillRect(x + outer, y, 7, 15); ctx.fillStyle = 'rgba(20,18,14,0.35)'; ctx.fillRect(x + outer, y + 15, 7, 2.5); }
  }
  ctx.fillStyle = 'rgba(8,10,6,0.3)'; ctx.fillRect(c.x1 + tk, c.y0 - 4, 12, ch + wh + tk);
  // 전각: 정전(2층 겹처마)과 좌우 부속 건물.
  hall(ctx, r, c.x0 + cw / 2, c.y0 + 168, 168, 2);
  hall(ctx, r, c.x0 + 84, c.y0 + 300, 104, 1); hall(ctx, r, c.x1 - 92, c.y0 + 412, 116, 1);
  broadleaf(ctx, r, c.x0 + 48, c.y0 + 400, 34, 'elm'); broadleaf(ctx, r, c.x1 - 44, c.y0 + 292, 28, 'oak');
  // 성문: 벽돌로 감싼 문 자리에 나무 인방을 건 네모 문(한대 성문), 그 위 문루.
  ctx.fillStyle = '#7d766a'; ctx.fillRect(c.x1 - 4, DOOR_Y - 34, tk + 10, 68);
  ctx.strokeStyle = 'rgba(30,28,24,0.4)'; ctx.lineWidth = 0.7; for (let y = DOOR_Y - 30; y < DOOR_Y + 34; y += 5) { ctx.beginPath(); ctx.moveTo(c.x1 - 4, y); ctx.lineTo(c.x1 + tk + 6, y); ctx.stroke(); }
  ctx.fillStyle = '#120c08'; ctx.fillRect(c.x1 - 4, DOOR_Y - 19, tk + 10, 38); ctx.fillStyle = '#4a3020'; ctx.fillRect(c.x1 - 4, DOOR_Y - 23, tk + 10, 5);
  storey(ctx, r, c.x1 + tk / 2 + 1, DOOR_Y - 36, 46, 19, 3, false); roof(ctx, r, c.x1 + tk / 2 + 1, DOOR_Y - 67, 76, 21);
  // 앞 성벽: 바깥 면이 크게 보인다.
  ctx.fillStyle = '#a89e88'; ctx.fillRect(c.x0 - tk, c.y1, cw + tk * 2, tk);
  wallFace(ctx, r, c.x0 - tk, c.y1 + tk, cw + tk * 2, wh); parapet(ctx, r, c.x0 - tk, c.x1 + tk, c.y1 + tk);
  ctx.fillStyle = 'rgba(8,10,6,0.32)'; ctx.beginPath(); ctx.moveTo(c.x0 - tk, c.y1 + tk + wh); ctx.lineTo(c.x1 + tk, c.y1 + tk + wh); ctx.lineTo(c.x1 + tk + 26, c.y1 + tk + wh + 12); ctx.lineTo(c.x0 - tk + 20, c.y1 + tk + wh + 12); ctx.fill();
  tower(ctx, r, c.x0 - 10, c.y0 + 24); tower(ctx, r, c.x1 + 12, c.y0 + 24);
  tower(ctx, r, c.x0 - 10, c.y1 + tk + wh + 8); tower(ctx, r, c.x1 + 12, c.y1 + tk + wh + 8);
}
/** 황건 진영의 군막: 거친 천, 버팀줄, 말뚝. */
function tent(ctx: Ctx, x: number, y: number, s: number) {
  ctx.fillStyle = 'rgba(8,12,8,0.26)'; ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s * 0.2 + s * 1.1 * SHX, y - s * 0.1 + s * 1.1 * SHY); ctx.lineTo(x + s + s * 0.5, y + s * 0.3); ctx.lineTo(x + s, y); ctx.fill();
  ctx.strokeStyle = 'rgba(60,50,30,0.8)'; ctx.lineWidth = 0.8; for (const sx of [-1.5, 1.5]) { ctx.beginPath(); ctx.moveTo(x, y - s * 1.05); ctx.lineTo(x + sx * s, y + 2); ctx.stroke(); }
  ctx.fillStyle = '#a08a52'; ctx.beginPath(); ctx.moveTo(x, y - s * 1.1); ctx.lineTo(x - s, y); ctx.lineTo(x + s * 0.15, y + 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6e5e36'; ctx.beginPath(); ctx.moveTo(x, y - s * 1.1); ctx.lineTo(x + s * 0.15, y + 2); ctx.lineTo(x + s, y); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,32,16,0.4)'; ctx.lineWidth = 0.7; for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x, y - s * 1.1); ctx.lineTo(x - s + i * s * 0.25, y + i * 0.4); ctx.stroke(); }
  ctx.fillStyle = '#1e160c'; ctx.beginPath(); ctx.moveTo(x + s * 0.15, y + 2); ctx.lineTo(x + s * 0.3, y - s * 0.5); ctx.lineTo(x + s * 0.5, y + 1); ctx.closePath(); ctx.fill();
}


/** 길 위의 진행 방향 표시: 닳아서 남은 자국처럼 옅게. */
function arrow(ctx: Ctx, x: number, y: number, dx: number, dy: number) {
  const s = 10, tip = { x: x + dx * s * 0.6, y: y + dy * s * 0.6 }, a = { x: x - dx * s * 0.4 - dy * s, y: y - dy * s * 0.4 + dx * s }, b = { x: x - dx * s * 0.4 + dy * s, y: y - dy * s * 0.4 - dx * s };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(64,48,28,0.38)'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(tip.x, tip.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(226,208,170,0.3)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a.x + 1.5, a.y + 2); ctx.lineTo(tip.x + 1.5, tip.y + 2); ctx.lineTo(b.x + 1.5, b.y + 2); ctx.stroke();
}

/** 두 네모가 겹치나. */
const meets = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const grown = (b: Box, by: number): Box => ({ x0: b.x0 - by, y0: b.y0 - by, x1: b.x1 + by, y1: b.y1 + by });
/** 한 방향 빛의 기준 네모(칸): 보통 화면에 보이는 세계쯤. 이 대각선을 따라 따뜻한 빛에서 서늘한 그늘로 넘어간다. */
const LIGHT = { x0: -14, y0: -6, x1: 18, y1: 11 };

/**
 * 전장의 한 네모를 그린다. ctx는 한 칸 = C 좌표계이고 네모의 왼쪽 위가 캔버스 원점에 온다(부르는 쪽이 배율만 건다).
 * 같은 geo면 어느 네모를 그려도 그 자리는 늘 같은 그림이라, 따로 그린 네모들을 붙이면 한 장이 된다.
 * 제너레이터: next()마다 조금씩 그린다. 돌려주는 값이 true면 그때까지 그린 것을 보여 줄 만하다(바닥이 다 깔렸다).
 */
export function* paintMapRegion(ctx: Ctx, geo: MapGeo, rect: MapRect): Generator<boolean> {
  G = { x: 0, y: 0, c: C, cols: geo.gcols, rows: geo.grows, w: geo.gcols * C, h: geo.grows * C };
  RING = { x0: G.x - C / 2, y0: G.y - C / 2, x1: G.x + G.w + C / 2, y1: G.y + G.h + C / 2, w: 70 };
  ENTRY_Y = G.y + geo.entryY * C; DOOR_Y = G.y + geo.doorY * C;
  const tk = 24;
  CASTLE = { x0: Math.round(geo.castle.left * C) + tk, y0: Math.round(geo.castle.top * C) + tk, x1: Math.round(geo.castle.right * C) - tk, y1: Math.round(geo.castle.bottom * C) - tk };
  const b: Box = { x0: rect.x0 * C, y0: rect.y0 * C, x1: rect.x1 * C, y1: rect.y1 * C };
  ctx.save();
  ctx.translate(-b.x0, -b.y0);
  ctx.beginPath(); ctx.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); ctx.clip();
  yield* terrain(ctx, b);
  for (const a of geo.arrows) arrow(ctx, G.x + a.x * C, G.y + a.y * C, a.dx, a.dy);
  if (meets(b, grown({ x0: G.x, y0: G.y, x1: G.x + G.w, y1: G.y + G.h }, 40))) board(ctx, rng(tileSeed(0, 0, 10)));
  yield true;
  const P = { x0: G.x - C, y0: G.y - C, x1: G.x + G.w + C, y1: G.y + G.h + C };
  type Prop = { x: number; y: number; draw: () => void };
  /** 숲(나무·덤불·바위)과 지은 것(성·목책·군막). 지은 것을 먼저 그려 판의 뼈대가 일찍 보이게 한다. */
  const props: Prop[] = [], built: Prop[] = [];
  // tall: 그 자리에 서는 것의 키. 키 큰 나무가 길·목책·성을 가리지 않게 그만큼 더 비운다.
  const blocked = (x: number, y: number, tall = 0) => (x > P.x0 - 40 && x < P.x1 + 46 && y > P.y0 - 60 && y < P.y1 + 34 + tall)
    || (x > CASTLE.x0 - 100 && x < CASTLE.x1 + 80 && y > CASTLE.y0 - 130 && y < CASTLE.y1 + 130 + tall * 0.6)
    || (x > P.x1 && y > ENTRY_Y - 80 && y < ENTRY_Y + 60 + tall);
  /** (x, y)에 선 것이 사방 reach 안에서 이 네모에 닿나(안 닿으면 그리지 않는다). */
  const near = (x: number, y: number, reach: number) => meets(b, { x0: x - reach, y0: y - reach, x1: x + reach, y1: y + reach });
  // 숲은 고르게 뿌리지 않고 잡음이 짙은 곳에 무리 짓는다(숲과 빈터가 생긴다).
  // 칸마다 후보 자리를 뽑는다. 키 큰 나무와 그림자가 이웃 칸으로 넘어오므로 둘레 세 칸의 나무까지 본다.
  const REACH = 3, per = Math.round(C * C / 860);
  for (let ty = rect.y0 - REACH; ty < rect.y1 + REACH; ty++) for (let tx = rect.x0 - REACH; tx < rect.x1 + REACH; tx++) {
    const r = rng(tileSeed(tx, ty, 2));
    for (let i = 0; i < per; i++) {
      const x = (tx + r()) * C, y = (ty + r()) * C, dens = fbm(x / 170 + 5, y / 170 + 11, 3), k = r();
      if (blocked(x, y)) continue;
      // 나무마다 제 난수로 그린다(그리는 순서·네모와 무관하게 같은 나무가 나온다).
      const pr = rng(tileSeed(tx, ty, 20 + i));
      if (dens > 0.5 && k < 0.3) {
        // 수종은 땅마다 무리 짓고(솔밭·잡목 숲), 숲 한가운데일수록 크고 가장자리는 어린 나무다.
        const stand = fbm(x / 260 + 50, y / 260 + 7, 2), t = r(), s = Math.min(1.3, 0.55 + (dens - 0.5) * 3.2 + r() * 0.5), kind = r() < 0.55 ? 'oak' : r() < 0.7 ? 'elm' : 'dry';
        if (blocked(x, y, 80 * s)) continue;
        const conifer = t < sstep(0.42, 0.62, stand) * 0.8 + 0.1, tall = r() < 0.78;
        if (!conifer) { if (near(x, y, 44 * s * 3.3)) props.push({ x, y, draw: () => broadleaf(ctx, pr, x, y, 44 * s, kind) }); }
        else if (tall) { if (near(x, y, 36 * s * 2.4)) props.push({ x, y, draw: () => pine(ctx, pr, x, y, 36 * s) }); }
        else if (near(x, y, 30 * s * 2.6)) props.push({ x, y, draw: () => cypress(ctx, pr, x, y, 30 * s) });
      } else if (k > 0.93) {
        const t = r(), s = r();
        if (near(x, y, 60)) props.push({ x, y, draw: t < 0.5 ? () => shrub(ctx, pr, x, y, 8 + s * 9) : t < 0.6 ? () => reeds(ctx, pr, x, y) : () => rock(ctx, pr, x, y, 6 + s * 11) });
      }
    }
  }
  for (const [dx, dy] of [[96, -88], [164, -58], [108, 106], [184, 136]]) {
    const x = P.x1 + dx, y = ENTRY_Y + dy;
    if (near(x, y, 70)) built.push({ x, y, draw: () => tent(ctx, x, y, 26) });
  }
  if (meets(b, { x0: CASTLE.x0 - 120, y0: CASTLE.y0 - 170, x1: CASTLE.x1 + 120, y1: CASTLE.y1 + 170 })) built.push({ x: CASTLE.x0, y: CASTLE.y1 + 90, draw: () => castle(ctx, rng(tileSeed(0, 0, 11))) });
  // 목책: 위·아래·오른쪽. 적이 들어오는 오른쪽 가운데만 트이고, 왼쪽은 성벽이 막는다.
  const runs: [number, number, number, number, number][] = [
    [P.y0, P.x0, P.y0, P.x1, P.y0], [P.y1, P.x0, P.y1, P.x1, P.y1],
    [P.y0 + 1, P.x1, P.y0 + 8, P.x1, ENTRY_Y - C / 2 - 8], [ENTRY_Y + C / 2 + 9, P.x1, ENTRY_Y + C / 2 + 8, P.x1, P.y1 - 4],
  ];
  runs.forEach(([y, x0, y0, x1, y1], i) => {
    if (meets(b, grown({ x0, y0, x1, y1 }, 80))) built.push({ x: x0, y, draw: () => palisadeRun(ctx, rng(tileSeed(0, 0, 12 + i)), x0, y0, x1, y1) });
  });
  // 위에 선 것부터 그린다. 높이가 같으면 왼쪽부터(어느 네모를 그려도 같은 순서가 되게).
  // 지은 것 둘레에는 나무가 서지 않아(blocked) 숲보다 먼저 그려도 겹침이 어긋나지 않는다.
  const byDepth = (p: Prop, q: Prop) => p.y - q.y || p.x - q.x;
  for (const p of built.sort(byDepth)) { p.draw(); yield false; }
  if (built.length) yield true;
  for (const [i, p] of props.sort(byDepth).entries()) { p.draw(); if (i % 4 === 3) yield false; }
  // 한 방향 빛: 왼쪽 위는 따뜻하게, 오른쪽 아래는 서늘하게.
  const lg = ctx.createLinearGradient(LIGHT.x0 * C, LIGHT.y0 * C, LIGHT.x1 * C, LIGHT.y1 * C); lg.addColorStop(0, 'rgba(255,226,160,0.12)'); lg.addColorStop(0.5, 'rgba(255,226,160,0)'); lg.addColorStop(1, 'rgba(10,20,34,0.22)');
  ctx.fillStyle = lg; ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  ctx.restore();
}
