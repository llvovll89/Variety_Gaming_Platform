/**
 * 그려 둔 스프라이트 시트(투명 PNG)로 그리는 장수와 황건적. 장수 80명과 적 병사·우두머리 모두 시트가 있다(looks.ts의 겉모습으로 생성).
 * 시트는 scripts/three-kingdoms-defense-art/build.mjs가 만든다: ★1~5 다섯 묶음 × 동작 다섯 줄 × 프레임 넷.
 * 프레임은 96×120으로 장수 칸(32×40)의 세 배 촘촘한 고밀도 3/4 시점 도트다. 전장 캔버스를 화면 배율에 맞춰 키워 그린다.
 * 시트를 아직 못 읽었거나 읽지 못하면 null을 돌려 코드 도트(sprites.ts)로 그리게 한다.
 */
import { ENEMY_LOOKS, LOOKS } from './looks';
import { SPRITE_H, SPRITE_W } from './sprites';


/** 장수 또는 황건적(enemy-) 겉모습. */
const lookOf = (id: string) => LOOKS[id] ?? ENEMY_LOOKS[id];

export type SheetAnim = 'idle' | 'walk' | 'attack' | 'hit' | 'death';
/** 시트 안 동작 줄 순서와 프레임 수(build.mjs의 ORDER와 같다). */
export const SHEET_ANIMS: Record<SheetAnim, { row: number; frames: number }> = {
  idle: { row: 0, frames: 4 }, walk: { row: 1, frames: 4 }, attack: { row: 2, frames: 4 }, hit: { row: 3, frames: 2 }, death: { row: 4, frames: 4 },
};
const ROWS_PER_STAR = 5;
/** 시트가 장수 칸보다 몇 배 촘촘한가. 프레임 = 장수 칸 × 3 = 96×120 시트 화소. */
const SHEET_DENSITY = 3;
export const sheetDensity = (_id: string) => SHEET_DENSITY;
/** 머리 꼭대기(장수 칸 좌표, ★ 높이): 기병은 말 위라 높다. */
export const sheetHeadTop = (id: string) => (lookOf(id)?.horse ? 5 : 12);
/**
 * 초상으로 잘라 쓸 머리·가슴 칸(시트 화소): 머리 가운데가 위에서 1/3쯤 오게.
 * 머리 가운데는 리그 시점 계산으로 보병 (46,48), 기병 (48,28).
 */
export const sheetBust = (id: string) => (lookOf(id)?.horse ? { x: 30, y: 15, w: 36, h: 36 } : { x: 28, y: 35, w: 36, h: 36 });

const images = new Map<string, HTMLImageElement | 'failed'>();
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
    el.src = `/art/three-kingdoms-defense/${id}.png`;
    images.set(id, el);
    img = el;
  }
  return img !== 'failed' && img.complete && img.naturalWidth > 0 ? img : null;
}

export const hasSheet = (id: string) => Object.hasOwn(LOOKS, id) || Object.hasOwn(ENEMY_LOOKS, id);
/** 시트를 다 읽어 지금 그릴 수 있는가(읽기 시작도 이걸로 한다). */
export const sheetReady = (id: string) => image(id) !== null;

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
  const a = SHEET_ANIMS[anim];
  const row = (Math.max(1, Math.min(5, star)) - 1) * ROWS_PER_STAR + a.row;
  const i = Math.max(0, Math.min(a.frames - 1, index));
  const k = sheetDensity(id), sw = SPRITE_W * k, sh = SPRITE_H * k;
  return { img, sx: i * sw, sy: row * sh, sw, sh, density: k };
}
