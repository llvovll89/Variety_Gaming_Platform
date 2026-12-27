import { DAY, RAID } from './config';
import { at, nightOf } from './daynight';
import { ZOMBIE_TYPES, type ZombieKind } from './zombies';
import { L } from './lang';

/**
 * 밤 습격(7단계): 언제 오고, 얼마나 오고, 어떻게 끝나는가. 게임 시계(daynight.ts)만 보고 현실 시계는 보지 않는다.
 * 무리를 실제로 세우는 일은 Horde.raid, 알림은 화면(DeadZoneApp)이 맡는다. three.js·React를 모르는 순수 로직이다.
 *
 * 흐름(밤 n = n일차 18시 ~ n+1일차 6시):
 *   해 질 녘(18시) 그날 밤을 정한다(forecast) → 올 밤이면 도착 30분 전에 경고(warn) → 도착(arrive, 무리가 맵 가장자리에서
 *   출발) → 무리를 다 쓰러뜨리거나 해가 뜨면 끝(end, 결과). 오지 않는 밤은 quiet로 남는다.
 * 올지와 도착 시각은 판 시드와 밤 번호로 정해, 저장했다 다시 불러와도 같다(새로고침으로 습격을 피할 수 없다).
 */

/**
 * idle: 아직 오늘 밤을 정하지 않았다(낮). quiet: 오지 않는 밤. coming: 올 밤(경고 전). warned: 경고했다(도착 전).
 * active: 무리가 왔다. over: 끝났다(그 밤의 나머지는 조용하다).
 */
export type RaidState = 'idle' | 'quiet' | 'coming' | 'warned' | 'active' | 'over';

export interface RaidPlan {
  /** 정한 밤의 번호(그 밤이 시작한 날). 0이면 아직 정한 밤이 없다. */
  night: number;
  state: RaidState;
  /** 도착 시각(게임 분). 오지 않는 밤은 0. */
  at: number;
  /** 온 수(도착 때 정한다), 실제로 세운 수. */
  size: number;
  spawned: number;
  /** 이번 습격에서 쓰러뜨린 습격 무리, 무너진 구조물. */
  kills: number;
  broken: number;
}

export interface RaidResult {
  night: number;
  kills: number;
  broken: number;
  /** 해 뜨기 전에 온 무리를 모두 쓰러뜨렸다. */
  held: boolean;
  /** 해가 떴을 때 남아 있던 수(물러간다). */
  left: number;
  /** 실제로 온 수. 0이면 맵에 좀비가 꽉 차서 무리가 생기지 못했다(흩어졌다고 알린다). */
  spawned: number;
}

export type RaidEvent =
  | { type: 'forecast'; night: number; coming: boolean }
  | { type: 'warn'; at: number }
  | { type: 'arrive'; size: number }
  /** 경고 뒤 도착 전에 지은 것이 모두 사라졌다(지킬 것이 없어 오지 않는다). */
  | { type: 'cancel' }
  | { type: 'end'; result: RaidResult };

export function emptyPlan(): RaidPlan {
  return { night: 0, state: 'idle', at: 0, size: 0, spawned: 0, kills: 0, broken: 0 };
}

/** 판 시드와 밤 번호로 정하는 두 수(0~1). 같은 판의 같은 밤은 늘 같다. */
function rolls(seed: number, night: number): [number, number] {
  let h = (seed ^ Math.imul(night + 1, 0x9e3779b1)) >>> 0;
  const next = () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return [next(), next()];
}

/** 밤 n에 습격이 올 확률. */
export function raidChance(night: number): number {
  return Math.min(RAID.chanceMax, RAID.chance + RAID.chancePerDay * Math.max(0, night - 1));
}

/** 밤 n에, 서 있는 구조물이 standing개일 때 오는 수. 초반은 작게, 날이 갈수록·많이 지을수록 조금씩 많이. 자동 포탑(40단계)은 하나마다 더 부른다. */
export function raidSize(night: number, standing: number, turrets = 0): number {
  return Math.min(RAID.max, RAID.base + Math.floor(Math.max(0, night - 1) / RAID.perDays) + Math.floor(standing / RAID.perStructures)) + turrets * RAID.perTurret;
}

/** 밤 n의 무리에 섞이는 센 종류(RAID.mix 차례대로). 나머지는 출현 지점의 평소 구성이다. */
export function raidKinds(night: number): ZombieKind[] {
  return RAID.mix.flatMap(m => Array.from({ length: night < m.from ? 0 : Math.min(m.max, 1 + Math.floor((night - m.from) / m.every)) }, () => m.kind));
}

/** 경고 때 미리 알리는 말: "방호복 감염자와 비명 감염자가 섞여 있다". 섞인 것이 없으면 빈 문자열. */
export function raidMixText(night: number): string {
  const names = [...new Set(raidKinds(night))].map(k => ZOMBIE_TYPES[k].name);
  return names.length ? L(`${names.join('와 ')}가 섞여 있다`, `Mixed in: ${names.join(', ')}`) : '';
}

/** 둘레 사정: 서 있는 구조물 수, 살아 있는 습격 무리 수, 서 있는 자동 포탑 수(40단계). */
export interface RaidContext { standing: number; raiders: number; turrets?: number }

export class NightRaids {
  plan: RaidPlan = emptyPlan();

  constructor(private readonly seed: number) {}

  /**
   * 시계가 clock이 되었다. 할 일이 있으면 사건을 넣는다(한 번에 하나: 잠으로 시간이 빨리 흘러도 경고를 건너뛰고
   * 도착하지 않게 경고에서 멈춘다. 부른 쪽은 경고에 잠을 깨운다).
   */
  tick(clock: number, ctx: RaidContext, out: RaidEvent[]) {
    const p = this.plan, n = nightOf(clock);
    // 해가 떴거나(밤이 아님) 다른 밤이 되었다: 진행 중이던 습격을 끝낸다.
    if (p.night && n !== p.night && (p.state === 'active' || p.state === 'warned' || p.state === 'coming')) {
      if (p.state === 'active') out.push({ type: 'end', result: this.result(ctx.raiders) });
      p.state = 'over';
      return;
    }
    if (n !== null && p.night !== n) {
      // 해 질 녘: 오늘 밤을 정한다. 지은 것이 없으면 오지 않는다.
      const [r1, r2] = rolls(this.seed, n);
      let arrive = at(n, RAID.arriveFrom + Math.floor(r2 * (RAID.arriveTo - RAID.arriveFrom)));
      // 밤 한가운데에 정하게 되었으면(이어하기 등) 경고할 틈을 둔다.
      arrive = Math.max(arrive, Math.ceil(clock) + RAID.warnLead + 1);
      const coming = ctx.standing > 0 && r1 < raidChance(n) && arrive < at(n + 1, DAY.sunrise) - 30;
      this.plan = { ...emptyPlan(), night: n, state: coming ? 'coming' : 'quiet', at: coming ? arrive : 0 };
      out.push({ type: 'forecast', night: n, coming });
      return;
    }
    if (p.state === 'coming' && clock >= p.at - RAID.warnLead) {
      if (!ctx.standing) { p.state = 'quiet'; out.push({ type: 'cancel' }); return; }
      p.state = 'warned';
      out.push({ type: 'warn', at: p.at });
      return;
    }
    if (p.state === 'warned' && clock >= p.at) {
      if (!ctx.standing) { p.state = 'quiet'; out.push({ type: 'cancel' }); return; }
      p.state = 'active';
      p.size = raidSize(p.night, ctx.standing, ctx.turrets);
      out.push({ type: 'arrive', size: p.size });
      return;
    }
    // 온 무리를 모두 쓰러뜨렸다(또는 좀비 수 상한으로 하나도 생기지 못했다): 해 뜨기 전이라도 끝난다.
    // 도착(arrive)을 알린 틱에는 여기 오지 않으므로, 부른 쪽이 무리를 놓은 뒤의 수를 본다.
    if (p.state === 'active' && ctx.raiders === 0) {
      out.push({ type: 'end', result: this.result(0) });
      p.state = 'over';
    }
  }

  private result(left: number): RaidResult {
    const p = this.plan;
    return { night: p.night, kills: p.kills, broken: p.broken, held: left === 0, left, spawned: p.spawned };
  }

  /** 지금 습격이 진행 중인가(습격 무리를 쓰러뜨리거나 구조물이 무너지면 결과에 센다). */
  get active() { return this.plan.state === 'active'; }

  /** 경고했거나 왔다(잠들 수 없다). */
  get pressing() { return this.plan.state === 'warned' || this.plan.state === 'active'; }

  exportState(): RaidPlan { return { ...this.plan }; }

  importState(s: RaidPlan) { this.plan = { ...s }; }
}

/** 화면에 쓰는 오늘 밤 사정: "오늘 밤 습격 징후", "습격 경고 · 23:10", "습격 중 · 남은 3". 없으면 빈 문자열. */
export function raidStatusText(plan: RaidPlan, raiders: number, time: (clock: number) => string): string {
  switch (plan.state) {
    case 'coming': return L('오늘 밤 습격 징후', 'Signs of a raid tonight');
    case 'warned': return L(`습격 경고 · ${time(plan.at)} 도착`, `Raid warning · arrives ${time(plan.at)}`);
    case 'active': return raiders ? L(`습격 중 · 남은 ${raiders}`, `Raid in progress · ${raiders} left`) : L('습격 중', 'Raid in progress');
    default: return '';
  }
}
