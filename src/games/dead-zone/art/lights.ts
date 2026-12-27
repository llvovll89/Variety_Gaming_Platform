import * as T from 'three';

/**
 * 조명 모으기. three.js는 장면에 있는 조명을 세기가 0이어도 픽셀마다 모두 계산한다. 그래서 등불·실내등·총구 섬광·
 * 전조등·손전등을 저마다 장면에 두면, 꺼져 있는 낮에도 내장 그래픽에서는 화면 그리는 시간의 절반을 먹는다.
 *
 * 여기서는 그 조명들을 장면에 넣지 않고 값만 든 "광원"으로 맡아 두고, 매 프레임 지금 보이는 것 가운데 센 것부터 몇
 * 안 되는 진짜 조명에 옮겨 담는다. 조명 수가 바뀌면 셰이더를 다시 지으므로 구성은 네 가지뿐이다.
 *
 * - day(한낮 바깥, 쉘터에서 먼 곳): 점조명 1. 총구 섬광.
 * - night(저녁·밤 바깥, 낮의 쉘터 둘레, 낮에 손전등을 켰을 때): 점조명 2, 원뿔 빛 1. 총구 섬광에 몸 둘레 빛이나 문간 등불.
 * - street(밤거리의 켜진 가로등 둘레, 44단계): 점조명 3, 원뿔 빛 1. night에 가장 가까운 가로등 하나를 더한다.
 * - lamps(밤의 쉘터 둘레, 건물 안): 점조명 5, 원뿔 빛 1. 총구 섬광, 몸 둘레 빛, 쉘터 등불 셋이나 실내등 셋.
 * 자리는 한꺼번에 켜질 수 있는 광원 수만큼 둔다. 모자라면 총을 쏠 때마다 다른 등이 깜빡인다.
 *   전조등과 손전등은 함께 켜지지 않는다(운전하는 동안 손전등은 비추지 않는다).
 */
export type LightSet = 'day' | 'night' | 'street' | 'lamps';
export const LIGHT_SETS: Record<LightSet, { points: number; spots: number }> = {
  day: { points: 1, spots: 0 },
  night: { points: 2, spots: 1 },
  street: { points: 3, spots: 1 },
  lamps: { points: 5, spots: 1 },
};

/** 지금 필요한 구성. near: 달아 둔 등이 화면에 닿는다, spot: 원뿔 빛(손전등·전조등)이 켜져 있다, street: 가로등 하나가 진짜 빛을 낸다. */
export function pickSet(s: { inside: boolean; dim: boolean; near: boolean; spot: boolean; street?: boolean }): LightSet {
  if (s.inside || (s.dim && s.near)) return 'lamps';
  if (s.dim && s.street) return 'street';
  return s.dim || s.near || s.spot ? 'night' : 'day';
}

/** 처음 월드를 지을 때 구성 하나의 셰이더를 몇 번에 나눠 짓는가(warmParts). */
export const WARM_BATCHES = 8;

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
  /** 가로등의 진짜 빛을 쓰는가(품질 낮음은 쓰지 않아 그 구성의 셰이더를 짓지 않는다). */
  private street = true;
  private spotShadow = false;
  /** 셰이더를 한 번이라도 지은 구성들. */
  private readonly built = new Set<LightSet>();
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
  /** 달아 둔 등이 화면에 닿기까지 남은 거리(m). 닿으면 0 이하. 화면 끝에 막 걸린 때까지는 가로등의 진짜 빛과 함께 두고(자리가 모자라면 먼 등부터 빠진다), 더 다가가면 가로등이 사그라든다. */
  lampGap(x: number, z: number, view: number): number {
    let gap = Infinity;
    for (const s of this.fixed) if (s.intensity > 0.01) gap = Math.min(gap, Math.hypot(s.position.x - x, s.position.z - z) - s.distance - view);
    return gap;
  }
  /** 달아 둔 등(쉘터 등불)이 화면에 닿는 곳인가. */
  nearLamps(x: number, z: number, view: number): boolean { return this.fixed.some(s => inView(s, x, z, view)); }
  /** 손전등이나 전조등이 켜져 있는가. */
  get spotLit() { return this.spotSources.some(s => s.intensity > 0.01); }

  /**
   * 원뿔 빛(손전등·전조등)이 그림자를 드리우는가(44단계, 품질 높음). 그림자 지도는 원뿔 빛이 켜진 동안만 새로 그린다. 처음 켜면
   * 셰이더가 달라지므로 true(부르는 쪽이 chill한다). 켰다가 끌 때는 셰이더를 그대로 두고 그림자만 지우고 그리지 않는다: 자동
   * 품질이 느릴 때 단계를 낮추는데, 거기서 셰이더를 다시 지으면 그 순간 멈칫한다.
   */
  setSpotShadow(on: boolean): boolean {
    const l = this.spots[0];
    this.spotShadow = on;
    l.shadow.intensity = on ? 1 : 0;
    if (!on || l.castShadow) return false;
    l.castShadow = true;
    l.shadow.autoUpdate = false;
    l.shadow.mapSize.set(768, 768);
    // 가까운 것(손에 든 총, 제 몸)은 넣지 않는다: 빛 바로 앞이라 화면을 덮는 그림자가 된다.
    l.shadow.camera.near = 1.3;
    l.shadow.bias = -0.0012; l.shadow.normalBias = 0.03; l.shadow.radius = 2;
    return true;
  }

  /** 원뿔 빛의 그림자(장면이 화면 밖의 것을 빼도록 걸어 둔다, shadowCull.ts). */
  get spotShadows(): T.LightShadow[] { return this.spots.map(l => l.shadow); }

  /** 가로등 구성을 쓰는가. 켜면 그 구성의 셰이더를 지어야 하므로 true(부르는 쪽이 chill한다). */
  setStreet(on: boolean): boolean {
    this.street = on;
    return on && !this.built.has('street');
  }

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
  /** 아직 짓지 않은 구성의 수(진행 표시용). */
  get pending() { return this.cold.length; }

  chill() { this.cold = [this.set, ...(Object.keys(LIGHT_SETS) as LightSet[]).filter(s => s !== this.set && (s !== 'street' || this.street))]; }

  /**
   * 구성 하나의 셰이더를 미리 짓는다(해 질 녘과 건물에 들어갈 때 멈칫하지 않게). 감춰 둔 먼 칸의 재질도 함께 지으므로
   * 지금 쓰는 구성도 짓는다(처음 가는 구역에서 멈칫하지 않게). 아직 남은 구성이 있으면 true. 한 번에 하나만 지어 나눈다.
   */
  warm(renderer: T.WebGLRenderer, camera: T.Camera): boolean {
    const next = this.cold.shift();
    if (!next) return false;
    const now = this.set;
    this.use(next);
    this.built.add(next);
    renderer.compile(this.scene, camera);
    this.use(now);
    return this.cold.length > 0;
  }

  /**
   * warm과 같은 일을 장면의 덩어리(parts)를 몇 묶음으로 나눠 한다(처음 월드를 지을 때). 묶음 하나를 지을 때마다 돌려주며, 그사이에도 조명은
   * 짓는 구성 그대로다. 그래서 다 끝날 때까지 그리면 안 된다. 지을 구성이 없으면 바로 끝난다.
   */
  *warmParts(renderer: T.WebGLRenderer, camera: T.Camera, parts: readonly T.Object3D[]): Generator<void, void> {
    const next = this.cold.shift();
    if (!next) return;
    const now = this.set;
    this.use(next);
    this.built.add(next);
    // compile은 부를 때마다 장면 전체에서 조명을 다시 모은다. 덩어리 하나에 한 번씩 부르면 그 값이 짓는 일보다 커지므로 WARM_BATCHES묶음으로 부른다.
    // 묶음은 장면에 넣지 않는 임시 뿌리다(children만 빌려 쓴다. 덩어리의 parent는 그대로다).
    const root = new T.Group(), per = Math.max(1, Math.ceil(parts.length / WARM_BATCHES));
    // compile은 조명을 장면과 root 양쪽에서 모은다. root를 숨겨 두면 조명은 장면에서만 한 번 모이고(숨긴 것은 건너뛴다),
    // 재질은 숨김과 상관없이 다 짓는다. 안 그러면 조명이 든 묶음은 조명 수가 두 배인 셰이더로 지어져 첫 프레임에 다시 짓는다.
    root.visible = false;
    for (let i = 0; i < parts.length; i += per) {
      root.children = parts.slice(i, i + per);
      renderer.compile(root, camera, this.scene);
      yield;
    }
    root.children = [];
    this.use(now);
  }

  /**
   * 매 프레임, 그리기 바로 앞에서: 초점(x, z) 둘레의 광원을 진짜 조명에 옮겨 담는다. 원뿔 빛의 그림자 지도가 아직 없으면 true:
   * 그림자를 몇 프레임에 한 번만 그리는 품질에서도 이번 프레임에는 꼭 그려야 한다.
   */
  update(x: number, z: number, view: number): boolean {
    const n = LIGHT_SETS[this.set];
    const picked = pickSources(this.pointSources, x, z, view, n.points);
    for (let i = 0; i < n.points; i++) {
      const l = this.points[i], s = picked[i];
      if (!s) { l.intensity = 0; continue; }
      l.position.copy(s.position); l.color.copy(s.color);
      l.intensity = s.intensity; l.distance = s.distance; l.decay = s.decay;
    }
    if (!n.spots) return false;
    let best: T.SpotLight | null = null;
    for (const s of this.spotSources) if (s.intensity > 0.01 && (!best || s.intensity > best.intensity)) best = s;
    const l = this.spots[0];
    // 지도가 아직 없으면 빛이 꺼져 있어도 한 번 그린다: 빈 지도를 읽는 재질은 그리기가 통째로 실패해 땅과 건물이 사라진다.
    const missing = l.castShadow && !l.shadow.map;
    if (missing || (l.castShadow && best && this.spotShadow)) l.shadow.needsUpdate = true;
    if (!best) { l.intensity = 0; return missing; }
    l.position.copy(best.position); l.target.position.copy(best.target.position); l.color.copy(best.color);
    l.intensity = best.intensity; l.distance = best.distance; l.angle = best.angle; l.penumbra = best.penumbra; l.decay = best.decay;
    return missing;
  }
}
