/**
 * 그리기 품질 단계(13단계). three.js·브라우저를 모르는 순수 값이라 node로 시험한다.
 *
 * - 단계는 low·mid·high 셋이다. 바꾸는 것은 그리기뿐이다(판정·좀비·차·세이브는 단계와 상관없다).
 * - 고르는 값은 auto 또는 단계 하나다. 플랫폼 설정(`arcade:platform:settings`)의 이 게임 extra.quality에 둔다.
 *   세이브 데이터에는 넣지 않는다.
 * - auto는 기기를 짐작하지 않는다. 처음 단계는 포인터 종류 하나로만 정하고(휴대폰 mid, PC high), 그 뒤에는
 *   실제로 잰 프레임 시간이 오래 나쁠 때만 한 단계씩 내린다(올리지는 않는다).
 */

import { L } from './lang';

export type QualityLevel = 'low' | 'mid' | 'high';
export type QualityChoice = 'auto' | QualityLevel;

export const QUALITY_LEVELS: readonly QualityLevel[] = ['low', 'mid', 'high'];
export const QUALITY_CHOICES: readonly QualityChoice[] = ['auto', 'low', 'mid', 'high'];

export interface QualityProfile {
  level: QualityLevel;
  /** 화면에 보이는 이름. */
  label: string;
  /** 픽셀 비율 상한(기기 배율과 견줘 작은 쪽). 픽셀 수가 곧 채움 비용이다. */
  pixelRatio: number;
  /** 해 그림자 지도 한 변(px). */
  shadowMap: number;
  /**
   * 그림자 지도를 몇 프레임에 한 번 새로 그리는가(1 = 매 프레임). 그림자는 물체를 한 번 더 그리는 일이라 CPU가 느린
   * 휴대폰에서 가장 비싸다. 1보다 크면 생존자·좀비는 지도에 넣지 않고 발밑의 둥근 그림자만 쓴다(멈춘 것만 남아 흔들리지 않는다).
   */
  shadowEvery: number;
  /**
   * 좀비 그림자를 그리는 거리(m, 화면 가운데 기준). null이면 제한 없음. 24m는 해 그림자 카메라가 덮는 범위(±24m)와
   * 맞춘 값이라, 화면에 보이는 좀비가 다가올 때 그림자가 갑자기 생기지 않는다(12단계까지 휴대폰에 쓰던 값).
   */
  zombieShadowRange: number | null;
  /** 작은 바닥 장식(쓰레기·잡초·길가 소품)이 그림자를 드리우는가. 나무·건물·차는 늘 드리운다. */
  decorShadows: boolean;
  /**
   * 바닥 덮개(풀 덤불·관목): 만들어 둔 전체 중 그리는 몫(0~1)과, 초점에서 이 거리(m) 안의 칸만 그린다.
   * 몫은 칸마다 미리 섞어 둔 순서의 앞쪽만 그리는 것이라(InstancedMesh.count) 단계를 바꿔도 다시 짓지 않는다.
   * shrubs가 false면 관목은 그리지 않는다(칸마다 그리기 호출 하나가 준다).
   */
  cover: { share: number; radius: number; shrubs: boolean };
  /** 길가 꾸밈(소품·갓길 자갈·보수 자국)을 그리는 거리(m). 0이면 그리지 않는다(low: 그리기 호출을 12단계 이하로 둔다). */
  roadside: number;
  /** 밤 가로등 가짜 불빛: 한꺼번에 켜 두는 수, 초점에서 이 거리(m) 안만, 머리 둘레 번짐을 그리는가. */
  lamps: { count: number; radius: number; halo: boolean };
  /**
   * 44단계 빛: street 켜진 가로등 가운데 가장 가까운 하나가 진짜 빛을 내 둘레의 물체와 좀비를 비춘다. torchShadow 손전등과 전조등이
   * 비춘 것이 뒤로 그림자를 드리운다. mist 땅에 깔린 물안개의 층 수. low도 시간대·날씨·실내의 색과 세기는 똑같이 바뀐다.
   */
  light: { street: boolean; torchShadow: boolean; mist: number };
  /** 비(33단계): 가장 굵을 때의 빗줄기 수와 땅에 번지는 물방울 수. */
  rain: { drops: number; rings: number };
  /** 표면의 잔 굴곡과 잔금(42단계, art/surface.ts)을 셈하는가(0 또는 1). 끄면 화소마다의 셈이 준다. */
  surface: 0 | 1;
  /** 14단계 구역: 밭 작물을 그리는 몫(0~1), 랜드마크(풍차) 날개를 돌리는가. */
  district: { crops: number; spin: boolean };
}

export const QUALITY: Record<QualityLevel, QualityProfile> = {
  low: {
    level: 'low', label: L('낮음', 'Low'), pixelRatio: 1, shadowMap: 1024, shadowEvery: 6, zombieShadowRange: 0, decorShadows: false,
    cover: { share: 0.3, radius: 26, shrubs: false }, roadside: 0, lamps: { count: 4, radius: 45, halo: false },
    light: { street: false, torchShadow: false, mist: 1 }, rain: { drops: 800, rings: 80 }, surface: 0, district: { crops: 0.4, spin: false },
  },
  mid: {
    level: 'mid', label: L('보통', 'Medium'), pixelRatio: 1.25, shadowMap: 1024, shadowEvery: 1, zombieShadowRange: 24, decorShadows: true,
    cover: { share: 0.55, radius: 42, shrubs: true }, roadside: 70, lamps: { count: 10, radius: 60, halo: false },
    light: { street: true, torchShadow: false, mist: 1 }, rain: { drops: 1500, rings: 180 }, surface: 1, district: { crops: 0.7, spin: true },
  },
  high: {
    level: 'high', label: L('높음', 'High'), pixelRatio: 1.5, shadowMap: 2048, shadowEvery: 1, zombieShadowRange: null, decorShadows: true,
    cover: { share: 1, radius: 52, shrubs: true }, roadside: 100, lamps: { count: 16, radius: 75, halo: true },
    light: { street: true, torchShadow: true, mist: 2 }, rain: { drops: 2600, rings: 320 }, surface: 1, district: { crops: 1, spin: true },
  },
};

export const CHOICE_LABEL: Record<QualityChoice, string> = { auto: L('자동', 'Auto'), low: L('낮음', 'Low'), mid: L('보통', 'Medium'), high: L('높음', 'High') };

export function isQualityChoice(v: unknown): v is QualityChoice {
  return typeof v === 'string' && (QUALITY_CHOICES as readonly string[]).includes(v);
}

/** 저장된 값(모르는 값이면 auto). */
export function parseQualityChoice(v: unknown): QualityChoice {
  return isQualityChoice(v) ? v : 'auto';
}

/** auto의 처음 단계: 손가락으로 쓰는 기기(거친 포인터)는 mid, 그 밖은 high. 화면 크기·기종은 짐작하지 않는다. */
export function autoLevel(coarse: boolean): QualityLevel {
  return coarse ? 'mid' : 'high';
}

export function lowerLevel(level: QualityLevel): QualityLevel | null {
  const i = QUALITY_LEVELS.indexOf(level);
  return i > 0 ? QUALITY_LEVELS[i - 1] : null;
}

/**
 * 프레임 시간 재기. 렌더 루프가 프레임마다 push하고, 성능 표시와 auto 내리기가 읽는다.
 * 탭을 떠났다 오거나 멈칫한 한 프레임(250ms 넘게)은 버린다(기기 성능이 아니다).
 */
export class FrameMeter {
  private readonly times: number[] = [];
  private head = 0;
  constructor(private readonly size = 120) {}

  push(ms: number) {
    if (!(ms > 0) || ms > 250) return;
    if (this.times.length < this.size) this.times.push(ms);
    else { this.times[this.head] = ms; this.head = (this.head + 1) % this.size; }
  }

  get count() { return this.times.length; }
  clear() { this.times.length = 0; this.head = 0; }

  /** 평균 프레임 시간(ms)과 그 fps, 가운데값, 느린 쪽 95%. 잰 것이 없으면 null. */
  summary(): { avg: number; fps: number; median: number; p95: number } | null {
    const n = this.times.length;
    if (!n) return null;
    const sorted = [...this.times].sort((a, b) => a - b);
    const avg = this.times.reduce((s, t) => s + t, 0) / n;
    return { avg, fps: 1000 / avg, median: sorted[Math.floor(n / 2)], p95: sorted[Math.min(n - 1, Math.floor(n * 0.95))] };
  }
}

/**
 * auto 내리기: 바깥을 그리는 동안 프레임 시간이 AUTO_DOWN.slowMs보다 느린 상태가 AUTO_DOWN.window초 동안
 * 이어지면(가운데값으로 본다) 한 단계 내린다. 36ms(약 28fps)는 30fps로 묶인 기기(33ms)는 건드리지 않는 값이다. 처음 warmup초는 셰이더 짓기·질감 올리기로 느리므로 보지 않는다.
 */
export const AUTO_DOWN = { warmup: 4, window: 5, slowMs: 36 } as const;

export class AutoQuality {
  private watched = 0;
  private readonly meter = new FrameMeter(400);
  /** 내린 횟수(성능 표시에 쓴다). */
  steps = 0;

  /** 바깥을 그린 한 프레임. 내려야 하면 true(부른 쪽이 단계를 내리고 reset한다). */
  frame(ms: number, dtSec: number): boolean {
    if (!(dtSec > 0) || dtSec > 0.25) return false;
    this.watched += dtSec;
    if (this.watched < AUTO_DOWN.warmup) return false;
    this.meter.push(ms);
    if (this.watched < AUTO_DOWN.warmup + AUTO_DOWN.window) return false;
    const s = this.meter.summary();
    if (s && s.median > AUTO_DOWN.slowMs) return true;
    // 창 하나를 다 봤는데 괜찮았다: 다음 창을 처음부터 다시 본다.
    this.watched = AUTO_DOWN.warmup;
    this.meter.clear();
    return false;
  }

  /** 단계를 바꾼 뒤(새 단계로 처음부터 다시 잰다). */
  reset() { this.watched = 0; this.meter.clear(); }
}

/**
 * 그림자 지도를 이번 프레임에 새로 그릴지(25단계). 평소에는 every 프레임에 한 번이고, 초점이 크게 옮겨 갔거나 있는 곳이
 * 바뀌었으면(건물 드나들기) 옛 그림자가 남지 않게 바로 그린다. 건너뛴 프레임은 지난 지도를 그대로 쓴다.
 */
export class ShadowPace {
  private since = Infinity;
  private x = 0;
  private z = 0;
  private place: string | null = null;

  due(every: number, x: number, z: number, place: string | null): boolean {
    this.since++;
    if (this.since < every && place === this.place && Math.hypot(x - this.x, z - this.z) < 1.5) return false;
    this.since = 0; this.x = x; this.z = z; this.place = place;
    return true;
  }

  /** 다음 프레임에 꼭 그린다(품질이 바뀌어 지도를 버렸을 때). */
  reset() { this.since = Infinity; }
}
