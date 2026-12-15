/**
 * 그려 둔 스프라이트 시트(투명 PNG)로 그리는 장수와 황건적. 장수 80명과 적 병사·우두머리 모두 시트가 있다(looks.ts의 겉모습으로 생성).
 * 시트는 scripts/three-kingdoms-defense-art/build.mjs가 만든다: ★1~5 다섯 묶음 × 동작 줄(앞모습 다섯 + 뒷모습) × 프레임 넷.
 * 프레임은 96×120으로 장수 칸(32×40)의 세 배 촘촘한 고밀도 3/4 시점 도트다. 전장 캔버스를 화면 배율에 맞춰 키워 그린다.
 * 채색 장수(looks.ts paint)는 프레임이 192×240(여섯 배)인 부드러운 그림이고(★마다 한 장, <id>-<★>.png), 따로 고해상도 초상화(portraits/<id>.png)가 있다.
 * 같은 장수의 도트 시트(<id>.png)도 그대로 두어, paint를 끄면 바로 도트로 돌아간다.
 * 손으로 그리거나 AI로 만든 도트(unitArt.ts, scripts/three-kingdoms-defense-art/units.mjs가 묶는다)가 있는 장수는 생성기 시트 대신 그것을 쓴다:
 * units/<id>.webp 한 장(★ 구분 없음), 있는 동작 줄만, 프레임 = 장수 칸 × density. 없는 동작은 앞모습·대기로 대신한다.
 * 시트를 아직 못 읽었거나 읽지 못하면 null을 돌린다. 읽는 중(sheetLoading)이면 그리는 쪽은 몸을 비워 두고 기다리고,
 * 읽지 못했을 때만 코드 도트(sprites.ts)로 그린다(예전 그림이 보였다가 새 그림으로 바뀌지 않게). 메뉴에서 미리 읽는다(preloadSheets).
 */
import { ENEMIES, type EnemyKind } from './data';
import { ENEMY_LOOKS, LOOKS } from './looks';
import { SPRITE_H, SPRITE_W } from './sprites';
import { UNIT_ART, type UnitArt } from './unitArt';
import { atlasTile, type PortraitAtlas } from '../three-kingdoms-card/lib/portraitAtlas';


/** 장수 또는 황건적(enemy-) 겉모습. */
const lookOf = (id: string) => LOOKS[id] ?? ENEMY_LOOKS[id];
/** 따로 그린 도트(unitArt.ts)가 있으면 그 정보. */
const customOf = (id: string): UnitArt | undefined => (Object.hasOwn(UNIT_ART, id) ? UNIT_ART[id] : undefined);
/** 생성기 시트 대신 따로 그린 도트를 쓰는 장수인가. */
export const isCustom = (id: string) => !!customOf(id);
/**
 * 적이 쓰는 시트 id. 보통 enemy-<kind>이고, 적 시트가 없는 우두머리(ENEMIES.stand)는 같은 인물의 아군 시트를 빌린다.
 * 2·3장 우두머리 10명은 2026-12-15에 적 시트(units/enemy-<kind>.webp)를 넣어 모두 그쪽을 쓴다.
 */
export const enemySheetId = (kind: EnemyKind) => {
  const id = `enemy-${kind}`, stand = ENEMIES[kind].stand;
  return stand && !customOf(id) ? stand : id;
};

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
 * 4: 조운을 채색 그림(6배 시트)으로(2026-12-09, 새 아트 방향 샘플).
 * 5: 병사 다섯을 2차 도트로(2026-12-09, 판 갑옷·병과별 색).
 * 6: 장수(조운 빼고)와 황건적도 2차 도트로(2026-12-09).
 * 7: 2차 도트 말(가는 대롱뼈·발굽, 판 마갑)(2026-12-09).
 */
const SHEET_VERSION = 7;
/** 시트가 장수 칸보다 몇 배 촘촘한가. 도트 프레임 = 장수 칸 × 3 = 96×120 시트 화소, 채색 프레임 = × 6 = 192×240. */
const SHEET_DENSITY = 3;
/** 채색 시트 밀도(build.mjs의 PAINT_DENSITY와 같다). 도트(3)의 배수라 한 판에 섞여도 도트가 고르게 찍힌다(render.ts resOf). */
export const PAINT_DENSITY = 6;
/** 채색 그림 장수인가(도트가 아니라 부드럽게 줄이고 키워 그린다). */
export const isPainted = (id: string) => !customOf(id) && !!lookOf(id)?.paint;
export const sheetDensity = (id: string) => customOf(id)?.density ?? (isPainted(id) ? PAINT_DENSITY : SHEET_DENSITY);
/**
 * 머리 꼭대기(장수 칸 좌표, ★ 높이): 기병은 말 위라 높다.
 * 채색 보병은 다리를 1.2배로 늘려(r3person PAINT_BODY) 투구 꼭대기가 칸 위에서 약 10.5줄, 깃은 8줄까지 온다.
 */
export const sheetHeadTop = (id: string) => customOf(id)?.headTop ?? (lookOf(id)?.horse ? 5 : isPainted(id) ? 9 : 10);
/**
 * 초상으로 잘라 쓸 머리·가슴 칸(시트 화소): 머리 가운데가 위에서 1/3쯤 오게.
 * 머리 가운데는 리그 시점 계산으로 보병 (46,43), 기병 (48,28). 보병은 2026-12-08에 1.4배로 키워 머리가 5화소 올라갔다.
 * 채색 장수는 따로 그린 초상화(portraitFrame)를 쓰고, 그것을 못 읽었을 때만 시트(192×240)에서 머리 둘레를 자른다.
 */
export const sheetBust = (id: string) =>
  customOf(id)?.bust ?? (isPainted(id) ? (lookOf(id)?.horse ? { x: 60, y: 30, w: 72, h: 72 } : { x: 62, y: 58, w: 72, h: 72 }) : lookOf(id)?.horse ? { x: 30, y: 15, w: 36, h: 36 } : { x: 28, y: 30, w: 36, h: 36 });

const images = new Map<string, HTMLImageElement | 'failed'>();
/** 채색 장수 초상화(★1~5 가로, 칸마다 PORTRAIT×PORTRAIT). */
const portraits = new Map<string, HTMLImageElement | 'failed'>();
export const PORTRAIT = 256;
/** 한 번이라도 읽지 못한 시트(fileOf). 다시 읽는 동안(실패 뒤 10초마다)에는 비워 두지 않고 코드 도트로 그린다(깜빡이지 않게). */
const everFailed = new Set<string>();
/** 읽히기를 기다리는 다시 그리기: 장수마다, 그리는 곳(캔버스 등)마다 하나만 둔다. */
const waiting = new Map<string, Map<object, () => void>>();

/** 별(성급)을 1~5로. */
const starOf = (star: number) => Math.max(1, Math.min(5, Math.round(star) || 1));
/**
 * 시트 파일 이름(확장자 없이). 도트 장수는 ★1~5를 한 장(<id>.png)에, 채색 장수는 ★마다 한 장(<id>-<★>.png)에 담는다:
 * 채색 시트는 다섯 별을 한 장에 담으면 2MB가 넘어(저장소 규칙 1MB) 나누었다. 메뉴의 미리 읽기(preloadSheets)는 다섯 장을 다 읽는다(도트 시트를 다 읽는 것과 같게).
 */
const fileOf = (id: string, star: number) => (customOf(id) ? `units/${id}` : isPainted(id) ? `${id}-${starOf(star)}` : id);

/** 다 읽어 풀어 둔(디코딩한) 시트(fileOf). 여기 든 것만 그린다. */
const decoded = new Set<string>();
/** 지금 화면이 기다리는(그리는 쪽이 부른) 시트 가운데 아직 읽는 중인 수. 0이 될 때까지 미리 읽기는 새로 시작하지 않는다. */
let urgent = 0;
/** 지금 누가 부르는가: 0 그리는 쪽(급하다), 1 먼저 읽을 줄, 2 나중에 읽을 줄. */
let asking: 0 | 1 | 2 = 0;

function image(id: string, star = 1): HTMLImageElement | null {
  if (!hasSheet(id) || typeof Image === 'undefined') return null;
  const key = fileOf(id, star);
  let img = images.get(key);
  if (!img) {
    const el = new Image();
    // 화면이 기다리는 시트는 먼저, 미리 읽는 시트는 나중에 받는다(캐시가 없는 첫 방문에 대역폭을 화면에 보이는 장수에게 몰아준다).
    const hurry = asking === 0;
    if (hurry) urgent++;
    el.fetchPriority = hurry ? 'high' : asking === 1 ? 'auto' : 'low';
    const settle = () => {
      const cbs = waiting.get(key); waiting.delete(key); for (const cb of cbs?.values() ?? []) cb();
      if (hurry && --urgent === 0) pumpPreload();
    };
    // 받은 그림을 미리 풀어 둔다. 그러지 않으면 처음 그리는 순간 화면 스레드에서 풀어 그 프레임이 끊긴다(여러 장이 한꺼번에 오면 눈에 띈다).
    const ready = () => { decoded.add(key); settle(); };
    el.onload = () => { if (typeof el.decode === 'function') el.decode().then(ready, ready); else ready(); };
    el.onerror = () => { images.set(key, 'failed'); everFailed.add(key); settle(); setTimeout(() => images.delete(key), 10_000); }; // 잠깐 끊긴 것이면 10초 뒤 다시 읽는다
    // 따로 그린 시트(units/)는 손실 없는 WebP, 생성기 시트는 PNG.
    el.src = `/art/three-kingdoms-defense/${key}.${customOf(id) ? 'webp' : 'png'}?v=${customOf(id)?.v ?? SHEET_VERSION}`;
    images.set(key, el);
    img = el;
  }
  return img !== 'failed' && decoded.has(key) ? img : null;
}

/**
 * 삼국지 카드게임에 같은 인물이 있는 장수(이름이 같다): 그 게임의 채색 초상을 머리·가슴 초상으로 쓴다. [카드 장수 key, 아틀라스, 칸].
 * 카드게임 heroCatalog의 atlas·tile과 같아야 한다(tests/three-kingdoms-defense.test.mjs가 본다). 없는 장수(전국·초한·서양)는 전투 시트에서 자른다.
 */
export const CARD_FACES: Record<string, [string, PortraitAtlas, number]> = {
  xuchu: ['xuchu', 'expanded', 12],
  xiahouyuan: ['xiahouyuan', 'expanded', 10],
  xiahoudun: ['xiahoudun', 'expanded', 9],
  guojia: ['guojia', 'expanded', 17],
  zhangliao: ['zhangliao', 'expanded', 11],
  dianwei: ['dianwei', 'expanded', 13],
  caocao: ['caocao', 'original', 4],
  simayi: ['simayi', 'expanded', 8],
  xuhuang: ['xuhuang', 'expanded', 14],
  zhanghe: ['zhanghe', 'expanded', 15],
  liubei: ['liubei', 'expanded', 0],
  zhangfei: ['zhangfei', 'expanded', 1],
  huangzhong: ['huangzhong', 'expanded', 3],
  guanyu: ['guanyu', 'original', 0],
  zhaoyun: ['zhaoyun', 'original', 1],
  machao: ['machao', 'expanded', 2],
  zhugeliang: ['zhugeliang', 'original', 3],
  weiyan: ['weiyan', 'expanded', 6],
  jiangwei: ['jiangwei', 'expanded', 5],
  pangtong: ['pangtong', 'expanded', 4],
  huanggai: ['huanggai', 'expanded', 25],
  taishici: ['taishici', 'expansion2', 7],
  ganning: ['ganning', 'expanded', 24],
  sunshangxiang: ['sunshangxiang', 'original', 5],
  zhouyu: ['zhouyu', 'expanded', 21],
  luxun: ['luxun', 'expanded', 22],
  sunce: ['sunce', 'expanded', 20],
  sunquan: ['sunquan', 'expanded', 19],
  sunjian: ['sunjian', 'expansion4', 4],
  lvmeng: ['lumeng', 'expanded', 23],
  huaxiong: ['huaxiong', 'expansion3', 14],
  yuanshao: ['yuanshao', 'expanded', 29],
  dongzhuo: ['dongzhuo', 'expansion2', 9],
  diaochan: ['diaochan', 'expanded', 28],
  yanliang: ['yanliang', 'expansion3', 15],
  gongsunzan: ['gongsunzan', 'expansion3', 13],
  lubu: ['lubu', 'original', 2],
  chengong: ['chengong', 'expansion5', 13],
  gaoshun: ['gaoshun', 'expansion5', 12],
  wenchou: ['wenchou', 'expansion4', 6],
  'enemy-zhangjiao': ['zhangjiao', 'expansion2', 10],
};
const cardFace = (id: string) => (Object.hasOwn(CARD_FACES, id) ? CARD_FACES[id] : null);

/** 초상화를 기다리는 다시 그리기: 장수마다, 그리는 곳마다 마지막 하나(읽히든 못 읽히든 한 번 부른다). */
const portraitWaiting = new Map<string, Map<object, () => void>>();
/** 한 번이라도 읽지 못한 초상화(다시 읽는 동안에는 기다리지 않고 시트에서 자른다). */
const portraitEverFailed = new Set<string>();
/** 따로 그린 초상화가 있는 장수인가(카드게임 초상, 채색 장수, 또는 초상까지 그려 둔 도트 장수). */
export const hasPortrait = (id: string) => !!customOf(id)?.portrait || !!cardFace(id) || isPainted(id);
/** 초상화 이미지(읽는 중이면 null). 읽는 중이면 owner의 cb를 남겨 두었다가 읽히거나 실패하면 부른다. 초상화가 없는 장수면 null. */
function portraitImage(id: string, owner?: object, cb?: () => void): HTMLImageElement | null {
  if (!hasPortrait(id) || typeof Image === 'undefined') return null;
  let img = portraits.get(id);
  if (!img) {
    const el = new Image();
    const settle = () => { const cbs = portraitWaiting.get(id); portraitWaiting.delete(id); for (const f of cbs?.values() ?? []) f(); };
    el.onload = settle;
    el.onerror = () => { portraits.set(id, 'failed'); portraitEverFailed.add(id); settle(); setTimeout(() => portraits.delete(id), 10_000); };
    const c = customOf(id);
    const card = c ? null : cardFace(id);
    el.src = c ? `/art/three-kingdoms-defense/units/${id}-portrait.webp?v=${c.v}` : card ? atlasTile(card[1], card[2]).src : `/art/three-kingdoms-defense/portraits/${id}.png?v=${SHEET_VERSION}`;
    portraits.set(id, el);
    img = el;
  }
  const ready = img !== 'failed' && img.complete && img.naturalWidth > 0 ? img : null;
  if (!ready && img !== 'failed' && owner && cb) {
    const list = portraitWaiting.get(id) ?? new Map<object, () => void>();
    list.set(owner, cb);
    portraitWaiting.set(id, list);
  }
  return ready;
}
/**
 * 초상화 한 칸. 채색 장수는 ★마다 한 칸, 도트 장수는 한 장 전체(★ 구분 없음). smooth: 부드럽게 키울지(채색) 화소를 지킬지(도트).
 * 없거나 아직이면 null(읽히거나 실패하면 owner의 again을 부른다).
 */
export function portraitFrame(id: string, star: number, owner?: object, again?: () => void) {
  const img = portraitImage(id, owner, again);
  if (!img) return null;
  if (customOf(id)) return { img, sx: 0, sy: 0, sw: img.naturalWidth, sh: img.naturalHeight, smooth: false };
  const card = cardFace(id);
  if (card) {
    // 카드 초상은 ★ 구분 없이 한 칸. 아틀라스에서 그 칸만 잘라 부드럽게 줄인다.
    const t = atlasTile(card[1], card[2]), W = img.naturalWidth, H = img.naturalHeight;
    return { img, sx: t.x * W, sy: t.y * H, sw: t.w * W, sh: t.h * H, smooth: true };
  }
  const i = starOf(star) - 1;
  return { img, sx: i * PORTRAIT, sy: 0, sw: PORTRAIT, sh: PORTRAIT, smooth: true };
}
/** 초상화를 읽는 중이라 칸을 비워 두고 기다려야 하는가(그동안 시트에서 자른 도트 초상이 보였다가 바뀌지 않게). */
export function portraitLoading(id: string) {
  const img = portraits.get(id);
  return !!img && img !== 'failed' && !(img.complete && img.naturalWidth > 0) && !portraitEverFailed.has(id);
}

export const hasSheet = (id: string) => Object.hasOwn(LOOKS, id) || Object.hasOwn(ENEMY_LOOKS, id) || isCustom(id);
/** 시트를 다 읽어 지금 그릴 수 있는가(읽기 시작도 이걸로 한다). star는 채색 장수만 본다(★마다 파일이 따로다). */
export const sheetReady = (id: string, star = 1) => image(id, star) !== null;

/** 시트가 있는데 아직 읽는 중인가(다 읽지도, 못 읽지도 않았다). */
export const sheetPending = (id: string, star = 1) => hasSheet(id) && typeof Image !== 'undefined' && !image(id, star) && images.get(fileOf(id, star)) !== 'failed';

/**
 * 시트를 읽는 중이라 몸을 비워 두고 기다려야 하는가. 그동안 코드 도트로 그리면 예전 그림이 보였다가 시트로 바뀌므로
 * 다 읽거나 못 읽을 때까지 기다린다. 한 번 못 읽은 시트는 다시 읽는 동안 기다리지 않는다.
 */
export const sheetLoading = (id: string, star = 1) => sheetPending(id, star) && !everFailed.has(fileOf(id, star));

/**
 * 미리 읽기 줄(앞에 둔 것부터). 한꺼번에 다 요청하면 대역폭을 나눠 써 전장에 선 장수까지 늦게 읽히므로 몇 장씩만 읽는다.
 * 줄은 둘이다(2026-12-11). 먼저 읽을 것(지금 화면에 서는 장수·적: 메뉴 전장, 병사, 첫 세력)은 여섯 장씩,
 * 나머지(아직 안 뽑은 장수, 뒤 세력의 적: 100장 남짓, 10MB쯤)는 먼저 읽을 것이 끝난 뒤 두 장씩 천천히 읽는다.
 * 그전에는 120장을 한 줄로 읽어, 캐시가 빈 첫 방문에 메뉴 전장과 첫 웨이브의 그림이 늦게 떴다.
 */
const preloadQueue: [string, number][] = [];
const laterQueue: [string, number][] = [];
let preloading = 0, firstLeft = 0;
const PRELOAD_AT_ONCE = 6, LATER_AT_ONCE = 2;
/** 먼저 읽을 그림이 읽힐 때마다 알릴 곳(onPreload). */
const listeners = new Set<() => void>();
function pumpPreload() {
  for (;;) {
    const first = preloadQueue.length > 0;
    // 나머지는 먼저 읽을 것이 다 끝난 뒤에만, 한 번에 두 장까지.
    // 화면이 기다리는 시트가 있으면 그것부터 다 받는다(다 받으면 image가 다시 부른다).
    if (!first && (firstLeft > 0 || urgent > 0 || laterQueue.length === 0)) return;
    if (preloading >= (first ? PRELOAD_AT_ONCE : LATER_AT_ONCE)) return;
    const [id, star] = (first ? preloadQueue : laterQueue).shift()!;
    const done = () => { if (first) { firstLeft--; for (const f of [...listeners]) f(); } };
    if (images.has(fileOf(id, star))) { whenSheet(id, {}, done, star); continue; } // 그리는 쪽이 이미 읽기 시작했다
    preloading++;
    asking = first ? 1 : 2;
    image(id, star);
    asking = 0;
    whenSheet(id, {}, () => queueMicrotask(() => { preloading--; done(); pumpPreload(); }), star);
  }
}

/**
 * 시트들을 미리 읽어 둔다(앞에 둔 것부터, 몇 장씩). 전장에 처음 설 때 읽기 시작하면 한동안 비어 보인다.
 * 그리는 쪽(image)이 부르는 시트는 이 줄을 기다리지 않고 곧바로 읽는다.
 * later: 당장 화면에 서지 않는 그림(먼저 읽을 것이 끝난 뒤 천천히 읽는다).
 */
export function preloadSheets(ids: Iterable<string>, later = false) {
  for (const id of ids) {
    if (!hasSheet(id)) continue;
    const stars = isPainted(id) ? [1, 2, 3, 4, 5] : [1]; // 도트·따로 그린 도트는 한 장
    for (const st of stars) { (later ? laterQueue : preloadQueue).push([id, st]); if (!later) firstLeft++; }
  }
  // 첫 화면이 제 장수들을 먼저 부르도록 두 프레임 기다렸다 시작한다(그 시트들이 다 오면 이어서 읽는다).
  if (typeof requestAnimationFrame === 'undefined') pumpPreload();
  else requestAnimationFrame(() => requestAnimationFrame(pumpPreload));
}
/** 먼저 읽을 그림 가운데 아직 못 읽은 장 수(메뉴의 「그림을 불러오는 중」). */
export const preloadLeft = () => firstLeft;
/** 먼저 읽을 그림이 한 장 읽힐 때마다 부른다. 돌려주는 함수로 그만둔다. */
export function onPreload(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb); }; }

/** 시트가 있는 모든 id. 판마다 나오는 황건적을 먼저, 그다음 장수. */
export const allSheetIds = () => [...new Set([...Object.keys(ENEMY_LOOKS), ...Object.keys(UNIT_ART).filter(id => id.startsWith('enemy-'))]), ...Object.keys(LOOKS)];

/**
 * 시트를 읽으면(또는 못 읽으면) 한 번 부른다. 이미 읽었으면 바로. 초상처럼 한 번만 그리는 곳이 다시 그릴 때 쓴다.
 * owner(그리는 캔버스 등)마다 마지막 부탁 하나만 남긴다.
 */
export function whenSheet(id: string, owner: object, cb: () => void, star = 1) {
  if (!hasSheet(id) || typeof Image === 'undefined') return;
  const img = image(id, star), key = fileOf(id, star);
  if (img || images.get(key) === 'failed') { cb(); return; }
  const list = waiting.get(key) ?? new Map<object, () => void>();
  list.set(owner, cb);
  waiting.set(key, list);
}

/** 되풀이하는 동작(번호가 넘치면 처음으로). 나머지(공격·맞음·쓰러짐)는 마지막 프레임에 머문다. */
const LOOP = new Set<SheetAnim>(['idle', 'walk', 'idleBack', 'walkBack']);
/** 따로 그린 도트에서 그 동작이 실린 줄(없으면 뒷모습 → 앞모습 → 대기 순으로 대신한다). */
function customAnim(c: UnitArt, anim: SheetAnim) {
  const front = anim.endsWith('Back') ? anim.slice(0, -4) : anim;
  // 적 시트에는 대기 줄이 없다(걷기·맞기·쓰러지기): 없는 동작은 첫 줄(걷기)로 대신한다.
  const name = c.rows.includes(anim) ? anim : c.rows.includes(front) ? front : c.rows.includes('idle') ? 'idle' : c.rows[0];
  return { row: c.rows.indexOf(name), ...c.anims[name] };
}
/** 그 동작의 프레임 수(공격처럼 정해진 시간에 나눠 그릴 때). */
export const sheetFrames = (id: string, anim: SheetAnim) => {
  const c = customOf(id);
  if (c) return customAnim(c, anim).frames;
  return SHEET_ANIMS[(anim.endsWith('Back') ? anim.slice(0, -4) : anim) as FrontAnim].frames;
};
/** 그 동작의 초당 프레임. 따로 그린 도트는 metadata의 fps, 아니면 fallback. */
export const sheetFps = (id: string, anim: SheetAnim, fallback: number) => {
  const c = customOf(id);
  return c ? customAnim(c, anim).fps : fallback;
};

/** 한 프레임의 시트 자리. 시트가 없거나 아직 못 읽었으면 null. */
export function sheetFrame(id: string, star: number, anim: SheetAnim, index: number) {
  const img = image(id, star);
  if (!img) return null;
  const c = customOf(id);
  if (c) {
    const a = customAnim(c, anim), k = c.density, sw = c.width * k, sh = SPRITE_H * k;
    const i = LOOP.has(anim) ? ((index % a.frames) + a.frames) % a.frames : Math.max(0, Math.min(a.frames - 1, index));
    return { img, sx: i * sw, sy: a.row * sh, sw, sh, density: k };
  }
  // 뒷모습이 없는 동작이면 앞모습으로 그린다.
  const front = (anim.endsWith('Back') ? anim.slice(0, -4) : anim) as FrontAnim, bi = backRows(id).indexOf(anim as BackAnim);
  const a = bi >= 0 ? { row: 5 + bi, frames: SHEET_ANIMS[front].frames } : SHEET_ANIMS[front];
  // 채색 시트는 ★마다 따로라 그 장 안의 줄만 센다.
  const row = (isPainted(id) ? 0 : (starOf(star) - 1) * rowsPerStar(id)) + a.row;
  const i = LOOP.has(anim) ? ((index % a.frames) + a.frames) % a.frames : Math.max(0, Math.min(a.frames - 1, index));
  const k = sheetDensity(id), sw = SPRITE_W * k, sh = SPRITE_H * k;
  return { img, sx: i * sw, sy: row * sh, sw, sh, density: k };
}
