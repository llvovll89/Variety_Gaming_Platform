import type { Player } from './engine';
import type { ItemId } from './items';
import { L } from './lang';
import type { NoiseKind } from './noise';
import { swingMul } from './survival';

/**
 * 총(8단계): 권총·산탄총·소총의 수치와 쏘기·재장전 규칙. three.js·React를 모르는 순수 로직이다.
 *
 * - 판정은 쏘는 순간 곧바로 맞는 방식(hitscan)이다. 총알 한 줄(산탄총은 여러 알)이 몸 가운데에서 조준 쪽으로
 *   사거리까지 뻗고, 눈을 가리는 것(건물·담·버스, nav.seeLine과 같은 것)에 막힌다. 차·울타리·쉘터 구조물은
 *   낮아서 넘어 쏜다(쉘터 울타리 뒤에서 쏠 수 있다).
 * - 탄은 두 곳에 있다: 탄창(무기마다 Wear.mag)과 가방의 탄약(예비 탄). 재장전은 끝나는 순간에만 가방에서
 *   탄창으로 옮긴다. 그래서 도중에 무기를 바꾸거나 맞아서 그만두어도 탄이 사라지거나 늘지 않는다.
 * - 쏘는 간격(fireDelay)이 지나야 다음 발이 나간다. 소총은 누르고 있으면 이어 쏜다(auto).
 * - 내구도는 쏠 때마다 1씩 준다. 0이 되면 망가져 사라진다(근접 무기와 같다).
 * - 조준(21단계): 오른쪽 단추를 누르는 동안 덜 흩어지고 멀리 본다. 얼마나인지는 단 조준경(OPTICS)이 정하고, 쏠 때 aimed가
 *   그만큼 고친 수치를 낸다. 조준하지 않으면 조준경이 있어도 달라지지 않는다.
 */
export interface GunSpec {
  id: GunId;
  name: string;
  /** 이 총의 탄약 아이템. */
  ammo: ItemId;
  /** 한 알의 피해. 산탄총은 알마다 따로 맞는다. */
  damage: number;
  /** 한 번에 나가는 알 수(산탄총만 여럿). */
  pellets: number;
  /** 퍼지는 각(라디안, 반쪽). 알마다 이 안에서 고르게 흩어진다. */
  spread: number;
  /** 닿는 거리(m). */
  range: number;
  /** 멀수록 약해지는 정도: 사거리 끝에서 피해가 (1 - falloff)배. */
  falloff: number;
  /** 다음 발까지(초). */
  fireDelay: number;
  /** 누르고 있으면 이어 쏜다. */
  auto: boolean;
  /** 탄창에 드는 수. */
  mag: number;
  /** 재장전 시간(초). 산탄총은 한 알씩 넣어 모자란 수에 비례한다(reloadEach). */
  reload: number;
  reloadEach?: number;
  /** 한 알이 꿰뚫는 수(가까운 순). */
  pierce: number;
  knockback: number;
  stagger: number;
  noise: NoiseKind;
  /** 새것의 내구도(쏘는 횟수). */
  durability: number;
  /** 쏠 때 몸이 뒤로 젖혀지는 세기(그림, 0~1). */
  recoil: number;
  /** 달 수 있는 조준경(21단계). */
  optics: readonly OpticId[];
  /** 달 수 있는 그 밖의 부착물(30단계). */
  parts: readonly Exclude<PartId, OpticId>[];
  /** 대용량 탄창을 달았을 때 드는 수. */
  bigMag?: number;
  /** 소음기를 달았다(fitted가 적는다). 소리와 총구 불꽃이 작다. */
  quiet?: boolean;
}

/** 부착물의 자리(30단계). 무기 상태(Wear)의 필드 이름과 같다. */
export type PartSlot = 'optic' | 'muzzle' | 'magazine' | 'grip';
export type PartId = OpticId | 'suppressor' | 'extMag' | 'foregrip';

/** 부착물마다의 자리와 이름. 아이템 표(items.ts)의 part가 이것을 가리킨다. */
export const PARTS: Record<PartId, { slot: PartSlot; name: string }> = {
  reflex: { slot: 'optic', name: L('도트 사이트', 'Red dot sight') }, scope4: { slot: 'optic', name: L('4배율 스코프', '4x scope') },
  suppressor: { slot: 'muzzle', name: L('소음기', 'Suppressor') }, extMag: { slot: 'magazine', name: L('대용량 탄창', 'Extended mag') }, foregrip: { slot: 'grip', name: L('수직 손잡이', 'Foregrip') },
};
export const PART_SLOTS: readonly PartSlot[] = ['optic', 'muzzle', 'magazine', 'grip'];
export const SLOT_NAME: Record<PartSlot, string> = { optic: L('조준경', 'Sight'), muzzle: L('총구', 'Muzzle'), magazine: L('탄창', 'Magazine'), grip: L('손잡이', 'Grip') };

/** 부착물의 효과(30단계). 소음기는 사거리가 조금 줄고, 대용량 탄창은 갈아 끼우는 데 조금 더 걸린다. 손잡이는 퍼짐과 반동을 줄인다. */
export const PART_EFFECT = { suppressor: { range: 0.92 }, extMag: { reload: 1.12 }, foregrip: { spread: 0.72, recoil: 0.6 } } as const;
const QUIET: Partial<Record<NoiseKind, NoiseKind>> = { pistol: 'pistolQuiet', rifle: 'rifleQuiet' };

/** 이 총에 그 부착물을 달 수 있는가. */
export function fitsGun(g: Pick<GunSpec, 'optics' | 'parts'>, part: PartId): boolean {
  return (g.optics as readonly PartId[]).includes(part) || (g.parts as readonly PartId[]).includes(part);
}

const fittedCache = new Map<string, GunSpec>();
/**
 * 부착물을 단 총의 수치. 조준경은 조준할 때만 쓰여 여기서 다루지 않는다(aimed). 단 것이 없으면 표의 총 그대로이고, 같은 조합은 한 번만
 * 만든다(매 프레임 부른다).
 */
export function fitted(g: GunSpec, on: { muzzle?: unknown; magazine?: unknown; grip?: unknown }): GunSpec {
  if (!on.muzzle && !on.magazine && !on.grip) return g;
  const key = `${g.id}${on.muzzle ? 1 : 0}${on.magazine ? 1 : 0}${on.grip ? 1 : 0}`;
  let f = fittedCache.get(key);
  if (!f) {
    f = { ...g };
    if (on.muzzle) { f.quiet = true; f.noise = QUIET[g.noise] ?? g.noise; f.range = g.range * PART_EFFECT.suppressor.range; }
    if (on.magazine) { f.mag = g.bigMag ?? g.mag; f.reload = g.reload * PART_EFFECT.extMag.reload; }
    if (on.grip) { f.spread = g.spread * PART_EFFECT.foregrip.spread; f.recoil = g.recoil * PART_EFFECT.foregrip.recoil; }
    fittedCache.set(key, f);
  }
  return f;
}

/** 조준경의 종류(21단계). 아이템 표의 optic과 같다. */
export type OpticId = 'reflex' | 'scope4';

export interface Optic {
  name: string;
  /** 조준하는 동안: 겨눈 쪽으로 시야를 내미는 거리(m), 카메라 거리 배율(작을수록 당겨 본다), 퍼짐·사거리의 배율. */
  ahead: number; zoom: number; spread: number; range: number;
}

/** iron은 조준경 없이 가늠쇠로 겨눌 때. */
export const OPTICS: Record<OpticId | 'iron', Optic> = {
  iron: { name: L('가늠쇠', 'Iron sights'), ahead: 3, zoom: 1, spread: 0.7, range: 1 },
  reflex: { name: L('도트 사이트', 'Red dot sight'), ahead: 7, zoom: 0.96, spread: 0.45, range: 1.1 },
  scope4: { name: L('4배율 스코프', '4x scope'), ahead: 14, zoom: 0.9, spread: 0.2, range: 1.25 },
};

/** 조준하는 동안의 총 수치(조준하지 않으면 그대로). */
export function aimed(g: GunSpec, optic: OpticId | undefined, aiming: boolean): GunSpec {
  if (!aiming) return g;
  const o = OPTICS[optic ?? 'iron'];
  return { ...g, spread: g.spread * o.spread, range: g.range * o.range };
}

/** 총의 종류. 아이템 표(items.ts)와 서로 가리키므로 글자로 따로 적는다(GUNS의 키와 같아야 한다). */
export type GunId = 'pistol' | 'shotgun' | 'rifle' | 'smg' | 'hunter' | 'marksman';

export const GUNS = {
  // 중거리·중간 피해·빠름. 감염자 3발, 러너 2발.
  pistol: {
    id: 'pistol', name: L('권총', 'Pistol'), ammo: 'ammo9', damage: 36, pellets: 1, spread: 0.035, range: 14, falloff: 0.2,
    fireDelay: 0.24, auto: false, mag: 12, reload: 1.4, pierce: 1, knockback: 1.6, stagger: 0.8, noise: 'pistol', durability: 360, recoil: 0.45, optics: ['reflex'], parts: ['suppressor', 'extMag'], bigMag: 18,
  },
  // 근거리·아주 강함·느림. 8알 × 18, 가까이서는 한 방. 멀면 흩어지고 약해진다.
  shotgun: {
    id: 'shotgun', name: L('산탄총', 'Shotgun'), ammo: 'shells', damage: 18, pellets: 8, spread: 0.18, range: 8.5, falloff: 0.6,
    fireDelay: 0.9, auto: false, mag: 5, reload: 0.4, reloadEach: 0.42, pierce: 1, knockback: 1.1, stagger: 0.5, noise: 'shotgun', durability: 160, recoil: 1, optics: ['reflex'], parts: [],
  },
  // 원거리·중상 피해·이어 쏘기. 두 마리를 꿰뚫는다.
  rifle: {
    id: 'rifle', name: L('소총', 'Rifle'), ammo: 'ammo556', damage: 44, pellets: 1, spread: 0.025, range: 24, falloff: 0.15,
    fireDelay: 0.15, auto: true, mag: 24, reload: 2.1, pierce: 2, knockback: 1.8, stagger: 0.9, noise: 'rifle', durability: 600, recoil: 0.6, optics: ['reflex', 'scope4'], parts: ['suppressor', 'extMag', 'foregrip'], bigMag: 36,
  },
  // 21단계. 근거리·약함·아주 빠름. 권총탄을 빨리 먹는다.
  smg: {
    id: 'smg', name: L('기관단총', 'SMG'), ammo: 'ammo9', damage: 24, pellets: 1, spread: 0.07, range: 13, falloff: 0.35,
    fireDelay: 0.085, auto: true, mag: 30, reload: 1.8, pierce: 1, knockback: 0.9, stagger: 0.45, noise: 'pistol', durability: 750, recoil: 0.35, optics: ['reflex'], parts: ['suppressor', 'extMag', 'foregrip'], bigMag: 45,
  },
  // 아주 멀리·한 발씩. 평소 감염자는 한 방, 세 마리를 꿰뚫는다. 겨누지 않으면 잘 빗나간다. 산탄총만큼 크게 들린다.
  hunter: {
    id: 'hunter', name: L('사냥총', 'Hunting rifle'), ammo: 'ammo762', damage: 135, pellets: 1, spread: 0.05, range: 34, falloff: 0.1,
    fireDelay: 1.15, auto: false, mag: 5, reload: 0.5, reloadEach: 0.45, pierce: 3, knockback: 3, stagger: 1.4, noise: 'shotgun', durability: 220, recoil: 1, optics: ['reflex', 'scope4'], parts: [],
  },
  // 멀리·반자동.
  marksman: {
    id: 'marksman', name: L('지정사수 소총', 'Marksman rifle'), ammo: 'ammo762', damage: 80, pellets: 1, spread: 0.035, range: 30, falloff: 0.1,
    fireDelay: 0.38, auto: false, mag: 10, reload: 2.3, pierce: 2, knockback: 2.2, stagger: 1.1, noise: 'rifle', durability: 380, recoil: 0.75, optics: ['reflex', 'scope4'], parts: ['suppressor', 'extMag', 'foregrip'], bigMag: 15,
  },
} as const satisfies Record<GunId, GunSpec>;

/** 손에 든 총의 한순간 상태(세이브하지 않는다). 탄창의 탄 수는 장비(Wear.mag)에 있다. */
export interface Firearm {
  /** 다음 발까지 남은 시간. */
  cool: number;
  /** 재장전 중이면 진행. 끝나야 탄이 옮겨진다. */
  reload: { t: number; total: number } | null;
  /** 쏜 직후 몸이 젖혀진 정도(그림, 1에서 0으로 줄어든다). */
  kick: number;
  /** 방아쇠를 누르고 있다(자동 사격). 한 번 누르기(semi)는 놓았다 다시 눌러야 다음 발. */
  held: boolean;
  /** 이번 누름에서 이미 쏘았다(semi). */
  fired: boolean;
}

export function newFirearm(): Firearm {
  return { cool: 0, reload: null, kick: 0, held: false, fired: false };
}

/** 재장전에 걸리는 시간. 모자란 수(need)에 비례하는 총(산탄총)이 있고, 몹시 피곤하면 느리다(7단계 피로). */
export function reloadTime(g: GunSpec, need: number, p?: Partial<Pick<Player, 'fatigue'>>): number {
  const base = g.reloadEach ? g.reload + g.reloadEach * need : g.reload;
  return base * (p ? swingMul(p) : 1);
}

/**
 * 방아쇠를 당겼을 때(또는 누르고 있을 때 매 프레임)의 결과.
 * - fire: 쏜다(탄창에서 한 발 뺐다). 부른 쪽이 판정·소리·그림을 맡는다.
 * - empty: 탄창이 비었다(찰칵). 재장전을 권한다.
 * - busy: 재장전 중이거나 아직 쏠 수 없다(간격·한 번 누르기).
 */
export type TriggerResult = 'fire' | 'empty' | 'busy';

/**
 * 방아쇠. mag는 지금 탄창의 탄 수(장비의 Wear.mag), 쏘면 하나 줄인 값을 돌려준다.
 * fresh: 이번 프레임에 새로 눌렀다(한 번 누르기 총은 새로 누를 때만 쏜다).
 */
export function pullTrigger(f: Firearm, g: GunSpec, mag: number, fresh: boolean): { result: TriggerResult; mag: number } {
  if (fresh) f.fired = false;
  f.held = true;
  if (f.reload) return { result: 'busy', mag };
  if (f.cool > 0) return { result: 'busy', mag };
  if (!g.auto && f.fired) return { result: 'busy', mag };
  if (mag <= 0) {
    // 빈 탄창 찰칵도 한 번 누를 때 한 번만(누르고 있어도 계속 나지 않게).
    if (f.fired) return { result: 'busy', mag };
    f.fired = true;
    f.cool = 0.25;
    return { result: 'empty', mag };
  }
  f.fired = true;
  f.cool = g.fireDelay;
  f.kick = 1;
  return { result: 'fire', mag: mag - 1 };
}

/** 방아쇠를 놓았다. */
export function releaseTrigger(f: Firearm) {
  f.held = false;
  f.fired = false;
}

/** 재장전을 시작할 수 있는가: 탄창이 덜 찼고 가방에 탄이 있어야 한다. 못 하면 이유. */
export function canReload(f: Firearm, g: GunSpec, mag: number, reserve: number): { ok: true } | { ok: false; reason: string } {
  if (f.reload) return { ok: false, reason: L('장전하는 중이다', 'Already reloading') };
  if (mag >= g.mag) return { ok: false, reason: L('탄창이 가득하다', 'Magazine is full') };
  if (reserve <= 0) return { ok: false, reason: L(`${g.name} 탄이 없다`, `No ammo for ${g.name}`) };
  return { ok: true };
}

/** 재장전을 시작한다(시간만 잰다. 탄은 끝날 때 옮긴다). */
export function startReload(f: Firearm, g: GunSpec, mag: number, reserve: number, p?: Partial<Pick<Player, 'fatigue'>>): boolean {
  if (!canReload(f, g, mag, reserve).ok) return false;
  const need = Math.min(g.mag - mag, reserve);
  f.reload = { t: 0, total: reloadTime(g, need, p) };
  return true;
}

/** 재장전을 그만둔다(무기를 바꿨다·맞았다·뛰었다). 아무것도 옮기지 않는다. 그만둔 것이 있었으면 true. */
export function cancelReload(f: Firearm): boolean {
  const had = !!f.reload;
  f.reload = null;
  return had;
}

/**
 * 매 프레임: 쏘는 간격과 젖혀진 몸을 되돌리고, 재장전이 끝나면 옮길 수(load)를 알려 준다.
 * load는 탄창에 넣을 수(가방에서 그만큼 빼야 한다). 끝나지 않았으면 0.
 */
export function tickFirearm(f: Firearm, g: GunSpec, mag: number, reserve: number, dt: number): { load: number; done: boolean } {
  f.cool = Math.max(0, f.cool - dt);
  f.kick = Math.max(0, f.kick - dt * 6);
  if (!f.reload) return { load: 0, done: false };
  f.reload.t += dt;
  if (f.reload.t < f.reload.total) return { load: 0, done: false };
  f.reload = null;
  return { load: Math.max(0, Math.min(g.mag - mag, reserve)), done: true };
}

/** 탄창이 얼마 남지 않았는가(HUD가 붉게 보인다): 1/4 이하. 비었으면 'empty'. */
export function ammoState(g: GunSpec, mag: number): 'ok' | 'low' | 'empty' {
  if (mag <= 0) return 'empty';
  return mag <= Math.max(1, Math.floor(g.mag / 4)) ? 'low' : 'ok';
}

export interface RayTarget { x: number; z: number; radius: number }

/**
 * 한 알의 방향들. 가운데(dir)에서 spread 안으로 고르게 흩어진다. 한 알이면 작은 흔들림만.
 * rand는 0~1 난수(시험에서는 고정한다).
 */
export function pelletDirs(g: GunSpec, dir: number, rand: () => number): number[] {
  if (g.pellets === 1) return [dir + (rand() * 2 - 1) * g.spread];
  const out: number[] = [];
  for (let i = 0; i < g.pellets; i++) {
    // 칸을 나눠 한 칸에 하나씩(한쪽으로 몰리지 않게), 칸 안에서는 조금 흔든다.
    const u = (i + 0.5 + (rand() - 0.5) * 0.8) / g.pellets;
    out.push(dir + (u * 2 - 1) * g.spread);
  }
  return out;
}

export interface RayHit<T> { target: T; dist: number }

/**
 * 한 줄의 총알이 맞히는 것(가까운 순, 최대 pierce). (ox, oz)에서 dir 쪽으로 reach m까지(벽에 막히면 그 앞까지).
 * 대상의 몸(반지름)에 줄이 닿으면 맞는다. 몸 바로 앞(0.1m 안)은 쏜 사람 자신이라 본다.
 */
export function rayHits<T extends RayTarget>(ox: number, oz: number, dir: number, reach: number, pierce: number, targets: readonly T[]): RayHit<T>[] {
  const fx = Math.sin(dir), fz = Math.cos(dir);
  const hits: RayHit<T>[] = [];
  for (const t of targets) {
    const dx = t.x - ox, dz = t.z - oz;
    const along = dx * fx + dz * fz;
    if (along < 0.1 || along - t.radius > reach) continue;
    const side = Math.abs(dx * fz - dz * fx);
    if (side > t.radius) continue;
    // 줄이 몸에 처음 닿는 거리.
    const enter = along - Math.sqrt(Math.max(0, t.radius * t.radius - side * side));
    if (enter > reach) continue;
    hits.push({ target: t, dist: Math.max(0, enter) });
  }
  hits.sort((a, b) => a.dist - b.dist);
  return hits.slice(0, pierce);
}

/** 거리에 따른 피해(멀수록 약하다). */
export function damageAt(g: GunSpec, dist: number): number {
  return g.damage * (1 - g.falloff * Math.min(1, Math.max(0, dist / g.range)));
}

/**
 * 조준 보정(휴대폰·키보드만): 사거리 안에서 바라보는 쪽(앞쪽 반원)에 있는 가장 가까운 대상 쪽.
 * visible이 false인 것(벽 너머)은 빼고 고른다. 없으면 지금 바라보는 쪽.
 */
export function gunAutoAim<T extends RayTarget>(p: Pick<Player, 'x' | 'z' | 'facing'>, g: GunSpec, targets: readonly T[], visible: (t: T) => boolean): number {
  let best: T | null = null, bestScore = Infinity;
  const fx = Math.sin(p.facing), fz = Math.cos(p.facing);
  for (const t of targets) {
    const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
    if (d > g.range || d < 1e-3) continue;
    // 뒤쪽은 조금 멀게 친다(바라보는 쪽을 먼저, 그래도 붙은 것은 뒤라도 쏜다).
    const front = (dx * fx + dz * fz) / d;
    const score = d * (front > 0 ? 1 : 1.8);
    if (score >= bestScore || !visible(t)) continue;
    bestScore = score; best = t;
  }
  return best ? Math.atan2(best.x - p.x, best.z - p.z) : p.facing;
}
