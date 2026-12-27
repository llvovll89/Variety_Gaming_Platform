import { FACILITY, GUARD } from './config';
import { L } from './lang';

/**
 * 쉘터 시설(18단계): 빗물 수집기·텃밭·발전기가 시간이 흐르며 무엇이 되는가. 자동 포탑(40단계)은 넣어 둔 탄만 적는다(쏘는 일은 guard.ts). three.js·React를 모르는 순수 로직이다.
 *
 * 매 틱 조금씩 더하지 않는다. "at 시각에 이만큼이었다"만 적어 두고, 지금 값은 게임 시계의 차이로 셈한다. 그래서 잠으로
 * 여덟 시간을 건너뛰든, 걸어 다니며 보내든, 저장했다 이어 하든 결과가 같다. 짓기·쓰기·세이브는 shelter.ts가 맡는다.
 */

export type FacilityKind = 'rainBarrel' | 'garden' | 'generator' | 'turret';

/**
 * 시설 하나의 상태. at: 아래 값을 적은 시각(게임 분).
 * - 빗물 수집기: n 받아 둔 물(병), left 필터가 더 거를 수 있는 물(병).
 * - 텃밭: n 1이면 심었다(at에 심었다), 0이면 빈 밭.
 * - 발전기: n 연료(L), on 켜 두었다.
 * - 자동 포탑: n 넣어 둔 탄(발). 시간이 흘러도 그대로다.
 */
export interface Facility { at: number; n: number; left?: number; on?: boolean }

const KINDS: readonly string[] = ['rainBarrel', 'garden', 'generator', 'turret'] satisfies FacilityKind[];
export function isFacility(kind: string): kind is FacilityKind { return KINDS.includes(kind); }

/** 새로 지은 시설: 물은 없고 새 필터, 빈 밭, 연료 없이 꺼진 발전기, 탄 없는 포탑. */
export function newFacility(kind: FacilityKind, now: number): Facility {
  return kind === 'rainBarrel' ? { at: now, n: 0, left: FACILITY.rain.filter } : kind === 'generator' ? { at: now, n: 0, on: false } : { at: now, n: 0 };
}

/** 소수 셈의 오차(병을 셀 때 1병이 0.9999병이 되지 않게). */
const EPS = 1e-6;
const hours = (f: Facility, now: number) => Math.max(0, now - f.at) / 60;

/** 지금 값으로 고쳐 적은 것(at = now). 나누어 여러 번 불러도 한 번에 부른 것과 같다. */
export function settle(kind: FacilityKind, f: Facility, now: number): Facility {
  if (kind === 'rainBarrel') {
    const left = f.left ?? 0, add = Math.max(0, Math.min(hours(f, now) / FACILITY.rain.hoursPerBottle, left, FACILITY.rain.cap - f.n));
    return { at: now, n: f.n + add, left: left - add };
  }
  if (kind === 'generator') {
    if (!f.on) return { at: now, n: f.n, on: false };
    const n = Math.max(0, f.n - hours(f, now) * FACILITY.generator.litersPerHour);
    return { at: now, n: n > EPS ? n : 0, on: n > EPS };
  }
  if (kind === 'turret') return { at: now, n: f.n };
  // 심은 밭은 심은 시각이 곧 상태다.
  return f.n ? { ...f } : { at: now, n: 0 };
}

/** 받아 갈 수 있는 물(온전한 병 수). */
export function bottles(f: Facility, now: number): number {
  return Math.floor(settle('rainBarrel', f, now).n + EPS);
}

/** 텃밭이 자란 정도 0~1(빈 밭은 0). */
export function growth(f: Facility, now: number): number {
  return f.n ? Math.min(1, hours(f, now) / FACILITY.garden.hours) : 0;
}

/** 발전기가 지금 돌고 있는가. */
export function running(f: Facility, now: number): boolean {
  return !!settle('generator', f, now).on;
}

/** 할 수 있는 일. wait: 아직 기다려야 한다(할 일이 없다). */
export type FacilityAction = 'collect' | 'filter' | 'plant' | 'harvest' | 'powerOn' | 'powerOff' | 'refuel' | 'load' | 'wait';

export function facilityAction(kind: FacilityKind, f: Facility, now: number): FacilityAction {
  const s = settle(kind, f, now);
  if (kind === 'rainBarrel') return s.n + EPS >= 1 ? 'collect' : s.left! <= EPS ? 'filter' : 'wait';
  if (kind === 'garden') return !f.n ? 'plant' : growth(f, now) >= 1 ? 'harvest' : 'wait';
  if (kind === 'turret') return s.n < GUARD.cap ? 'load' : 'wait';
  return s.on ? 'powerOff' : s.n > 0 ? 'powerOn' : 'refuel';
}

/** "2일 5시간", "5시간", "1시간 안". 남은 시간을 올려 적는다. */
export function spanText(h: number): string {
  const n = Math.ceil(h - EPS);
  if (n <= 1) return L('1시간 안', 'under 1h');
  const d = Math.floor(n / 24), r = n % 24;
  return [d ? L(`${d}일`, `${d}d`) : '', r ? L(`${r}시간`, `${r}h`) : ''].filter(Boolean).join(' ');
}

/** 안내에 덧붙이는 사정: 얼마나 있고, 얼마나 기다리는가. */
export function facilityText(kind: FacilityKind, f: Facility, now: number): string {
  const s = settle(kind, f, now), action = facilityAction(kind, f, now);
  if (kind === 'rainBarrel') {
    const filter = L(`필터 ${Math.ceil(s.left! - EPS)}병 남음`, `filter good for ${Math.ceil(s.left! - EPS)} more`);
    return action === 'collect' ? L(`생수 ${Math.floor(s.n + EPS)}/${FACILITY.rain.cap}병 · ${s.left! > EPS ? filter : '필터가 막혔다'}`, `Water ${Math.floor(s.n + EPS)}/${FACILITY.rain.cap} · ${s.left! > EPS ? filter : 'filter clogged'}`)
      : action === 'filter' ? L(`필터가 막혔다 · 천 조각 ${FACILITY.rain.filterCloth}`, `Filter clogged · cloth ${FACILITY.rain.filterCloth}`)
      : L(`다음 병까지 ${spanText(Math.max(0, 1 - s.n) * FACILITY.rain.hoursPerBottle)} · ${filter}`, `Next bottle in ${spanText(Math.max(0, 1 - s.n) * FACILITY.rain.hoursPerBottle)} · ${filter}`);
  }
  if (kind === 'garden') {
    return action === 'plant' ? L(`씨앗 1 · ${spanText(FACILITY.garden.hours)} 뒤에 거둔다`, `Seeds 1 · harvest in ${spanText(FACILITY.garden.hours)}`) : action === 'harvest' ? L(`채소 ${FACILITY.garden.yield}개`, `Vegetables ${FACILITY.garden.yield}`)
      : L(`거둘 때까지 ${spanText((1 - growth(f, now)) * FACILITY.garden.hours)}`, `Harvest in ${spanText((1 - growth(f, now)) * FACILITY.garden.hours)}`);
  }
  if (kind === 'turret') return L(`9mm 탄 ${s.n}/${GUARD.cap}발`, `9mm ammo ${s.n}/${GUARD.cap}`);
  const g = FACILITY.generator, tank = L(`연료 ${s.n.toFixed(1)}/${g.cap}L`, `Fuel ${s.n.toFixed(1)}/${g.cap}L`);
  return action === 'refuel' ? L(`연료가 없다 · 연료통 1`, `No fuel · fuel can 1`) : L(`${tank} · ${spanText(s.n / g.litersPerHour)} 분량`, `${tank} · lasts ${spanText(s.n / g.litersPerHour)}`);
}

/**
 * 그림이 달라지는 단계. 수집기: 찬 병 수(0~cap). 텃밭: 0 빈 밭, 1 갓 심음, 2 자라는 중, 3 다 자람. 발전기: 0 꺼짐, 1 돌아감.
 * 자동 포탑: 0 탄 없음, 1 탄 있음.
 */
export function facilityLook(kind: FacilityKind, f: Facility, now: number): number {
  if (kind === 'rainBarrel') return bottles(f, now);
  if (kind === 'generator') return running(f, now) ? 1 : 0;
  if (kind === 'turret') return f.n > 0 ? 1 : 0;
  const g = growth(f, now);
  return !f.n ? 0 : g >= 1 ? 3 : g >= 0.4 ? 2 : 1;
}
