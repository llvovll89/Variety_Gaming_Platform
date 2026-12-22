import * as T from 'three';
import { durPct, specOf, type Vehicle, type VehicleType } from '../vehicles';
import { box, cylinder, mat, mergeStatic, PALETTE, prism } from './kit';

/**
 * 탈 수 있는 차의 그림(11단계). 차마다 한 번 짓고, 매 프레임 자리·방향·바퀴·등·흔들림만 바꾼다.
 *
 * 모양은 옆모습 다각형을 밀어낸 로우폴리다(art/props.ts의 버려진 차와 같은 방식, 앞이 +x).
 * - 세단: 낮고 긴 보닛, 비스듬한 앞뒤 유리, 짧은 트렁크.
 * - SUV: 높은 차체, 뒤까지 이어진 네모난 유리 칸, 지붕 짐받이, 뒷문의 예비 바퀴.
 * - 픽업트럭: 긴 보닛과 짧은 운전석, 뒤의 열린 짐칸(옆벽·뒷문), 높은 바퀴.
 *
 * 바퀴는 따로 두어 구르고(v.wheel), 앞바퀴는 핸들만큼 꺾인다. 전조등·후미등은 차마다 재질을 따로 두어 켜고 끈다
 * (브레이크를 밟으면 후미등이 밝아진다). 내구도가 깎이면 긁힘 → 들린 보닛 → 연기, 창이 깨지면 유리 칸이 어둡다.
 * 밤에 타고 있는 차의 전조등은 스포트라이트 하나(늘 장면에 두고 세기만 바꾼다: 빛의 수가 바뀌면 재질을 다시 만든다).
 */

interface Wheel { pivot: T.Group; spin: T.Group; front: boolean }
interface CarView {
  root: T.Group;
  body: T.Group;
  wheels: Wheel[];
  head: T.MeshStandardMaterial;
  tail: T.MeshStandardMaterial;
  cabin: T.Mesh;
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

const GLASS = () => mat(PALETTE.glass, { roughness: 0.15, metalness: 0.4 });
const BROKEN = () => mat('#141716', { roughness: 0.95 });

/** 차종마다의 옆모습: 차체, 유리 칸, 바퀴 반지름·앞뒤 자리. 길이·폭은 차종 표(vehicles.ts)를 그대로 쓴다. */
function shape(type: VehicleType, L: number, H: number) {
  const h = L / 2;
  if (type === 'sedan') return {
    lift: 0.3, r: 0.34,
    body: [[-h, 0.3], [h, 0.3], [h, 0.7], [h - 0.95, 0.86], [-h + 0.45, 0.9], [-h, 0.8]] as [number, number][],
    cabin: [[h - 1.0, 0.85], [h - 1.75, H - 0.02], [-h + 1.3, H - 0.02], [-h + 0.55, 0.89]] as [number, number][],
    roof: { x: -0.2, len: L * 0.34, y: H },
  };
  if (type === 'suv') return {
    lift: 0.4, r: 0.4,
    body: [[-h, 0.4], [h, 0.4], [h, 0.98], [h - 0.85, 1.1], [-h, 1.12]] as [number, number][],
    cabin: [[h - 0.9, 1.09], [h - 1.45, H - 0.03], [-h + 0.12, H - 0.03], [-h + 0.04, 1.11]] as [number, number][],
    roof: { x: -0.62, len: L * 0.6, y: H },
  };
  return {
    lift: 0.42, r: 0.42,
    body: [[-h, 0.42], [h, 0.42], [h, 1.0], [h - 1.05, 1.1], [-h, 1.1]] as [number, number][],
    cabin: [[h - 1.1, 1.09], [h - 1.55, H - 0.03], [-0.25, H - 0.03], [-0.3, 1.1]] as [number, number][],
    roof: { x: h - 1.55 - (h - 1.55 + 0.25) / 2, len: h - 1.55 + 0.25, y: H },
  };
}

function build(v: Vehicle): CarView {
  const s = specOf(v), L = s.length, W = s.width, H = s.height, h = L / 2;
  const sh = shape(v.type, L, H);
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);
  const paint = mat(PALETTE.car[v.paint % PALETTE.car.length], { roughness: 0.55, metalness: 0.28 });
  const dark = mat('#262725', { roughness: 0.8 });
  const chrome = mat('#3c3d3b', { roughness: 0.55, metalness: 0.45 });
  const lower = new T.Mesh(prism(sh.body, W), paint);
  lower.castShadow = true; lower.receiveShadow = true;
  body.add(lower);
  const cabin = new T.Mesh(prism(sh.cabin, W - 0.12), v.glass ? BROKEN() : GLASS());
  cabin.castShadow = true;
  body.add(cabin);
  // 지붕판과 기둥: 유리 칸 위를 차체 색으로 덮는다.
  box(body, sh.roof.len, 0.06, W - 0.14, sh.roof.x, sh.roof.y, 0, paint);
  for (const sz of [-1, 1]) box(body, 0.1, H - sh.body[3][1] - 0.1, 0.05, sh.roof.x + 0.08, (H + sh.body[3][1]) / 2, sz * (W / 2 - 0.07), paint, false);
  // 범퍼·바퀴집 띠·문 손잡이 선.
  for (const end of [-1, 1]) box(body, 0.14, 0.2, W + 0.06, end * (h + 0.04), sh.lift + 0.12, 0, chrome, false);
  for (const sz of [-1, 1]) box(body, L * 0.86, 0.1, 0.02, 0, sh.lift + 0.06, sz * (W / 2 + 0.005), dark, false);
  for (const sz of [-1, 1]) box(body, 0.02, (sh.body[3][1] - sh.lift) * 0.8, 0.02, -0.15, (sh.body[3][1] + sh.lift) / 2 + 0.05, sz * (W / 2 + 0.006), dark, false);

  if (v.type === 'suv') {
    // 지붕 짐받이 두 줄과 뒷문의 예비 바퀴.
    for (const sz of [-1, 1]) box(body, L * 0.52, 0.06, 0.06, sh.roof.x, H + 0.08, sz * (W / 2 - 0.2), chrome, false);
    for (const x of [-0.9, 0.2]) box(body, 0.06, 0.05, W - 0.3, sh.roof.x + x, H + 0.1, 0, chrome, false);
    const spare = cylinder(body, 0.34, 0.34, 0.22, -h - 0.12, 0.95, 0, mat(PALETTE.tire), 12);
    spare.rotation.z = Math.PI / 2;
  } else if (v.type === 'pickup') {
    // 열린 짐칸: 바닥, 옆벽 둘, 뒷문, 운전석 뒤 창.
    const bedFront = -0.36, bedLen = h + bedFront;
    box(body, bedLen, 0.06, W - 0.16, (-h + bedFront) / 2, 1.04, 0, dark, false);
    for (const sz of [-1, 1]) box(body, bedLen, 0.34, 0.08, (-h + bedFront) / 2, 1.27, sz * (W / 2 - 0.04), paint);
    box(body, 0.08, 0.34, W, -h + 0.04, 1.27, 0, paint);
    box(body, 0.08, 0.38, W - 0.08, bedFront, 1.29, 0, paint);
    // 짐칸 덮개 고리(군용·농가 느낌).
    for (const x of [-h + 0.5, (-h + bedFront) / 2, bedFront - 0.25]) for (const sz of [-1, 1]) box(body, 0.04, 0.12, 0.04, x, 1.5, sz * (W / 2 - 0.05), chrome, false);
  } else {
    // 세단: 트렁크 뚜껑 선.
    box(body, 0.02, 0.02, W - 0.1, -h + 0.85, 0.9, 0, dark, false);
  }
  // 경찰 칠(5): 문짝 검은 띠와 지붕 경광등. 군용(7): 옆면 흰 별 대신 단색 번호판 띠.
  if (v.paint === 5) {
    const black = mat('#1f2224', { roughness: 0.55, metalness: 0.3 });
    for (const sz of [-1, 1]) box(body, L * 0.46, 0.4, 0.02, 0.05, sh.lift + 0.33, sz * (W / 2 + 0.008), black, false);
    box(body, 0.26, 0.12, W * 0.3, sh.roof.x, H + 0.08, -W * 0.17, mat('#7a1f1c', { roughness: 0.3 }), false);
    box(body, 0.26, 0.12, W * 0.3, sh.roof.x, H + 0.08, W * 0.17, mat('#1f3a78', { roughness: 0.3 }), false);
  } else if (v.paint === 7) {
    for (const sz of [-1, 1]) box(body, 0.5, 0.18, 0.02, h - 0.7, sh.lift + 0.38, sz * (W / 2 + 0.008), mat('#2c301f', { roughness: 0.9 }), false);
  }

  // 등: 차마다 재질을 따로 둔다(켜고 끄는 세기가 차마다 다르다).
  const head = new T.MeshStandardMaterial({ color: '#d6d0bd', roughness: 0.3, emissive: '#fff1cc', emissiveIntensity: 0 });
  const tail = new T.MeshStandardMaterial({ color: '#6b2521', roughness: 0.4, emissive: '#ff2a1a', emissiveIntensity: 0 });
  const lampY = sh.lift + (sh.body[2][1] - sh.lift) * 0.62;
  for (const sz of [-1, 1]) {
    box(body, 0.05, 0.14, 0.34, h + 0.01, lampY, sz * (W / 2 - 0.3), head, false);
    box(body, 0.05, 0.14, 0.26, -h - 0.01, lampY + (v.type === 'sedan' ? 0.05 : 0.15), sz * (W / 2 - 0.22), tail, false);
  }

  // 파손: 긁힘(경미부터), 들린 보닛(손상부터). 단계가 바뀔 때만 보이고 감춘다.
  const rust = mat(PALETTE.rust, { roughness: 0.95 });
  const scrapes = [
    box(body, 0.7, 0.16, 0.02, h - 0.9, sh.lift + 0.3, W / 2 + 0.01, rust, false),
    box(body, 0.5, 0.2, 0.02, -h + 0.9, sh.lift + 0.26, -W / 2 - 0.01, rust, false),
    box(body, 0.16, 0.16, W * 0.6, h + 0.08, sh.lift + 0.2, 0.1, rust, false),
  ];
  const hood = box(body, 0.9, 0.05, W - 0.16, h - 0.55, sh.body[2][1] + 0.1, 0, paint);
  hood.rotation.z = -0.3;

  // 바퀴: 꺾는 축(pivot) 안에 구르는 축(spin). 휠에 살 하나를 그어 구르는 것이 보이게.
  const wheels: Wheel[] = [];
  const tireM = mat(PALETTE.tire), hubM = mat('#7f817d', { metalness: 0.5, roughness: 0.5 });
  for (const ax of [1, -1]) for (const sz of [-1, 1]) {
    const pivot = new T.Group();
    pivot.position.set(ax * s.wheelbase / 2, sh.r, sz * (W / 2 - 0.12));
    const spin = new T.Group();
    pivot.add(spin);
    const tire = cylinder(spin, sh.r, sh.r, 0.26, 0, 0, 0, tireM, 12);
    tire.rotation.x = Math.PI / 2;
    const hub = cylinder(spin, sh.r * 0.5, sh.r * 0.5, 0.28, 0, 0, 0, hubM, 8, false);
    hub.rotation.x = Math.PI / 2;
    box(spin, sh.r * 0.9, 0.05, 0.29, 0, 0, 0, dark, false);
    body.add(pivot);
    wheels.push({ pivot, spin, front: ax > 0 });
  }
  return { root, body, wheels, head, tail, cabin, scrapes, hood, stage: -1, glass: v.glass, mods: null, modCount: 0, puff: 0 };
}

/** 옆모습 선분 (x0,y0)→(x1,y1)을 따라 놓은 가는 막대. */
function bar(g: T.Group, x0: number, y0: number, x1: number, y1: number, z: number, t: number, m: T.Material) {
  const b = box(g, Math.hypot(x1 - x0, y1 - y0), t, t, (x0 + x1) / 2, (y0 + y1) / 2, z, m, false);
  b.rotation.z = Math.atan2(y1 - y0, x1 - x0);
}

/**
 * 개조(19단계)의 그림: 앞 철판과 타이어, 창마다 두른 철망, 지붕의 짐칸과 짐, 뒤에 매단 연료통 둘. 위에서 내려다보는
 * 화면에서도 무엇을 달았는지 보이게 크게 둔다. 재질별로 합쳐 차 한 대에 그리기 몇 번만 더한다.
 */
function buildMods(v: Vehicle): T.Group {
  const s = specOf(v), L = s.length, W = s.width, H = s.height, h = L / 2, sh = shape(v.type, L, H), g = new T.Group();
  const steel = mat('#6f726d', { roughness: 0.6, metalness: 0.5 }), dark = mat('#2f302d', { roughness: 0.85 }), wood = mat('#7b6243', { roughness: 0.95 });
  if (v.mods.includes('bumper')) {
    const y = sh.lift + 0.12;
    box(g, 0.1, 0.4, W + 0.16, h + 0.2, y, 0, steel);
    for (const sz of [-1, 1]) {
      box(g, 0.5, 0.36, 0.06, h - 0.02, y, sz * (W / 2 + 0.06), steel);
      box(g, 0.12, 0.3, 0.1, h + 0.27, y, sz * W * 0.36, dark, false);
    }
    const tire = cylinder(g, 0.3, 0.3, 0.16, h + 0.32, y + 0.06, 0, mat(PALETTE.tire), 14);
    tire.rotation.z = Math.PI / 2;
    const hole = cylinder(g, 0.15, 0.15, 0.17, h + 0.325, y + 0.06, 0, steel, 12, false);
    hole.rotation.z = Math.PI / 2;
  }
  if (v.mods.includes('mesh')) {
    const [fb, ft, bt, bb] = sh.cabin, side = (W - 0.12) / 2 + 0.03, T0 = 0.035;
    /** 높이 y에서 유리 칸의 앞·뒤 끝. */
    const at = (a: [number, number], b: [number, number], y: number) => a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1])));
    const lo = Math.max(fb[1], bb[1]) + 0.04, hi = ft[1] - 0.05;
    for (const sz of [-1, 1]) {
      for (let i = 0; i < 3; i++) { const y = lo + ((hi - lo) * i) / 2; bar(g, at(bb, bt, y), y, at(fb, ft, y), y, sz * side, T0, steel); }
      for (let x = bb[0] + 0.16; x < fb[0]; x += 0.24) {
        const top = x > ft[0] ? fb[1] + ((fb[0] - x) / (fb[0] - ft[0])) * (ft[1] - fb[1]) : x < bt[0] ? bb[1] + ((x - bb[0]) / Math.max(1e-6, bt[0] - bb[0])) * (bt[1] - bb[1]) : hi;
        if (top > lo + 0.1) bar(g, x, lo, x, Math.min(top, hi), sz * side, T0, steel);
      }
    }
    // 앞뒤 유리: 세로 살과 가로 살 둘.
    for (const [a, b, out] of [[fb, ft, 0.04], [bb, bt, -0.04]] as const) {
      for (let i = -3; i <= 3; i++) bar(g, a[0] + out, a[1] + 0.02, b[0] + out, b[1] + 0.02, (i / 3) * (side - 0.06), T0, steel);
      for (const k of [0.3, 0.7]) box(g, T0, T0, side * 2, a[0] + (b[0] - a[0]) * k + out, a[1] + (b[1] - a[1]) * k + 0.03, 0, steel, false);
    }
  }
  if (v.mods.includes('rack')) {
    const len = Math.max(1.3, sh.roof.len), w = W - 0.16, x = sh.roof.x, y = H + 0.24;
    for (const sz of [-1, 1]) {
      box(g, len, 0.06, 0.06, x, y, sz * w / 2, dark);
      box(g, len, 0.05, 0.05, x, y + 0.2, sz * w / 2, dark, false);
      for (const e of [-1, 1]) box(g, 0.05, 0.42, 0.05, x + e * (len / 2 - 0.05), y, sz * w / 2, dark, false);
    }
    for (const e of [-1, 1]) for (const dy of [0, 0.2]) box(g, 0.05, 0.05, w, x + e * (len / 2 - 0.03), y + dy, 0, dark, false);
    for (let i = 0; i < 5; i++) box(g, len - 0.06, 0.04, w / 5 - 0.05, x, y + 0.02, (i - 2) * (w / 5), wood);
    // 실어 둔 짐: 나무 상자와 말아 묶은 방수포.
    box(g, 0.5, 0.26, 0.6, x + len / 2 - 0.42, y + 0.18, -w * 0.17, mat('#8a744f', { roughness: 0.95 })).rotation.y = 0.08;
    const roll = cylinder(g, 0.13, 0.13, w * 0.72, x - len / 2 + 0.3, y + 0.18, 0, mat('#55624a', { roughness: 0.95 }), 10);
    roll.rotation.x = Math.PI / 2;
  }
  if (v.mods.includes('tank')) {
    const y = sh.lift + 0.42, z = v.type === 'sedan' ? 0.36 : 0.5;
    box(g, 0.3, 0.05, z * 2 + 0.4, -h - 0.18, y - 0.25, 0, dark);
    for (const sz of [-1, 1]) {
      box(g, 0.2, 0.46, 0.3, -h - 0.2, y, sz * z, mat('#8c3a2a', { roughness: 0.6, metalness: 0.2 }));
      box(g, 0.06, 0.06, 0.16, -h - 0.2, y + 0.26, sz * z, dark, false);
      box(g, 0.22, 0.05, 0.32, -h - 0.2, y + 0.02, sz * z, dark, false);
    }
  }
  return mergeStatic(g);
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
      view.scrapes.forEach((s, i) => { s.visible = stage >= 1 && (i < 2 || stage >= 2); });
      view.hood.visible = stage >= 2;
      view.body.rotation.x = 0;
    }
    if (v.mods.length !== view.modCount) {
      view.modCount = v.mods.length;
      this.dropMods(view);
      view.mods = buildMods(v);
      view.body.add(view.mods);
    }
    if (v.glass !== view.glass) { view.glass = v.glass; view.cabin.material = v.glass ? BROKEN() : GLASS(); }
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
