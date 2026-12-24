import * as T from 'three';
import { RESCUE } from '../config';
import { box, cylinder, mat, mergeStatic, PALETTE, prism } from './kit';

/**
 * 구조 신호의 그림(37단계): 내려앉을 자리의 초록 연막과, 내려오고 기다리다 떠나는 구조 헬기. 바깥 이미지 없이 코드로 짓는다.
 * 카메라가 내려다보므로 높이 있는 동안은 화면 위에 있고, 마지막 몇 초에 들어온다.
 */

/** heli: 높이 정도(0 땅 ~ 1 하늘, 보이지 않으면 null). gone: 태우고 떠난 뒤 지난 시간(초, 0이면 아직). focus: 무전기에 손이 닿는다. */
export interface RescueView { heli: number | null; gone: number; smoke: boolean; focus: boolean }

const SKY = 17, PUFFS = 20, PUFF_LIFE = 5;

/** 옆모습(x = 앞뒤, 앞이 −x)을 두께 t로 뽑은 덩어리. */
function slab(g: T.Object3D, points: [number, number][], t: number, m: T.Material) {
  const mesh = new T.Mesh(prism(points, t), m);
  mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
}

/** 구조 헬기의 몸: 흰 몸통에 주황 띠, 남쪽 문이 열려 불이 켜져 있다. 길이 7m, 앞이 서쪽. */
function body(): T.Group {
  const g = new T.Group(), W = 1.9;
  const white = mat('#d8d5c8', { roughness: 0.55, metalness: 0.15 }), orange = mat('#cf6a2c', { roughness: 0.55, metalness: 0.15 }), dark = mat('#232524', { roughness: 0.8 });
  const glass = mat(PALETTE.glass, { roughness: 0.15, metalness: 0.4 }), cabin = mat('#e9cf8e', { roughness: 0.8, emissive: '#e8b65a', emissiveIntensity: 0.75 });
  slab(g, [[-3.3, 0.75], [-2.8, 0.45], [-1.2, 0.4], [-1.2, 2.2], [-1.9, 2.15], [-2.9, 1.45], [-3.3, 1.1]], W, white);
  slab(g, [[-2.82, 1.5], [-1.92, 2.12], [-1.8, 1.5], [-2.5, 1.2]], W + 0.04, glass);
  box(g, 0.02, 0.5, W * 0.7, -3.12, 1.15, 0, glass, false);
  box(g, 2.5, 0.16, W, 0.05, 0.48, 0, dark);
  box(g, 2.5, 1.7, 0.1, 0.05, 1.35, -W / 2 + 0.05, white);
  box(g, 2.4, 1.5, 0.04, 0.05, 1.3, -W / 2 + 0.13, cabin, false);
  box(g, 2.5, 0.12, W, 0.05, 2.18, 0, white);
  for (const x of [-1.15, 1.2]) box(g, 0.12, 1.7, 0.12, x, 1.35, W / 2 - 0.06, white);
  box(g, 1.1, 1.55, 0.06, 1.55, 1.32, W / 2 + 0.05, orange);
  box(g, 2, 0.1, 0.4, 0.05, 0.85, -0.6, orange, false);
  // 뒤쪽과 꼬리, 수직 날개
  slab(g, [[1.25, 0.45], [2.1, 0.8], [2.5, 1.35], [2.3, 2.15], [1.25, 2.24]], W - 0.05, white);
  slab(g, [[2.2, 1.35], [6.1, 1.75], [6.1, 2.02], [2.2, 2.05]], 0.42, white);
  box(g, 0.7, 0.46, 0.46, 4.2, 1.78, 0, orange, false);
  slab(g, [[5.5, 1.8], [6.15, 1.75], [6.6, 3], [6.1, 3]], 0.14, orange);
  box(g, 0.7, 0.06, 1.5, 5.3, 1.92, 0, white);
  // 지붕의 엔진과 회전축, 몸통의 주황 띠
  slab(g, [[-1, 2.22], [2, 2.22], [1.6, 2.62], [-0.5, 2.66]], 1.2, orange);
  cylinder(g, 0.1, 0.14, 0.45, 0.3, 2.85, 0, dark, 8);
  box(g, 2.5, 0.2, 0.02, 0.05, 0.75, -W / 2 - 0.01, orange, false);
  // 활주부
  for (const sz of [-1, 1]) { box(g, 4, 0.09, 0.09, -0.3, 0.06, sz * 1.15, dark); for (const x of [-1.4, 0.9]) { const l = box(g, 0.07, 0.5, 0.07, x, 0.27, sz * 1.02, dark, false); l.rotation.x = -sz * 0.5; } }
  return mergeStatic(g);
}

export class RescueLayer {
  private readonly heli = new T.Group();
  private readonly rotor = new T.Group();
  private readonly tail = new T.Group();
  private readonly blur: T.Mesh;
  private readonly smoke: T.InstancedMesh;
  private readonly ring: T.Mesh;
  private readonly m = new T.Matrix4();
  private readonly q = new T.Quaternion();
  private readonly v = new T.Vector3();
  private readonly s = new T.Vector3();
  private spun = 0;

  constructor(scene: T.Scene, private readonly surface: (x: number, z: number) => number) {
    const blade = mat('#3a3d3a', { roughness: 0.7, metalness: 0.2 }), tip = mat('#d9a441', { roughness: 0.7 });
    for (let i = 0; i < 4; i++) {
      const arm = new T.Group(); arm.rotation.y = (i / 4) * Math.PI * 2; this.rotor.add(arm);
      box(arm, 4.4, 0.05, 0.34, 2.2, 0, 0, blade); box(arm, 0.4, 0.055, 0.345, 4.1, 0, 0, tip, false);
    }
    this.rotor.position.set(0.3, 3.1, 0);
    for (let i = 0; i < 3; i++) { const b = new T.Group(); b.rotation.z = (i / 3) * Math.PI * 2; this.tail.add(b); box(b, 0.12, 0.7, 0.03, 0, 0.35, 0, blade, false); }
    this.tail.position.set(6.25, 2.35, 0.16);
    // 도는 날개깃의 흐릿한 원.
    this.blur = new T.Mesh(new T.CircleGeometry(4.4, 40), new T.MeshBasicMaterial({ color: '#c9ccc4', transparent: true, opacity: 0.1, depthWrite: false, side: T.DoubleSide }));
    this.blur.rotation.x = -Math.PI / 2; this.blur.position.set(0.3, 3.12, 0);
    this.heli.add(body(), this.rotor, this.tail, this.blur);
    // 보급 상자의 연기와 같은 설정이라 셰이더를 나눠 쓴다.
    this.smoke = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({ color: '#4fa65a', roughness: 1, transparent: true, opacity: 0.2, depthWrite: false }), PUFFS);
    this.smoke.frustumCulled = false;
    this.ring = new T.Mesh(new T.RingGeometry(0.94, 1.03, 36), new T.MeshBasicMaterial({ color: '#8fd49a', transparent: true, opacity: 0.8, depthWrite: false, side: T.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.set(RESCUE.radio.x, surface(RESCUE.radio.x, RESCUE.radio.z) + 0.05, RESCUE.radio.z);
    this.heli.visible = this.smoke.visible = this.ring.visible = false;
    scene.add(this.heli, this.smoke, this.ring);
  }

  /** time: 화면 시계(초). */
  update(v: RescueView, time: number) {
    const { pad } = RESCUE, ground = this.surface(pad.x, pad.z), dt = Math.min(0.1, Math.max(0, time - this.spun));
    this.spun = time;
    this.ring.visible = v.focus;
    const flying = v.gone > 0;
    this.heli.visible = v.heli !== null || flying;
    if (this.heli.visible) {
      // 내려올 때는 땅 가까이에서 느려지고, 떠날 때는 천천히 떠올라 앞(서쪽)으로 기울며 간다.
      const up = flying ? Math.max(0, v.gone - 0.5) : 0, k = v.heli ?? 0, h = flying ? up * up * 1.5 : SKY * k * (0.4 + 0.6 * k);
      const go = Math.max(0, up - 1), air = Math.min(1, h / 3);
      this.heli.position.set(pad.x - go * go * 3 + (flying ? 0 : k * 9), ground + h, pad.z + Math.sin(time * 1.3) * 0.12 * air);
      this.heli.rotation.set(Math.sin(time * 1.1) * 0.025 * air, 0, flying ? Math.min(0.2, go * 0.12) : -k * 0.12);
      this.rotor.rotation.y -= dt * 21; this.tail.rotation.z += dt * 27;
    }
    this.smoke.visible = v.smoke;
    if (!v.smoke) return;
    // 연막통은 내려앉을 자리의 남동쪽 길가에 있다. 헬기가 가까우면 바람에 옆으로 눕는다.
    const wind = v.heli === null ? 0 : 1 - v.heli;
    for (let i = 0; i < PUFFS; i++) {
      const a = ((time / PUFF_LIFE + i / PUFFS) % 1 + 1) % 1, turn = i * 2.4, r = (0.22 + a * 0.9) * Math.min(1, (1 - a) * 3.2);
      this.v.set(pad.x + 5.4 + a * a * (1.6 + wind * 5) + Math.sin(turn + time * 0.4) * 0.35 * a, ground + 0.15 + a * 7 * (1 - wind * 0.7), pad.z + 2.6 + a * a * wind * 3 + Math.cos(turn) * 0.35 * a);
      this.q.setFromAxisAngle(this.s.set(0, 1, 0), turn + time * 0.3);
      this.smoke.setMatrixAt(i, this.m.compose(this.v, this.q, this.s.set(r, r, r)));
    }
    this.smoke.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const o of [this.heli, this.smoke, this.ring]) o.removeFromParent();
    this.heli.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    for (const o of [this.blur, this.smoke, this.ring]) { o.geometry.dispose(); (o.material as T.Material).dispose(); }
    this.smoke.dispose();
  }
}
