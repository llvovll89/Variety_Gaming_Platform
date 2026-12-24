import * as T from 'three';
import type { Telegraph } from '../boss';

/**
 * 우두머리의 예고(36단계): 곧 덮칠 자리를 바닥에 붉은 띠(돌진)나 원(내려찍기)으로 그린다. 옅은 바탕은 덮칠 넓이, 짙은 속은
 * 차오르는 시간이다. 다 차면 친다. 색만으로 알리지 않게 테두리를 두르고, 어두워도 보이도록 빛을 받지 않는다.
 * 감춰 두고 다시 쓰므로 셰이더는 처음에 함께 지어진다(lights.ts의 warm).
 */
const RED = '#e2452f', LIFT = 0.07;

export class TelegraphLayer {
  private readonly root = new T.Group();
  private readonly lane = new T.Group();
  private readonly ring = new T.Group();
  private readonly fillLane: T.Mesh;
  private readonly fillRing: T.Mesh;
  private readonly geos: T.BufferGeometry[] = [];
  private readonly mats: T.Material[] = [];

  constructor(private readonly scene: T.Scene, private readonly surface: (x: number, z: number) => number) {
    const mat = (opacity: number) => { const m = new T.MeshBasicMaterial({ color: RED, transparent: true, opacity, depthWrite: false, side: T.DoubleSide }); this.mats.push(m); return m; };
    const base = mat(0.2), fill = mat(0.34), edge = mat(0.85);
    // 띠: 가로 -1~1, 앞으로 0~1. 원: 반지름 1. 모두 바닥에 눕힌다.
    const plane = new T.PlaneGeometry(2, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), disc = new T.CircleGeometry(1, 48).rotateX(-Math.PI / 2), rim = new T.RingGeometry(0.965, 1, 64).rotateX(-Math.PI / 2);
    const side = new T.PlaneGeometry(0.07, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    this.geos.push(plane, disc, rim, side);
    const add = (g: T.Group, geo: T.BufferGeometry, m: T.Material, y = 0) => { const o = new T.Mesh(geo, m); o.position.y = y; g.add(o); return o; };
    add(this.lane, plane, base); this.fillLane = add(this.lane, plane, fill, 0.008);
    for (const s of [-1, 1]) add(this.lane, side, edge, 0.016).position.x = s;
    add(this.ring, disc, base); this.fillRing = add(this.ring, disc, fill, 0.008); add(this.ring, rim, edge, 0.016);
    this.root.add(this.lane, this.ring);
    this.root.visible = false;
    scene.add(this.root);
  }

  update(t: Telegraph | null) {
    this.root.visible = !!t;
    if (!t) return;
    const lane = t.kind === 'lane', k = Math.max(0.02, t.k);
    this.lane.visible = lane; this.ring.visible = !lane;
    // 보도 턱에 묻히지 않게, 덮는 넓이에서 가장 높은 땅에 맞춘다.
    let y = this.surface(t.x, t.z);
    const reach = lane ? t.length : t.radius;
    for (let i = 1; i <= 4; i++) {
      if (lane) y = Math.max(y, this.surface(t.x + Math.sin(t.dir) * reach * i / 4, t.z + Math.cos(t.dir) * reach * i / 4));
      else y = Math.max(y, this.surface(t.x + Math.sin(i * Math.PI / 2) * reach, t.z + Math.cos(i * Math.PI / 2) * reach));
    }
    this.root.position.set(t.x, y + LIFT, t.z);
    this.root.rotation.y = t.dir;
    if (lane) { this.lane.scale.set(t.radius, 1, t.length); this.fillLane.scale.z = k; }
    else { this.ring.scale.set(t.radius, 1, t.radius); this.fillRing.scale.set(k, 1, k); }
  }

  dispose() {
    this.scene.remove(this.root);
    this.geos.forEach(g => g.dispose()); this.mats.forEach(m => m.dispose());
  }
}
