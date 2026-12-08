/**
 * 그려 둔 스프라이트 시트(투명 PNG)로 그리는 장수와 황건적. 장수 80명과 적 병사·우두머리 모두 시트가 있다(looks.ts의 겉모습으로 생성).
 * 시트는 scripts/three-kingdoms-defense-art/build.mjs가 만든다: ★1~5 다섯 묶음 × 동작 줄(앞모습 다섯 + 뒷모습) × 프레임 넷.
 * 프레임은 96×120으로 장수 칸(32×40)의 세 배 촘촘한 고밀도 3/4 시점 도트다. 전장 캔버스를 화면 배율에 맞춰 키워 그린다.
 * 시트를 아직 못 읽었거나 읽지 못하면 null을 돌려 코드 도트(sprites.ts)로 그리게 한다.
 * 다만 읽는 중(sheetLoading)에는 잠깐 비워 두어 작은 코드 도트가 보였다가 바뀌는 일이 없게 하고, 메뉴에서 미리 읽는다(preloadSheets).
 */
import { ENEMY_LOOKS, LOOKS } from './looks';
import { SPRITE_H, SPRITE_W } from './sprites';


/** 장수 또는 황건적(enemy-) 겉모습. */
const lookOf = (id: string) => LOOKS[id] ?? ENEMY_LOOKS[id];

type FrontAnim = 'idle' | 'walk' | 'attack' | 'hit' | 'death';
/** 뒷모습(등을 보이며 오른쪽 위를 본다). 장수는 대기·공격, 황건적은 걷기만 있다. */
type BackAnim = 'idleBack' | 'attackBack' | 'walkBack';
export type SheetAnim = FrontAnim | BackAnim;
/** 시트 안 앞모습 동작 줄 순서와 프레임 수(build.mjs의 ORDER와 같다). */
export const SHEET_ANIMS: Record<FrontAnim, { row: number; frames: number }> = {
  idle: { row: 0, frames: 4 }, walk: { row: 1, frames: 4 }, attack: { row: 2, frames: 4 }, hit: { row: 3, frames: 2 }, death: { row: 4, frames: 4 },
};
/** 앞모습 다섯 줄 뒤에 붙는 뒷모습 줄(build.mjs의 BACK과 같다). */
const backRows = (id: string): BackAnim[] => (id in ENEMY_LOOKS ? ['walkBack'] : ['idleBack', 'attackBack']);
const rowsPerStar = (id: string) => 5 + backRows(id).length;
/**
 * 시트 배치 판. 줄 구성(rowsPerStar)이 바뀌면 올린다. 주소가 바뀌어야 서비스 워커·브라우저 캐시의 옛 시트를 쓰지 않는다.
 * 시트 그림이 바뀌어도(같은 id의 겉모습을 고쳐도) 올린다.
 * 2: 뒷모습 줄을 더함(2026-12-08).
 * 3: 황건 장사(enemy-brute)의 철퇴를 큰 칼로(2026-12-08, 병과 다섯).
 */
const SHEET_VERSION = 3;
/** 시트가 장수 칸보다 몇 배 촘촘한가. 프레임 = 장수 칸 × 3 = 96×120 시트 화소. */
const SHEET_DENSITY = 3;
export const sheetDensity = (_id: string) => SHEET_DENSITY;
/** 머리 꼭대기(장수 칸 좌표, ★ 높이): 기병은 말 위라 높다. */
export const sheetHeadTop = (id: string) => (lookOf(id)?.horse ? 5 : 10);
/**
 * 초상으로 잘라 쓸 머리·가슴 칸(시트 화소): 머리 가운데가 위에서 1/3쯤 오게.
 * 머리 가운데는 리그 시점 계산으로 보병 (46,43), 기병 (48,28). 보병은 2026-12-08에 1.4배로 키워 머리가 5화소 올라갔다.
 */
export const sheetBust = (id: string) => (lookOf(id)?.horse ? { x: 30, y: 15, w: 36, h: 36 } : { x: 28, y: 30, w: 36, h: 36 });

const images = new Map<string, HTMLImageElement | 'failed'>();
/**
 * 그 장수를 처음 그리려 한 시각(performance.now). 미리 읽기 시작한 때가 아니라 처음 그릴 때부터 잰다.
 * 다시 읽기(실패 뒤 10초)에도 지우지 않아, 한 번 기다린 장수는 다시 비워 두지 않는다.
 */
const started = new Map<string, number>();
/** 읽는 동안 비워 두는 최대 시간(ms). 이보다 늦으면 코드 도트로 그렸다가 읽히면 바꾼다. */
const HOLD_MS = 2000;
/** 읽히기를 기다리는 다시 그리기: 장수마다, 그리는 곳(캔버스 등)마다 하나만 둔다. */
const waiting = new Map<string, Map<object, () => void>>();

function image(id: string): HTMLImageElement | null {
  if (!hasSheet(id) || typeof Image === 'undefined') return null;
  let img = images.get(id);
  if (!img) {
    const el = new Image();
    const settle = () => { const cbs = waiting.get(id); waiting.delete(id); for (const cb of cbs?.values() ?? []) cb(); };
    el.onload = settle;
    el.onerror = () => { images.set(id, 'failed'); settle(); setTimeout(() => images.delete(id), 10_000); }; // 잠깐 끊긴 것이면 10초 뒤 다시 읽는다
    el.src = `/art/three-kingdoms-defense/${id}.png?v=${SHEET_VERSION}`;
    images.set(id, el);
    img = el;
  }
  return img !== 'failed' && img.complete && img.naturalWidth > 0 ? img : null;
}

export const hasSheet = (id: string) => Object.hasOwn(LOOKS, id) || Object.hasOwn(ENEMY_LOOKS, id);
/** 시트를 다 읽어 지금 그릴 수 있는가(읽기 시작도 이걸로 한다). */
export const sheetReady = (id: string) => image(id) !== null;

/** 시트가 있는데 아직 읽는 중인가(다 읽지도, 못 읽지도 않았다). */
export const sheetPending = (id: string) => hasSheet(id) && typeof Image !== 'undefined' && !image(id) && images.get(id) !== 'failed';

/**
 * 읽는 중인 시트를 앞으로 몇 ms 더 기다릴까(0이면 기다리지 않는다). 이때 코드 도트로 그리면 작은 그림이 보였다가
 * 시트로 바뀌어 튀므로, 그리는 쪽은 처음 그리려 한 때부터 HOLD_MS 동안 몸을 비워 두고 기다린다.
 */
export function sheetHoldLeft(id: string) {
  if (!sheetPending(id)) return 0;
  const now = performance.now();
  if (!started.has(id)) started.set(id, now);
  return Math.max(0, started.get(id)! + HOLD_MS - now);
}
export const sheetLoading = (id: string) => sheetHoldLeft(id) > 0;

/** 시트들을 미리 읽어 둔다(앞에 둔 것부터 요청한다). 전장에 처음 설 때 읽기 시작하면 한동안 비어 보인다. */
export function preloadSheets(ids: Iterable<string>) {
  for (const id of ids) image(id);
}

/** 시트가 있는 모든 id. 판마다 나오는 황건적을 먼저, 그다음 장수. */
export const allSheetIds = () => [...Object.keys(ENEMY_LOOKS), ...Object.keys(LOOKS)];

/**
 * 시트를 읽으면(또는 못 읽으면) 한 번 부른다. 이미 읽었으면 바로. 초상처럼 한 번만 그리는 곳이 다시 그릴 때 쓴다.
 * owner(그리는 캔버스 등)마다 마지막 부탁 하나만 남긴다.
 */
export function whenSheet(id: string, owner: object, cb: () => void) {
  if (!hasSheet(id) || typeof Image === 'undefined') return;
  const img = image(id);
  if (img || images.get(id) === 'failed') { cb(); return; }
  const list = waiting.get(id) ?? new Map<object, () => void>();
  list.set(owner, cb);
  waiting.set(id, list);
}

/** 한 프레임의 시트 자리. 시트가 없거나 아직 못 읽었으면 null. */
export function sheetFrame(id: string, star: number, anim: SheetAnim, index: number) {
  const img = image(id);
  if (!img) return null;
  // 뒷모습이 없는 동작이면 앞모습으로 그린다.
  const front = (anim.endsWith('Back') ? anim.slice(0, -4) : anim) as FrontAnim, bi = backRows(id).indexOf(anim as BackAnim);
  const a = bi >= 0 ? { row: 5 + bi, frames: SHEET_ANIMS[front].frames } : SHEET_ANIMS[front];
  const row = (Math.max(1, Math.min(5, star)) - 1) * rowsPerStar(id) + a.row;
  const i = Math.max(0, Math.min(a.frames - 1, index));
  const k = sheetDensity(id), sw = SPRITE_W * k, sh = SPRITE_H * k;
  return { img, sx: i * sw, sy: row * sh, sw, sh, density: k };
}
