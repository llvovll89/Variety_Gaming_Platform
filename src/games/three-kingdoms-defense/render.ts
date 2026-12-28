import { L } from '../../shared/lang';
import { CASTLE_D, COLS, ENEMIES, ENEMY_TIERS, EVENTS, GENERAL_GRADE, GRADES, LAP, lookStar, MAX_GRADE, pathPoint, ROLES, ROWS, SKILLS, skillOf, skillTrigger, ULTIMATES, unitColor, UNIT_BY_ID, type Role, type SkillDef } from './data';
import { enemyPos, FX_SKILL_LIFE, gateOf, gridIndex, onRiver, riverOf, isAwake, type Analysis, type Enemy, type RunState, type Unit } from './engine';
import { enemyLook, enemyStar, LOOKS, type Look } from './looks';
import { enemySheetId, hasPortrait, isCustom, isPainted, portraitFrame, portraitLoading, sheetBust, sheetDensity, sheetFps, sheetFrame, sheetFrames, sheetHeadTop, sheetLoading, sheetPending, whenSheet, type SheetAnim } from './art';
import { BUST, FEET_Y, FLAG_GLYPH, FLAG_GLYPH_MOUNTED, HEAD_TOP, sprite, SPRITE_H, SPRITE_W, type Frame } from './sprites';
import type { FxScene } from './fxLayer';
import { MAP_CELL, paintMapRegion, type MapGeo, type MapRect } from './mapArt';
import type { MapJob, MapJobResult } from './mapWorker';

/**
 * 스킬 연출 층(fxLayer.ts와 pixelfx 이펙트, 압축 전 250KB쯤)은 처음 그릴 때 따로 받아 온다.
 * 메뉴·첫 화면을 띄우는 데는 필요 없어서 게임 묶음에서 뺐다. 받기 전(메뉴가 뜬 직후 잠깐)에 생긴 스킬은 연출 없이 지나간다.
 */
let fxLayer: typeof import('./fxLayer') | null = null;
let fxAsked = false;
function skillFxLayer() {
  if (!fxLayer && !fxAsked) {
    fxAsked = true;
    import('./fxLayer').then(m => { fxLayer = m; }, () => { fxAsked = false; });
  }
  return fxLayer;
}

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
 * 전장 캔버스 배율(전장 한 칸 T의 몇 배로 그릴지): 화면 화소에 맞춘다(2~4).
 * 고해상도 장수 그림(density 6)이 화면 화소만큼 또렷이 보이게 하되, 캔버스가 지나치게 커지면(약 500만 화소) 한 단계 낮춘다.
 * 도트 그림(황건적·효과)은 이 캔버스에 또렷하게 찍힌 뒤 화면에 부드럽게 줄여 올라간다.
 */
const resOf = (v: View, dpr: number) => {
  let res = Math.min(4, Math.max(2, Math.ceil(v.scale * dpr - 0.05)));
  while (res > 2 && v.cols * v.rows * T * T * res * res > 5e6) res--;
  return res;
};
/** 시트 한 프레임을 dw×dh 자리에 그린다. */
function blit(ctx: Ctx, f: NonNullable<ReturnType<typeof sheetFrame>>, dx: number, dy: number, dw: number, dh: number) {
  // 따로 그린 도트는 프레임이 칸보다 넓을 수 있다(내지른 창): 칸 가운데에 맞춰 좌우로 넓혀 그린다.
  const wide = f.sw / (SPRITE_W * f.density), x = dx - (dw * (wide - 1)) / 2, w = dw * wide;
  const m = ctx.getTransform(), scale = Math.hypot(m.a, m.b) * (w / f.sw);
  // 정수 배가 아니면(6배 그림을 3배 캔버스에, 3배 도트를 4배 캔버스에) 부드럽게 맞춘다.
  const smooth = scale < 0.99 || Math.abs(scale - Math.round(scale)) > 0.01;
  if (smooth) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
  ctx.drawImage(f.img, f.sx, f.sy, f.sw, f.sh, x, dy, w, dh);
  if (smooth) ctx.imageSmoothingEnabled = false;
}
const INK = '#1b1512';
const SERIF = "'Nanum Myeongjo', Batang, serif";
/** 전장 위 글자(등급표·진형·피해 숫자·스킬 이름표): 전투 화면 UI와 같은 Pretendard 굵은 글씨(2026-12-10, 예전 도트 글꼴 Galmuri). */
const UI_FONT = "Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
/** 진지 둘레의 길 폭(칸). 판 = 진지 + 사방 PAD칸. */
const PAD = 1;
const BOARD_W = COLS + PAD * 2;
const BOARD_H = ROWS + PAD * 2;
/** 성의 너비(칸). 넓은 화면은 성을 CASTLE_SHOW칸까지 보여 준다. */
const CASTLE_W = 4;
const CASTLE_SHOW = 3;
/** 판 오른쪽 황건 진영(막사와 들어오는 길)에 두는 땅의 너비(칸). */
const CAMP_W = 5;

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

function castleBox(v: View) {
  const right = v.bx * T - 2;
  return { left: right - CASTLE_W * T, right, top: gy(v, -0.7), bottom: gy(v, ROWS + 0.7), doorY: gy(v, pathPoint(CASTLE_D).y) };
}

/** 배경 그림의 해상도: 전장 한 칸(T)의 몇 배로 그릴지. 화면에는 부드럽게 줄이거나 늘려 올린다. */
const MAP_K = 3;
/** 배경 캔버스에서 한 칸의 화소. */
const MAP_PX = T * MAP_K;
/** 아직 그리지 못한 곳에 깔아 두는 풀빛(지형의 평균 빛깔). 그림이 채워질 때 덜 튄다. */
const MAP_BLANK = '#46582e';

/**
 * 전장의 자리(진지·길·성문). 그림은 mapArt.ts가 맡고, 여기서는 게임의 자리만 넘긴다.
 * 모두 진지 칸 (0,0) 기준이라 화면 크기와 무관하다(성은 castleBox와 같은 자리).
 */
const MAP_GEO: MapGeo = (() => {
  // 길 위 방향 표시: 곧은 구간에만(모퉁이는 앞뒤 방향이 달라 건너뛴다).
  const arrows: MapGeo['arrows'] = [];
  for (let d = 2.5; d < LAP; d += 4) {
    const p = pathPoint(d), a = pathPoint(d - 0.7), b = pathPoint(d + 0.7);
    if (Math.abs((p.x - a.x) - (b.x - p.x)) > 0.01 || Math.abs((p.y - a.y) - (b.y - p.y)) > 0.01) continue;
    arrows.push({ x: p.x, y: p.y, dx: Math.sign(b.x - p.x), dy: Math.sign(b.y - p.y) });
  }
  const right = -PAD - 2 / T;
  return {
    gcols: COLS, grows: ROWS, entryY: pathPoint(0).y, doorY: pathPoint(CASTLE_D).y,
    castle: { left: right - CASTLE_W, right, top: -0.7, bottom: ROWS + 0.7 }, arrows,
  };
})();

/**
 * 전장 배경(지형·숲·성·목책). 그리는 데 1.5초쯤 걸려 워커(mapWorker.ts)에서 그리고, 그동안은 풀빛 바탕 위에 인물과 UI를 먼저 보여 준다.
 * 그림이 자리만으로 정해지므로(mapArt.ts) 한 번 그린 곳은 다시 그리지 않는다: 화면 크기가 바뀌어 더 넓은 세계가 필요해지면
 * (메뉴 → 전장, 창 크기 조절) 그린 부분을 새 캔버스에 옮기고 모자란 가장자리만 더 그린다.
 * rect는 이 캔버스가 담는 세계(진지 칸 (0,0) 기준 칸). 그 안은 다 그렸거나 그리는 중이다.
 */
let mapStore: { rect: MapRect; canvas: HTMLCanvasElement } | null = null;
/** 그려 달라고 한 네모(끝나면 지운다). */
const mapJobs = new Map<number, MapRect>();
let mapJobId = 0;
/** 배경 워커. undefined: 아직 안 만듦, null: 쓸 수 없음(화면 스레드에서 끊어 그린다). */
let mapWorker: Worker | null | undefined;
/** 화면 스레드에서 끊어 그리는 일감(워커를 못 쓸 때). */
const localJobs: { id: number; canvas: HTMLCanvasElement; steps: Generator<boolean> }[] = [];
let localTimer = 0;

const areaOf = (r: MapRect) => (r.x1 - r.x0) * (r.y1 - r.y0);
const covers = (a: MapRect, b: MapRect) => a.x0 <= b.x0 && a.y0 <= b.y0 && a.x1 >= b.x1 && a.y1 >= b.y1;
/** 이 화면이 보는 세계(진지 칸 (0,0) 기준 칸). */
const mapRectOf = (v: View): MapRect => ({ x0: -(v.bx + PAD), y0: -(v.by + PAD), x1: v.cols - (v.bx + PAD), y1: v.rows - (v.by + PAD) });

/** 배경이 더 채워질 때마다 부를 곳(한 장만 그리고 멈춰 있는 화면이 다시 그리게). */
const mapWatchers = new Set<() => void>();
/** 배경이 더 채워지면 cb를 부른다. 돌려준 함수를 부르면 그만 부른다. 늘 다시 그리는 화면(전투)은 필요 없다. */
export function onMapPainted(cb: () => void) {
  mapWatchers.add(cb);
  return () => { mapWatchers.delete(cb); };
}

/** 그린 네모(또는 그리는 중간 모습)를 배경 캔버스의 제자리에 올린다. */
function placeMap(id: number, image: CanvasImageSource, done: boolean) {
  const rect = mapJobs.get(id);
  if (rect && mapStore) mapStore.canvas.getContext('2d')!.drawImage(image, (rect.x0 - mapStore.rect.x0) * MAP_PX, (rect.y0 - mapStore.rect.y0) * MAP_PX);
  if (done) mapJobs.delete(id);
  for (const cb of mapWatchers) cb();
}

/** 화면 스레드에서 한 번에 몇 ms씩만 그린다(그리는 동안에도 게임이 돌게). */
function pumpLocalMap() {
  localTimer = 0;
  const job = localJobs[0];
  if (!job) return;
  const until = performance.now() + 6;
  for (;;) {
    const step = job.steps.next();
    if (step.done) { placeMap(job.id, job.canvas, true); localJobs.shift(); break; }
    if (step.value) placeMap(job.id, job.canvas, false);
    if (performance.now() >= until) break;
  }
  if (localJobs.length) localTimer = window.setTimeout(pumpLocalMap, 0);
}
function paintMapLocally(id: number) {
  const rect = mapJobs.get(id);
  if (!rect) return;
  const canvas = document.createElement('canvas');
  canvas.width = (rect.x1 - rect.x0) * MAP_PX; canvas.height = (rect.y1 - rect.y0) * MAP_PX;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(MAP_PX / MAP_CELL, MAP_PX / MAP_CELL);
  localJobs.push({ id, canvas, steps: paintMapRegion(ctx, MAP_GEO, rect) });
  if (!localTimer) localTimer = window.setTimeout(pumpLocalMap, 0);
}

/** 워커를 쓸 수 없게 됐다: 남은 네모를 모두 화면 스레드에서 그린다. */
function dropMapWorker() {
  mapWorker?.terminate();
  mapWorker = null;
  for (const id of mapJobs.keys()) if (!localJobs.some(j => j.id === id)) paintMapLocally(id);
}
function mapWorkerOf(): Worker | null {
  if (mapWorker !== undefined) return mapWorker;
  mapWorker = null;
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return null;
  try {
    const w = new Worker(new URL('./mapWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (event: MessageEvent<MapJobResult>) => {
      const { id, done, bitmap } = event.data;
      if (!bitmap) { dropMapWorker(); return; }
      placeMap(id, bitmap, done);
      bitmap.close();
    };
    w.onerror = dropMapWorker;
    mapWorker = w;
  } catch { /* 모듈 워커를 못 만드는 브라우저: 화면 스레드에서 그린다 */ }
  return mapWorker;
}

function requestMap(rect: MapRect) {
  if (rect.x1 <= rect.x0 || rect.y1 <= rect.y0) return;
  const id = ++mapJobId;
  mapJobs.set(id, rect);
  const w = mapWorkerOf();
  if (w) w.postMessage({ id, geo: MAP_GEO, rect, px: MAP_PX } satisfies MapJob);
  else paintMapLocally(id);
}

/** 이 화면이 보는 세계가 배경 캔버스에 다 들어 있게 한다. 모자라면 캔버스를 넓히고 새로 드러난 곳만 그려 달라고 한다. */
function ensureMap(v: View) {
  const need = mapRectOf(v), old = mapStore;
  if (old && covers(old.rect, need)) return;
  // 전에 그린 곳을 함께 담아 두면 화면을 오가도 다시 그리지 않는다. 다만 지나치게 커지면(화면을 돌린 휴대폰 등) 지금 보는 곳만 남긴다.
  const both: MapRect = old ? { x0: Math.min(need.x0, old.rect.x0), y0: Math.min(need.y0, old.rect.y0), x1: Math.max(need.x1, old.rect.x1), y1: Math.max(need.y1, old.rect.y1) } : need;
  const rect = areaOf(both) <= areaOf(need) * 1.5 ? both : need;
  const canvas = document.createElement('canvas');
  canvas.width = (rect.x1 - rect.x0) * MAP_PX; canvas.height = (rect.y1 - rect.y0) * MAP_PX;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = MAP_BLANK; ctx.fillRect(0, 0, canvas.width, canvas.height);
  mapStore = { rect, canvas };
  // 옮겨 온 곳(전 캔버스와 겹치는 네모)은 다 그렸거나 그리는 중이다. 그 바깥의 네 띠만 새로 그린다.
  const kept: MapRect = old
    ? { x0: Math.max(rect.x0, old.rect.x0), y0: Math.max(rect.y0, old.rect.y0), x1: Math.min(rect.x1, old.rect.x1), y1: Math.min(rect.y1, old.rect.y1) }
    : { x0: rect.x0, y0: rect.y0, x1: rect.x0, y1: rect.y0 };
  if (!old || kept.x1 <= kept.x0 || kept.y1 <= kept.y0) { requestMap(rect); return; }
  ctx.drawImage(old.canvas, (old.rect.x0 - rect.x0) * MAP_PX, (old.rect.y0 - rect.y0) * MAP_PX);
  requestMap({ x0: rect.x0, y0: rect.y0, x1: kept.x0, y1: rect.y1 });
  requestMap({ x0: kept.x1, y0: rect.y0, x1: rect.x1, y1: rect.y1 });
  requestMap({ x0: kept.x0, y0: rect.y0, x1: kept.x1, y1: kept.y0 });
  requestMap({ x0: kept.x0, y0: kept.y1, x1: kept.x1, y1: rect.y1 });
}

// ───────────────────────── 인물 ─────────────────────────

/** 황건적 시트 id: 황건병은 둘 중 하나가 몽둥이를 든다. */
const enemyId = (e: Enemy) => enemySheetId(e.kind);

/** 발밑에 다는 영어 이름 가운데 한 칸에 넣기에 긴 것의 줄임. 정보 창과 도감은 온 이름을 쓴다. */
const BOARD_NAME: Record<string, string> = { richard: 'Richard', jack: 'Jack', joan: 'Joan', arthur: 'Arthur', genghis: 'Genghis', williamtell: 'W. Tell', sunshangxiang: 'Shangxiang', zifang: 'Zifang' };

interface Overlay { glyphs: { x: number; y: number; text: string; size: number }[]; stars: { x: number; y: number; grade: number; keep?: boolean }[]; names: { x: number; y: number; text: string }[]; tags: { x: number; y: number; text: string; color: string }[] }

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
 * 아군 표시 배율(2026-12-10 「Character Scale」 지시): 1.3배는 칸(24)에 견줘 너무 커서 옆 칸 인물과 겹쳤다.
 * 병사는 예전(1.3배)의 약 62%, 장수와 기병은 약 68%, 적은 약 65%로 줄인다(같은 날 한 번 더 줄였다: 병사가 한 칸에 거의 들어간다)(장수가 병사보다 조금 커 존재감이 남는다). 그리기만 바뀌고 판정·사거리는 그대로다.
 */
const TROOP_K = 0.8, GENERAL_K = 0.88, ENEMY_K = 0.85;
const unitK = (id: string) => (id.startsWith('troop-') && id !== 'troop-cavalry' ? TROOP_K : GENERAL_K);

/**
 * 장수 하나. shot은 방금 친 공격(없으면 서 있다): 공격 동작을 고르고 과녁 쪽(좌우·앞뒤)을 본다(facing).
 */
function drawGeneral(ctx: Ctx, v: View, unit: Unit, r: number, c: number, t: number, shot: Shot | null, sinceShot: number, awake: boolean, ov: Overlay | null, charge: number | null = null) {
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
  // 고해상도 그림은 화소를 맞출 일이 없어 크기를 반올림하지 않는다(비율이 그대로 남는다).
  const K = unitK(unit.id), w = SPRITE_W * K, h = SPRITE_H * K;
  const x = Math.round(gx(v, c + 0.5) - w / 2), feet = gy(v, r + 1) - 4;
  const y = Math.round(feet - FEET_Y * K) + bob;
  const fp = footprint(look);
  const fx = Math.round((flip ? SPRITE_W - fp.x - fp.w : fp.x) * K), fw = Math.round(fp.w * K);
  footShadow(ctx, x + fx, fw, feet);
  factionRing(ctx, x + fx, fw, feet, unitColor(unit.id), charge, t);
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
  // 이름 있는 장수는 발밑에 이름을 단다(등급 빛깔). 병사는 달지 않는다.
  if (unit.grade >= GENERAL_GRADE) ov.tags.push({ x: x + fx + fw / 2, y: feet + 8, text: L(UNIT_BY_ID[unit.id].name, BOARD_NAME[unit.id] ?? UNIT_BY_ID[unit.id].name), color: GRADES[unit.grade].color });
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
 * 스킬 기력(charge 0~1)이 있으면 이 테가 왼쪽부터 차오른다: 빈 몫은 흐리게, 찬 몫은 또렷하게, 다 차면 밝게 숨 쉰다.
 * 2026-12-10: 발밑에 따로 두던 검은 기력 막대를 걷고 이 테 하나로 합쳤다. charge가 null이면(병사, 쿨타임 스킬이 없는 장수, 싸우지 않을 때) 늘 가득이다.
 */
function factionRing(ctx: Ctx, x: number, w: number, feet: number, color: string, charge: number | null = null, t = 0) {
  // 바깥에서 낮춘 투명도(들어 올린 유닛 등)를 따른다.
  const base = ctx.globalAlpha;
  const band = (a: number) => {
    ctx.globalAlpha = base * a;
    rect(ctx, x + 1, feet + 3, w - 2, 1, color);
    dot(ctx, x, feet + 2, color); dot(ctx, x + w - 1, feet + 2, color);
    ctx.globalAlpha = base * a * 0.5;
    rect(ctx, x + 3, feet + 4, w - 6, 1, color);
    ctx.globalAlpha = base;
  };
  if (charge === null) { band(1); return; }
  band(0.28);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, feet + 1, w * charge, 5); ctx.clip();
  band(1);
  if (charge >= 1) { ctx.globalAlpha = base * (0.35 + 0.3 * Math.sin(t * 9)); rect(ctx, x + 1, feet + 3, w - 2, 1, '#ffffff'); ctx.globalAlpha = base; }
  ctx.restore();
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

function drawEnemy(ctx: Ctx, v: View, e: Enemy, t: number, bt: number, ov: Overlay, boat = false) {
  const info = ENEMIES[e.kind];
  const id = enemyId(e), look = enemyLook(id);
  // 시트: 걷는 네 프레임(기절하면 선 채로). 못 읽었으면 예전 코드 도트로.
  const stunned = e.stunUntil > bt;
  // 길을 따라 위로 가면 등을 보인다(걷기 뒷모습).
  const p = enemyPos(e), ahead = pathPoint(e.d + 0.3);
  const up = ahead.y < p.y - 0.01;
  // 맞은 직후 HIT_POSE초는 맞는 동작(움찔)으로 바꿔 그리고 한 화소 뒤로 밀린다(앞을 보고 걸을 때만. 등을 보이면 걷기 그대로).
  const flinch = bt - e.hitAt < HIT_POSE && !up;
  const sheet = flinch ? sheetFrame(id, enemyStar(id), 'hit', bt - e.hitAt < HIT_POSE / 2 ? 0 : 1) : sheetFrame(id, enemyStar(id), stunned ? 'idle' : up ? 'walkBack' : 'walk', stunned && isCustom(id) ? 0 : Math.floor(t * (stunned ? 3 : 6) + e.eid * 0.37) % 4);
  // 시트를 읽는 중이면 몸만 비워 두고 그림자·체력·상태·이름은 그린다(작은 코드 도트가 보였다가 바뀌지 않게).
  const hold = !sheet && sheetLoading(id);
  const frame: Frame = Math.floor(t * 5 + e.eid) % 2 ? 'walk' : 'idle';
  const img = sheet || hold ? null : sprite(id, look, frame, { banner: info.boss ? '#efc21a' : undefined, enemy: true });
  // 진행 방향을 바라본다: 위 변은 오른쪽, 아래 변은 왼쪽, 세로 변은 직전 방향 유지.
  const faceLeft = ahead.x < p.x - 0.01 || (Math.abs(ahead.x - p.x) < 0.01 && p.x < 0);
  // 등급 있는 적(희귀·정예·전설)은 조금 크고 발밑에 등급 빛 고리를 두른다.
  const tier = ENEMY_TIERS[e.tier ?? 0];
  const k = (info.boss ? 1.4 : 1 + (e.tier ?? 0) * 0.07) * ENEMY_K;
  const cx = gx(v, p.x) + (flinch && sheet ? (faceLeft ? 1 : -1) : 0), feet = gy(v, p.y) + 8;
  const w = SPRITE_W * k, h = SPRITE_H * k;
  const x = Math.round(cx - w / 2), y = Math.round(feet - FEET_Y * k);
  if (boat) drawBoat(ctx, cx, feet, k, t); else footShadow(ctx, Math.round(cx - 7 * k), Math.round(14 * k), feet);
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
    // 방금 깎인 만큼은 옅은 한지빛으로 잠깐 남았다가 줄어든다(얼마나 세게 맞았는지 읽히게).
    const ghost = ghostHp(e, bt);
    if (ghost > e.hp) rect(ctx, cx - bw / 2, by, Math.max(0, bw * ghost / e.maxHp), 2, '#e9dcb8');
    rect(ctx, cx - bw / 2, by, Math.max(0, bw * e.hp / e.maxHp), 2, info.boss ? '#e0483d' : tier.color || '#f0c64a');
    if (info.boss) ov.names.push({ x: cx, y: by - 3, text: info.name });
  }
}

// ───────────────────────── 타격 연출(부드러운 선) ─────────────────────────
// 2026-12-10: 고해상도 인물·배경에 맞춰 도트 점·선으로 깜빡이던 타격 표시를 매끄러운 꼴로 바꿨다. 판정과는 무관한 그림이다.

/** 한쪽 끝이 뾰족한 빛줄기(꼬리 → 머리). */
function streak(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, col: string) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2;
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 + nx, y1 + ny); ctx.lineTo(x1 - nx, y1 - ny); ctx.fill();
}
/** 베는 자국: 초승달 꼴이 휘둘리는 쪽으로 돌며 옅어진다. q는 0(막 벰)~1(사라짐). */
function slash(ctx: Ctx, x: number, y: number, r: number, ang: number, q: number, col: string) {
  const sweep = 2.1;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang - sweep / 2 - 0.5 + q * 1.1); ctx.globalAlpha = (1 - q) * (1 - q);
  const crescent = (rr: number, thin: number) => { ctx.beginPath(); ctx.arc(0, 0, rr, 0, sweep); ctx.arc(Math.cos(sweep / 2) * rr * thin, Math.sin(sweep / 2) * rr * thin, rr * (1 - thin * 0.55), sweep * 0.97, sweep * 0.03, true); ctx.closePath(); };
  ctx.fillStyle = col; crescent(r, 0.34); ctx.fill();
  ctx.fillStyle = '#ffffff'; crescent(r * 0.98, 0.14); ctx.fill();
  ctx.restore();
}
/** 맞은 자리: 사방으로 튀는 불티와 퍼지는 고리. q는 0~1. seed로 방향이 맞을 때마다 달라진다. */
function impact(ctx: Ctx, x: number, y: number, q: number, r: number, col: string, seed: number) {
  if (q < 0 || q >= 1) return;
  const out = 1 - (1 - q) * (1 - q);
  ctx.globalAlpha = 1 - q;
  for (let i = 0; i < 6; i++) {
    const an = seed * 1.7 + i * 1.047 + hash(i, seed, 91) * 0.6, len = r * (0.7 + hash(i, seed, 92) * 0.7);
    const cs = Math.cos(an), sn = Math.sin(an) * 0.8;
    streak(ctx, x + cs * len * (0.25 + out * 0.75), y + sn * len * (0.25 + out * 0.75), x + cs * len * out * 0.45, y + sn * len * out * 0.45, 1.3 * (1 - q) + 0.3, col);
  }
  ctx.strokeStyle = col; ctx.lineWidth = 0.9 * (1 - q) + 0.2; ctx.beginPath(); ctx.ellipse(x, y, r * (0.3 + out * 0.8), r * (0.3 + out * 0.8) * 0.7, 0, 0, 7); ctx.stroke();
  if (q < 0.25) { ctx.globalAlpha = 1 - q * 4; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, r * 0.3, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}

/**
 * 적마다 체력 막대의 늦게 따라오는 값(방금 깎인 몫). 판 시계(bt)로 재고, 마지막으로 맞고 0.25초 머문 뒤 빠르게 줄어든다.
 * 쉬지 않고 맞아도 연타가 시작된 지 0.6초가 지나면 줄기 시작한다(집중 공격을 받는 적의 잔상이 죽을 때까지 남지 않게).
 * 처음 보는 적이 방금(0.1초 안에) 맞았으면 가득 찬 데서 시작한다(막대는 깎인 뒤에야 그려지므로, 첫 타격의 잔상이 빠지지 않게).
 * 이어 하기로 돌아온 판의 깎여 있던 적은 지금 체력에서 시작한다.
 */
const GHOSTS = new WeakMap<Enemy, { g: number; hp: number; since: number; from: number; at: number }>();
function ghostHp(e: Enemy, bt: number) {
  let m = GHOSTS.get(e);
  if (!m || bt < m.at) { const full = !m && bt - e.hitAt >= 0 && bt - e.hitAt < 0.1; m = { g: full ? e.maxHp : e.hp, hp: full ? e.maxHp : e.hp, since: bt, from: bt, at: bt }; GHOSTS.set(e, m); }
  if (e.hp < m.hp) { if (m.g - m.hp < e.maxHp * 0.005) m.from = bt; m.since = bt; }
  if (e.hp > m.g) m.g = e.hp;
  else if (bt - m.since > 0.25 || bt - m.from > 0.6) m.g = e.hp + (m.g - e.hp) * Math.exp(-(bt - m.at) * 7);
  m.hp = e.hp; m.at = bt;
  return m.g;
}

/** 스킬 기력(0~1): 쿨타임으로 터지는 스킬만. 없으면 null. 발밑 세력 테가 이만큼 차오른다(factionRing). */
function skillCharge(unit: Unit, awake: boolean): number | null {
  if (unit.sk === undefined) return null;
  const trig = skillTrigger(unit.id, awake);
  if (trig.kind !== 'cd' || !(trig.cd > 0)) return null;
  return Math.max(0, Math.min(1, 1 - unit.sk / trig.cd));
}

/** 맞는 동작을 보이는 시간(초). */
const HIT_POSE = 0.12;
/** 쓰러짐 네 프레임에 걸리는 시간과, 그 뒤 누운 채 흐려지는 시간(초). 합이 엔진의 효과 수명(1초)보다 짧아야 한다. */
const FALL = 0.5, FADE = 0.4;
type Fallen = Extract<RunState['fx'][number], { kind: 'poof' }>;
/** 쓰러진 적 하나(poof에 foe가 있을 때). 시트가 없으면 그리지 않는다(먼지만 남는다). */
function drawFallen(ctx: Ctx, v: View, f: Fallen, age: number) {
  if (!f.foe || f.d === undefined) return;
  const id = enemySheetId(f.foe);
  const frame = sheetFrame(id, enemyStar(id), 'death', Math.min(3, Math.floor((age / FALL) * 4)));
  if (!frame) return;
  const k = (f.boss ? 1.4 : 1 + (f.tier ?? 0) * 0.07) * ENEMY_K;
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

/** 피해 숫자: 만 단위는 「1.2만」처럼 줄인다. 영어는 「12.3K」·「1.2M」. */
const dmgText = (n: number) => (n < 10000 ? String(n)
  : L(`${(n / 10000).toFixed(n >= 100000 ? 0 : 1)}만`, n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}K`));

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
  for (const [fx, top] of [[right - 5, doorY - 56], [right - 5, doorY + 12]]) {
    line(ctx, fx, top, fx, top + 20, '#4a3020');
    for (let i = 0; i < 11; i++) {
      const wave = Math.round(Math.sin(t * 4 + i * 0.7 + fx + top));
      rect(ctx, fx + 1 + i, top + wave, 1, 10, i === 10 ? '#8e231d' : '#c4342c');
      dot(ctx, fx + 1 + i, top + wave, '#e8b040');
    }
    ov.glyphs.push({ x: fx + 6.5, y: top + 5, text: '漢', size: 8 });
  }
}

/**
 * 관문(2장 호뢰관): 길을 가로지르는 돌 성벽과 나무 문, 그 위 누각. 길 위 관문 자리(위쪽 변)의 한가운데에 선다.
 * 적은 오른쪽에서 와 문 앞에 줄을 선다. 깎이면 금이 가고, 무너지면 누각과 문이 없어지고 돌무더기만 남아 길이 열린다.
 * 그림 도구가 없어 코드로 그린 도트다(T = 24화소가 한 칸).
 */
function drawGate(ctx: Ctx, v: View, s: RunState, bt: number, ov: Overlay) {
  const def = gateOf(s);
  if (!def || !s.gate) return;
  const p = pathPoint(def.d);
  // 길 위쪽은 화면 위 끝과 가까워(목책 한 줄) 누각을 낮게 얹는다: 길 위로 12화소까지만.
  const X = Math.round(gx(v, p.x)), roadTop = Math.round(gy(v, p.y - 0.5)), roadBot = Math.round(gy(v, p.y + 0.5));
  const k = s.gate.hp / s.gate.maxHp, down = s.gate.hp <= 0;
  const top = roadTop - 2, bot = roadBot + 3, HW = 8;
  const STONE = '#8a8376', MORTAR = '#6b655a', SHADE = '#5f594f', LIGHT = '#a59e90';
  // 성벽 몸통: 길을 가로지르는 돌벽. 무너지면 길 띠만 비우고 위아래 밑동만 남는다.
  const wall = (y0: number, y1: number) => {
    rect(ctx, X - HW, y0, HW * 2, y1 - y0, STONE);
    for (let y = y0 + 3; y < y1; y += 4) rect(ctx, X - HW, y, HW * 2, 1, MORTAR);
    for (let y = y0, row = 0; y < y1; y += 4, row++) for (let x = X - HW + (row % 2 ? 2 : 0); x < X + HW; x += 5) rect(ctx, x, y, 1, Math.min(3, y1 - y), MORTAR);
    rect(ctx, X + HW - 2, y0, 2, y1 - y0, SHADE);
    rect(ctx, X - HW, y0, 1, y1 - y0, LIGHT);
  };
  if (down) {
    wall(top, roadTop + 3);
    wall(roadBot - 3, bot);
    // 길에 흩어진 돌무더기(자리는 고정, 깜빡이지 않게).
    for (let i = 0; i < 16; i++) {
      const rx = X - 12 + Math.floor(hash(i, 3, 7) * 24), ry = roadTop + 4 + Math.floor(hash(i, 5, 9) * (roadBot - roadTop - 8));
      rect(ctx, rx, ry, 2 + (i % 2), 2, i % 3 ? STONE : SHADE);
    }
    return;
  }
  wall(top, bot);
  // 성가퀴(위 끝의 톱니).
  for (let x = X - HW; x < X + HW; x += 4) rect(ctx, x, top - 2, 2, 2, STONE);
  // 문: 길 띠에 박힌 나무 문짝과 쇠 띠·못. 맞는 동안은 느리게 깜빡인다(늘 맞으면 늘 하얗지 않게).
  const d0 = roadTop + 7, d1 = roadBot - 2;
  rect(ctx, X - 6, d0, 12, d1 - d0, '#6e4122');
  rect(ctx, X - 6, d0, 1, d1 - d0, '#8c5a32');
  rect(ctx, X, d0, 1, d1 - d0, '#4a2a14');
  for (const y of [d0 + 3, d1 - 4]) { rect(ctx, X - 6, y, 12, 1, '#3a3632'); for (let x = X - 5; x < X + 6; x += 3) dot(ctx, x, y, '#c9c2b4'); }
  if (s.gate.hitAt !== undefined && bt - s.gate.hitAt < 0.12 && Math.floor(bt * 6) % 2 === 0) { ctx.globalAlpha = 0.3; rect(ctx, X - 6, d0, 12, d1 - d0, '#ffffff'); ctx.globalAlpha = 1; }
  // 금: 절반 아래로 깎이면 하나, 4분의 1 아래로 둘.
  if (k < 0.5) { line(ctx, X - 7, top + 2, X - 3, top + 7, '#3a3530'); line(ctx, X - 3, top + 7, X - 5, d0 - 1, '#3a3530'); }
  if (k < 0.25) { line(ctx, X + 7, bot - 2, X + 3, bot - 7, '#3a3530'); line(ctx, X + 2, top + 1, X + 6, top + 5, '#3a3530'); }
  // 현판(虎牢): 문 위. 글자는 덧쓰기로.
  rect(ctx, X - 7, top + 1, 14, 6, '#2a1e10'); rect(ctx, X - 7, top + 6, 14, 1, '#b8962c');
  ov.glyphs.push({ x: X, y: top + 4, text: def.hanja, size: 4.6 });
  // 누각: 붉은 기둥 둘과 처마가 들린 낮은 기와지붕.
  rect(ctx, X - 6, top - 6, 2, 4, '#9a2c22'); rect(ctx, X + 4, top - 6, 2, 4, '#9a2c22');
  for (let i = 0; i < 4; i++) rect(ctx, X - 10 + i, top - 7 - i, 21 - i * 2, 1, i ? '#3c3a40' : '#2a282d');
  dot(ctx, X - 11, top - 8, '#3c3a40'); dot(ctx, X + 11, top - 8, '#3c3a40');
}

/**
 * 강(3장 장강): 위쪽 길(첫 줄 바깥 한 칸, 모퉁이 나루까지)을 물로 덮는다. 잔물결은 흐르고(움직임 줄이기에서는 멈춘다),
 * 위아래 끝은 모래톱. 강 위의 적은 배를 타고(drawBoat), 이웃한 배는 쇠사슬로 이어진다(연환선).
 * 그림 도구가 없어 코드로 그린 도트다. 강 구간은 엔진의 onRiver와 같은 RiverDef(from~to)를 따른다.
 */
function drawRiver(ctx: Ctx, v: View, s: RunState, t: number) {
  const river = riverOf(s);
  if (!river) return;
  const a = pathPoint(river.from), b = pathPoint(river.to);
  const x0 = Math.round(gx(v, Math.min(a.x, b.x) - 0.5)), x1 = Math.round(gx(v, Math.max(a.x, b.x) + 0.5));
  const y0 = Math.round(gy(v, a.y - 0.5)), y1 = Math.round(gy(v, a.y + 0.5));
  rect(ctx, x0, y0, x1 - x0, y1 - y0, '#2f5d70');
  rect(ctx, x0, y0 + 3, x1 - x0, y1 - y0 - 6, '#2a5466');
  rect(ctx, x0, y0 + 8, x1 - x0, y1 - y0 - 16, '#264c5d');
  // 모래톱: 위아래 끝 한두 줄.
  rect(ctx, x0, y0, x1 - x0, 1, '#b9a678'); rect(ctx, x0, y0 + 1, x1 - x0, 1, '#8f8a6a');
  rect(ctx, x0, y1 - 1, x1 - x0, 1, '#b9a678'); rect(ctx, x0, y1 - 2, x1 - x0, 1, '#8f8a6a');
  // 잔물결: 강물은 오른쪽(동쪽)에서 왼쪽으로 흐른다(적이 오는 쪽). 자리는 고정, 시간만 민다.
  const flow = Math.floor(t * 6);
  for (let i = 0; i < 40; i++) {
    const w = 3 + Math.floor(hash(i, 2, 11) * 4), y = y0 + 3 + Math.floor(hash(i, 4, 13) * (y1 - y0 - 7));
    const span = x1 - x0 - w, x = x0 + ((Math.floor(hash(i, 6, 17) * span) - flow) % span + span) % span;
    rect(ctx, x, y, w, 1, i % 3 ? '#4f8394' : '#7fb0bb');
  }
  // 연환: 강 위의 배를 앞뒤로 쇠사슬로 잇는다(두 칸 안의 이웃만).
  const boats = s.enemies.filter(e => e.hp > 0 && onRiver(river, e.d)).map(e => enemyPos(e)).sort((p, q) => p.x - q.x);
  for (let i = 1; i < boats.length; i++) {
    const p = boats[i - 1], q = boats[i];
    if (q.x - p.x > 2 || q.x - p.x < 0.15) continue;
    const px = gx(v, p.x), qx = gx(v, q.x), py = gy(v, p.y) + 8, qy = gy(v, q.y) + 8;
    const n = Math.max(2, Math.round((qx - px) / 3));
    for (let j = 1; j < n; j++) { const k = j / n; rect(ctx, px + (qx - px) * k - 1, py + (qy - py) * k - 1 + (j % 2), 2, 1, j % 2 ? '#3d3a38' : '#6b6560'); }
  }
}

/** 배(3장 장강의 적): 발밑에 낮은 나무 배와 뱃전의 물보라. 조금씩 흔들린다(움직임 줄이기에서는 t가 0이라 멈춘다). */
function drawBoat(ctx: Ctx, cx: number, feet: number, k: number, t: number) {
  const bob = Math.floor(t * 2 + cx * 0.05) % 2, w = Math.round(9 * k), y = feet - 2 + bob;
  rect(ctx, cx - w - 1, y + 4, w * 2 + 2, 1, '#1e3e4c');
  rect(ctx, cx - w, y - 1, w * 2, 2, '#8a5a32');
  rect(ctx, cx - w + 1, y + 1, w * 2 - 2, 2, '#5c3a1f');
  rect(ctx, cx - w + 3, y + 3, w * 2 - 6, 1, '#3e2714');
  dot(ctx, cx - w - 1, y - 1, '#a87445'); dot(ctx, cx + w, y - 1, '#a87445');
  dot(ctx, cx - w - 2, y + 3, '#cfe3e6'); dot(ctx, cx + w + 1, y + 3, '#cfe3e6');
}

// ───────────────────────── 진형 ─────────────────────────

function formationLines(ctx: Ctx, v: View, a: Analysis, t: number) {
  const on = Math.floor(t * 3) % 2 === 0;
  for (const f of a.formations) {
    const pts = f.cells.map(([r, c]) => [gx(v, c + 0.5), gy(v, r + 0.75)] as const);
    const segs = pts.map((p, i) => [p, pts[(i + 1) % pts.length]] as const).slice(0, f.id === 'fish' || f.id === 'square' ? pts.length : pts.length - 1); // 닫힌 모양(삼각형·네모)은 처음으로 돌아온다
    for (const [[x0, y0], [x1, y1]] of segs) {
      line(ctx, x0, y0 + 1, x1, y1 + 1, '#3a2410');
      line(ctx, x0, y0, x1, y1, on ? '#ffd76a' : '#e2b04a');
    }
    for (const [x, y] of pts) { rect(ctx, x - 2, y - 2, 5, 4, '#b8322a'); dot(ctx, x, y - 1, '#ffd76a'); }
  }
}

// ───────────────────────── 사거리 ─────────────────────────

export interface Reach { r: number; c: number; range: number; strong: boolean }
/** 스킬 반경이 이보다 길면 "전장 어디든"으로 본다. */
const ANYWHERE = 50;

/**
 * 사거리를 원으로 보인다: 옅게 채운 원과 테, 그 둘레를 천천히 도는 점선.
 * 엔진도 장수 칸 한가운데에서 적까지의 곧은 거리(원)로 닿는지 가린다(engine.ts의 reach).
 * 2026-12-10: 닿는 길 칸을 칠하던 것을 걷었다(칸으로 보이면 실제 판정인 원과 달라 보였다).
 */
function reachOverlay(ctx: Ctx, v: View, reach: Reach, t: number) {
  const ox = gx(v, reach.c + 0.5), oy = gy(v, reach.r + 0.5), R = reach.range * T;
  ctx.save();
  ctx.fillStyle = '#ffd76a'; ctx.globalAlpha = reach.strong ? 0.16 : 0.1;
  ctx.beginPath(); ctx.arc(ox, oy, R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 0.8; ctx.globalAlpha = reach.strong ? 0.95 : 0.7;
  ctx.beginPath(); ctx.arc(ox, oy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#fff6d0'; ctx.lineWidth = 1.4; ctx.globalAlpha = reach.strong ? 0.9 : 0.6; ctx.setLineDash([3, 5]); ctx.lineDashOffset = -t * 6;
  ctx.beginPath(); ctx.arc(ox, oy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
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
  ensureMap(v);
  const res = resOf(v, screen.getTransform().a);
  if (!world || world.width !== v.cols * T * res || world.height !== v.rows * T * res) {
    world = document.createElement('canvas');
    world.width = v.cols * T * res; world.height = v.rows * T * res;
  }
  const ctx = world.getContext('2d')!;
  ctx.setTransform(res, 0, 0, res, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // 배경은 고해상도 그림을 화면에 바로 올린다(아래). 이 캔버스는 인물·효과만 담아 그 위에 겹친다.
  ctx.clearRect(0, 0, v.cols * T, v.rows * T);
  const ov: Overlay = { glyphs: [], stars: [], names: [], tags: [] };
  drawRiver(ctx, v, s, t);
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
  // 스킬 연출: 평소에는 pixelfx 층(fxLayer.ts)이 장수 위에 그린다. 움직임 줄이기(calm)에서는 아래의 옛 점 고리만.
  skillFxLayer()?.stepSkillFx(s, bt, fxScene(v, s), input.calm);
  // 스킬을 펼친 장수 둘레에 번쩍이는 테(움직임 줄이기).
  if (input.calm) for (const f of s.fx) {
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
      const awake = s.awakened.includes(unit.id);
      drawGeneral(ctx, v, unit, r, c, t, shot, shot ? bt - shot.at : -9, awake, lifted ? null : ov, s.phase === 'battle' && !lifted ? skillCharge(unit, awake) : null);
      ctx.globalAlpha = 1;
    } });
  }
  const river = riverOf(s);
  for (const e of s.enemies) actors.push({ y: gy(v, enemyPos(e).y) + 8, draw: () => drawEnemy(ctx, v, e, input.calm ? 0 : bt, bt, ov, onRiver(river, e.d)) });
  // 관문은 길 아래 끝을 발로 삼는다: 문 앞에 줄 선 적보다 나중에(앞에), 진지 첫 줄 장수보다 먼저 그린다.
  if (s.gate) { const gp = pathPoint(gateOf(s)?.d ?? 0); actors.push({ y: gy(v, gp.y + 0.5) + 3, draw: () => drawGate(ctx, v, s, bt, ov) }); }
  // 움직임 줄이기(calm)에서는 쓰러지는 동작 없이 먼지만 남긴다.
  if (!input.calm) for (const f of s.fx) if (f.kind === 'poof' && f.foe && bt - f.at < FALL + FADE) actors.push({ y: gy(v, f.y) + 7, draw: () => drawFallen(ctx, v, f, bt - f.at) });
  actors.sort((p, q) => p.y - q.y).forEach(a => a.draw());
  // pixelfx 스킬 연출: 인물 위, 손에 든 장수·합성 효과·글자 아래. 길 바깥까지 번지는 이펙트가 있어 진지 둘레로 넉넉히 잡는다.
  fxLayer?.drawSkillFx(ctx, s, { x: gx(v, -PAD - 3), y: gy(v, -PAD - 4), w: (COLS + PAD * 2 + 6) * T, h: (ROWS + PAD * 2 + 6) * T });
  if (input.pops?.length) drawPops(ctx, v, input.pops);

  if (drag) {
    // 손가락에 가리지 않게 발이 누른 자리보다 조금 위에 오도록.
    const look = LOOKS[drag.id];
    const DK = unitK(drag.id), dw = SPRITE_W * DK, dh = SPRITE_H * DK;
    const wx = Math.round((drag.x - v.offX) / v.scale - dw / 2), wy = Math.round((drag.y - v.offY) / v.scale - FEET_Y * DK + 4);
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
      if (f.crit) texts.push({ x, y: y - 4, text: L(`회심 ${dmgText(f.dmg)}`, `Crit ${dmgText(f.dmg)}`), color: TEXT_TONE.crit, age, life: 0.8 });
      else texts.push({ x, y, text: dmgText(f.dmg), color: '#f4eee0', age, life: 0.45, small: true });
    }
    if (f.kind === 'shot' && age < 0.25) {
      const [ox, oy] = SHOT_FROM[shotDir(f)];
      const fx0 = gx(v, f.c + ox), fy0 = gy(v, f.r + oy);
      const tx = gx(v, f.tx), ty = gy(v, f.ty) - 4;
      const k = Math.min(1, age / 0.14);
      const ang = Math.atan2(ty - fy0, tx - fx0), col = f.crit ? '#ff8a5a' : SHOT[f.role], big = f.crit ? 1.35 : 1;
      if (f.role === 'archer') {
        if (k < 1) {
          // 활은 포물선을 그린다: 화살대, 살촉, 뒤로 남는 옅은 자취.
          const x = fx0 + (tx - fx0) * k, y = fy0 + (ty - fy0) * k - Math.sin(k * Math.PI) * 10;
          const a2 = Math.atan2(ty - fy0 - Math.cos(k * Math.PI) * 10 * Math.PI, tx - fx0), cs = Math.cos(a2), sn = Math.sin(a2);
          streak(ctx, x - cs * 14, y - sn * 14, x - cs * 5, y - sn * 5, 0.9, 'rgba(255,255,255,0.35)');
          ctx.save(); ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 0.8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - cs * 7, y - sn * 7); ctx.lineTo(x, y); ctx.stroke(); ctx.restore();
          ctx.fillStyle = '#eef2f6'; ctx.beginPath(); ctx.moveTo(x + cs * 2.4, y + sn * 2.4); ctx.lineTo(x - sn * 1.1, y + cs * 1.1); ctx.lineTo(x + sn * 1.1, y - cs * 1.1); ctx.fill();
        } else impact(ctx, tx, ty, (age - 0.14) / 0.11, 5 * big, col, f.uid + Math.round(f.at * 100));
      } else if (f.role === 'strategist') {
        // 부적이 빛 꼬리를 끌며 날아가 터지고, 터진 자리에 고리가 퍼진다(함께 맞는 범위).
        if (k < 1) {
          const x = fx0 + (tx - fx0) * k, y = fy0 + (ty - fy0) * k;
          streak(ctx, x - Math.cos(ang) * 12, y - Math.sin(ang) * 12, x, y, 2.4, f.crit ? 'rgba(255,154,106,0.55)' : 'rgba(154,122,255,0.55)');
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 1, 0, 7); ctx.fill();
        } else {
          const q = Math.min(1, (age - 0.14) / 0.11), r = (ROLES.strategist.splash ?? 0) * T * (0.35 + 0.65 * Math.min(1, q / 0.55));
          ctx.fillStyle = col; ctx.globalAlpha = (1 - q) * 0.16; ctx.beginPath(); ctx.ellipse(tx, ty, r, r * 0.6, 0, 0, 7); ctx.fill();
          ctx.globalAlpha = 1 - q; ctx.strokeStyle = col; ctx.lineWidth = 1.4 * (1 - q) + 0.4; ctx.beginPath(); ctx.ellipse(tx, ty, r, r * 0.6, 0, 0, 7); ctx.stroke();
          ctx.globalAlpha = 1;
          impact(ctx, tx, ty, q, 5 * big, '#ffffff', f.uid + Math.round(f.at * 100));
        }
      } else if (f.role === 'sword' || f.role === 'spear' || f.role === 'cavalry') {
        const q = Math.min(1, age / 0.22);
        if (f.role === 'spear') {
          // 창: 과녁을 꿰뚫는 곧은 빛줄기.
          const reach = 13 * big, cs = Math.cos(ang), sn = Math.sin(ang), head = Math.min(1, q / 0.35);
          ctx.globalAlpha = 1 - q;
          streak(ctx, tx - cs * reach, ty - sn * reach, tx + cs * reach * (head - 0.45), ty + sn * reach * (head - 0.45), 2.6 * big, col);
          streak(ctx, tx - cs * reach * 0.7, ty - sn * reach * 0.7, tx + cs * reach * (head - 0.5), ty + sn * reach * (head - 0.5), 1, '#ffffff');
          ctx.globalAlpha = 1;
        } else slash(ctx, tx, ty, (f.role === 'cavalry' ? 10 : 7.5) * big, ang, q, col);
        if (age > 0.04) impact(ctx, tx, ty, (age - 0.04) / 0.2, (f.role === 'cavalry' ? 8 : 6) * big, f.crit ? '#ffd0a0' : '#ffffff', f.uid + Math.round(f.at * 100));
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
    } else if (f.kind === 'burst' && age < 0.6 && input.calm) {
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
  screen.imageSmoothingEnabled = true; screen.imageSmoothingQuality = 'high';
  if (mapStore) {
    const seen = mapRectOf(v);
    screen.drawImage(mapStore.canvas, (seen.x0 - mapStore.rect.x0) * MAP_PX, (seen.y0 - mapStore.rect.y0) * MAP_PX, v.cols * MAP_PX, v.rows * MAP_PX,
      Math.round(v.offX), Math.round(v.offY), v.cols * T * v.scale, v.rows * T * v.scale);
  }
  screen.drawImage(world, Math.round(v.offX), Math.round(v.offY), v.cols * T * v.scale, v.rows * T * v.scale);

  // 글자 덧쓰기
  screen.textAlign = 'center'; screen.textBaseline = 'middle';
  for (const g of ov.glyphs) {
    screen.font = `800 ${Math.max(8, Math.round(v.scale * g.size))}px ${SERIF}`;
    screen.fillStyle = '#fbf2dc'; screen.fillText(g.text, sx(v, g.x), sy(v, g.y) + 1);
  }
  // 등급: 어두운 반투명 알약 꼴 바탕에 등급 빛깔 글자와 가는 테(2026-12-10, 예전의 색 채운 네모는 줄어든 인물에 견줘 너무 크고 투박했다).
  // 예전에는 병사·장수 각각 ★1~3이라 정예(★★★)가 희귀(★)보다 높아 보였다.
  // 등급은 머리 위 별로 보인다(일반 ★1 ~ 고대 ★6, 신화 ★7). 별빛은 등급 빛깔. 2026-12-10: 글자 이름표에서 바꿨다.
  // 칸이 좁으면 별 사이를 좁혀 겹친다(한 줄이 칸 너비를 넘지 않게).
  const sr = Math.max(4, v.scale * 1.7), sh2 = Math.round(sr * 2);
  const starPath = (cx: number, cy: number) => {
    screen.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? sr * 0.46 : sr; screen.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    screen.closePath();
  };
  /** 머리 위 별과 발밑 이름이 차지한 화면 네모(가운데 x·y, 반 너비·반 높이). 진형 이름표가 이들을 피해 앉는다. */
  const busy: { x: number; y: number; hw: number; hh: number }[] = [];
  screen.lineJoin = 'round';
  for (const st of ov.stars) {
    const g = GRADES[st.grade], x = sx(v, st.x), y = sy(v, st.y), n = st.grade + 1;
    const step = n > 1 ? Math.min(sr * 1.75, (v.scale * T * 0.9 - sr * 2) / (n - 1)) : 0;
    const w = step * (n - 1) + sr * 2, h = sh2;
    busy.push({ x, y, hw: w / 2 + 1, hh: sr + 1 });
    for (let i = 0; i < n; i++) {
      starPath(x - w / 2 + sr + i * step, y);
      screen.strokeStyle = 'rgba(14,16,14,0.9)'; screen.lineWidth = Math.max(2, sr * 0.55); screen.stroke();
      screen.fillStyle = g.color; screen.fill();
    }
    // 잠금(합성 재료로 쓰지 않는 유닛): 별 오른쪽에 자물쇠.
    if (st.keep) {
      const u = Math.max(1, Math.round(h / 7)), lx = Math.round(x + w / 2) + 2, ly = Math.round(y - h / 2);
      screen.fillStyle = INK; screen.fillRect(lx - 1, ly - 1, 6 * u + 2, h + 2);
      screen.fillStyle = '#e8eef4';
      screen.fillRect(lx + u, ly, 4 * u, u); screen.fillRect(lx + u, ly, u, 3 * u); screen.fillRect(lx + 4 * u, ly, u, 3 * u);
      screen.fillStyle = '#ffd76a'; screen.fillRect(lx, ly + 3 * u, 6 * u, h - 3 * u);
      screen.fillStyle = INK; screen.fillRect(lx + Math.floor(2.5 * u), ly + 4 * u, u, Math.max(u, h - 6 * u));
    }
  }
  /** 체력 알약: 어두운 바탕에 남은 만큼 채운 막대와 가운데 글자. 성과 관문이 같이 쓴다. */
  const pillFont = (bh: number) => `700 ${Math.max(10, Math.round(bh * 0.68))}px ${UI_FONT}`;
  /** 글이 막대보다 길면(영어) 글에 맞춰 넓힌 너비. */
  const pillWidth = (bw: number, bh: number, label: string) => { screen.font = pillFont(bh); return Math.max(bw, Math.ceil(screen.measureText(label).width) + 10); };
  const hpPill = (cx: number, cy: number, bw: number, bh: number, k: number, fill: string, label: string) => {
    const x0 = Math.round(cx - bw / 2) + 0.5, y0 = Math.round(cy - bh / 2) + 0.5;
    screen.beginPath(); screen.roundRect(x0, y0, bw, bh, bh / 2); screen.fillStyle = 'rgba(14,16,14,0.86)'; screen.fill();
    if (k > 0) {
      screen.save(); screen.beginPath(); screen.roundRect(x0 + 2, y0 + 2, bw - 4, bh - 4, (bh - 4) / 2); screen.clip();
      screen.fillStyle = fill;
      screen.fillRect(x0 + 2, y0 + 2, (bw - 4) * k, bh - 4);
      screen.fillStyle = 'rgba(255,255,255,0.16)'; screen.fillRect(x0 + 2, y0 + 2, (bw - 4) * k, (bh - 4) / 2);
      screen.restore();
    }
    screen.beginPath(); screen.roundRect(x0, y0, bw, bh, bh / 2); screen.strokeStyle = 'rgba(233,220,184,0.6)'; screen.lineWidth = 1; screen.stroke();
    screen.font = pillFont(bh);
    screen.lineJoin = 'round'; screen.lineWidth = 3; screen.strokeStyle = 'rgba(14,16,14,0.85)'; screen.strokeText(label, cx, cy + 0.5);
    screen.fillStyle = '#fbf2dc'; screen.fillText(label, cx, cy + 0.5);
  };
  // 성 체력: 북쪽 성벽 위에 막대와 숫자. 성이 화면 밖으로 잘리면(좁은 화면) 왼쪽 가장자리에 붙인다.
  {
    const cb = castleBox(v), k = Math.max(0, Math.min(1, s.hp / s.maxHp));
    const label = L(`성 ${Math.max(0, Math.ceil(s.hp))} / ${s.maxHp}`, `Castle ${Math.max(0, Math.ceil(s.hp))} / ${s.maxHp}`);
    const bh = Math.round(Math.max(13, Math.min(20, v.scale * 5))), bw = pillWidth(Math.round(Math.max(84, Math.min(170, v.scale * 44))), bh, label);
    const cx = Math.max(bw / 2 + 8, sx(v, (cb.left + cb.right) / 2)), cy = Math.max(bh, sy(v, cb.top) - bh * 0.2);
    const hurt = bt - lastLeak < 0.3 && !plan;
    hpPill(cx, cy, bw, bh, k, hurt ? '#ffffff' : k > 0.5 ? '#c8463a' : k > 0.2 ? '#d9822b' : '#e8402e', label);
  }
  // 관문 체력: 누각 왼쪽, 길 위 목책 자리(누각 위는 화면 위 끝에 붙어 자리가 없다). 무너지면 빈 막대에 「무너짐」.
  const gateDef = gateOf(s);
  if (gateDef && s.gate) {
    const gp = pathPoint(gateDef.d), k = Math.max(0, Math.min(1, s.gate.hp / s.gate.maxHp));
    const label = k > 0 ? `${L(gateDef.name, 'Gate')} ${Math.ceil(s.gate.hp)} / ${s.gate.maxHp}` : L(`${gateDef.name} 무너짐`, 'Gate fallen');
    const bh = Math.round(Math.max(12, Math.min(17, v.scale * 4.2))), bw = pillWidth(Math.round(Math.max(76, Math.min(130, v.scale * 32))), bh, label);
    const cx = sx(v, gx(v, gp.x) - 14) - bw / 2, cy = Math.max(bh, sy(v, gy(v, gp.y - 0.5) - 9));
    const hit = s.gate.hitAt !== undefined && bt - s.gate.hitAt < 0.12;
    hpPill(cx, cy, bw, bh, k, hit ? '#fff3c4' : '#c9a54a', label);
  }
  // 장수 이름: 발밑, 등급 빛깔 글자에 어두운 테.
  const tfs = Math.max(9, Math.round(v.scale * 3.3));
  const tagMax = (gx(v, 1) - gx(v, 0)) * v.scale - 2;
  screen.lineJoin = 'round';
  for (const n of ov.tags) {
    const x = sx(v, n.x), y = sy(v, n.y);
    // 한 칸보다 긴 이름은 옆 칸 이름과 겹치지 않게 글자를 줄인다.
    screen.font = `700 ${tfs}px ${UI_FONT}`;
    const full = screen.measureText(n.text).width;
    if (full > tagMax) screen.font = `700 ${(tfs * tagMax / full).toFixed(1)}px ${UI_FONT}`;
    screen.lineWidth = 3; screen.strokeStyle = 'rgba(14,16,14,0.9)'; screen.strokeText(n.text, x, y);
    screen.fillStyle = n.color; screen.fillText(n.text, x, y);
    busy.push({ x, y, hw: screen.measureText(n.text).width / 2 + 2, hh: tfs / 2 + 2 });
  }
  // 진형 이름표: 진형 한가운데에서 가까운 칸 모서리(네 칸이 만나는 곳) 가운데, 머리 위 별·발밑 이름·다른 진형 이름표와 겹치지 않는 자리를 고른다.
  // 모서리는 몸통을 가장 덜 가린다. 몸통도 되도록 피한다. 겹치지 않는 자리가 없으면 겹침이 가장 적은 자리. 2026-12-10: 첫 칸 발밑에서 옮겼다.
  const ffs = Math.max(10, Math.round(v.scale * 4.2));
  screen.font = `700 ${ffs}px ${UI_FONT}`;
  for (const f of analysis.formations) {
    const mr = f.cells.reduce((m, [r]) => m + r + 0.5, 0) / f.cells.length, mc = f.cells.reduce((m, [, c]) => m + c + 0.5, 0) / f.cells.length;
    const hw = (Math.ceil(screen.measureText(f.name).width) + Math.round(ffs * 1.1)) / 2, hh = (ffs + 7) / 2;
    let best = { x: 0, y: 0, cost: Infinity };
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) for (const dy of [0, -0.16, 0.16, -0.32, 0.32]) {
      const x = sx(v, gx(v, c)), y = sy(v, gy(v, r + dy));
      let over = 0;
      // 얼굴·몸통(머리 위 별 바로 아래)을 가리는 것도 덜 좋다(글자 겹침보다는 가볍게).
      for (const st of ov.stars) { const qx = sx(v, st.x), qy = sy(v, st.y + 11), qw = v.scale * 6, qh = v.scale * 9; over += 0.12 * Math.max(0, Math.min(x + hw, qx + qw) - Math.max(x - hw, qx - qw)) * Math.max(0, Math.min(y + hh, qy + qh) - Math.max(y - hh, qy - qh)); }
      for (const q of busy) over += Math.max(0, Math.min(x + hw, q.x + q.hw) - Math.max(x - hw, q.x - q.hw)) * Math.max(0, Math.min(y + hh, q.y + q.hh) - Math.max(y - hh, q.y - q.hh));
      const cost = over * 1000 + Math.hypot(c - mc, r + dy - mr) * 40;
      if (cost < best.cost) best = { x, y, cost };
    }
    const { x, y } = best;
    busy.push({ x, y, hw, hh });
    screen.beginPath(); screen.roundRect(Math.round(x - hw) + 0.5, Math.round(y - hh) + 0.5, hw * 2, hh * 2, 4);
    screen.fillStyle = 'rgba(96,22,18,0.92)'; screen.fill();
    screen.strokeStyle = '#e9c66a'; screen.lineWidth = 1; screen.stroke();
    screen.fillStyle = '#fbf2dc'; screen.fillText(f.name, x, y + 0.5);
  }
  screen.font = `700 ${Math.max(11, Math.round(v.scale * 5.5))}px ${UI_FONT}`;
  for (const n of ov.names) {
    screen.lineWidth = 3; screen.strokeStyle = INK; screen.strokeText(n.text, sx(v, n.x), sy(v, n.y) - 8);
    screen.fillStyle = '#ffe27a'; screen.fillText(n.text, sx(v, n.x), sy(v, n.y) - 8);
  }
  const big = `700 ${Math.max(12, Math.round(v.scale * 6))}px ${UI_FONT}`, small = `700 ${Math.max(10, Math.round(v.scale * 4.4))}px ${UI_FONT}`;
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

/** 스킬 연출 층(fxLayer.ts)에 넘기는 자리 계산: 격자 좌표를 판 화소로. 발·맞은 자리는 칸 가운데보다 조금 아래. */
function fxScene(v: View, s: RunState): FxScene {
  const at = (x: number, y: number) => ({ x: gx(v, x), y: gy(v, y) + 6 });
  return {
    tile: T,
    caster: f => ({ x: gx(v, f.c + 0.5), y: gy(v, f.r + 1) - 3 }),
    burst: f => at(f.x, f.y),
    foes: () => [...s.enemies].sort((a, b) => b.d - a.d).map(e => { const p = enemyPos(e); return at(p.x, p.y); }),
    allies: from => {
      const out: { x: number; y: number }[] = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (s.grid[gridIndex(r, c)]) out.push({ x: gx(v, c + 0.5), y: gy(v, r + 1) - 3 });
      return out.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
    },
    castle: () => { const p = pathPoint(CASTLE_D); return at(p.x + 0.6, p.y); },
    center: () => at(COLS / 2, ROWS / 2),
    // 각성한 장수는 각성 무기로 바뀐 스킬(반경·기절 등)로 연출한다(엔진의 skillOf와 같게).
    skill: f => (f.ev || f.ult ? fxSkill(f) : skillOf(f.id, isAwake(s, f.id))),
  };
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
  screen.font = `700 ${size}px ${UI_FONT}`;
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
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  // 고해상도 그림(density 6)은 화소를 지키지 않고 부드럽게 맞춘다(도트는 정수 배로 또렷하게).
  const soft = isPainted(id) || sheetDensity(id) > 3;
  canvas.style.imageRendering = soft ? 'auto' : '';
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
    const fit = Math.min(w / SPRITE_W, h / SPRITE_H), k = soft ? fit : Math.max(1, Math.floor(fit));
    if (soft) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
    blit(ctx, sheet, Math.round((w - SPRITE_W * k) / 2), Math.round(h - SPRITE_H * k), SPRITE_W * k, SPRITE_H * k);
    ctx.imageSmoothingEnabled = false;
    return;
  }
  if (sheet) {
    // 시트 화소가 고르게 찍히도록 배율은 정수로 두고, 남는 자리는 자르는 틀을 넓히거나 좁혀 채운다.
    const b = sheetBust(id), fit = Math.max(w / b.w, h / b.h), k = soft ? fit : Math.max(1, Math.round(Math.min(w / b.w, h / b.h)));
    // 고해상도 초상은 머리 위에 틈을 두어(칸 높이의 8%) 카드 위쪽 표식이 얼굴을 가리지 않게 한다.
    const cw = w / k, ch = h / k, cx = b.x + b.w / 2, cy = b.y + b.h / 2 - (soft ? ch * 0.08 : 0);
    if (soft) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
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
