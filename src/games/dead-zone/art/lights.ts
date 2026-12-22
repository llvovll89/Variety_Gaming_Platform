import * as T from 'three';

/**
 * 조명 모으기. three.js는 장면에 있는 조명을 세기가 0이어도 픽셀마다 모두 계산한다. 그래서 등불·실내등·총구 섬광·
 * 전조등·손전등을 저마다 장면에 두면, 꺼져 있는 낮에도 내장 그래픽에서는 화면 그리는 시간의 절반을 먹는다.
 *
 * 여기서는 그 조명들을 장면에 넣지 않고 값만 든 "광원"으로 맡아 두고, 매 프레임 지금 보이는 것 가운데 센 것부터 몇
 * 안 되는 진짜 조명에 옮겨 담는다. 조명 수가 바뀌면 셰이더를 다시 지으므로 구성은 세 가지뿐이다.
 *
 * - day(한낮 바깥, 쉘터에서 먼 곳): 점조명 1. 총구 섬광.
 * - night(저녁·밤 바깥, 낮의 쉘터 둘레, 낮에 손전등을 켰을 때): 점조명 2, 원뿔 빛 1. 총구 섬광에 몸 둘레 빛이나 문간 등불.
 * - lamps(밤의 쉘터 둘레, 건물 안): 점조명 5, 원뿔 빛 1. 총구 섬광, 몸 둘레 빛, 쉘터 등불 셋이나 실내등 셋.
 * 자리는 한꺼번에 켜질 수 있는 광원 수만큼 둔다. 모자라면 총을 쏠 때마다 다른 등이 깜빡인다.
 *   전조등과 손전등은 함께 켜지지 않는다(운전하는 동안 손전등은 비추지 않는다).
 */
export type LightSet = 'day' | 'night' | 'lamps';
export const LIGHT_SETS: Record<LightSet, { points: number; spots: number }> = {
  day: { points: 1, spots: 0 },
  night: { points: 2, spots: 1 },
  lamps: { points: 5, spots: 1 },
};

/** 지금 필요한 구성. near: 달아 둔 등이 화면에 닿는다, spot: 원뿔 빛(손전등·전조등)이 켜져 있다. */
export function pickSet(s: { inside: boolean; dim: boolean; near: boolean; spot: boolean }): LightSet {
  if (s.inside || (s.dim && s.near)) return 'lamps';
  return s.dim || s.near || s.spot ? 'night' : 'day';
}

/** 화면에 보이는 땅은 아무리 멀어도 이만큼(m)까지만 친다(그 너머는 안개). */
const VIEW_MAX = 80;

/**
 * 초점에서 화면에 보이는 가장 먼 땅(위쪽 모서리)까지의 거리(m). 세로 화면은 시야각이 넓고 운전할 때는 카메라가 물러서므로,
 * 고정값을 쓰면 등불이 화면 안에서 툭 켜진다. fov는 세로 시야각(도), pitch는 내려다보는 각(라디안), dist는 카메라 거리.
 */
export function viewRadius(fov: number, aspect: number, pitch: number, dist: number): number {
  const half = (fov * Math.PI) / 360, down = pitch - half;
  if (down < 0.05) return VIEW_MAX;
  const height = Math.sin(pitch) * dist, slant = height / Math.sin(down);
  const ahead = height / Math.tan(down) - Math.cos(pitch) * dist, side = slant * Math.cos(half) * Math.tan(half) * aspect;
  return Math.min(VIEW_MAX, Math.hypot(ahead, side));
}

/** 광원의 값(three.js 조명 그대로 쓴다. 장면에 넣지 않은 것이다). */
export interface PointSource { position: { x: number; y: number; z: number }; intensity: number; distance: number }

/** 이 광원의 빛이 지금 화면에 닿을 수 있는가(초점 x, z에서 보이는 거리 view). */
export function inView(s: PointSource, x: number, z: number, view: number): boolean {
  return s.intensity > 0.01 && Math.hypot(s.position.x - x, s.position.z - z) - s.distance <= view;
}

/**
 * 지금 옮겨 담을 점조명: 켜져 있고 화면에 닿는 것 가운데 센 것부터 max개. 초점에서 빛 테두리까지가 멀수록 약하게 친다.
 */
export function pickSources<S extends PointSource>(list: readonly S[], x: number, z: number, view: number, max: number): S[] {
  const scored: { s: S; v: number }[] = [];
  for (const s of list) {
    if (!inView(s, x, z, view)) continue;
    const gap = Math.max(0, Math.hypot(s.position.x - x, s.position.z - z) - s.distance);
    scored.push({ s, v: s.intensity / (1 + gap * gap * 0.05) });
  }
  return scored.sort((a, b) => b.v - a.v).slice(0, max).map(e => e.s);
}

export class LightRig {
  private readonly points: T.PointLight[] = [];
  private readonly spots: T.SpotLight[] = [];
  private readonly pointSources: T.PointLight[] = [];
  private readonly spotSources: T.SpotLight[] = [];
  /** 한자리에 달린 등(쉘터 등불). pointSources에도 들어 있다. */
  private readonly fixed: T.PointLight[] = [];
  private set: LightSet = 'lamps';
  /** 아직 셰이더를 미리 짓지 않은 구성들. */
  private cold: LightSet[] = [];

  private readonly scene: T.Scene;

  constructor(scene: T.Scene) {
    this.scene = scene;
    for (let i = 0; i < LIGHT_SETS.lamps.points; i++) { const l = new T.PointLight('#ffffff', 0, 8, 1.6); this.points.push(l); scene.add(l); }
    for (let i = 0; i < LIGHT_SETS.lamps.spots; i++) { const l = new T.SpotLight('#ffffff', 0, 20, 0.5, 0.5, 1); l.castShadow = false; this.spots.push(l); scene.add(l, l.target); }
  }

  /** 한자리에 달린 등을 맡는다(nearLamps가 본다). */
  addFixed(l: T.PointLight) { this.fixed.push(l); this.pointSources.push(l); }
  /** 달아 둔 등(쉘터 등불)이 화면에 닿는 곳인가. */
  nearLamps(x: number, z: number, view: number): boolean { return this.fixed.some(s => inView(s, x, z, view)); }
  /** 손전등이나 전조등이 켜져 있는가. */
  get spotLit() { return this.spotSources.some(s => s.intensity > 0.01); }

  /** 광원을 맡는다. 장면에 넣지 않은 조명이어야 한다(자리는 월드 좌표). */
  add(...lights: (T.PointLight | T.SpotLight)[]) {
    for (const l of lights) if (l instanceof T.SpotLight) this.spotSources.push(l); else this.pointSources.push(l);
  }

  /** 이미 지은 그림 안에 든 점조명을 꺼내 맡는다(건물 그림의 등불). 칸 감추기로 조명 수가 바뀌지 않게 된다. */
  adopt(root: T.Object3D) {
    const found: T.PointLight[] = [];
    root.updateMatrixWorld(true);
    root.traverse(o => { if (o instanceof T.PointLight) found.push(o); });
    for (const l of found) {
      l.getWorldPosition(l.position);
      l.removeFromParent();
      this.addFixed(l);
    }
  }

  /** 지금 구성. 바꿔도 셰이더는 warm으로 미리 지어 둔 것을 쓴다. */
  get current() { return this.set; }

  /** 확인용: 진짜 조명의 지금 세기(점조명들, 원뿔 빛). */
  levels() { return [...this.points, ...this.spots].map(l => (l.visible ? Math.round(l.intensity * 10) / 10 : null)); }

  use(set: LightSet) {
    this.set = set;
    const n = LIGHT_SETS[set];
    this.points.forEach((l, i) => { l.visible = i < n.points; });
    this.spots.forEach((l, i) => { l.visible = i < n.spots; });
  }

  /** 새 재질이 생겼다: 모든 구성의 셰이더를 다시 지어 두어야 한다(지금 쓰는 구성부터). */
  chill() { this.cold = [this.set, ...(Object.keys(LIGHT_SETS) as LightSet[]).filter(s => s !== this.set)]; }

  /**
   * 구성 하나의 셰이더를 미리 짓는다(해 질 녘과 건물에 들어갈 때 멈칫하지 않게). 감춰 둔 먼 칸의 재질도 함께 지으므로
   * 지금 쓰는 구성도 짓는다(처음 가는 구역에서 멈칫하지 않게). 아직 남은 구성이 있으면 true. 한 번에 하나만 지어 나눈다.
   */
  warm(renderer: T.WebGLRenderer, camera: T.Camera): boolean {
    const next = this.cold.shift();
    if (!next) return false;
    const now = this.set;
    this.use(next);
    renderer.compile(this.scene, camera);
    this.use(now);
    return this.cold.length > 0;
  }

  /** 매 프레임, 그리기 바로 앞에서: 초점(x, z) 둘레의 광원을 진짜 조명에 옮겨 담는다. */
  update(x: number, z: number, view: number) {
    const n = LIGHT_SETS[this.set];
    const picked = pickSources(this.pointSources, x, z, view, n.points);
    for (let i = 0; i < n.points; i++) {
      const l = this.points[i], s = picked[i];
      if (!s) { l.intensity = 0; continue; }
      l.position.copy(s.position); l.color.copy(s.color);
      l.intensity = s.intensity; l.distance = s.distance; l.decay = s.decay;
    }
    if (!n.spots) return;
    let best: T.SpotLight | null = null;
    for (const s of this.spotSources) if (s.intensity > 0.01 && (!best || s.intensity > best.intensity)) best = s;
    const l = this.spots[0];
    if (!best) { l.intensity = 0; return; }
    l.position.copy(best.position); l.target.position.copy(best.target.position); l.color.copy(best.color);
    l.intensity = best.intensity; l.distance = best.distance; l.angle = best.angle; l.penumbra = best.penumbra; l.decay = best.decay;
  }
}
