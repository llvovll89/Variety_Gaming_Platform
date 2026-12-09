import { CASTLE_D, COLS, ENEMIES, ENEMY_TIERS, EVENTS, GRADES, LAP, lookStar, MAX_GRADE, PATH_TILES, pathPoint, ROLES, ROWS, SKILLS, SPAWN_LEAD, ULTIMATES, unitColor, type Role, type SkillDef } from './data';
import { enemyPos, FX_SKILL_LIFE, gridIndex, type Analysis, type Enemy, type RunState, type Unit } from './engine';
import { ENEMY_LOOKS, enemyStar, LOOKS, type Look } from './looks';
import { hasPortrait, isPainted, portraitFrame, portraitLoading, sheetBust, sheetDensity, sheetFps, sheetFrame, sheetFrames, sheetHeadTop, sheetLoading, sheetPending, sheetReady, whenSheet, type SheetAnim } from './art';
import { BUST, FEET_Y, FLAG_GLYPH, FLAG_GLYPH_MOUNTED, HEAD_TOP, sprite, SPRITE_H, SPRITE_W, type Frame } from './sprites';

/**
 * 24×24 도트 타일 전장. 가운데 7×5 진지, 그 둘레를 한 겹으로 감는 흙길(바깥쪽에 목책), 왼쪽에 성.
 * 90년대 SRPG 전장 지도의 결을 따른다: 빛은 왼쪽 위에서 오고, 풀·흙은 4×4 체크 디더로 짙고 옅은 얼룩을 섞고,
 * 숲은 둥근 활엽수를 무리 지어 겹쳐 심고, 성은 비스듬히 내려다본 성벽(윗면과 앞면)과 기와 문루로 짓는다.
 * 원작 지도를 베끼지 않고 장르의 시점·명암만 따른다.
 * 세계를 작은 캔버스에 그리고 화면에서 키운다(번짐 없이). 글자(깃발 한자, 등급표, 이름, 숫자)만 화면 해상도로 덧쓴다.
 * 좌표: "격자 좌표"는 진지 왼쪽 위가 (0,0)인 칸 단위. 길은 -0.5와 COLS+0.5(ROWS+0.5) 위를 지난다.
 */
const T = 24;
/**
 * 전장 캔버스 배율: 판에 있는(또는 끄는) 시트 장수 중 가장 촘촘한 시트에 맞춘다(없으면 1).
 * 화면 화소보다 지나치게 촘촘하면 줄이며 화소가 빠지므로 cap(화면 화소/전장 칸, 최소 2)을 넘지 않는다.
 * 채색 시트(6배)가 있어도 3을 넘으면 3의 배수(3·6)로만 올린다: 4·5배 캔버스에서는 3배 도트 시트가 고르지 않게 늘어난다.
 */
const resOf = (s: Pick<RunState, 'grid'>, cap: number, drag?: { id: string; grade: number }) => {
  let res = 1;
  for (const u of [...s.grid, drag]) if (u && sheetReady(u.id, lookStar(u.grade))) res = Math.max(res, sheetDensity(u.id));
  res = Math.min(res, cap);
  return res > 3 ? Math.floor(res / 3) * 3 : res;
};
/** 시트 한 프레임을 dw×dh 자리에 그린다. 그리는 곳보다 시트가 촘촘하면(3배 시트를 2배 캔버스에) 화소가 빠지지 않게 부드럽게 줄인다. */
function blit(ctx: Ctx, f: NonNullable<ReturnType<typeof sheetFrame>>, dx: number, dy: number, dw: number, dh: number) {
  // 따로 그린 도트는 프레임이 칸보다 넓을 수 있다(내지른 창): 칸 가운데에 맞춰 좌우로 넓혀 그린다.
  const wide = f.sw / (SPRITE_W * f.density), x = dx - (dw * (wide - 1)) / 2, w = dw * wide;
  const m = ctx.getTransform(), scale = Math.hypot(m.a, m.b) * (w / f.sw);
  const smooth = scale < 0.99;
  if (smooth) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
  ctx.drawImage(f.img, f.sx, f.sy, f.sw, f.sh, x, dy, w, dh);
  if (smooth) ctx.imageSmoothingEnabled = false;
}
const INK = '#1b1512';
const SERIF = "'Nanum Myeongjo', Batang, serif";
const PIXEL = "Galmuri11, 'Nanum Myeongjo', sans-serif";
/** 진지 둘레의 길 폭(칸). 판 = 진지 + 사방 PAD칸. */
const PAD = 1;
const BOARD_W = COLS + PAD * 2;
const BOARD_H = ROWS + PAD * 2;
/** 성의 너비(칸). 넓은 화면은 성을 CASTLE_SHOW칸까지 보여 준다. */
const CASTLE_W = 4;
const CASTLE_SHOW = 3;
/** 판 오른쪽 황건 진영(막사와 들어오는 길)에 두는 땅의 너비(칸). */
const CAMP_W = 5;
/** 진영에서 들어오는 길이 지나는 줄(진지 격자 y). 순환로 들어서는 자리(pathPoint(0))와 같다. */
const ENTRY_ROW = Math.floor(pathPoint(0).y);

export interface View {
  w: number; h: number; scale: number; cols: number; rows: number;
  /** 길 고리 왼쪽 위 타일(세계 타일 좌표). */
  bx: number; by: number;
  offX: number; offY: number;
  /** 실제로 적용된 끌어 옮김(화면 화소). 세계 밖이 보이지 않게 줄인 뒤의 값이다. */
  panX: number; panY: number;
}

/** 확대·축소와 끌어 옮김. zoom 1은 판이 화면에 꼭 맞는 크기, pan은 화면 화소. */
export interface Camera { zoom: number; panX: number; panY: number }
export const NO_CAMERA: Camera = { zoom: 1, panX: 0, panY: 0 };
export const ZOOM_MIN = 0.7;
export const ZOOM_MAX = 2.5;

/** 배율: 3배 이상은 정수, 2~3배는 1/4 단위. 그보다 작으면(휴대폰) 판이 화면 폭에 꽉 차도록 끊지 않는다. */
const fitScale = (w: number, h: number, show: number) => {
  const s = Math.min(w / ((BOARD_W + show + 0.3) * T), h / ((BOARD_H + 1) * T));
  return s >= 3 ? Math.floor(s) : s >= 2 ? Math.floor(s * 4) / 4 : Math.max(0.6, s);
};
/** 확대한 배율은 2배 이상이면 1/4 단위로 맞춰 도트가 고르게 커지게 한다. */
const snapScale = (s: number) => (s >= 2 ? Math.round(s * 4) / 4 : s);
/** 좁은 화면에서 성을 다 보이려 하면 진지 칸이 손가락보다 작아진다. 그때는 성문 쪽만 남기고 성 왼쪽을 화면 밖으로 민다. */
const CASTLE_PEEK = 0.6;

export function viewOf(w: number, h: number, cam: Camera = NO_CAMERA): View {
  let show = CASTLE_SHOW, fit = fitScale(w, h, show);
  if (fit < 2 && fitScale(w, h, CASTLE_PEEK) > fit) { show = CASTLE_PEEK; fit = fitScale(w, h, show); }
  const scale = cam.zoom === 1 ? fit : snapScale(fit * cam.zoom);
  // 세계는 가장 멀리 물러난 배율에 맞춰 넉넉히 짓는다(확대·축소할 때 지도를 다시 짓지 않고, 끌어 옮길 여유도 생긴다).
  const least = fit * ZOOM_MIN;
  let cols = Math.ceil(w / (T * least)) + 3, rows = Math.ceil(h / (T * least)) + 3;
  // 성 왼쪽과 판 오른쪽(황건 진영)에 늘 땅이 있도록 판을 민다. 세계가 화면보다 커도 된다.
  const bx = Math.max(CASTLE_W + 2, Math.round(cols / 2 - BOARD_W / 2 + show / 2));
  const by = Math.max(3, Math.round(rows / 2 - BOARD_H / 2));
  cols = Math.max(cols, bx + BOARD_W + CAMP_W); rows = Math.max(rows, by + BOARD_H + 3);
  // 보일 부분(판 + 성의 show칸)이 화면 가운데에 오도록 세계를 민 뒤 끌어 옮긴 만큼 더 민다. 세계 끝이 화면 안으로 들어오지 않게 막는다.
  const baseX = Math.round(w / 2 - (bx + BOARD_W / 2 - show / 2) * T * scale), baseY = Math.round(h / 2 - (by + BOARD_H / 2) * T * scale);
  const clamp = (off: number, screen: number, world: number) => (world <= screen ? Math.round((screen - world) / 2) : Math.min(0, Math.max(screen - world, off)));
  const offX = clamp(baseX + Math.round(cam.panX), w, cols * T * scale), offY = clamp(baseY + Math.round(cam.panY), h, rows * T * scale);
  return { w, h, scale, cols, rows, bx, by, offX, offY, panX: offX - baseX, panY: offY - baseY };
}

/** 화면 점(px, py)을 붙잡은 채 factor배 확대·축소한 카메라. */
export function zoomAt(w: number, h: number, cam: Camera, factor: number, px = w / 2, py = h / 2): Camera {
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, cam.zoom * factor));
  if (zoom === cam.zoom) return cam;
  const before = viewOf(w, h, cam);
  const wx = (px - before.offX) / before.scale, wy = (py - before.offY) / before.scale;
  const flat = viewOf(w, h, { zoom, panX: 0, panY: 0 });
  const base = { x: flat.offX - flat.panX, y: flat.offY - flat.panY };
  const next = viewOf(w, h, { zoom, panX: px - wx * flat.scale - base.x, panY: py - wy * flat.scale - base.y });
  return { zoom, panX: next.panX, panY: next.panY };
}

/** 끌어 옮긴 카메라(세계 밖으로 넘치지 않게 줄인 값). */
export function panBy(w: number, h: number, cam: Camera, dx: number, dy: number): Camera {
  const v = viewOf(w, h, { ...cam, panX: cam.panX + dx, panY: cam.panY + dy });
  return { zoom: cam.zoom, panX: v.panX, panY: v.panY };
}

/** 격자 좌표 → 세계 화소. */
const gx = (v: View, x: number) => (v.bx + PAD + x) * T;
const gy = (v: View, y: number) => (v.by + PAD + y) * T;
const sx = (v: View, x: number) => v.offX + x * v.scale;
const sy = (v: View, y: number) => v.offY + y * v.scale;

/** 격자 칸의 화면 사각형(캔버스 기준 CSS 화소). 툴팁을 장수 머리 위에 띄울 때 쓴다. */
export function cellBox(v: View, r: number, c: number) {
  return { x: sx(v, gx(v, c)), y: sy(v, gy(v, r)), size: T * v.scale };
}

export function cellAt(v: View, x: number, y: number): { r: number; c: number } | null {
  const c = Math.floor((x - v.offX) / v.scale / T) - v.bx - PAD;
  const r = Math.floor((y - v.offY) / v.scale / T) - v.by - PAD;
  return r >= 0 && r < ROWS && c >= 0 && c < COLS ? { r, c } : null;
}

// ───────────────────────── 화소 도구 ─────────────────────────

const hash = (x: number, y: number, s: number) => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
type Ctx = CanvasRenderingContext2D;
function dot(ctx: Ctx, x: number, y: number, c: string) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
function rect(ctx: Ctx, x: number, y: number, w: number, h: number, c: string) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function stamp(ctx: Ctx, rows: readonly string[], ox: number, oy: number, pal: Record<string, string>) {
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') dot(ctx, ox + x, oy + y, pal[row[x]]); });
}
function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, c: string) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), stx = x0 < x1 ? 1 : -1, sty = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let g = 0; g < 3000; g++) {
    dot(ctx, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += stx; }
    if (e2 <= dx) { err += dx; y0 += sty; }
  }
}
/** 그림자처럼 반쯤 비치게 칠한다. */
function shade(ctx: Ctx, x: number, y: number, w: number, h: number, alpha: number, c = '#1a1206') {
  ctx.globalAlpha = alpha; rect(ctx, x, y, w, h, c); ctx.globalAlpha = 1;
}

/** 부드러운 값 잡음: cell 화소 간격의 격자점에 난수를 두고 사이를 매끄럽게 잇는다(풀밭의 짙고 옅은 얼룩). */
function vnoise(x: number, y: number, seed: number, cell: number) {
  const ix = Math.floor(x / cell), iy = Math.floor(y / cell);
  const fx = x / cell - ix, fy = y / cell - iy;
  const u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 0~1 값을 색 단계 하나로. 단과 단 사이는 4×4 체크 디더로 섞여 옛 도트 지도의 결이 난다. */
const tone = (v: number, x: number, y: number, n: number) =>
  Math.max(0, Math.min(n - 1, Math.round(v * (n - 1) + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.95)));
const rgb = (hex: string) => { const n = parseInt(hex.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255] as const; };

// ───────────────────────── 땅 ─────────────────────────

/** 땅 색. 어두운 쪽부터. 풀은 노란 기 도는 연두, 흙길은 밝은 황토, 진지는 다진 붉은 흙. */
const GRASS = ['#466c2c', '#557c32', '#668c38', '#789d40', '#8cae4c'].map(rgb);
const ROAD = ['#94744a', '#a88758', '#bb9a66', '#cbac76', '#dabd88'].map(rgb);
const CAMP = ['#5a4430', '#664e36', '#72583c', '#7e6244'].map(rgb);
const WATER = ['#29507e', '#33608f', '#3f71a1', '#5a8cbc', '#8ab4dc'].map(rgb);
type Ground = 'grass' | 'road' | 'camp' | 'water';

/** 세계 타일의 땅: 진지, 길(고리와 오른쪽 황건 진영에서 들어오는 길), 아래쪽 물, 나머지 풀. */
function groundOf(v: View, road: Set<string>, tx: number, ty: number): Ground {
  if (tx < 0 || ty < 0 || tx >= v.cols || ty >= v.rows) return 'grass';
  const i = tx - v.bx - PAD, j = ty - v.by - PAD;
  if (i >= 0 && i < COLS && j >= 0 && j < ROWS) return 'camp';
  // 오른쪽 황건 진영에서 고리 오른쪽 가운데로 들어오는 길(세계 오른쪽 끝까지).
  if (road.has(`${i},${j}`) || (j === ENTRY_ROW && i > COLS)) return 'road';
  if (ty >= v.rows - 2 && (i < -2 || i > COLS + 1 || ty >= v.rows - 1)) return 'water';
  return 'grass';
}

/** 땅을 한 화소씩 칠한다(ImageData). 흙길 가장자리는 풀이 들쭉날쭉 파고들고, 길에는 바퀴 자국이 난다. */
function paintGround(ctx: Ctx, v: View) {
  const W = v.cols * T, H = v.rows * T;
  const road = new Set(PATH_TILES.map(p => `${p.x},${p.y}`));
  const kinds: Ground[] = [];
  for (let ty = 0; ty < v.rows; ty++) for (let tx = 0; tx < v.cols; tx++) kinds.push(groundOf(v, road, tx, ty));
  const kindAt = (tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= v.cols || ty >= v.rows ? 'grass' : kinds[ty * v.cols + tx]);
  const img = ctx.createImageData(W, H);
  const out = img.data;
  for (let ty = 0; ty < v.rows; ty++) for (let tx = 0; tx < v.cols; tx++) {
    const k = kindAt(tx, ty);
    // 길: 풀과 맞닿은 변(위·오른쪽·아래·왼쪽)과, 바퀴 자국이 나는 방향.
    const open = [kindAt(tx, ty - 1), kindAt(tx + 1, ty), kindAt(tx, ty + 1), kindAt(tx - 1, ty)].map(n => n === 'grass' || n === 'water');
    const across = kindAt(tx - 1, ty) === 'road' || kindAt(tx + 1, ty) === 'road';
    const along = kindAt(tx, ty - 1) === 'road' || kindAt(tx, ty + 1) === 'road';
    for (let py = 0; py < T; py++) for (let px = 0; px < T; px++) {
      const x = tx * T + px, y = ty * T + py;
      let c: readonly [number, number, number];
      let g = k;
      if (g === 'road') {
        const edge = [py, T - 1 - px, T - 1 - py, px];
        for (let e = 0; e < 4; e++) if (open[e] && edge[e] < 1.5 + vnoise(x, y, 40 + e, 5) * 3.2) g = 'grass';
      }
      if (g === 'grass') {
        const n = 0.55 * vnoise(x, y, 1, 46) + 0.3 * vnoise(x, y, 2, 13) + 0.15 * hash(x, y, 3);
        c = GRASS[tone(n, x, y, GRASS.length)];
      } else if (g === 'road') {
        let n = 0.45 * vnoise(x, y, 4, 15) + 0.25 * vnoise(x, y, 5, 5) + 0.3 * hash(x, y, 6);
        // 바퀴 자국: 길 방향으로 두 줄, 군데군데 끊긴다. 모퉁이(두 방향 다 길)는 자국이 없다.
        const rut = across !== along && (across ? py === 8 || py === 15 : px === 8 || px === 15);
        if (rut && hash(across ? x >> 2 : y >> 2, tx * 7 + ty, 7) < 0.75) n -= 0.32;
        c = ROAD[tone(n, x, y, ROAD.length)];
      } else if (g === 'camp') {
        // 다진 흙. 칸마다 왼쪽·위는 밝은 턱, 오른쪽·아래는 어두운 골이라 격자가 읽힌다.
        const n = 0.5 * vnoise(x, y, 8, 9) + 0.5 * hash(x, y, 9);
        c = CAMP[tone(n, x, y, CAMP.length)];
        // 2026-12-09: 턱·골을 바탕 흙빛 쪽으로 30% 섞어 대비를 낮췄다(인물이 격자선보다 먼저 읽히게).
        if (px === 0 || py === 0) c = rgb('#886d50');
        if (px === T - 1 || py === T - 1) c = rgb('#4a3825');
      } else {
        // 물: 가로로 길게 늘인 잡음이 물결이 된다. 윗변은 흙 둑.
        const n = 0.6 * vnoise(x * 0.35, y * 2, 10, 6) + 0.4 * hash(x, y, 11);
        c = WATER[tone(n, x, y, WATER.length)];
        if (kindAt(tx, ty - 1) !== 'water' && py < 3) c = py === 2 ? rgb('#6a5634') : ROAD[tone(hash(x, y, 12), x, y, 3) + 1];
      }
      const o = (y * W + x) * 4;
      out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return kindAt;
}

/** 풀 포기와 들꽃(땅 위 작은 장식). */
function grassTufts(ctx: Ctx, x0: number, y0: number) {
  for (let i = 0; i < 3; i++) {
    if (hash(x0, y0, 20 + i) > 0.7) continue;
    const tx = x0 + 2 + Math.floor(hash(x0, y0, 23 + i) * 19), ty = y0 + 4 + Math.floor(hash(x0, y0, 26 + i) * 17);
    dot(ctx, tx, ty, '#3d6127'); dot(ctx, tx + 2, ty, '#3d6127'); dot(ctx, tx + 1, ty, '#466c2c');
    dot(ctx, tx + 1, ty - 1, '#97b858'); dot(ctx, tx, ty - 1, '#7ea646'); dot(ctx, tx + 2, ty - 2, '#a8c466');
  }
  if (hash(x0, y0, 30) < 0.07) {
    const fx = x0 + 4 + Math.floor(hash(x0, y0, 31) * 16), fy = y0 + 4 + Math.floor(hash(x0, y0, 32) * 16);
    const fc = hash(x0, y0, 33) < 0.5 ? '#f0dc7a' : '#e8a0b4';
    dot(ctx, fx, fy, fc); dot(ctx, fx + 2, fy + 1, fc); dot(ctx, fx + 1, fy + 2, '#f6f0d8');
  }
}

/** 길 위의 방향 표시: 다져진 흙에 패인 갈매기 무늬가 걷는 쪽을 가리킨다. */
function chevrons(ctx: Ctx, v: View) {
  for (let d = 2.5; d < LAP; d += 4) {
    const p = pathPoint(d), a = pathPoint(d - 0.7), b = pathPoint(d + 0.7);
    // 모퉁이는 건너뛴다(앞뒤 방향이 다르다).
    if (Math.abs((p.x - a.x) - (b.x - p.x)) > 0.01 || Math.abs((p.y - a.y) - (b.y - p.y)) > 0.01) continue;
    const dx = Math.sign(b.x - p.x), dy = Math.sign(b.y - p.y);
    const cx = gx(v, p.x), cy = gy(v, p.y);
    for (let k = -3; k <= 3; k++) {
      const back = Math.abs(k);
      const x = cx + dx * (2 - back) + dy * k, y = cy + dy * (2 - back) - dx * k;
      dot(ctx, x, y, '#7a5a34'); dot(ctx, x + dy, y - dx, '#7a5a34'); dot(ctx, x, y + 1, '#e2c898');
    }
  }
}

/**
 * 목책: 길 바깥쪽에 박은 말뚝 울타리. 위·오른쪽·아래를 두르고, 적이 들어오는 오른쪽 가운데만 트여 있다. 왼쪽은 성벽이 막는다.
 * 가로 목책은 말뚝 앞면이, 세로 목책은 말뚝 머리가 줄지어 보인다.
 */
function palisade(ctx: Ctx, v: View) {
  const hRun = (y: number, x0: number, x1: number) => {
    shade(ctx, x0, y + 1, x1 - x0, 3, 0.3);
    rect(ctx, x0, y - 7, x1 - x0, 9, '#3a2412');
    for (let x = x0 + 1; x < x1 - 1; x += 3) {
      rect(ctx, x, y - 6, 2, 7, '#9a6a38'); dot(ctx, x, y - 6, '#d8aa66'); dot(ctx, x, y - 5, '#c08a50'); dot(ctx, x + 1, y - 2, '#6a4422');
    }
    rect(ctx, x0, y - 3, x1 - x0, 1, '#5a3a1c');
  };
  const vRun = (x: number, y0: number, y1: number) => {
    shade(ctx, x + 2, y0, 3, y1 - y0, 0.3);
    rect(ctx, x - 2, y0, 4, y1 - y0, '#3a2412');
    for (let y = y0; y < y1; y += 3) { rect(ctx, x - 1, y, 2, 2, '#9a6a38'); dot(ctx, x - 1, y, '#d8aa66'); }
  };
  hRun(gy(v, -1), gx(v, -1), gx(v, COLS + 1) + 1);
  hRun(gy(v, ROWS + 1), gx(v, -1), gx(v, COLS + 1) + 1);
  vRun(gx(v, COLS + 1), gy(v, -1), gy(v, ENTRY_ROW));
  vRun(gx(v, COLS + 1), gy(v, ENTRY_ROW + 1), gy(v, ROWS + 1));
}

/** 진지 둘레의 낮은 흙둑(진지와 길 사이). */
function campBank(ctx: Ctx, v: View) {
  const x0 = gx(v, 0), y0 = gy(v, 0), w = COLS * T, h = ROWS * T;
  rect(ctx, x0 - 2, y0 - 2, w + 4, 1, '#c4a676'); rect(ctx, x0 - 2, y0 - 1, w + 4, 1, '#6a5232');
  rect(ctx, x0 - 2, y0, 1, h, '#c4a676'); rect(ctx, x0 - 1, y0, 1, h, '#6a5232');
  rect(ctx, x0 - 2, y0 + h, w + 4, 2, '#4e3c24'); rect(ctx, x0 + w, y0, 2, h, '#4e3c24');
}

// ───────────────────────── 나무·바위·막사 ─────────────────────────

const LEAF = ['#1d3a1e', '#2a4f25', '#3a652d', '#518038', '#6f9c46'];
/** 둥근 활엽수: 빛이 왼쪽 위에서 들어 잎 덩어리가 공처럼 부푼다. 가장자리는 잡음으로 들쭉날쭉. */
function roundTree(ctx: Ctx, cx: number, base: number, r: number, seed: number) {
  const cy = base - r - 3;
  rect(ctx, cx - 1, base - 5, 2, 5, '#5a3a20'); dot(ctx, cx, base - 5, '#3e2814'); dot(ctx, cx, base - 1, '#3e2814');
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    const rr = r + (vnoise(x + seed * 9, y, seed, 3) - 0.5) * 2.2;
    const d = Math.hypot(x, y * 1.08);
    if (d > rr) continue;
    const light = (-x * 0.55 - y * 0.85) / r * 0.5 + 0.45 - (d / rr) * 0.12 + (hash(x, y, seed) - 0.5) * 0.18;
    const k = tone(Math.max(0, Math.min(1, light)), x, y, LEAF.length);
    dot(ctx, cx + x, cy + y, d > rr - 1 && k > 1 ? LEAF[k - 1] : LEAF[k]);
  }
}
const PINE = [
  '.......kk.......', '......kggk......', '.....kgggGk.....', '......kgGk......', '.....kgggGGk....', '....kggggGGGk...',
  '.....kggggGk....', '....kgggggGGk...', '...kggggggGGGk..', '....kggggggGk...', '...kgggggggGGk..', '..kgggggggggGGk.',
  '.kkkkkkkkkkkkkkk', '.......kbk......', '.......kbk......', '.......kkk......',
];
function pine(ctx: Ctx, x: number, y: number) { stamp(ctx, PINE, x, y, { k: '#1a321c', g: '#3a6a34', G: '#24452a', b: '#5a3a22' }); }
const ROCK = ['...kkkk...', '..kwwggk..', '.kwgggggk.', 'kwggggggGk', 'kgggggGGGk', '.kGGGGGGk.', '..kkkkkk..'];
function rock(ctx: Ctx, x: number, y: number) { shade(ctx, x + 2, y + 6, 10, 2, 0.25); stamp(ctx, ROCK, x, y, { k: '#4a443c', w: '#d8d0c0', g: '#aaa294', G: '#7a7266' }); }
const TENT = [
  '..........r.........', '..........kk........', '.........kwwk.......', '........kwwwwk......', '.......kwwwwwwk.....', '......kwwwkwwwwk....',
  '.....kwwwkkkwwwwk...', '....kwwwwkkkwwwwwk..', '...kwwwwwkkkwwwwwwk.', '..kwwwwwwkkkwwwwwwwk', '..kkkkkkkkkkkkkkkkkk',
];
function tent(ctx: Ctx, x: number, y: number, cloth: string, flag: string) {
  shade(ctx, x + 4, y + 10, 18, 3, 0.25);
  stamp(ctx, TENT, x, y, { k: '#5a4026', w: cloth, r: flag }); dot(ctx, x + 11, y, flag); dot(ctx, x + 12, y, flag);
}
/** 누런 깃발(황건 진영). */
function yellowFlag(ctx: Ctx, x: number, y: number) {
  rect(ctx, x, y, 1, 16, '#5a3a20');
  for (let i = 0; i < 7; i++) rect(ctx, x + 1 + i, y + 1 + (i > 3 ? 1 : 0), 1, 7, i === 6 ? '#b8901a' : '#efc21a');
  rect(ctx, x + 1, y + 1, 6, 1, '#fff0a0');
}

// ───────────────────────── 성 ─────────────────────────

/** 성의 화소 테두리: 오른쪽 성벽은 길 왼쪽 변에 붙고, 위아래로 진지를 감쌀 만큼 길다. */
function castleBox(v: View) {
  const right = v.bx * T - 2;
  return { left: right - CASTLE_W * T, right, top: gy(v, -0.7), bottom: gy(v, ROWS + 0.7), doorY: gy(v, pathPoint(CASTLE_D).y) };
}

/** 벽돌 앞면: 위는 밝은 갓돌, 아래로 갈수록 그늘. */
function brickFace(ctx: Ctx, x: number, y: number, w: number, h: number) {
  rect(ctx, x, y, w, h, '#a59a82');
  for (let yy = y + 3; yy < y + h; yy += 4) {
    rect(ctx, x, yy, w, 1, '#857a64');
    for (let xx = x + ((yy - y) % 8 === 3 ? 0 : 4); xx < x + w; xx += 8) rect(ctx, xx, yy - 3, 1, 3, '#857a64');
  }
  rect(ctx, x, y, w, 1, '#c8bea6'); shade(ctx, x, y + h - 3, w, 3, 0.25);
}
/** 성벽 윗면(걷는 길). 바깥 가장자리에 성가퀴를 세운다. side = 성가퀴가 서는 쪽. */
function wallTop(ctx: Ctx, x: number, y: number, w: number, h: number, side: 'n' | 's' | 'e' | 'w') {
  rect(ctx, x, y, w, h, '#c9c0a8');
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (hash(xx, yy, 50) < 0.12) dot(ctx, xx, yy, '#b4ab94');
  if (side === 'n' || side === 's') {
    const my = side === 'n' ? y : y + h - 3;
    for (let xx = x; xx < x + w - 2; xx += 5) { rect(ctx, xx, my, 3, 3, '#e4ddc8'); rect(ctx, xx, my + 3, 3, 1, '#857c68'); dot(ctx, xx + 3, my + 1, '#9a917c'); }
  } else {
    const mx = side === 'w' ? x : x + w - 3;
    for (let yy = y; yy < y + h - 2; yy += 5) { rect(ctx, mx, yy, 3, 3, '#e4ddc8'); rect(ctx, mx, yy + 3, 3, 1, '#857c68'); dot(ctx, mx + 3, yy + 1, '#9a917c'); }
  }
}
/** 기와지붕: 위에서 비스듬히 본 우진각 지붕. 처마 끝이 살짝 들린다. */
function roof(ctx: Ctx, cx: number, top: number, w: number, h: number) {
  for (let i = 0; i < h; i++) {
    const half = Math.round(w / 2 - (h - 1 - i) * 1.2);
    const row = i === h - 1 ? '#2a303c' : i === 0 ? '#36404e' : i % 2 ? '#4c586c' : '#56637a';
    rect(ctx, cx - half, top + i, half * 2, 1, row);
    if (i > 0 && i < h - 1) for (let x = cx - half + 2; x < cx + half; x += 3) dot(ctx, x, top + i, '#3e485a');
  }
  const half = Math.round(w / 2);
  dot(ctx, cx - half - 1, top + h - 3, '#56637a'); dot(ctx, cx + half, top + h - 3, '#56637a');
  rect(ctx, cx - Math.round(w / 2 - (h - 1) * 1.2), top, Math.round(w - (h - 1) * 2.4), 1, '#7a869c');
}
/** 전각 한 채: 흰 벽에 붉은 기둥, 그 위 기와지붕. (cx, base)는 앞 기단 가운데. */
function hall(ctx: Ctx, cx: number, base: number, w: number) {
  shade(ctx, cx - w / 2 + 3, base, w, 3, 0.3);
  rect(ctx, cx - w / 2 - 1, base - 2, w + 2, 2, '#8e8670');
  rect(ctx, cx - w / 2, base - 10, w, 8, '#e6dcc6');
  for (let x = cx - w / 2 + 1; x < cx + w / 2; x += 5) rect(ctx, x, base - 10, 2, 8, '#a2322a');
  rect(ctx, cx - 3, base - 8, 6, 6, '#5a3a22');
  roof(ctx, cx, base - 10 - Math.round(w * 0.32), w + 10, Math.round(w * 0.32) + 1);
}

/** 성: 사방 성벽(윗면 + 남쪽 앞면), 안뜰의 전각, 오른쪽 성벽 가운데 문루와 성문. 성문은 길 왼쪽 변을 향한다. */
function castle(ctx: Ctx, v: View) {
  const { left, right, top, bottom, doorY } = castleBox(v);
  const wt = 10, face = 14;
  // 그림자(빛이 왼쪽 위에서): 오른쪽과 아래로 진다.
  shade(ctx, right, top + 6, 4, bottom - top + face - 4, 0.3);
  shade(ctx, left + 6, bottom + face, right - left - 2, 4, 0.3);
  // 안뜰: 다진 흙과 판석 길.
  for (let y = top + wt; y < bottom; y++) for (let x = left + wt; x < right - wt; x++) {
    const n = 0.6 * vnoise(x, y, 51, 7) + 0.4 * hash(x, y, 52);
    dot(ctx, x, y, ['#9c8460', '#ab936c', '#b9a27a'][tone(n, x, y, 3)]);
  }
  rect(ctx, left + wt, doorY - 4, right - left - wt * 2, 9, '#c4b494');
  for (let x = left + wt; x < right - wt; x += 6) rect(ctx, x, doorY - 4, 1, 9, '#a29072');
  // 북쪽 성벽 안쪽 앞면(안뜰에서 보이는 면).
  brickFace(ctx, left + wt, top + wt, right - left - wt * 2, 8);
  // 전각: 본전과 행랑.
  const mid = Math.round((left + right) / 2);
  hall(ctx, mid - 4, top + Math.round((doorY - top) * 0.62), 44);
  hall(ctx, mid - 8, bottom - 22, 34);
  roundTree(ctx, left + wt + 9, doorY + 22, 6, 3);
  roundTree(ctx, right - wt - 12, top + 40, 5, 4);
  // 성벽 윗면 넷.
  wallTop(ctx, left, top, right - left, wt, 'n');
  wallTop(ctx, left, top, wt, bottom - top, 'w');
  wallTop(ctx, right - wt, top, wt, bottom - top, 'e');
  wallTop(ctx, left, bottom - wt, right - left, wt, 's');
  // 남쪽 성벽 바깥 앞면과 모서리 각루.
  brickFace(ctx, left, bottom, right - left, face);
  for (const [cx, cy] of [[left + 5, top + 5], [right - 5, top + 5], [left + 5, bottom - 5], [right - 5, bottom - 5]]) {
    rect(ctx, cx - 7, cy - 7, 14, 14, '#d4cbb4'); rect(ctx, cx - 7, cy + 7, 14, 4, '#958b74');
    roof(ctx, cx, cy - 12, 16, 7);
  }
  // 성문: 오른쪽 성벽을 꿰뚫는 문길, 활짝 연 나무 문짝, 그 위 두 층 문루.
  rect(ctx, right - wt - 2, doorY - 6, wt + 2, 12, '#2a1a10');
  rect(ctx, right - wt - 2, doorY - 6, wt + 2, 1, '#1a0f08');
  rect(ctx, right - 2, doorY - 8, 2, 3, '#6a4426'); rect(ctx, right - 2, doorY + 5, 2, 3, '#6a4426');
  dot(ctx, right - 1, doorY - 7, '#e2b04a'); dot(ctx, right - 1, doorY + 6, '#e2b04a');
  const gw = 30, gbase = doorY - 8;
  rect(ctx, right - wt - 12, gbase - 4, gw - 4, 4, '#958b74');
  rect(ctx, right - wt - 10, gbase - 14, gw - 8, 10, '#e6dcc6');
  for (let x = right - wt - 9; x < right - wt - 10 + gw - 8; x += 5) rect(ctx, x, gbase - 14, 2, 10, '#a2322a');
  roof(ctx, right - wt - 10 + (gw - 8) / 2, gbase - 24, gw + 4, 10);
  rect(ctx, right - wt - 6, gbase - 30, gw - 16, 6, '#e6dcc6');
  for (let x = right - wt - 5; x < right - wt - 6 + gw - 16; x += 4) rect(ctx, x, gbase - 30, 1, 6, '#a2322a');
  roof(ctx, right - wt - 6 + (gw - 16) / 2, gbase - 37, gw - 6, 7);
}

let mapCache: { key: string; canvas: HTMLCanvasElement } | null = null;

function buildMap(v: View): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = v.cols * T; canvas.height = v.rows * T;
  const ctx = canvas.getContext('2d')!;
  const kindAt = paintGround(ctx, v);
  const cb = castleBox(v);
  const entryY = v.by + PAD + ENTRY_ROW;
  /** 나무를 심지 않는 곳: 판과 그 둘레 한 칸, 성과 그 둘레, 황건 진영과 들어오는 길. */
  const clear = (tx: number, ty: number) =>
    (tx >= v.bx - 1 && tx <= v.bx + BOARD_W && ty >= v.by - 1 && ty <= v.by + BOARD_H)
    || (tx * T + T > cb.left - T && tx * T < cb.right + T && ty * T + T > cb.top - T * 2.2 && ty * T < cb.bottom + T * 1.2)
    || (tx >= v.bx + BOARD_W && ty >= entryY - 3 && ty <= entryY + 3);
  for (let ty = 0; ty < v.rows; ty++) for (let tx = 0; tx < v.cols; tx++) if (kindAt(tx, ty) === 'grass') grassTufts(ctx, tx * T, ty * T);
  chevrons(ctx, v);
  campBank(ctx, v);
  palisade(ctx, v);

  // 숲: 큰 얼룩 잡음이 짙은 곳에 둥근 나무를 무리 지어 심는다. 위에서부터 그려 아래 나무가 위 나무를 덮게.
  const trees: { x: number; y: number; r: number; pine: boolean; seed: number }[] = [];
  const rocks: [number, number][] = [];
  for (let ty = 0; ty < v.rows; ty++) for (let tx = 0; tx < v.cols; tx++) {
    if (kindAt(tx, ty) !== 'grass' || clear(tx, ty)) continue;
    const f = vnoise(tx, ty, 60, 4.5) * 0.8 + hash(tx, ty, 61) * 0.2;
    const n = f > 0.55 ? 3 : f > 0.45 ? 2 : f > 0.38 && hash(tx, ty, 62) < 0.5 ? 1 : 0;
    for (let k = 0; k < n; k++) {
      trees.push({
        x: tx * T + 4 + Math.floor(hash(tx, ty, 63 + k) * 16), y: ty * T + 8 + Math.floor(hash(tx, ty, 66 + k) * 16),
        r: 5 + Math.floor(hash(tx, ty, 69 + k) * 4), pine: hash(tx, ty, 72 + k) < 0.18, seed: tx * 31 + ty * 7 + k,
      });
    }
    if (n === 0 && hash(tx, ty, 75) < 0.06) rocks.push([tx * T + 7, ty * T + 12]);
  }
  for (const [x, y] of rocks) rock(ctx, x, y);
  trees.sort((p, q) => p.y - q.y);
  for (const t of trees) shade(ctx, t.x - t.r + 3, t.y - 2, t.r * 2 + 2, 4, 0.28);
  for (const t of trees) if (t.pine) pine(ctx, t.x - 8, t.y - 15); else roundTree(ctx, t.x, t.y, t.r, t.seed);

  // 황건 진영: 판 오른쪽, 들어오는 길 위아래의 누런 막사와 깃발.
  const ex = (v.bx + BOARD_W) * T, ey = entryY * T;
  tent(ctx, ex + 14, ey - 28, '#e2c050', '#8a5a1a'); tent(ctx, ex + 22, ey + T + 14, '#e2c050', '#8a5a1a');
  tent(ctx, ex + 48, ey - 40, '#d8b448', '#8a5a1a'); tent(ctx, ex + 56, ey + T + 26, '#e2c050', '#8a5a1a');
  yellowFlag(ctx, ex + 6, ey - 20); yellowFlag(ctx, ex + 40, ey + T + 2);
  castle(ctx, v);
  return canvas;
}

// ───────────────────────── 인물 ─────────────────────────

/** 황건적 시트 id: 황건병은 둘 중 하나가 몽둥이를 든다. */
const enemyId = (e: Enemy) => `enemy-${e.kind}`;

interface Overlay { glyphs: { x: number; y: number; text: string; size: number }[]; stars: { x: number; y: number; grade: number; keep?: boolean }[]; names: { x: number; y: number; text: string }[] }

/** 발 그림자 자리: 말은 길고, 말 몸통이 캔버스 가운데(16)보다 오른쪽(약 18)에 있어 그쪽에 맞춘다. */
const footprint = (look: Look) => (look.horse ? { x: 5, w: 24 } : { x: 8, w: 16 });

type Shot = Extract<RunState['fx'][number], { kind: 'shot' }>;
type Dir = 'E' | 'W' | 'N' | 'S';
/** 장수 칸에서 과녁 쪽 동서남북. 세로 차이가 더 크면 남북. */
function shotDir(f: Shot): Dir {
  const dx = f.tx - (f.c + 0.5), dy = f.ty - (f.r + 0.5);
  if (Math.abs(dy) > Math.abs(dx)) return dy < 0 ? 'N' : 'S';
  return dx < 0 ? 'W' : 'E';
}
const DIR_FRAME: Record<Dir, Frame> = { E: 'attack', W: 'attack', N: 'attackUp', S: 'attackDown' };
/** 공격이 날아가기 시작하는 자리(격자 칸 기준): 무기 끝 쪽. */
const SHOT_FROM: Record<Dir, [number, number]> = { E: [0.8, 0.3], W: [0.2, 0.3], N: [0.55, -0.35], S: [0.6, 0.8] };

/**
 * 바라보는 쪽: 오른쪽·왼쪽(flip)과 앞·뒤(back, 등을 보이며 위쪽을 본다). 시트는 오른쪽 앞모습과 오른쪽 뒷모습을 그려 두고 좌우로 뒤집어 네 방향을 낸다.
 * 치는 중이면 과녁 쪽, 아니면 마지막으로 친 쪽(Unit.face·faceUp), 아직 치지 않았으면 진지 바깥쪽(가까운 길)을 본다.
 */
function facing(unit: Unit, r: number, c: number, shot: Shot | null) {
  const ox = c + 0.5 - COLS / 2, oy = r + 0.5 - ROWS / 2;
  let flip = unit.face !== undefined ? unit.face === -1 : ox < 0;
  let back = unit.faceUp ?? (Math.abs(oy) > Math.abs(ox) && oy < 0);
  if (shot) {
    const dx = shot.tx - (shot.c + 0.5), dy = shot.ty - (shot.r + 0.5);
    if (Math.abs(dx) > 0.05) flip = dx < 0;
    back = Math.abs(dy) > 0.25 && dy < 0;
  }
  return { flip, back };
}
/** 공격 때 과녁 쪽으로 몸을 내미는 거리(장수 칸 화소): 휘두르는 동안 나갔다가 돌아온다. */
const LUNGE_PX = 2.5;
/**
 * 전장 인물(아군·적) 표시 배율. 시트는 칸(24)보다 큰 32×40 자리에 그려져 있고, 이걸 다시 키운다.
 * 2026-12-09 리뉴얼에서 1.3배·1.5배를 실제 배율로 견줘 정했다(문서: three-kingdoms-defense-renewal.md).
 * 발 위치는 그대로 두고 발을 기준으로 키운다.
 */
export const UNIT_K = 1.3;

/**
 * 장수 하나. shot은 방금 친 공격(없으면 서 있다): 공격 동작을 고르고 과녁 쪽(좌우·앞뒤)을 본다(facing).
 */
function drawGeneral(ctx: Ctx, v: View, unit: Unit, r: number, c: number, t: number, shot: Shot | null, sinceShot: number, awake: boolean, ov: Overlay | null) {
  const look = LOOKS[unit.id];
  const star = lookStar(unit.grade);
  const swinging = !!shot && sinceShot >= 0 && sinceShot < 0.22;
  const dir = swinging ? shotDir(shot) : null;
  const frame: Frame = dir ? DIR_FRAME[dir] : 'idle';
  // 그려 둔 시트가 있는 장수: 공격은 네 프레임(들어 올림·벰·내림·거둠), 서 있을 때는 숨 쉬는 네 프레임.
  // 시트에는 옆으로 치는 동작만 있어 위·아래를 칠 때도 옆 공격을 쓰고, 네 프레임 내내 과녁이 있는 좌우를 본다.
  const attacking = !!shot && sinceShot >= 0 && sinceShot < 0.32;
  const face = facing(unit, r, c, attacking ? shot : null);
  const sheet = attacking
    ? sheetFrame(unit.id, star, face.back ? 'attackBack' : 'attack', Math.floor((sinceShot / 0.32) * sheetFrames(unit.id, face.back ? 'attackBack' : 'attack')))
    : sheetFrame(unit.id, star, face.back ? 'idleBack' : 'idle', Math.floor(t * sheetFps(unit.id, face.back ? 'idleBack' : 'idle', 4) + unit.uid * 0.37));
  // 시트를 읽는 중이면 몸만 코드 도트로 바꿔 그리지 않고 잠깐 비워 둔다(작은 그림이 보였다가 바뀌지 않게). 발밑 테·등급표는 그린다.
  const hold = !sheet && sheetLoading(unit.id, star);
  const flip = sheet ? face.flip : dir === 'W' || (dir !== 'E' && unit.face === -1);
  // 몸 내밀기: 과녁 쪽으로 반 사인 곡선만큼 나갔다 돌아온다(시트 장수만, 발밑 테는 그대로).
  let lx = 0, ly = 0;
  if (sheet && attacking && shot) {
    const dx = shot.tx - (shot.c + 0.5), dy = shot.ty - (shot.r + 0.5), l = Math.hypot(dx, dy) || 1, k = Math.sin(Math.PI * Math.min(1, sinceShot / 0.32)) * LUNGE_PX;
    lx = Math.round((dx / l) * k); ly = Math.round((dy / l) * k * 0.6);
  }
  const img = sprite(unit.id, look, frame, { star });
  const bob = sheet ? 0 : Math.floor(t * 1.6 + unit.uid * 0.37) % 2 === 0 ? 0 : -1;
  // 크기·발밑 표시는 세계 화소에 맞춰 반올림한다(반 화소 자리의 테·그림자가 번지지 않게).
  const K = UNIT_K, w = Math.round(SPRITE_W * K), h = Math.round(SPRITE_H * K);
  const x = Math.round(gx(v, c + 0.5) - w / 2), feet = gy(v, r + 1) - 3;
  const y = Math.round(feet - FEET_Y * K) + bob;
  const fp = footprint(look);
  const fx = Math.round((flip ? SPRITE_W - fp.x - fp.w : fp.x) * K), fw = Math.round(fp.w * K);
  footShadow(ctx, x + fx, fw, feet);
  factionRing(ctx, x + fx, fw, feet, unitColor(unit.id));
  if (awake) awakeAura(ctx, x + fx, fw, feet, t, unit.uid);
  if (unit.grade >= MAX_GRADE) starAura(ctx, x + fx, fw, feet, t, unit.uid);
  const put = () => (sheet ? blit(ctx, sheet, 0, 0, w, h) : ctx.drawImage(img, 0, 0, w, h));
  if (!hold) {
    ctx.save();
    if (flip) { ctx.translate(x + lx + w, y + ly); ctx.scale(-1, 1); } else ctx.translate(x + lx, y + ly);
    put();
    ctx.restore();
  }
  const mirror = (px: number) => (flip ? x + w - px * K : x + px * K);
  if (!ov) return;
  ov.stars.push({ x: mirror(17), y: y + (sheet || hold ? sheetHeadTop(unit.id) : look.horse ? HEAD_TOP.mounted : HEAD_TOP.foot) * K - 3, grade: unit.grade, keep: unit.keep });
}

/** 고른 유닛 발밑의 금빛 타원 고리(가로 반지름 10, 세로 4). 안쪽은 옅게 채운다. */
function footRing(ctx: Ctx, cx: number, cy: number) {
  const rx = 10, ry = 4;
  ctx.globalAlpha = 0.22;
  for (let dy = -ry + 1; dy < ry; dy++) {
    const w = Math.round(rx * Math.sqrt(1 - (dy / ry) ** 2));
    rect(ctx, Math.round(cx) - w, cy + dy, w * 2, 1, '#e3b953');
  }
  ctx.globalAlpha = 1;
  for (let dx = -rx; dx < rx; dx++) {
    const k = (dx + 0.5) / rx, h = Math.round(ry * Math.sqrt(Math.max(0, 1 - k * k)));
    dot(ctx, Math.round(cx) + dx, cy + h, '#e3b953');
    dot(ctx, Math.round(cx) + dx, cy - h, '#e3b953');
  }
}

/**
 * 세력 표시: 발밑 그림자 둘레의 세력 색 테(앞쪽 반만). 등 깃발을 걷어 낸 대신 누가 어느 편인지 여기서 읽는다.
 */
function factionRing(ctx: Ctx, x: number, w: number, feet: number, color: string) {
  rect(ctx, x + 1, feet + 3, w - 2, 1, color);
  dot(ctx, x, feet + 2, color); dot(ctx, x + w - 1, feet + 2, color);
  ctx.globalAlpha = 0.5;
  rect(ctx, x + 3, feet + 4, w - 6, 1, color);
  ctx.globalAlpha = 1;
}

/** 고대 장수: 붉은 금 불꽃이 발밑에서 날름거리며 올라간다. */
function starAura(ctx: Ctx, x: number, w: number, feet: number, t: number, seed: number) {
  const base = ctx.globalAlpha;
  for (let k = 0; k < 5; k++) {
    const life = (t * 1.3 + k / 5 + seed * 0.07) % 1;
    const px = x + 1 + Math.floor(hash(k, Math.floor(t * 1.3 + k / 5 + seed * 0.07), seed + 7) * (w - 2));
    ctx.globalAlpha = base * (1 - life * 0.8);
    dot(ctx, px, feet - 1 - life * 26, life < 0.4 ? '#fff2b0' : life < 0.75 ? '#ff9a3a' : '#d23a2c');
  }
  ctx.globalAlpha = base;
}

/** 발밑 그림자: 납작한 타원(가운데 두 줄, 위아래 한 줄씩 짧게). */
function footShadow(ctx: Ctx, x: number, w: number, feet: number) {
  ctx.globalAlpha = 0.32;
  rect(ctx, x + 2, feet - 1, w - 4, 1, '#1a1206'); rect(ctx, x, feet, w, 2, '#1a1206'); rect(ctx, x + 2, feet + 2, w - 4, 1, '#1a1206');
  ctx.globalAlpha = 1;
}

/** 격자 위 장수(uid)가 선 칸. */
function cellsByUid(s: RunState) {
  const map = new Map<number, { r: number; c: number }>();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const u = s.grid[gridIndex(r, c)]; if (u) map.set(u.uid, { r, c }); }
  return map;
}

/** 각성한 장수: 발밑에 금빛 테가 숨 쉬듯 밝아지고, 금빛 불티가 피어오른다. */
function awakeAura(ctx: Ctx, x: number, w: number, feet: number, t: number, seed: number) {
  // 끌려 나가 흐려진 장수(globalAlpha < 1)도 그 흐림을 지키도록 곱해서 쓰고 되돌린다.
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * (0.35 + 0.25 * Math.sin(t * 4 + seed));
  rect(ctx, x - 2, feet - 1, w + 4, 1, '#ffd76a'); rect(ctx, x - 1, feet + 2, w + 2, 1, '#ffd76a');
  dot(ctx, x - 3, feet, '#ffd76a'); dot(ctx, x - 3, feet + 1, '#ffd76a'); dot(ctx, x + w + 2, feet, '#ffd76a'); dot(ctx, x + w + 2, feet + 1, '#ffd76a');
  ctx.globalAlpha = base;
  for (let k = 0; k < 3; k++) {
    const life = (t * 0.9 + k / 3 + seed * 0.13) % 1;
    const px = x + Math.floor(hash(k, Math.floor(t * 0.9 + k / 3 + seed * 0.13), seed) * w);
    dot(ctx, px, feet - 2 - life * 22, life < 0.6 ? '#fff2b0' : '#e2b04a');
  }
}

/** 적 머리 위·발밑의 상태 표시: 기절(별), 홀림(하트), 화상(불꽃), 감속(푸른 고리). */
const HEART = ['.x.x.', 'xxxxx', '.xxx.', '..x..'];
function statusMarks(ctx: Ctx, e: Enemy, cx: number, top: number, feet: number, bt: number, t: number) {
  if (e.stunUntil > bt) {
    for (let k = 0; k < 3; k++) {
      const a = t * 6 + k * 2.09;
      const sx0 = cx + Math.cos(a) * 6, sy0 = top - 3 + Math.sin(a) * 1.5;
      dot(ctx, sx0, sy0, '#ffe45a'); dot(ctx, sx0 + 1, sy0, '#fff6b0'); dot(ctx, sx0, sy0 - 1, '#c9a21a');
    }
  }
  if (e.charmUntil > bt && Math.floor(t * 4) % 2 === 0) stamp(ctx, HEART, cx - 2, top - 7, { x: '#ff6aa8' });
  if (e.burnUntil > bt) {
    for (let k = 0; k < 3; k++) {
      const fx = cx - 4 + k * 4, h = 2 + Math.floor(hash(k, Math.floor(t * 10), 90) * 3);
      for (let j = 0; j < h; j++) dot(ctx, fx, feet - 6 - j, j === h - 1 ? '#fff2a0' : j > 0 ? '#ffa21a' : '#ff4a10');
    }
  }
  if (e.slowUntil > bt) { rect(ctx, cx - 6, feet + 1, 12, 1, '#7ac8ff'); dot(ctx, cx - 7, feet, '#7ac8ff'); dot(ctx, cx + 6, feet, '#7ac8ff'); }
}

function drawEnemy(ctx: Ctx, v: View, e: Enemy, t: number, bt: number, ov: Overlay) {
  const info = ENEMIES[e.kind];
  const id = enemyId(e), look = ENEMY_LOOKS[id];
  // 시트: 걷는 네 프레임(기절하면 선 채로). 못 읽었으면 예전 코드 도트로.
  const stunned = e.stunUntil > bt;
  // 길을 따라 위로 가면 등을 보인다(걷기 뒷모습).
  const p = enemyPos(e), ahead = pathPoint(e.d + 0.3);
  const up = ahead.y < p.y - 0.01;
  // 맞은 직후 HIT_POSE초는 맞는 동작(움찔)으로 바꿔 그리고 한 화소 뒤로 밀린다(앞을 보고 걸을 때만. 등을 보이면 걷기 그대로).
  const flinch = bt - e.hitAt < HIT_POSE && !up;
  const sheet = flinch ? sheetFrame(id, enemyStar(id), 'hit', bt - e.hitAt < HIT_POSE / 2 ? 0 : 1) : sheetFrame(id, enemyStar(id), stunned ? 'idle' : up ? 'walkBack' : 'walk', Math.floor(t * (stunned ? 3 : 6) + e.eid * 0.37) % 4);
  // 시트를 읽는 중이면 몸만 비워 두고 그림자·체력·상태·이름은 그린다(작은 코드 도트가 보였다가 바뀌지 않게).
  const hold = !sheet && sheetLoading(id);
  const frame: Frame = Math.floor(t * 5 + e.eid) % 2 ? 'walk' : 'idle';
  const img = sheet || hold ? null : sprite(id, look, frame, { banner: info.boss ? '#efc21a' : undefined, enemy: true });
  // 진행 방향을 바라본다: 위 변은 오른쪽, 아래 변은 왼쪽, 세로 변은 직전 방향 유지.
  const faceLeft = ahead.x < p.x - 0.01 || (Math.abs(ahead.x - p.x) < 0.01 && p.x < 0);
  // 등급 있는 적(희귀·정예·전설)은 조금 크고 발밑에 등급 빛 고리를 두른다.
  const tier = ENEMY_TIERS[e.tier ?? 0];
  const k = (info.boss ? 1.4 : 1 + (e.tier ?? 0) * 0.07) * UNIT_K;
  const cx = gx(v, p.x) + (flinch && sheet ? (faceLeft ? 1 : -1) : 0), feet = gy(v, p.y) + 8;
  const w = SPRITE_W * k, h = SPRITE_H * k;
  const x = Math.round(cx - w / 2), y = Math.round(feet - FEET_Y * k);
  footShadow(ctx, Math.round(cx - 7 * k), Math.round(14 * k), feet);
  if (tier.color) tierRing(ctx, cx, feet, k, tier.color, t);
  if (img || sheet) {
    ctx.save();
    if (faceLeft) { ctx.translate(x + w, y); ctx.scale(-1, 1); } else ctx.translate(x, y);
    const put = () => (sheet ? blit(ctx, sheet, 0, 0, w, h) : ctx.drawImage(img!, 0, 0, w, h));
    put();
    // 맞은 순간 하얗게 번쩍인다(hitAt은 전투 시각).
    if (bt - e.hitAt < 0.08) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; put(); }
    ctx.restore();
  }
  // 코드 도트 우두머리는 등에 天 깃발을 진다. 시트 우두머리는 깃발 없이 이름표로 읽는다.
  if (info.boss && img) { const fx = faceLeft ? x + w - FLAG_GLYPH.x * k : x + FLAG_GLYPH.x * k; ov.glyphs.push({ x: fx, y: y + FLAG_GLYPH.y * k, text: '天', size: 8 }); }
  const top = y + (sheet || hold ? sheetHeadTop(id) : look.horse ? HEAD_TOP.mounted : HEAD_TOP.foot) * k;
  statusMarks(ctx, e, cx, top - (e.hp < e.maxHp || info.boss ? 4 : 0), feet, bt, t);
  if (e.hp < e.maxHp || info.boss) {
    const bw = info.boss ? 24 : 12, by = top - 4;
    rect(ctx, cx - bw / 2 - 1, by - 1, bw + 2, 4, INK);
    rect(ctx, cx - bw / 2, by, bw, 2, '#4a1a14');
    rect(ctx, cx - bw / 2, by, Math.max(0, bw * e.hp / e.maxHp), 2, info.boss ? '#e0483d' : tier.color || '#f0c64a');
    if (info.boss) ov.names.push({ x: cx, y: by - 3, text: info.name });
  }
}

/** 맞는 동작을 보이는 시간(초). */
const HIT_POSE = 0.12;
/** 쓰러짐 네 프레임에 걸리는 시간과, 그 뒤 누운 채 흐려지는 시간(초). 합이 엔진의 효과 수명(1초)보다 짧아야 한다. */
const FALL = 0.5, FADE = 0.4;
type Fallen = Extract<RunState['fx'][number], { kind: 'poof' }>;
/** 쓰러진 적 하나(poof에 foe가 있을 때). 시트가 없으면 그리지 않는다(먼지만 남는다). */
function drawFallen(ctx: Ctx, v: View, f: Fallen, age: number) {
  if (!f.foe || f.d === undefined) return;
  const id = `enemy-${f.foe}`;
  const frame = sheetFrame(id, enemyStar(id), 'death', Math.min(3, Math.floor((age / FALL) * 4)));
  if (!frame) return;
  const k = (f.boss ? 1.4 : 1 + (f.tier ?? 0) * 0.07) * UNIT_K;
  const p = pathPoint(f.d), ahead = pathPoint(f.d + 0.3);
  const faceLeft = ahead.x < p.x - 0.01 || (Math.abs(ahead.x - p.x) < 0.01 && p.x < 0);
  const cx = gx(v, p.x), feet = gy(v, p.y) + 8, w = SPRITE_W * k, h = SPRITE_H * k;
  const x = Math.round(cx - w / 2), y = Math.round(feet - FEET_Y * k);
  ctx.save();
  ctx.globalAlpha = age < FALL ? 1 : Math.max(0, 1 - (age - FALL) / FADE);
  if (faceLeft) { ctx.translate(x + w, y); ctx.scale(-1, 1); } else ctx.translate(x, y);
  blit(ctx, frame, 0, 0, w, h);
  ctx.restore();
}

/** 피해 숫자: 만 단위는 「1.2만」처럼 줄인다. */
const dmgText = (n: number) => (n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)}만` : String(n));

/** 적 등급 고리: 발밑 타원을 도트로 두르고, 한 점이 돌며 반짝인다. */
function tierRing(ctx: Ctx, cx: number, feet: number, k: number, color: string, t: number) {
  const rx = 8 * k, ry = 3 * k, n = 18, lit = Math.floor(t * 8) % n;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    rect(ctx, Math.round(cx + Math.cos(a) * rx), Math.round(feet - 1 + Math.sin(a) * ry), 1, 1, i === lit ? '#ffffff' : color);
  }
}

/** 문루 양옆에 꽂은 漢 깃발. 바람에 펄럭인다. */
function castleFlags(ctx: Ctx, v: View, t: number, ov: Overlay) {
  const { right, doorY } = castleBox(v);
  for (const fx of [right - 40, right - 6]) {
    const top = doorY - 58;
    line(ctx, fx, top, fx, top + 20, '#4a3020');
    for (let i = 0; i < 11; i++) {
      const wave = Math.round(Math.sin(t * 4 + i * 0.7 + fx));
      rect(ctx, fx + 1 + i, top + wave, 1, 10, i === 10 ? '#8e231d' : '#c4342c');
      dot(ctx, fx + 1 + i, top + wave, '#e8b040');
    }
    ov.glyphs.push({ x: fx + 6.5, y: top + 5, text: '漢', size: 8 });
  }
}

// ───────────────────────── 진형 ─────────────────────────

function formationLines(ctx: Ctx, v: View, a: Analysis, t: number) {
  const on = Math.floor(t * 3) % 2 === 0;
  for (const f of a.formations) {
    const pts = f.cells.map(([r, c]) => [gx(v, c + 0.5), gy(v, r + 0.75)] as const);
    const segs = pts.map((p, i) => [p, pts[(i + 1) % pts.length]] as const).slice(0, f.id === 'fish' ? pts.length : pts.length - 1);
    for (const [[x0, y0], [x1, y1]] of segs) {
      line(ctx, x0, y0 + 1, x1, y1 + 1, '#3a2410');
      line(ctx, x0, y0, x1, y1, on ? '#ffd76a' : '#e2b04a');
    }
    for (const [x, y] of pts) { rect(ctx, x - 2, y - 2, 5, 4, '#b8322a'); dot(ctx, x, y - 1, '#ffd76a'); }
  }
}

// ───────────────────────── 사거리 ─────────────────────────

export interface Reach { r: number; c: number; range: number; strong: boolean }
/** 사거리를 칠할 길 칸: 순환로에 진영에서 내려오는 길(엔진은 거기 적도 친다)을 더한다. */
const REACH_TILES = (() => {
  const tiles = new Map(PATH_TILES.map(p => [`${p.x},${p.y}`, p]));
  for (let d = -SPAWN_LEAD; d < 0; d += 0.5) { const p = pathPoint(d), x = Math.floor(p.x), y = Math.floor(p.y); tiles.set(`${x},${y}`, { x, y }); }
  return [...tiles.values()];
})();
/** 스킬 반경이 이보다 길면 "전장 어디든"으로 본다. */
const ANYWHERE = 50;

/**
 * 장수가 닿는 순환로 칸을 칠하고, 사거리 원을 점선으로 두른다. 적은 길 칸 한가운데를 걸으니
 * 칸 중심까지의 거리로 닿는지 가린다(엔진과 같은 잣대).
 */
function reachOverlay(ctx: Ctx, v: View, reach: Reach, t: number) {
  const cx = reach.c + 0.5, cy = reach.r + 0.5;
  const fill = '#ffd76a';
  const edge = Math.floor(t * 3) % 2 ? '#fff2b0' : '#ffd76a';
  for (const { x: tx, y: ty } of REACH_TILES) {
    if (Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy) > reach.range) continue;
    const x = gx(v, tx), y = gy(v, ty);
    ctx.globalAlpha = reach.strong ? 0.34 : 0.2;
    rect(ctx, x + 1, y + 1, T - 2, T - 2, fill);
    ctx.globalAlpha = 1;
    for (const [ax, ay, dx, dy] of [[1, 1, 1, 1], [T - 2, 1, -1, 1], [1, T - 2, 1, -1], [T - 2, T - 2, -1, -1]]) {
      dot(ctx, x + ax, y + ay, edge); dot(ctx, x + ax + dx, y + ay, edge); dot(ctx, x + ax, y + ay + dy, edge);
    }
  }
  const ox = gx(v, cx), oy = gy(v, cy), R = reach.range * T;
  ctx.globalAlpha = reach.strong ? 0.13 : 0.08;
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(ox, oy, R, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  const n = Math.round((2 * Math.PI * R) / 2);
  for (let i = 0; i < n; i += 2) { const a = (i / n) * 2 * Math.PI + t * 0.4; dot(ctx, ox + Math.cos(a) * R, oy + Math.sin(a) * R, '#fff2b0'); }
}

// ───────────────────────── 그리기 ─────────────────────────

/** 끌고 있는 장수: 화면 좌표(캔버스 기준), 떠난 칸, 놓일 칸과 놓을 수 있는지. */
export interface DragView { id: string; grade: number; from: { r: number; c: number } | null; x: number; y: number; cell: { r: number; c: number } | null; ok: boolean }

export interface DrawInput {
  state: RunState;
  analysis: Analysis;
  t: number;
  selected: { r: number; c: number } | null;
  /** 유닛을 들고(고르거나 끌고) 있으면 그 유닛을 놓을 수 있는 칸인지. 들고 있지 않으면 null. */
  holding: ((r: number, c: number) => boolean) | null;
  /** 사거리를 보여 줄 장수(고른 장수, 마우스가 올라간 장수, 끌고 있는 장수의 놓일 칸). */
  reach: Reach | null;
  drag: DragView | null;
  calm: boolean;
  dpr: number;
  /** 조합 짝이 될 수 있는 장수 칸(비취색 테로 깜빡인다). */
  marks?: { r: number; c: number }[];
  /**
   * 방금 일어난 칸 효과(age는 초). 합성·승급(rise: 등급 빛 기둥과 고리)과 배치(land: 발밑 먼지).
   * 정비 중에는 판 시계가 멈춰 있어 엔진 효과(fx) 대신 화면 쪽 시계로 잰다.
   */
  pops?: { kind: 'rise' | 'land'; r: number; c: number; grade: number; age: number }[];
  /** 여럿 고른 유닛 칸(금빛 테와 발밑 고리). */
  group?: { r: number; c: number }[];
  /** 끌어서 고르는 네모(캔버스 CSS 좌표). */
  box?: { x0: number; y0: number; x1: number; y1: number } | null;
}
/** 칸 효과 길이(초). */
export const POP_LIFE = { rise: 0.8, land: 0.3 } as const;

/** 합성·승급: 등급 빛 고리가 발밑에서 퍼지고, 빛 기둥과 불티가 솟는다. 배치: 발밑 양옆으로 흙먼지. */
function drawPops(ctx: Ctx, v: View, pops: NonNullable<DrawInput['pops']>) {
  for (const p of pops) {
    const cx = gx(v, p.c + 0.5), feet = gy(v, p.r + 1) - 3;
    if (p.kind === 'land') {
      const k = p.age / POP_LIFE.land, d = Math.round(3 + k * 8);
      ctx.globalAlpha = 1 - k;
      for (const s of [-1, 1]) { rect(ctx, cx + s * d - 1, feet - 1 - k * 3, 2, 2, '#c8b48a'); rect(ctx, cx + s * (d + 3) - 1, feet - k * 2, 2, 1, '#a8987a'); }
      ctx.globalAlpha = 1;
      continue;
    }
    const k = Math.min(1, p.age / POP_LIFE.rise), col = GRADES[p.grade]?.color ?? '#ffd76a';
    ctx.globalAlpha = 1 - k;
    const R = 4 + k * 12;
    for (let i = 0; i < 18; i++) { const an = (i / 18) * Math.PI * 2; rect(ctx, cx + Math.cos(an) * R - 1, feet + Math.sin(an) * R * 0.4 - 1, 2, 2, col); }
    // 빛 기둥: 처음 0.4초 동안 발밑에서 머리 위까지 솟는다.
    if (k < 0.5) { const hgt = Math.round(46 * Math.min(1, k * 4)); ctx.globalAlpha = 0.45 * (1 - k * 2); rect(ctx, cx - 3, feet - hgt, 6, hgt, col); rect(ctx, cx - 1, feet - hgt, 2, hgt, '#ffffff'); }
    ctx.globalAlpha = 1 - k;
    for (let i = 0; i < 8; i++) dot(ctx, cx + Math.round((hash(i, p.r * 9 + p.c, 95) - 0.5) * 20), feet - 6 - Math.round(k * (20 + hash(i, p.c, 96) * 24)), i % 2 ? '#ffffff' : col);
    ctx.globalAlpha = 1;
  }
}

let world: HTMLCanvasElement | null = null;
const SHOT: Record<Role, string> = {
  sword: '#f4f8ff', spear: '#fbf6ea', cavalry: '#ffe1a0', archer: '#efe3c2', strategist: '#c8b0ff',
};
const TEXT_TONE = { gold: '#ffd760', leak: '#ff5a4a', crit: '#ff9a6a', heal: '#8af07a' } as const;
/** 스킬 색: 가장 눈에 띄는 효과를 따른다. */
const skillTone = (sk: SkillDef) =>
  sk.burn ? '#ff8a2a' : sk.charm ? '#ff8ac8' : sk.stun ? '#ffe45a' : sk.slow ? '#7ac8ff' : sk.heal ? '#8af07a' : sk.gold || sk.allies ? '#ffd76a' : sk.self ? '#ff6a4a' : '#ffffff';

export function draw(screen: Ctx, v: View, input: DrawInput) {
  const { state: s, analysis, selected, holding, reach, drag } = input;
  const t = input.calm ? 0 : input.t;
  const plan = s.phase === 'plan';
  const bt = s.time;
  const key = `${v.cols}x${v.rows}:${v.bx}:${v.by}`;
  if (mapCache?.key !== key) mapCache = { key, canvas: buildMap(v) };
  const res = resOf(s, Math.max(2, Math.floor(v.scale * screen.getTransform().a + 0.25)), drag ?? undefined);
  if (!world || world.width !== v.cols * T * res || world.height !== v.rows * T * res) {
    world = document.createElement('canvas');
    world.width = v.cols * T * res; world.height = v.rows * T * res;
  }
  const ctx = world.getContext('2d')!;
  ctx.setTransform(res, 0, 0, res, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(mapCache.canvas, 0, 0);
  const ov: Overlay = { glyphs: [], stars: [], names: [] };
  castleFlags(ctx, v, t, ov);

  // 성이 맞으면 성벽이 붉게 번쩍인다.
  const lastLeak = s.fx.reduce((m, f) => (f.kind === 'text' && f.tone === 'leak' ? Math.max(m, f.at) : m), -9);
  if (bt - lastLeak < 0.3 && !plan) {
    ctx.globalAlpha = 0.45 * (1 - (bt - lastLeak) / 0.3);
    const box = castleBox(v);
    rect(ctx, box.left, box.top, box.right - box.left, box.bottom - box.top + 14, '#ff3a2a');
    ctx.globalAlpha = 1;
  }

  if (holding) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (!holding(r, c)) continue;
      const x = gx(v, c), y = gy(v, r);
      for (let i = 2; i < T - 2; i += 3) { dot(ctx, x + i, y + 1, '#ffd76a'); dot(ctx, x + i, y + T - 2, '#ffd76a'); dot(ctx, x + 1, y + i, '#ffd76a'); dot(ctx, x + T - 2, y + i, '#ffd76a'); }
    }
  }
  if (selected) {
    // 고른 칸: 옅은 금빛 칸과 테(깜빡이지 않는다), 그리고 유닛 발밑의 금빛 고리(유닛보다 먼저 그려 몸 뒤로 숨는다).
    const x = gx(v, selected.c), y = gy(v, selected.r);
    ctx.globalAlpha = 0.16; rect(ctx, x, y, T, T, '#e3b953');
    ctx.globalAlpha = 0.7;
    rect(ctx, x, y, T, 1, '#e3b953'); rect(ctx, x, y + T - 1, T, 1, '#e3b953'); rect(ctx, x, y, 1, T, '#e3b953'); rect(ctx, x + T - 1, y, 1, T, '#e3b953');
    ctx.globalAlpha = 1;
    footRing(ctx, gx(v, selected.c + 0.5), gy(v, selected.r + 1) - 1);
  }

  for (const g of input.group ?? []) {
    const x = gx(v, g.c), y = gy(v, g.r);
    ctx.globalAlpha = 0.12; rect(ctx, x, y, T, T, '#e3b953');
    ctx.globalAlpha = 0.8;
    rect(ctx, x, y, T, 1, '#ffd76a'); rect(ctx, x, y + T - 1, T, 1, '#ffd76a'); rect(ctx, x, y, 1, T, '#ffd76a'); rect(ctx, x + T - 1, y, 1, T, '#ffd76a');
    ctx.globalAlpha = 1;
    footRing(ctx, gx(v, g.c + 0.5), gy(v, g.r + 1) - 1);
  }

  if (input.marks?.length) {
    const on = Math.floor(t * 3) % 2 === 0;
    for (const m of input.marks) {
      const x = gx(v, m.c), y = gy(v, m.r), col = on ? '#8fe3c4' : '#3f9b7a';
      ctx.globalAlpha = 0.22; rect(ctx, x, y, T, T, '#8fe3c4'); ctx.globalAlpha = 1;
      rect(ctx, x, y, T, 2, col); rect(ctx, x, y + T - 2, T, 2, col); rect(ctx, x, y, 2, T, col); rect(ctx, x + T - 2, y, 2, T, col);
    }
  }

  if (reach) reachOverlay(ctx, v, reach, t);
  if (drag?.cell) {
    const x = gx(v, drag.cell.c), y = gy(v, drag.cell.r);
    const col = drag.ok ? '#8af07a' : '#ff5a4a';
    ctx.globalAlpha = 0.3; rect(ctx, x, y, T, T, col); ctx.globalAlpha = 1;
    rect(ctx, x, y, T, 1, col); rect(ctx, x, y + T - 1, T, 1, col); rect(ctx, x, y, 1, T, col); rect(ctx, x + T - 1, y, 1, T, col);
  }

  formationLines(ctx, v, analysis, t);

  // 장수가 지금 선 칸(전투 중에도 옮길 수 있어서 효과는 칸이 아니라 장수를 따라간다).
  const where = cellsByUid(s);
  // 스킬을 펼친 장수 둘레에 번쩍이는 테.
  for (const f of s.fx) {
    const at = f.kind === 'skill' ? where.get(f.uid) : undefined;
    if (f.kind !== 'skill' || !at || bt - f.at > 0.35) continue;
    const k = (bt - f.at) / 0.35, rr = 6 + k * 10, ox = gx(v, at.c + 0.5), oy = gy(v, at.r + 0.6);
    ctx.globalAlpha = 1 - k;
    const ring = f.ult ? 24 : 16, sz = f.ult ? 3 : 2;
    for (let i = 0; i < ring; i++) { const a = (i / ring) * Math.PI * 2; rect(ctx, ox + Math.cos(a) * rr * (f.ult ? 1.5 : 1) - 1, oy + Math.sin(a) * rr * (f.ult ? 1.05 : 0.7) - 1, sz, sz, f.ult ? '#ffd76a' : skillTone(fxSkill(f))); }
    ctx.globalAlpha = 1;
  }

  const lastShot = new Map<number, Shot>();
  for (const f of s.fx) if (f.kind === 'shot') lastShot.set(f.uid, f);
  // 깊이 순서: 화면 위쪽(발 높이가 작은 것)부터 그려 아래 인물이 위 인물을 덮게 한다.
  const actors: { y: number; draw: () => void }[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const unit = s.grid[gridIndex(r, c)];
    if (!unit) continue;
    // 끌려 나간 장수는 제자리에 흐린 그림자만 남는다.
    const lifted = drag?.from?.r === r && drag.from.c === c;
    actors.push({ y: gy(v, r + 1), draw: () => {
      if (lifted) ctx.globalAlpha = 0.3;
      // 옮긴 직후의 공격은 쏜 자리 기준 방향이라 새 자리에서는 버린다.
      const last = plan ? undefined : lastShot.get(unit.uid);
      const shot = last && last.r === r && last.c === c ? last : null;
      drawGeneral(ctx, v, unit, r, c, t, shot, shot ? bt - shot.at : -9, s.awakened.includes(unit.id), lifted ? null : ov);
      ctx.globalAlpha = 1;
    } });
  }
  for (const e of s.enemies) actors.push({ y: gy(v, enemyPos(e).y) + 8, draw: () => drawEnemy(ctx, v, e, input.calm ? 0 : bt, bt, ov) });
  // 움직임 줄이기(calm)에서는 쓰러지는 동작 없이 먼지만 남긴다.
  if (!input.calm) for (const f of s.fx) if (f.kind === 'poof' && f.foe && bt - f.at < FALL + FADE) actors.push({ y: gy(v, f.y) + 7, draw: () => drawFallen(ctx, v, f, bt - f.at) });
  actors.sort((p, q) => p.y - q.y).forEach(a => a.draw());
  if (input.pops?.length) drawPops(ctx, v, input.pops);

  if (drag) {
    // 손가락에 가리지 않게 발이 누른 자리보다 조금 위에 오도록.
    const look = LOOKS[drag.id];
    const dw = SPRITE_W * UNIT_K, dh = SPRITE_H * UNIT_K;
    const wx = Math.round((drag.x - v.offX) / v.scale - dw / 2), wy = Math.round((drag.y - v.offY) / v.scale - FEET_Y * UNIT_K + 4);
    ctx.globalAlpha = 0.85;
    // 시트 장수는 끌려가는 동안 걷는다.
    const walk = sheetFrame(drag.id, lookStar(drag.grade), 'walk' satisfies SheetAnim, Math.floor(t * sheetFps(drag.id, 'walk', 8)));
    if (walk) blit(ctx, walk, wx, wy, dw, dh);
    else if (!sheetLoading(drag.id, lookStar(drag.grade))) ctx.drawImage(sprite(drag.id, look, 'idle', { star: lookStar(drag.grade) }), wx, wy, dw, dh);
    ctx.globalAlpha = 1;
  }

  const texts: { x: number; y: number; text: string; color: string; age: number; life?: number; small?: boolean }[] = [];
  for (const f of s.fx) {
    const age = bt - f.at;
    if (f.kind === 'shot' && f.dmg !== undefined && age < (f.crit ? 0.8 : 0.45)) {
      const ox = ((f.uid * 7) % 9) - 4, rise = input.calm ? 0 : age * (f.crit ? 16 : 22);
      const x = gx(v, f.tx) + ox, y = gy(v, f.ty) - 14 - rise;
      if (f.crit) texts.push({ x, y: y - 4, text: `회심 ${dmgText(f.dmg)}`, color: TEXT_TONE.crit, age, life: 0.8 });
      else texts.push({ x, y, text: dmgText(f.dmg), color: '#f4eee0', age, life: 0.45, small: true });
    }
    if (f.kind === 'shot' && age < 0.25) {
      const [ox, oy] = SHOT_FROM[shotDir(f)];
      const fx0 = gx(v, f.c + ox), fy0 = gy(v, f.r + oy);
      const tx = gx(v, f.tx), ty = gy(v, f.ty) - 4;
      const k = Math.min(1, age / 0.14);
      if (f.role === 'archer' && k < 1) {
        // 활은 포물선을 그린다.
        const x = fx0 + (tx - fx0) * k, y = fy0 + (ty - fy0) * k - Math.sin(k * Math.PI) * 10;
        const ang = Math.atan2(ty - fy0, tx - fx0), len = 6;
        line(ctx, x - Math.cos(ang) * len, y - Math.sin(ang) * len, x, y, '#6a4a2a'); dot(ctx, x + Math.cos(ang), y + Math.sin(ang), '#e6eaef');
      } else if (f.role === 'strategist') {
        // 부적이 날아가 터지고, 터진 자리에 보랏빛 고리가 퍼진다(함께 맞는 범위).
        if (k < 1) {
          const x = fx0 + (tx - fx0) * k, y = fy0 + (ty - fy0) * k;
          rect(ctx, x - 3, y - 3, 6, 6, f.crit ? '#ff9a6a88' : '#9a7aff88'); rect(ctx, x - 1, y - 1, 3, 3, '#ffffff');
        } else {
          const r = Math.round(((ROLES.strategist.splash ?? 0) * T) * Math.min(1, (age - 0.14) / 0.06));
          ctx.globalAlpha = Math.max(0, 1 - (age - 0.14) / 0.11);
          for (let i = 0; i < 16; i++) { const an = (i / 16) * Math.PI * 2; rect(ctx, tx + Math.cos(an) * r - 1, ty + Math.sin(an) * r * 0.6 - 1, 2, 2, f.crit ? '#ff9a6a' : SHOT.strategist); }
          ctx.globalAlpha = 1;
        }
      } else if (f.role === 'sword' || f.role === 'spear' || f.role === 'cavalry') {
        const col = f.crit ? '#ff8a5a' : SHOT[f.role];
        if (Math.floor(age / 0.06) % 2 === 0) {
          if (f.role === 'cavalry') for (let i = -5; i <= 5; i++) dot(ctx, tx + Math.round(Math.sqrt(36 - i * i)) - 3, ty + i, col);
          else if (f.role === 'sword') { line(ctx, tx - 5, ty - 5, tx + 5, ty + 5, col); line(ctx, tx + 5, ty - 5, tx - 5, ty + 5, col); }
          else { line(ctx, tx - 8, ty + 2, tx + 3, ty - 2, col); line(ctx, tx - 8, ty + 3, tx + 3, ty - 1, col); }
        }
      }
    } else if (f.kind === 'poof' && age < 0.45) {
      const x = gx(v, f.x), y = gy(v, f.y) + 4;
      const d = Math.round(age * (f.boss ? 50 : 26));
      for (const [ax, ay] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1.4]]) {
        const sz = f.boss ? 4 : 3;
        rect(ctx, x + ax * d - sz / 2, y + ay * d * 0.6 - age * 12, sz, sz, age < 0.2 ? '#e8dcc0' : '#a8987a');
      }
    } else if (f.kind === 'fire' && age < 1.1) {
      // 화공: 순환로 위가 불바다가 된다.
      const frame = Math.floor(age * 12);
      for (let i = 0; i < 90; i++) {
        if (hash(i, frame, 80) < age / 1.1) continue;
        const p = pathPoint(hash(i, 0, 81) * LAP);
        const x = gx(v, p.x) + Math.floor((hash(i, 1, 82) - 0.5) * 16), y = gy(v, p.y) + Math.floor((hash(i, 2, 84) - 0.2) * 14);
        const hgt = 4 + Math.floor(hash(i, frame, 83) * 6);
        for (let j = 0; j < hgt; j++) {
          const wdt = j < hgt - 3 ? 3 : j < hgt - 1 ? 2 : 1;
          rect(ctx, x - Math.floor(wdt / 2), y - j, wdt, 1, j < 2 ? '#ff4a10' : j < hgt - 2 ? '#ffa21a' : '#fff2a0');
        }
      }
    } else if (f.kind === 'burst' && age < 0.6) {
      const tone = skillTone(fxSkill(f));
      if (f.radius >= ANYWHERE) {
        // 전장 전체: 판이 그 색으로 한 번 물들었다 빠진다. 특급 스킬은 더 짙게.
        ctx.globalAlpha = (f.ult ? 0.45 : 0.32) * (1 - age / 0.6);
        rect(ctx, v.bx * T, v.by * T, BOARD_W * T, BOARD_H * T, tone);
        ctx.globalAlpha = 1;
      } else {
        const k = Math.min(1, age / 0.4), R = Math.max(5, f.radius * T) * (0.35 + 0.65 * k);
        const ox = gx(v, f.x), oy = gy(v, f.y);
        ctx.globalAlpha = 1 - age / 0.6;
        const n = Math.max(12, Math.round(R));
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; rect(ctx, ox + Math.cos(a) * R - 1, oy + Math.sin(a) * R - 1, 2, 2, tone); }
        for (let i = 0; i < (f.ult ? 14 : 6); i++) { const a = hash(i, f.at * 100, 91) * Math.PI * 2, d = R * 0.6 * k; dot(ctx, ox + Math.cos(a) * d, oy + Math.sin(a) * d - age * 10, f.ult && i % 2 ? '#ffd76a' : '#ffffff'); }
        if (f.ult) for (let i = 0; i < n; i += 2) { const a = (i / n) * Math.PI * 2; rect(ctx, ox + Math.cos(a) * R * 0.7 - 1, oy + Math.sin(a) * R * 0.7 - 1, 2, 2, '#ffd76a'); }
        ctx.globalAlpha = 1;
      }
    } else if (f.kind === 'text' && age < 0.9) {
      texts.push({ x: gx(v, f.x), y: gy(v, f.y) - 12 - age * 12, text: f.text, color: TEXT_TONE[f.tone], age });
    }
  }

  screen.save();
  screen.imageSmoothingEnabled = false;
  screen.fillStyle = '#1a2a14';
  screen.fillRect(0, 0, v.w, v.h);
  screen.drawImage(world, Math.round(v.offX), Math.round(v.offY), v.cols * T * v.scale, v.rows * T * v.scale);

  // 글자 덧쓰기
  screen.textAlign = 'center'; screen.textBaseline = 'middle';
  for (const g of ov.glyphs) {
    screen.font = `800 ${Math.max(8, Math.round(v.scale * g.size))}px ${SERIF}`;
    screen.fillStyle = '#fbf2dc'; screen.fillText(g.text, sx(v, g.x), sy(v, g.y) + 1);
  }
  // 등급: 대기열·정보 창과 같은 등급 이름표(등급 빛깔 바탕에 「희귀」처럼 이름).
  // 예전에는 병사·장수 각각 ★1~3이라 정예(★★★)가 희귀(★)보다 높아 보였다.
  // 칸이 좁게 보이면(축소) 두 글자 이름표가 이웃과 겹치므로 첫 글자(희·전·고)만.
  const gfs = Math.max(9, Math.round(v.scale * 4.2));
  const short = v.scale * T < 44;
  screen.font = `${gfs}px ${PIXEL}`;
  for (const st of ov.stars) {
    const g = GRADES[st.grade], x = sx(v, st.x), y = sy(v, st.y);
    const label = short ? g.name[0] : g.name;
    const w = Math.ceil(screen.measureText(label).width) + 6, h = gfs + 3;
    screen.fillStyle = INK; screen.fillRect(Math.round(x - w / 2) - 1, Math.round(y - h / 2) - 1, w + 2, h + 2);
    screen.fillStyle = g.color; screen.fillRect(Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    screen.fillStyle = '#120806'; screen.fillText(label, x, y + 1);
    // 잠금(합성 재료로 쓰지 않는 유닛): 이름표 오른쪽에 자물쇠.
    if (st.keep) {
      const u = Math.max(1, Math.round(h / 7)), lx = Math.round(x + w / 2) + 2, ly = Math.round(y - h / 2);
      screen.fillStyle = INK; screen.fillRect(lx - 1, ly - 1, 6 * u + 2, h + 2);
      screen.fillStyle = '#e8eef4';
      screen.fillRect(lx + u, ly, 4 * u, u); screen.fillRect(lx + u, ly, u, 3 * u); screen.fillRect(lx + 4 * u, ly, u, 3 * u);
      screen.fillStyle = '#ffd76a'; screen.fillRect(lx, ly + 3 * u, 6 * u, h - 3 * u);
      screen.fillStyle = INK; screen.fillRect(lx + Math.floor(2.5 * u), ly + 4 * u, u, Math.max(u, h - 6 * u));
    }
  }
  screen.font = `${Math.max(11, Math.round(v.scale * 5.5))}px ${PIXEL}`;
  for (const f of analysis.formations) {
    const [r, c] = f.cells[0];
    const x = sx(v, gx(v, c + 0.5)), y = sy(v, gy(v, r + 1) - 1);
    const w = screen.measureText(f.name).width + 10, hh = Math.max(14, v.scale * 7);
    screen.fillStyle = '#b8322a'; screen.fillRect(x - w / 2, y - hh / 2, w, hh);
    screen.strokeStyle = '#ffd76a'; screen.lineWidth = 2; screen.strokeRect(x - w / 2, y - hh / 2, w, hh);
    screen.fillStyle = '#fbf2dc'; screen.fillText(f.name, x, y + 1);
  }
  for (const n of ov.names) {
    screen.lineWidth = 3; screen.strokeStyle = INK; screen.strokeText(n.text, sx(v, n.x), sy(v, n.y) - 8);
    screen.fillStyle = '#ffe27a'; screen.fillText(n.text, sx(v, n.x), sy(v, n.y) - 8);
  }
  const big = `${Math.max(12, Math.round(v.scale * 6))}px ${PIXEL}`, small = `${Math.max(10, Math.round(v.scale * 4.4))}px ${PIXEL}`;
  for (const tx of texts) {
    screen.font = tx.small ? small : big;
    // 처음 절반은 또렷하게, 뒤 절반에 흐려진다.
    const life = tx.life ?? 0.9;
    screen.globalAlpha = Math.max(0, Math.min(1, 2 - (2 * tx.age) / life));
    screen.lineWidth = 3; screen.strokeStyle = INK; screen.strokeText(tx.text, sx(v, tx.x), sy(v, tx.y));
    screen.fillStyle = tx.color; screen.fillText(tx.text, sx(v, tx.x), sy(v, tx.y));
  }
  screen.globalAlpha = 1;
  skillPlates(screen, v, s, bt, where);
  if (input.box) {
    const { x0, y0, x1, y1 } = input.box, x = Math.min(x0, x1), y = Math.min(y0, y1), w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
    screen.fillStyle = '#ffd76a22'; screen.fillRect(x, y, w, h);
    screen.strokeStyle = '#ffd76a'; screen.lineWidth = 2; screen.setLineDash([6, 4]); screen.strokeRect(x + 1, y + 1, w - 2, h - 2); screen.setLineDash([]);
  }
  screen.restore();
}

/** 스킬 효과가 어느 스킬의 것인가. 사건 기술이면 그 사건(이름표에는 사건 이름), 아니면 장수의 특급·고유 스킬. */
function fxSkill(f: { id: string; ult?: boolean; ev?: string }): SkillDef {
  const ev = f.ev ? EVENTS.find(e => e.id === f.ev) : undefined;
  if (ev?.tech) return { ...ev.tech, name: ev.name };
  return f.ult ? ULTIMATES[f.id] : SKILLS[f.id];
}

/**
 * 스킬 이름표: UI 창과 같은 옻칠 바탕에 바랜 금 테두리의 작은 띠가 장수 머리 위로 떠올랐다 사라진다.
 * 같은 장수가 연달아 펼치면 마지막 것만 보인다.
 */
function skillPlates(screen: Ctx, v: View, s: RunState, bt: number, where: Map<number, { r: number; c: number }>) {
  const latest = new Map<number, Extract<RunState['fx'][number], { kind: 'skill' }>>();
  // 같은 장수가 특급 스킬을 펼쳤으면 그 이름표가 보통 스킬에 덮이지 않게 둔다.
  for (const f of s.fx) if (f.kind === 'skill' && bt - f.at < FX_SKILL_LIFE && where.has(f.uid) && (f.ult || !latest.get(f.uid)?.ult)) latest.set(f.uid, f);
  if (latest.size === 0) return;
  const size = Math.max(12, Math.round(v.scale * 5.5));
  screen.font = `${size}px ${PIXEL}`;
  screen.textAlign = 'center'; screen.textBaseline = 'middle';
  for (const f of latest.values()) {
    const age = bt - f.at;
    const sk = fxSkill(f);
    const lift = Math.min(1, age / 0.25);
    const at = where.get(f.uid)!;
    const x = sx(v, gx(v, at.c + 0.5)), y = sy(v, gy(v, at.r) - 8 - lift * 4);
    const w = Math.round(screen.measureText(sk.name).width + size * 1.4), h = Math.round(size * 1.6);
    screen.globalAlpha = age > FX_SKILL_LIFE - 0.3 ? Math.max(0, (FX_SKILL_LIFE - age) / 0.3) : Math.min(1, age / 0.08);
    const left = Math.round(x - w / 2), top = Math.round(y - h / 2);
    const g = screen.createLinearGradient(0, top, 0, top + h);
    g.addColorStop(0, f.ult ? '#8e1c18' : '#3a2119'); g.addColorStop(1, f.ult ? '#4a0c0a' : '#24130e');
    // 각성한 장수의 스킬은 금테, ★5 특급 스킬은 붉은 바탕에 두 겹 금테.
    const awake = s.awakened.includes(f.id);
    screen.fillStyle = '#120806'; screen.fillRect(left - 2, top - 2, w + 4, h + 4);
    if (f.ult) { screen.fillStyle = '#ffd76a'; screen.fillRect(left - 3, top - 3, w + 6, h + 6); screen.fillStyle = '#120806'; screen.fillRect(left - 2, top - 2, w + 4, h + 4); }
    screen.fillStyle = awake || f.ult ? '#ffd76a' : '#a8834c'; screen.fillRect(left - 1, top - 1, w + 2, h + 2);
    screen.fillStyle = g; screen.fillRect(left, top, w, h);
    screen.fillStyle = skillTone(sk); screen.fillRect(left + 3, top + Math.round(h / 2) - 2, 3, 4);
    screen.fillStyle = '#f4f1e8'; screen.fillText(sk.name, x + size * 0.2, y + 1);
  }
  screen.globalAlpha = 1;
}

/** 초상: 그려 둔 시트(없으면 코드 도트)를 그대로 키운다. full이면 온몸(말 포함), 아니면 머리와 가슴만. */
export function drawBust(canvas: HTMLCanvasElement, id: string, opts: { star?: number; full?: boolean; t?: number } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 48, h = canvas.clientHeight || w;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = false;
  const look = LOOKS[id];
  const banner = unitColor(id);
  const anim: SheetAnim = opts.full && opts.t !== undefined && Math.floor(opts.t * 0.8) % 4 === 3 ? 'attack' : 'idle';
  // 대기는 그 장수의 fps로 되풀이, 공격은 초당 5장으로 그 동작의 프레임 수만큼 돈다(따로 그린 도트는 장 수가 다를 수 있다).
  const sheet = sheetFrame(id, opts.star ?? 1, anim, opts.full && opts.t !== undefined ? (anim === 'attack' ? Math.floor(opts.t * 5) % sheetFrames(id, 'attack') : Math.floor(opts.t * sheetFps(id, 'idle', 4))) : 0);
  // 시트를 읽는 중이면 비워 두고, 읽히면(또는 못 읽으면) 같은 초상을 한 번 다시 그린다(그 사이 다른 장수로 바뀌었으면 두지 않는다).
  // 코드 도트는 시트를 못 읽었을 때만 그린다(예전 그림이 보였다가 바뀌지 않게). 움직이는 초상(t)은 매 프레임 다시 그리므로 부탁하지 않는다.
  const key = `${id}:${opts.star ?? 1}:${opts.full ? 1 : 0}`;
  canvas.dataset.bust = key;
  const again = () => { if (canvas.dataset.bust === key) drawBust(canvas, id, opts); };
  if (!sheet && opts.t === undefined && sheetPending(id, opts.star ?? 1)) whenSheet(id, canvas, again, opts.star ?? 1);
  // 머리·가슴 초상: 따로 그린 고해상도 초상화(카드 초상·채색 초상)로 칸을 채운다. 시트보다 먼저 본다. 읽는 중이면 비워 두고 읽히면 다시 그린다(못 읽으면 시트에서 자른다).
  const pf = !opts.full && hasPortrait(id) ? portraitFrame(id, opts.star ?? 1, canvas, again) : null;
  if (pf) {
    // 채색 초상은 칸을 꽉 채워 부드럽게, 도트 초상은 화소가 고르게 정수 배로(남는 곳은 잘라 채운다).
    // 칸보다 큰 도트 초상은 줄여야 해서 부드럽게 줄인다(화소가 빠지지 않게).
    const fill = Math.max(w / pf.sw, h / pf.sh), soft = pf.smooth || fill < 1, s = soft ? fill : Math.ceil(fill), cw = w / s, ch = h / s;
    if (soft) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
    ctx.drawImage(pf.img, pf.sx + (pf.sw - cw) / 2, pf.sy + (pf.sh - ch) / 2, cw, ch, 0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    return;
  }
  if (!opts.full && portraitLoading(id)) return;
  if (!sheet && sheetLoading(id, opts.star ?? 1)) return;
  if (sheet && opts.full) {
    // 채색 그림은 화소를 지킬 일이 없어 칸에 꽉 차게(정수 배율이 아니어도) 부드럽게 줄이거나 키운다.
    const fit = Math.min(w / SPRITE_W, h / SPRITE_H), k = isPainted(id) ? fit : Math.max(1, Math.floor(fit));
    if (isPainted(id)) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
    blit(ctx, sheet, Math.round((w - SPRITE_W * k) / 2), Math.round(h - SPRITE_H * k), SPRITE_W * k, SPRITE_H * k);
    ctx.imageSmoothingEnabled = false;
    return;
  }
  if (sheet) {
    // 시트 화소가 고르게 찍히도록 배율은 정수로 두고, 남는 자리는 자르는 틀을 넓히거나 좁혀 채운다.
    const b = sheetBust(id), fit = Math.min(w / b.w, h / b.h), k = isPainted(id) ? fit : Math.max(1, Math.round(fit));
    const cw = w / k, ch = h / k, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (isPainted(id)) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
    ctx.drawImage(sheet.img, sheet.sx + cx - cw / 2, sheet.sy + cy - ch / 2, cw, ch, 0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    return;
  }
  if (opts.full) {
    const frame: Frame = opts.t !== undefined && Math.floor(opts.t * 0.8) % 4 === 3 ? 'attack' : 'idle';
    const img = sprite(id, look, frame, { banner });
    const k = Math.max(1, Math.floor(Math.min(w / SPRITE_W, h / SPRITE_H)));
    const dx = Math.round((w - SPRITE_W * k) / 2), dy = Math.round(h - SPRITE_H * k);
    ctx.drawImage(img, dx, dy, SPRITE_W * k, SPRITE_H * k);
    const g = look.horse ? FLAG_GLYPH_MOUNTED : FLAG_GLYPH;
    ctx.font = `800 ${Math.round(k * 6)}px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fbf2dc'; ctx.fillText(look.glyph, dx + g.x * k, dy + g.y * k + 1);
    return;
  }
  const img = sprite(`${id}-bust`, { ...look, horse: undefined }, 'idle', { star: opts.star });
  const b = BUST;
  const k = Math.min(w / b.w, h / b.h);
  ctx.drawImage(img, b.x, b.y, b.w, b.h, (w - b.w * k) / 2, (h - b.h * k) / 2, b.w * k, b.h * k);
}
