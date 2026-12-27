import { RESCUE } from './config';
import { BOSSES, bossDef, type BossId } from './boss';
import { missingItems, takeItems } from './shelter';
import type { Bag } from './explore';
import type { Stack } from './items';
import type { Solid } from './world';
import type { ZombieKind } from './zombies';
import { L } from './lang';

/**
 * 구조 신호(37단계): 이 게임의 이기는 끝. 우두머리를 모두 쓰러뜨리면 북부 통신탑의 무전기로 구조를 부를 수 있다. 헬기가 올 때까지
 * 통신탑 둘레에서 버티면 연구소 가는 길에 내려앉고, 타면 끝난다. three.js·React를 모르는 순수 로직이다.
 *
 * idle: 아직 부르지 않았다. calling: 신호를 보내며 버티는 중. landed: 헬기가 내려앉아 기다린다. done: 탔다(그 뒤에도 남아 살 수 있다).
 */
export type RescueState = 'idle' | 'calling' | 'landed' | 'done';
export interface RescueSave { state: RescueState; /** 신호를 보낸 시간(초). 내려앉은 뒤에도 이어 센다. */ t: number; /** 무전기를 고쳤다. 신호가 끊겨도 다시 고치지 않는다. */ fixed: boolean }

export type RescueEvent =
  | { type: 'wave'; n: number; kinds: ZombieKind[] }
  | { type: 'half' }
  /** 헬기 소리가 들린다(내려앉기 lead초 전). */
  | { type: 'inbound' }
  | { type: 'landed' }
  /** 통신탑에서 멀어졌다(grace초 안에 돌아가야 한다), 끊겼다. */
  | { type: 'weak' }
  | { type: 'lost' };

const { radio, pad } = RESCUE;

/** n번째 무리가 오는 때(신호를 보낸 시간, 초). 내려앉은 뒤에는 드문드문 이어진다. */
export function waveAt(n: number): number {
  const w = RESCUE.waves;
  return n < w.length ? w[n] : RESCUE.hold + RESCUE.lateWave * (n - w.length + 1);
}

/** n번째 무리(0부터): 갈수록 많고 센 종류가 섞인다. 내려앉은 뒤의 무리는 작다. */
export function waveKinds(n: number): ZombieKind[] {
  const late = n >= RESCUE.waves.length, size = late ? 3 : 4 + Math.floor(n / 2);
  return Array.from({ length: size }, (_, i) => (i % 3 === 0 ? 'runner' : late ? 'walker' : i === 1 && n >= 2 ? 'armored' : i === 2 && n >= 3 ? 'screamer' : i === 4 && n >= 4 ? 'bloater' : 'walker'));
}

/** 무리가 설 자리: 통신탑에서 둥글게. 무리마다 다른 쪽에서 온다. */
export function waveSpots(n: number, count: number): { x: number; z: number }[] {
  const from = n * 2.4;
  return Array.from({ length: count }, (_, i) => {
    const a = from + (i / count - 0.5) * 1.6, r = RESCUE.waveDist + (i % 2) * 3;
    return { x: radio.x + Math.sin(a) * r, z: radio.z + Math.cos(a) * r };
  });
}

/** 내려앉은 헬기가 막는 자리(플레이어·좀비·차). */
export const HELI_SOLID: Solid = { kind: 'heli', x: pad.x, z: pad.z, w: RESCUE.heli.w, d: RESCUE.heli.d };

const gap = (s: { x: number; z: number; w: number; d: number }, x: number, z: number) =>
  Math.hypot(Math.max(Math.abs(x - s.x) - s.w / 2, 0), Math.max(Math.abs(z - s.z) - s.d / 2, 0));

export class Rescue {
  state: RescueState = 'idle';
  t = 0;
  fixed = false;
  /** 통신탑에서 떨어져 있은 시간(초). 적지 않는다. */
  away = 0;
  /** 다음 무리의 차례. */
  private wave = 0;

  /** 손이 닿는 것: 무전기, 내려앉은 헬기. */
  target(x: number, z: number): 'radio' | 'heli' | null {
    if (this.state === 'idle' && gap({ ...radio }, x, z) <= RESCUE.reach) return 'radio';
    return this.state === 'landed' && gap({ x: pad.x, z: pad.z, ...RESCUE.heli }, x, z) <= RESCUE.reach ? 'heli' : null;
  }

  /** 통신탑에서 신호가 이어지는 거리 안인가. */
  near(x: number, z: number) { return Math.hypot(x - radio.x, z - radio.z) <= RESCUE.range; }

  /** 부르는 데 드는 것(이미 고쳤으면 없다). */
  get cost(): readonly Stack[] { return this.fixed ? [] : RESCUE.cost; }

  /** 구조를 부르지 못하는 까닭. 부를 수 있으면 null. */
  blocked(down: ReadonlySet<BossId>, bag: Bag): { bosses: BossId[] } | { lack: Stack[] } | null {
    const bosses = BOSSES.filter(b => !down.has(b.id)).map(b => b.id);
    if (bosses.length) return { bosses };
    const lack = missingItems(bag, this.cost);
    return lack.length ? { lack } : null;
  }

  /** 부른다. 재료를 쓰고 신호를 보내기 시작한다. 부를 수 없으면 false. */
  call(down: ReadonlySet<BossId>, bag: Bag): boolean {
    if (this.state !== 'idle' || this.blocked(down, bag)) return false;
    takeItems(bag, this.cost);
    this.fixed = true;
    this.begin('calling', 0);
    return true;
  }

  board(): boolean {
    if (this.state !== 'landed') return false;
    this.begin('done', 0);
    return true;
  }

  /** dt초가 지났다. near: 신호가 이어지는 거리 안의 바깥에 있다(건물 안에 숨으면 신호가 끊긴다). */
  tick(dt: number, near: boolean, out: RescueEvent[]) {
    if (dt <= 0 || (this.state !== 'calling' && this.state !== 'landed')) return;
    if (!near) {
      // 내려앉은 헬기는 기다린다. 신호를 보내는 중이면 잠깐은 봐주고, 오래 비우면 처음부터 다시 부른다.
      if (this.state === 'landed') return;
      if (!this.away) out.push({ type: 'weak' });
      this.away += dt;
      if (this.away >= RESCUE.grace) { this.begin('idle', 0); out.push({ type: 'lost' }); }
      return;
    }
    this.away = 0;
    const before = this.t, hit = (at: number) => before < at && this.t >= at;
    this.t += dt;
    if (this.state === 'calling') {
      if (hit(RESCUE.hold / 2)) out.push({ type: 'half' });
      if (hit(RESCUE.hold - RESCUE.lead)) out.push({ type: 'inbound' });
      if (this.t >= RESCUE.hold) { this.state = 'landed'; out.push({ type: 'landed' }); }
    }
    while (this.t >= waveAt(this.wave)) { out.push({ type: 'wave', n: this.wave, kinds: waveKinds(this.wave) }); this.wave++; }
  }

  /** 헬기의 높이 정도(0 땅 ~ 1 하늘). 보이지 않으면 null. */
  get height(): number | null {
    if (this.state === 'landed') return 0;
    const left = RESCUE.hold - this.t;
    return this.state === 'calling' && left <= RESCUE.descend ? Math.max(0, left / RESCUE.descend) : null;
  }

  /** 지도·나침반에 보일 자리: 부를 수 있으면 무전기, 내려오는 중이거나 내려앉았으면 헬기. */
  mark(down: ReadonlySet<BossId>): { x: number; z: number; heli: boolean } | null {
    if (this.state === 'done' || (this.state === 'idle' && down.size < BOSSES.length)) return null;
    const heli = this.state === 'landed' || (this.state === 'calling' && this.t >= RESCUE.hold - RESCUE.lead);
    return heli ? { x: pad.x, z: pad.z, heli } : { x: radio.x, z: radio.z, heli };
  }

  /** 시계 옆에 보일 말. 없으면 빈 문자열. */
  text(): string {
    if (this.state === 'landed') return L('구조 헬기가 기다린다', 'The rescue helicopter is waiting');
    if (this.state !== 'calling') return '';
    if (this.away > 0) return L(`신호가 끊긴다 · ${Math.max(0, Math.ceil(RESCUE.grace - this.away))}초`, `Signal dropping · ${Math.max(0, Math.ceil(RESCUE.grace - this.away))}s`);
    const left = Math.max(0, Math.ceil(RESCUE.hold - this.t));
    return L(`구조까지 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, `Rescue in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
  }

  /** 처음 상태면 적지 않는다. */
  exportState(): RescueSave | null {
    return this.state === 'idle' && !this.fixed ? null : { state: this.state, t: Math.round(this.t * 10) / 10, fixed: this.fixed };
  }

  importState(s: RescueSave | null | undefined) {
    this.fixed = !!s?.fixed;
    // 신호를 보내던 시간은 기다리는 시간을 넘지 못하고, 내려앉았으면 모자라지 않는다(손댄 세이브).
    const t = s?.t ?? 0;
    this.begin(s?.state ?? 'idle', s?.state === 'calling' ? Math.min(t, RESCUE.hold - 0.1) : s?.state === 'landed' ? Math.max(t, RESCUE.hold) : 0);
  }

  /** 상태를 바꾸고, 그 시간까지 이미 온 무리는 건너뛴다. */
  private begin(state: RescueState, t: number) {
    this.state = state; this.t = t; this.away = 0; this.wave = 0;
    while (t > 0 && waveAt(this.wave) <= t) this.wave++;
  }
}

/** 남은 우두머리의 이름을 잇는다: "수간호사, 실험체 0호". */
export const bossNames = (ids: readonly BossId[]) => ids.map(id => bossDef(id).name).join(', ');
