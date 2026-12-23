import * as T from 'three';
import type { SupplyNow } from '../supply';
import { SUPPLY } from '../config';
import { box, cylinder, mat, mergeStatic } from './kit';

/**
 * 보급품 투하의 그림(29단계): 땅을 훑고 지나가는 수송기 그림자, 낙하산에 매달려 내려오는 나무 상자, 땅에 닿은 뒤의 주황 연기.
 * 카메라가 내려다보는 높이라 비행기는 화면 위에 있어 보이지 않는다. 그래서 그림자와 소리로만 지나간다. 모두 코드로 짓는다.
 */

/** 비행기 그림자가 1초(게임 1분)에 가는 거리(m), 상자를 놓은 뒤 더 보이는 시간(초), 상자가 매달려 나타나는 높이(m). */
const PLANE_SPEED = 24, PLANE_AFTER = 7, DROP_HEIGHT = 15;
const PUFFS = 22, PUFF_LIFE = 5.5;

/** 위에서 본 수송기 모양: 몸통, 큰 날개, 꼬리날개(앞이 +y). */
function planeShape(): T.ShapeGeometry {
  const right: [number, number][] = [[0, 9.5], [0.9, 8.4], [1.15, 6.4], [1.15, 2.6], [12.5, 1.2], [12.5, -0.5], [1.15, -1.1], [0.8, -6.6], [4.6, -7.9], [4.6, -9], [0.4, -8.8]];
  const s = new T.Shape(right.map(([x, y]) => new T.Vector2(x, y)));
  for (const [x, y] of [...right].reverse()) s.lineTo(-x, y);
  return new T.ShapeGeometry(s);
}

/** 상자: 굵은 나무 판과 받침, 노란 끈. 열리면 뚜껑이 옆에 기대고 속이 비어 보인다. */
function crate(open: boolean): T.Group {
  const g = new T.Group(), W = SUPPLY.box.w, D = SUPPLY.box.d, H = 0.95;
  const plank = mat('#8a6a42', { roughness: 0.9 }), rim = mat('#6a4e30', { roughness: 0.95 }), strap = mat('#d9a441', { roughness: 0.7 }), steel = mat('#5a5f5c', { roughness: 0.5, metalness: 0.5 });
  for (const sx of [-1, 0, 1]) box(g, 0.16, 0.14, D, sx * W * 0.38, 0.07, 0, rim);
  box(g, W - 0.08, H - 0.14, D - 0.08, 0, 0.14 + (H - 0.14) / 2, 0, plank);
  for (const y of [0.26, 0.6, H - 0.08]) for (const sz of [-1, 1]) box(g, W, 0.12, 0.06, 0, y, sz * (D / 2 - 0.02), rim, false);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.12, H - 0.14, 0.12, sx * (W / 2 - 0.05), 0.14 + (H - 0.14) / 2, sz * (D / 2 - 0.05), rim, false);
  if (open) {
    box(g, W - 0.22, 0.02, D - 0.22, 0, H + 0.005, 0, mat('#1c1a16', { roughness: 1 }), false);
    const lid = new T.Group(); lid.position.set(W / 2 + 0.22, 0.52, 0); lid.rotation.z = 1.2; g.add(lid);
    box(lid, W, 0.08, D, 0, 0, 0, plank);
  } else {
    box(g, W + 0.04, 0.09, D + 0.04, 0, H + 0.045, 0, plank);
    for (const sx of [-1, 1]) { box(g, 0.1, 0.03, D + 0.1, sx * W * 0.28, H + 0.1, 0, strap, false); for (const sz of [-1, 1]) box(g, 0.1, H, 0.03, sx * W * 0.28, H / 2 + 0.05, sz * (D / 2 + 0.035), strap, false); }
    cylinder(g, 0.09, 0.09, 0.05, 0, H + 0.13, 0, steel, 8, false);
  }
  return mergeStatic(g);
}

/** 낙하산 천: 주황과 밝은 천이 번갈아 붙은 반구. fallen이면 땅에 주저앉아 구겨지고 한쪽으로 늘어진 천이다. */
function canopy(fallen: boolean): T.Mesh {
  const round = new T.SphereGeometry(2.7, 24, 6, 0, Math.PI * 2, 0, Math.PI * 0.44);
  const g = round.toNonIndexed(), p = g.attributes.position, col = new Float32Array(p.count * 3);
  const a = new T.Color('#c8622f'), b = new T.Color('#d8cfb8');
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const c = Math.floor(((Math.atan2(x, z) + Math.PI) / (Math.PI * 2)) * 12) % 2 ? a : b;
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  if (fallen) for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z) / 2.7, a = Math.atan2(x, z);
    // 둘레를 들쭉날쭉하게 줄이고, 주름마다 높이를 달리한다. 가장자리는 땅에 붙는다.
    const pull = 1 - r * (0.2 + 0.16 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 7)), fold = 0.5 + 0.5 * Math.sin(a * 6 + r * 5);
    p.setXYZ(i, x * pull * 1.15, 0.03 + (1 - r * r) * 0.12 + fold * r * (1 - r) * 1.1, z * pull * 0.8);
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.computeVertexNormals();
  round.dispose();
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: T.DoubleSide, flatShading: true }));
  m.castShadow = true;
  return m;
}

export class SupplyLayer {
  private readonly root = new T.Group();
  private readonly plane: T.Mesh;
  private readonly closed = crate(false);
  private readonly open = crate(true);
  private readonly cloth = canopy(false);
  private readonly fallen = canopy(true);
  private readonly cords: T.LineSegments;
  private readonly smoke: T.InstancedMesh;
  private readonly ring: T.Mesh;
  private readonly m = new T.Matrix4();
  private readonly q = new T.Quaternion();
  private readonly v = new T.Vector3();
  private readonly s = new T.Vector3();
  private focus = false;

  constructor(scene: T.Scene, private readonly surface: (x: number, z: number) => number) {
    this.plane = new T.Mesh(planeShape(), new T.MeshBasicMaterial({ color: '#0c0d0b', transparent: true, opacity: 0.34, depthWrite: false, side: T.DoubleSide }));
    this.plane.frustumCulled = false;
    const pts: number[] = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; pts.push(Math.sin(a) * 2.64, 3.5, Math.cos(a) * 2.64, 0, 1.05, 0); }
    this.cords = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pts, 3)), new T.LineBasicMaterial({ color: '#2a2a24' }));
    this.smoke = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({ color: '#d5703a', roughness: 1, transparent: true, opacity: 0.2, depthWrite: false }), PUFFS);
    this.smoke.frustumCulled = false;
    this.ring = new T.Mesh(new T.RingGeometry(1.25, 1.38, 40), new T.MeshBasicMaterial({ color: '#d9a441', transparent: true, opacity: 0.75, depthWrite: false, side: T.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2;
    this.root.add(this.closed, this.open, this.cloth, this.fallen, this.cords, this.smoke, this.ring);
    this.cloth.position.y = 2.45; this.cloth.scale.y = 0.85;
    // 상자 뒤에 주저앉은 천.
    this.fallen.position.set(-2.1, 0, -1.9); this.fallen.rotation.y = 0.6;
    this.root.visible = this.plane.visible = false;
    scene.add(this.root, this.plane);
  }

  setFocus(on: boolean) { this.focus = on; }

  /** now: 지금 보급품(없으면 null), opened: 상자를 열었는가, dir: 비행기가 가는 쪽(라디안, 0 = +z), time: 화면 시계(초). */
  update(now: SupplyNow | null, opened: boolean, dir: number, time: number) {
    const show = !!now && now.phase !== 'plane';
    this.root.visible = show;
    // 비행기 그림자: 상자를 놓는 순간 그 자리 위를 지난다.
    const secs = !now ? NaN : now.phase === 'plane' ? (now.t - 1) * SUPPLY.lead : now.phase === 'fall' ? now.t * SUPPLY.fall : NaN;
    this.plane.visible = secs < PLANE_AFTER;
    if (now && this.plane.visible) {
      const d = secs * PLANE_SPEED;
      this.plane.position.set(now.plan.x + Math.sin(dir) * d, 0.22, now.plan.z + Math.cos(dir) * d);
      this.plane.rotation.set(-Math.PI / 2, 0, dir + Math.PI);
    }
    if (!now || !show) return;
    const { x, z } = now.plan, y = this.surface(x, z), falling = now.phase === 'fall', left = falling ? 1 - now.t : 0;
    // 마지막에 조금 느려지며 닿는다.
    const h = DROP_HEIGHT * left * (0.75 + 0.25 * left), sway = falling ? Math.sin(time * 1.7) * 0.1 * Math.min(1, left * 4) : 0;
    this.root.position.set(x, y + h, z);
    this.root.rotation.set(sway * 0.6, 0, sway);
    this.closed.visible = !opened; this.open.visible = opened;
    this.cords.visible = this.cloth.visible = falling;
    this.fallen.visible = !falling;
    this.ring.visible = this.focus && !falling && !opened;
    this.ring.position.y = 0.05;
    this.smoke.visible = !falling && !opened && now.t < SUPPLY.smoke;
    if (!this.smoke.visible) return;
    // 다 탈 무렵 옅어진다(크기를 줄인다).
    const k = Math.min(1, now.t / 6, (SUPPLY.smoke - now.t) / 40);
    for (let i = 0; i < PUFFS; i++) {
      const a = ((time / PUFF_LIFE + i / PUFFS) % 1 + 1) % 1, turn = i * 2.4;
      this.v.set(0.5 + a * a * 2.4 + Math.sin(turn + time * 0.4) * 0.35 * a, 1 + a * 8, 0.2 - a * a * 1.6 + Math.cos(turn) * 0.35 * a);
      const r = (0.2 + a * 0.85) * Math.min(1, (1 - a) * 3.2) * Math.max(0, k);
      this.q.setFromAxisAngle(this.s.set(0, 1, 0), turn + time * 0.3);
      this.smoke.setMatrixAt(i, this.m.compose(this.v, this.q, this.s.set(r, r, r)));
    }
    this.smoke.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.root.removeFromParent(); this.plane.removeFromParent();
    for (const o of [this.plane, this.cloth, this.fallen, this.cords, this.smoke, this.ring] as { geometry: T.BufferGeometry; material: T.Material | T.Material[] }[]) { o.geometry.dispose(); (o.material as T.Material).dispose(); }
    for (const g of [this.closed, this.open]) g.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    this.smoke.dispose();
  }
}
