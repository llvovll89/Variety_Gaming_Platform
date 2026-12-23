import * as T from 'three';
import { durPct, specOf, type Vehicle } from '../vehicles';
import { buildCar, cabinAt, carShape, glassMat, matte, meshOf, policeKit, post, shiny, wheel } from './carBody';
import { box, cylinder, mat, mergeStatic, PALETTE } from './kit';

/**
 * 탈 수 있는 차의 그림(11단계). 차마다 한 번 짓고, 매 프레임 자리·방향·바퀴·등·흔들림만 바꾼다.
 *
 * 차체는 art/carBody.ts가 짓는다(버려진 차와 같은 모양). 여기서는 차종마다의 것을 더한다: SUV의 지붕 짐받이와 뒷문의 예비
 * 바퀴, 픽업트럭의 열린 짐칸, 경찰차의 띠와 경광등.
 *
 * 그리는 비용(23단계): 움직이지 않는 부품은 결(칠한 철판·고무)마다 한 덩어리로 합친다. 차 한 대가 차체 2 + 유리 1 + 등 2 +
 * 바퀴 4번이다(부품마다 그리던 때는 30번 남짓).
 *
 * 바퀴는 따로 두어 구르고(v.wheel), 앞바퀴는 핸들만큼 꺾인다. 전조등·후미등은 차마다 재질을 따로 두어 켜고 끈다
 * (브레이크를 밟으면 후미등이 밝아진다). 내구도가 깎이면 긁힘 → 들린 보닛 → 연기, 창이 깨지면 유리 칸이 어둡다.
 * 밤에 타고 있는 차의 전조등은 스포트라이트 하나(늘 장면에 두고 세기만 바꾼다: 빛의 수가 바뀌면 재질을 다시 만든다).
 */

interface Wheel { pivot: T.Group; spin: T.Object3D; front: boolean }
interface CarView {
  root: T.Group;
  body: T.Group;
  wheels: Wheel[];
  head: T.MeshStandardMaterial;
  tail: T.MeshStandardMaterial;
  cabin: T.Mesh;
  /** 파손 1단계의 긁힘, 2단계의 찌그러진 앞. */
  scrapes: T.Object3D[];
  hood: T.Object3D;
  /** 마지막으로 맞춘 파손 단계·창 상태(바뀔 때만 다시 맞춘다). */
  stage: number;
  glass: boolean;
  /** 단 개조(19단계)와 그 그림. 개조를 달면 다시 짓는다. */
  mods: T.Group | null;
  modCount: number;
  /** 배기·연기를 내는 시계. */
  puff: number;
}

/** 배기·엔진 연기 알갱이. */
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; size: number; dark: boolean }
const PUFFS = 64;
/** 이보다 먼 차는 감춘다(초점 기준, m). 큰 지도에서 그리기·바퀴 계산을 아낀다. */
const VIEW = 95;

const BROKEN = () => mat('#141716', { roughness: 0.95 });

function build(v: Vehicle): CarView {
  const s = specOf(v), L = s.length, W = s.width, h = L / 2, axles: [number, number] = [-s.wheelbase / 2, s.wheelbase / 2];
  const root = new T.Group(), body = new T.Group(), parts = new T.Group();
  root.add(body);
  const paint = shiny(PALETTE.car[v.paint % PALETTE.car.length]), dark = matte('#262725'), rail = shiny('#4a4b48');
  // 등: 차마다 재질을 따로 둔다(켜고 끄는 세기가 차마다 다르다). flatShading을 켜면 합칠 때(tint) 함께 쓰는 재질로 바뀌어 켜지지 않는다.
  const head = new T.MeshStandardMaterial({ color: '#d6d0bd', roughness: 0.3, emissive: '#fff1cc', emissiveIntensity: 0 });
  const tail = new T.MeshStandardMaterial({ color: '#6b2521', roughness: 0.4, emissive: '#ff2a1a', emissiveIntensity: 0 });
  const { glass: cabin, shape: sh } = buildCar(parts, { type: v.type, L, W, paint, glass: v.glass ? BROKEN() : glassMat(), head, tail, axles });
  const top = sh.roof.y + 0.07;

  if (v.type === 'suv') {
    // 지붕 짐받이 두 줄과 뒷문의 예비 바퀴.
    for (const sz of [-1, 1]) {
      post(parts, [sh.roof.x - sh.roof.len * 0.42, top + 0.05, sz * 0.62], [sh.roof.x + sh.roof.len * 0.4, top + 0.05, sz * 0.62], 0.045, rail);
      for (const k of [-0.4, 0, 0.38]) box(parts, 0.06, 0.09, 0.05, sh.roof.x + sh.roof.len * k, top, sz * 0.62, dark);
    }
    for (const x of [-0.9, 0.2]) box(parts, 0.06, 0.035, 1.26, sh.roof.x + x, top + 0.06, 0, rail);
    const spare = cylinder(parts, 0.35, 0.35, 0.2, -h - 0.12, 0.98, 0, matte(PALETTE.tire), 12);
    spare.rotation.z = Math.PI / 2;
    const cover = cylinder(parts, 0.24, 0.24, 0.215, -h - 0.125, 0.98, 0, paint, 10);
    cover.rotation.z = Math.PI / 2;
  } else if (v.type === 'pickup') {
    // 열린 짐칸: 골진 바닥, 옆벽 둘, 뒷문, 운전석 뒤 벽, 위 테두리.
    const front = -0.36, len = h + front, mid = (-h + front) / 2, y = 1.27;
    box(parts, len - 0.04, 0.06, W - 0.16, mid, 1.1, 0, dark);
    for (let i = -3; i <= 3; i++) box(parts, len - 0.1, 0.025, 0.06, mid, 1.14, i * 0.24, matte('#343532'));
    for (const sz of [-1, 1]) {
      box(parts, len, 0.34, 0.07, mid, y, sz * (W / 2 - 0.045), paint);
      box(parts, len + 0.02, 0.035, 0.1, mid, y + 0.185, sz * (W / 2 - 0.045), dark);
      // 바퀴 위로 솟은 안쪽 턱.
      box(parts, 0.86, 0.16, 0.2, axles[0], 1.2, sz * (W / 2 - 0.18), dark);
      for (const x of [-h + 0.5, mid, front - 0.25]) box(parts, 0.04, 0.1, 0.04, x, y + 0.24, sz * (W / 2 - 0.05), rail);
    }
    box(parts, 0.07, 0.34, W - 0.02, -h + 0.04, y, 0, paint);
    box(parts, 0.09, 0.035, W, -h + 0.04, y + 0.185, 0, dark);
    box(parts, 0.03, 0.05, 0.26, -h - 0.005, y + 0.1, 0, dark);
    box(parts, 0.08, 0.36, W - 0.08, front, y + 0.01, 0, paint);
  } else {
    // 세단: 트렁크 뚜껑 선.
    for (const sz of [-1, 1]) post(parts, [-h + 0.16, 0.915, sz * 0.62], [-h + 0.52, 0.94, sz * 0.64], 0.014, dark);
    box(parts, 0.014, 0.014, 1.26, -h + 0.16, 0.918, 0, dark);
  }
  // 경찰 칠(5): 문짝 검은 띠와 지붕 경광등, 앞 범퍼 보호대. 군용(7): 옆면의 단색 띠와 지붕 해치.
  if (v.paint === 5) policeKit(parts, sh.roof, W, h, sh.lift);
  else if (v.paint === 7) {
    for (const sz of [-1, 1]) box(parts, 0.5, 0.16, 0.02, h - 0.95, sh.lift + 0.4, sz * (W / 2 - 0.005), matte('#23271a'));
    if (v.type === 'suv') box(parts, 0.62, 0.05, 0.62, sh.roof.x + 0.4, top - 0.01, 0, matte('#3b4128'));
  }
  // 유리와 등은 따로 갈아 끼우거나 켜므로 빼 두고, 나머지는 결마다 합친다.
  parts.remove(cabin);
  body.add(cabin);
  const shell = mergeStatic(parts, { tint: true });
  // 등은 차체 안에 붙어 있어 그림자를 따로 그릴 것이 없다.
  shell.traverse(o => { if (o instanceof T.Mesh && (o.material === head || o.material === tail)) o.castShadow = false; });
  body.add(shell);

  // 파손: 긁힘(경미부터), 들린 보닛(손상부터). 단계가 바뀔 때만 보이고 감춘다.
  const rust = mat(PALETTE.rust, { roughness: 0.95 }), scrape = new T.Group(), dent = new T.Group();
  box(scrape, 0.7, 0.16, 0.02, h - 1.35, sh.lift + 0.3, W / 2 - 0.012, rust);
  box(scrape, 0.5, 0.2, 0.02, -h + 1.4, sh.lift + 0.26, -W / 2 + 0.016, rust);
  box(dent, 0.1, 0.1, W * 0.42, h + 0.06, sh.lift + 0.17, 0.22, rust);
  const scrapes = [mergeStatic(scrape), mergeStatic(dent)];
  const hood = new T.Group();
  hood.position.set(sh.cabin[0][0] + 0.1, sh.cabin[0][1] + 0.03, 0);
  hood.rotation.z = 0.28;
  meshOf(hood, new T.BoxGeometry(h - sh.cabin[0][0] - 0.32, 0.04, W - 0.42).translate((h - sh.cabin[0][0] - 0.32) / 2, 0, 0), paint);
  body.add(...scrapes, hood);

  // 바퀴: 꺾는 축(pivot) 안에 구르는 축(spin). 휠의 살 다섯이 구르는 것을 보여 준다.
  const wheels: Wheel[] = [];
  for (const x of axles) for (const sz of [-1, 1]) {
    const pivot = new T.Group(), raw = new T.Group();
    pivot.position.set(x, sh.r, sz * (W / 2 - 0.115));
    wheel(raw, sh.r, sz);
    const spin = mergeStatic(raw, { tint: true });
    pivot.add(spin);
    body.add(pivot);
    wheels.push({ pivot, spin, front: x > 0 });
  }
  return { root, body, wheels, head, tail, cabin, scrapes, hood, stage: -1, glass: v.glass, mods: null, modCount: 0, puff: 0 };
}

/**
 * 개조(19단계)의 그림: 앞 철판과 타이어, 창마다 두른 철망, 지붕의 짐칸과 짐, 뒤에 매단 연료통 둘. 위에서 내려다보는
 * 화면에서도 무엇을 달았는지 보이게 크게 둔다. 재질별로 합쳐 차 한 대에 그리기 몇 번만 더한다.
 */
function buildMods(v: Vehicle): T.Group {
  const s = specOf(v), L = s.length, W = s.width, h = L / 2, sh = carShape(v.type, L, W), H = sh.roof.y + 0.06, g = new T.Group();
  const steel = shiny('#7b7e79'), dark = matte('#2f302d'), wood = matte('#7b6243');
  if (v.mods.includes('bumper')) {
    const y = sh.lift + 0.12;
    box(g, 0.1, 0.4, W + 0.16, h + 0.2, y, 0, steel);
    for (const sz of [-1, 1]) {
      box(g, 0.5, 0.36, 0.06, h - 0.02, y, sz * (W / 2 + 0.06), steel);
      box(g, 0.12, 0.3, 0.1, h + 0.27, y, sz * W * 0.36, dark, false);
    }
    const tire = cylinder(g, 0.3, 0.3, 0.16, h + 0.32, y + 0.06, 0, matte(PALETTE.tire), 14);
    tire.rotation.z = Math.PI / 2;
    const hole = cylinder(g, 0.15, 0.15, 0.17, h + 0.325, y + 0.06, 0, steel, 12, false);
    hole.rotation.z = Math.PI / 2;
  }
  if (v.mods.includes('mesh')) {
    const [fb, ft, bt, bb] = sh.cabin, t = 0.032;
    /** 높이 y에서 유리 칸의 앞·뒤 끝. */
    const at = (a: [number, number], b: [number, number], y: number) => a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1])));
    const lo = Math.max(fb[1], bb[1]) + 0.04, hi = ft[1] - 0.05, z = (y: number) => cabinAt(sh, y) + 0.045;
    for (const sz of [-1, 1]) {
      for (let i = 0; i < 3; i++) { const y = lo + ((hi - lo) * i) / 2; post(g, [at(bb, bt, y), y, sz * z(y)], [at(fb, ft, y), y, sz * z(y)], t, steel); }
      for (let x = bb[0] + 0.16; x < fb[0]; x += 0.24) {
        const top = Math.min(hi, x > ft[0] ? fb[1] + ((fb[0] - x) / (fb[0] - ft[0])) * (ft[1] - fb[1]) : x < bt[0] ? bb[1] + ((x - bb[0]) / Math.max(1e-6, bt[0] - bb[0])) * (bt[1] - bb[1]) : hi);
        if (top > lo + 0.1) post(g, [x, lo, sz * z(lo)], [x, top, sz * z(top)], t, steel);
      }
    }
    // 앞뒤 유리: 세로 살과 가로 살 둘.
    for (const [a, b, out] of [[fb, ft, 0.05], [bb, bt, -0.05]] as const) {
      for (let i = -3; i <= 3; i++) post(g, [a[0] + out, a[1] + 0.02, (i / 3) * (sh.cabinW[0] - 0.04)], [b[0] + out, b[1] + 0.02, (i / 3) * (sh.cabinW[1] - 0.04)], t, steel);
      for (const k of [0.3, 0.7]) { const y = a[1] + (b[1] - a[1]) * k; box(g, t, t, z(y) * 2, a[0] + (b[0] - a[0]) * k + out, y + 0.03, 0, steel); }
    }
  }
  if (v.mods.includes('rack')) {
    const len = Math.max(1.3, sh.roof.len), w = W - 0.36, x = sh.roof.x, y = H + 0.24;
    for (const sz of [-1, 1]) {
      box(g, len, 0.06, 0.06, x, y, sz * w / 2, dark);
      box(g, len, 0.05, 0.05, x, y + 0.2, sz * w / 2, dark, false);
      for (const e of [-1, 1]) box(g, 0.05, 0.42, 0.05, x + e * (len / 2 - 0.05), y, sz * w / 2, dark, false);
    }
    for (const e of [-1, 1]) for (const dy of [0, 0.2]) box(g, 0.05, 0.05, w, x + e * (len / 2 - 0.03), y + dy, 0, dark, false);
    for (let i = 0; i < 5; i++) box(g, len - 0.06, 0.04, w / 5 - 0.05, x, y + 0.02, (i - 2) * (w / 5), wood);
    // 실어 둔 짐: 나무 상자와 말아 묶은 방수포.
    box(g, 0.5, 0.26, 0.6, x + len / 2 - 0.42, y + 0.18, -w * 0.17, matte('#8a744f')).rotation.y = 0.08;
    const roll = cylinder(g, 0.13, 0.13, w * 0.72, x - len / 2 + 0.3, y + 0.18, 0, matte('#55624a'), 10);
    roll.rotation.x = Math.PI / 2;
  }
  if (v.mods.includes('tank')) {
    const y = sh.lift + 0.42, z = v.type === 'sedan' ? 0.36 : 0.5;
    box(g, 0.3, 0.05, z * 2 + 0.4, -h - 0.18, y - 0.25, 0, dark);
    for (const sz of [-1, 1]) {
      box(g, 0.2, 0.46, 0.3, -h - 0.2, y, sz * z, shiny('#8c3a2a'));
      box(g, 0.06, 0.06, 0.16, -h - 0.2, y + 0.26, sz * z, dark, false);
      box(g, 0.22, 0.05, 0.32, -h - 0.2, y + 0.02, sz * z, dark, false);
    }
  }
  return mergeStatic(g, { tint: true });
}

export class VehicleLayer {
  private readonly root = new T.Group();
  private readonly views = new Map<string, CarView>();
  /** 밤에 타고 있는 차의 전조등(하나). 낮에는 세기 0. */
  /** 광원(LightRig에 맡긴다). */
  readonly beam = new T.SpotLight('#fff1d6', 0, 30, 0.55, 0.55, 1.1);
  private readonly puffs: T.InstancedMesh;
  private readonly puffList: Puff[] = [];
  private readonly m = new T.Matrix4();
  private readonly q = new T.Quaternion();
  private readonly sc = new T.Vector3();
  private readonly p = new T.Vector3();
  private readonly grey = new T.Color('#b9b8b0');
  private readonly soot = new T.Color('#3a3936');

  constructor(scene: T.Scene, private readonly surface: (x: number, z: number) => number) {
    scene.add(this.root);
    this.puffs = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.42, depthWrite: false }), PUFFS);
    this.puffs.frustumCulled = false;
    this.puffs.count = 0;
    this.puffs.setColorAt(0, this.grey);
    scene.add(this.puffs);
  }

  /** 건물 안에서는 차를 모두 감춘다(바깥 월드와 함께). */
  setVisible(on: boolean) { this.root.visible = on; this.puffs.visible = on; if (!on) this.beam.intensity = 0; }

  /**
   * 매 프레임: 차마다 자리·방향·바퀴·등·흔들림·파손을 맞추고 배기를 낸다. night는 0(낮)~1(밤),
   * driving은 타고 있는 차(전조등 빛과 흔들림을 그 차에만). 초점에서 먼 차는 감추고 아무것도 하지 않는다.
   */
  sync(list: readonly Vehicle[], driving: Vehicle | null, dt: number, time: number, night: number, fx: number, fz: number) {
    for (const v of list) {
      let view = this.views.get(v.id);
      const far = Math.abs(v.x - fx) > VIEW || Math.abs(v.z - fz) > VIEW;
      if (!view) {
        if (far) continue;
        view = build(v);
        this.views.set(v.id, view);
        this.root.add(view.root);
      }
      view.root.visible = !far;
      if (far) continue;
      this.pose(view, v, v === driving, dt, time, night);
    }
    // 전조등 빛: 타고 있는 차의 시동이 켜져 있고 어두울 때.
    const d = driving && driving.engine === 'running' ? driving : null;
    this.beam.intensity = d && this.root.visible ? night * 60 : 0;
    if (d) {
      const s = specOf(d), fxv = Math.sin(d.heading), fzv = Math.cos(d.heading), y = this.surface(d.x, d.z);
      this.beam.position.set(d.x + fxv * (s.length / 2 + 0.2), y + 1.1, d.z + fzv * (s.length / 2 + 0.2));
      this.beam.target.position.set(d.x + fxv * 14, y, d.z + fzv * 14);
    }
    this.updatePuffs(dt);
  }

  private pose(view: CarView, v: Vehicle, driven: boolean, dt: number, time: number, night: number) {
    const y = this.surface(v.x, v.z);
    view.root.position.set(v.x, y, v.z);
    // 앞이 +x인 모양을 heading(0 = +z)에 맞춘다.
    view.root.rotation.y = v.heading - Math.PI / 2;
    // 흔들림: 시동 거는 동안 덜덜, 공회전은 잔잔하게, 부딪히거나 두드려 맞으면(bump) 크게. 급가속·제동이면 앞뒤로 숙는다.
    const running = v.engine === 'running', cranking = v.engine === 'cranking';
    const buzz = cranking ? 0.025 : running ? 0.006 + Math.min(0.01, Math.abs(v.speed) * 0.0006) : 0;
    const jolt = v.bump * 0.09;
    view.body.position.y = buzz * Math.sin(time * (cranking ? 47 : 61)) + jolt * Math.sin(time * 37);
    view.body.position.z = jolt * Math.cos(time * 29) * 0.6;
    const pitchWant = v.braking && Math.abs(v.speed) > 1 ? -0.035 : v.throttle && running ? 0.018 : 0;
    view.body.rotation.z += (pitchWant - view.body.rotation.z) * Math.min(1, dt * 6);
    view.body.rotation.x = buzz * 0.6 * Math.sin(time * 53);
    for (const w of view.wheels) {
      w.spin.rotation.z = -v.wheel;
      if (w.front) w.pivot.rotation.y = v.steer;
    }
    // 등: 시동이 켜졌으면 전조등(밤에 더 밝게)과 후미등, 브레이크를 밟으면 후미등이 밝다.
    view.head.emissiveIntensity = running ? 0.6 + night * 2.2 : 0;
    view.tail.emissiveIntensity = (running ? 0.5 + night * 0.6 : 0) + (v.braking && (running || driven) ? 1.8 : 0);
    // 파손 단계: 0 양호, 1 긁힘, 2 들린 보닛, 3 심각(연기). 바뀔 때만 맞춘다.
    const pct = durPct(v), stage = pct >= 80 ? 0 : pct >= 50 ? 1 : pct >= 20 ? 2 : 3;
    if (stage !== view.stage) {
      view.stage = stage;
      view.scrapes.forEach((s, i) => { s.visible = stage > i; });
      view.hood.visible = stage >= 2;
      view.body.rotation.x = 0;
    }
    if (v.mods.length !== view.modCount) {
      view.modCount = v.mods.length;
      this.dropMods(view);
      view.mods = buildMods(v);
      view.body.add(view.mods);
    }
    if (v.glass !== view.glass) { view.glass = v.glass; view.cabin.material = v.glass ? BROKEN() : glassMat(); }
    // 배기: 시동이 걸려 있으면 뒤에서 옅은 연기(가속하면 더 자주), 심하게 부서졌으면 보닛에서 검은 연기.
    if (running || cranking) {
      view.puff -= dt;
      if (view.puff <= 0) {
        const s = specOf(v), bx = Math.sin(v.heading), bz = Math.cos(v.heading), rx = Math.cos(v.heading), rz = -Math.sin(v.heading);
        view.puff = cranking ? 0.07 : v.throttle ? 0.09 : 0.28;
        this.emit(v.x - bx * (s.length / 2 + 0.1) - rx * (s.width / 2 - 0.35), y + 0.35, v.z - bz * (s.length / 2 + 0.1) - rz * (s.width / 2 - 0.35), -bx * 0.6, -bz * 0.6, cranking || v.throttle ? 0.24 : 0.16, false);
        if (stage >= 3) this.emit(v.x + bx * (s.length / 2 - 0.6), y + s.height * 0.8, v.z + bz * (s.length / 2 - 0.6), 0, 0, 0.3, true);
      }
    }
  }

  private emit(x: number, y: number, z: number, vx: number, vz: number, size: number, dark: boolean) {
    if (this.puffList.length >= PUFFS) this.puffList.shift();
    this.puffList.push({ x, y, z, vx: vx + (Math.random() - 0.5) * 0.3, vy: 0.5 + Math.random() * 0.4, vz: vz + (Math.random() - 0.5) * 0.3, t: 0, life: dark ? 1.6 : 0.9, size, dark });
  }

  private updatePuffs(dt: number) {
    let n = 0;
    for (let i = this.puffList.length - 1; i >= 0; i--) {
      const p = this.puffList[i];
      p.t += dt;
      if (p.t >= p.life) { this.puffList.splice(i, 1); continue; }
    }
    for (const p of this.puffList) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = p.t / p.life, s = p.size * (0.6 + k * 1.6) * (1 - k * k);
      this.p.set(p.x, p.y, p.z); this.sc.set(s, s, s);
      this.m.compose(this.p, this.q, this.sc);
      this.puffs.setMatrixAt(n, this.m);
      this.puffs.setColorAt(n, p.dark ? this.soot : this.grey);
      n++;
    }
    this.puffs.count = n;
    this.puffs.instanceMatrix.needsUpdate = true;
    if (this.puffs.instanceColor) this.puffs.instanceColor.needsUpdate = true;
  }

  /** 새 탐험·이어하기: 차 그림을 모두 버리고 다음 sync에서 새 상태로 다시 짓는다(차 목록이 통째로 바뀐다). */
  clear() {
    for (const view of this.views.values()) this.disposeView(view);
    this.views.clear();
    this.puffList.length = 0;
    this.puffs.count = 0;
    this.beam.intensity = 0;
  }

  /** 시험용: 그린 차 수와 보이는 차 수. */
  stats() { let shown = 0; for (const v of this.views.values()) if (v.root.visible) shown++; return { built: this.views.size, shown }; }

  private dropMods(view: CarView) {
    if (!view.mods) return;
    view.body.remove(view.mods);
    view.mods.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    view.mods = null;
  }

  private disposeView(view: CarView) {
    this.root.remove(view.root);
    view.root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    view.head.dispose();
    view.tail.dispose();
  }

  dispose() {
    this.clear();
    this.puffs.geometry.dispose();
    (this.puffs.material as T.Material).dispose();
  }
}
