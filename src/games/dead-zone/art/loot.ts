import * as T from 'three';
import { INTERACT } from '../config';
import type { LootStatus } from '../explore';
import type { Lootable, LootKind } from '../loot';
import type { BuildingTextures } from './buildings';
import { box, cylinder, mat, mergeStatic, PALETTE } from './kit';

/**
 * 뒤질 수 있는 물건의 그림. 물건마다 "닫힘"과 "열림"을 따로 지어(각각 재질별로 합친다) 상태에 따라
 * 바꿔 보인다. 뒤지지 않은 곳 위에는 작은 호박색 표식이 떠서, 장식과 구별된다(기획 7.2).
 *
 * 좌표: 물건마다 손이 닿는 상자 가운데에 놓고 face만큼 돌린다. 안쪽에서 +z가 손을 뻗는 쪽(바깥),
 * −z가 물건 몸통(차라면 차체) 쪽이다. 차 트렁크·창고 문처럼 몸통이 이미 그려진 곳은 열린 문짝과
 * 어두운 속만 덧그린다.
 */

interface Built { closed: T.Group; open: T.Group; top: number }

const dark = () => mat(PALETTE.interior, { roughness: 1 });

/** 경첩 축(pivot)을 두고 그 둘레로 돌린 판. */
function hinged(parent: T.Object3D, pivot: [number, number, number], rot: [number, number, number], w: number, h: number, d: number, offset: [number, number, number], material: T.Material, shadow = true) {
  const p = new T.Group();
  p.position.set(...pivot); p.rotation.set(...rot); parent.add(p);
  return box(p, w, h, d, ...offset, material, shadow);
}

function build(kind: LootKind, W: number, D: number, tx: BuildingTextures, locked: boolean, paintIndex = 0): Built {
  const closed = new T.Group(), open = new T.Group();
  const both = (fn: (g: T.Group) => void) => { fn(closed); fn(open); };
  const steel = mat(PALETTE.steel, { roughness: 0.55, metalness: 0.5 });
  const wood = mat(PALETTE.wood[1], { map: tx.wood, tile: [0.6, 1.2] });
  switch (kind) {
    case 'footlocker': case 'military': {
      const body = mat(kind === 'military' ? '#4b5233' : '#56553f', { roughness: 0.8 });
      const h = kind === 'military' ? 0.62 : 0.5;
      both(g => {
        box(g, W, h, D, 0, h / 2, 0, body);
        for (const sx of [-1, 1]) box(g, 0.06, h + 0.02, D + 0.02, sx * W * 0.3, h / 2, 0, steel, false);
        if (kind === 'military') box(g, W * 0.5, 0.1, 0.01, 0, h * 0.6, D / 2 + 0.006, mat('#b9b38f', { roughness: 0.9 }), false);
      });
      box(closed, W + 0.04, 0.08, D + 0.04, 0, h + 0.04, 0, body);
      box(open, W - 0.08, 0.02, D - 0.08, 0, h - 0.04, 0, dark(), false);
      hinged(open, [0, h, -D / 2], [-1.9, 0, 0], W + 0.04, 0.08, D + 0.04, [0, 0.04, D / 2], body);
      return { closed, open, top: h };
    }
    case 'deckbox': {
      const h = 0.7;
      both(g => box(g, W, h, D, 0, h / 2, 0, wood));
      box(closed, W + 0.06, 0.06, D + 0.06, 0, h + 0.03, 0, mat(PALETTE.wood[0], { map: tx.wood, tile: [0.6, 1.2] }));
      box(open, W - 0.08, 0.02, D - 0.08, 0, h - 0.05, 0, dark(), false);
      hinged(open, [0, h, -D / 2], [-1.75, 0, 0], W + 0.06, 0.06, D + 0.06, [0, 0.03, D / 2], mat(PALETTE.wood[0], { map: tx.wood, tile: [0.6, 1.2] }));
      return { closed, open, top: h };
    }
    case 'fridge': {
      const h = 1.7, white = mat('#bdb8a8', { roughness: 0.55, metalness: 0.1 }), grime = mat('#7f7a6c', { roughness: 0.9 });
      both(g => {
        box(g, W, h, D - 0.05, 0, h / 2, -0.025, white);
        box(g, W + 0.01, 0.25, D - 0.04, 0, 0.12, -0.025, grime, false);
      });
      box(closed, W - 0.02, h - 0.06, 0.05, 0, h / 2, D / 2 - 0.02, white);
      box(closed, 0.04, 0.5, 0.05, W / 2 - 0.1, h * 0.62, D / 2 + 0.03, steel, false);
      box(open, W - 0.08, h - 0.12, 0.02, 0, h / 2, D / 2 - 0.05, dark(), false);
      for (const y of [0.55, 0.95, 1.3]) box(open, W - 0.12, 0.02, D * 0.6, 0, y, 0, mat('#9a9a92', { roughness: 0.6 }), false);
      hinged(open, [-W / 2, 0, D / 2 - 0.02], [0, -1.75, 0], W - 0.02, h - 0.06, 0.05, [W / 2, h / 2, 0], white);
      return { closed, open, top: h };
    }
    case 'freezer': {
      const h = 0.85, white = mat('#b7b6ab', { roughness: 0.5, metalness: 0.1 });
      both(g => {
        box(g, W, h, D, 0, h / 2, 0, white);
        box(g, W + 0.01, 0.12, D + 0.01, 0, h * 0.55, 0, mat('#8c3a2e', { roughness: 0.7 }), false);
      });
      box(closed, W - 0.06, 0.05, D - 0.06, 0, h + 0.02, 0, mat(PALETTE.glass, { roughness: 0.2, metalness: 0.3 }));
      box(open, W - 0.1, 0.02, D - 0.1, 0, h - 0.06, 0, dark(), false);
      const lid = box(open, W * 0.55, 0.05, D - 0.06, W * 0.38, h + 0.05, 0.05, mat(PALETTE.glass, { roughness: 0.2, metalness: 0.3 }));
      lid.rotation.y = 0.18;
      return { closed, open, top: h };
    }
    case 'duffel': {
      const bag = mat('#4c5038', { roughness: 0.95 });
      const roll = cylinder(closed, 0.2, 0.2, W * 0.9, 0, 0.19, 0, bag, 9);
      roll.rotation.z = Math.PI / 2; roll.scale.set(1, 1, 0.85);
      box(closed, 0.06, 0.03, D * 0.9, -0.15, 0.39, 0, mat('#2f3027', { roughness: 0.9 }), false);
      const flat = cylinder(open, 0.2, 0.2, W * 0.9, 0, 0.1, -0.05, bag, 9);
      flat.rotation.z = Math.PI / 2; flat.scale.set(0.5, 1, 1);
      box(open, 0.32, 0.03, 0.26, 0.12, 0.02, D / 2 + 0.1, mat('#7a6f5d', { roughness: 1 }), false).rotation.y = 0.5;
      box(open, 0.22, 0.03, 0.3, -0.28, 0.02, D / 2 + 0.05, mat('#5d6470', { roughness: 1 }), false).rotation.y = -0.3;
      return { closed, open, top: 0.4 };
    }
    case 'luggage': {
      const shell = mat('#2f3a4a', { roughness: 0.6 });
      box(closed, W * 0.85, 0.24, D * 0.85, 0, 0.12, 0, shell);
      box(closed, 0.2, 0.04, 0.03, 0, 0.12, D * 0.43, steel, false);
      box(open, W * 0.85, 0.12, D * 0.85, 0, 0.06, 0, shell);
      box(open, W * 0.85, 0.12, D * 0.85, 0, 0.06, -D * 0.86, shell);
      box(open, W * 0.75, 0.04, D * 0.7, 0, 0.13, 0, mat('#8a7f6a', { roughness: 1 }), false);
      box(open, 0.3, 0.03, 0.22, W * 0.5, 0.02, D * 0.4, mat('#6e3d32', { roughness: 1 }), false).rotation.y = 0.7;
      return { closed, open, top: 0.3 };
    }
    case 'toolbox': {
      const red = mat('#7d2e25', { roughness: 0.6, metalness: 0.3 });
      both(g => box(g, W * 0.85, 0.24, D * 0.75, 0, 0.12, 0, red));
      box(closed, W * 0.87, 0.08, D * 0.77, 0, 0.28, 0, red);
      box(closed, 0.3, 0.05, 0.04, 0, 0.35, 0, steel, false);
      box(open, W * 0.8, 0.02, D * 0.7, 0, 0.23, 0, dark(), false);
      hinged(open, [0, 0.24, -D * 0.37], [-1.9, 0, 0], W * 0.87, 0.08, D * 0.77, [0, 0.04, D * 0.38], red);
      box(open, 0.5, 0.04, 0.04, 0.05, 0.02, D * 0.7, steel, false).rotation.y = 0.4;
      return { closed, open, top: 0.36 };
    }
    case 'rack': {
      // 넘어진 진열대: 철제 선반이 비스듬히 누웠다. 뒤지기 전에는 상품 상자가 얹혀 있다.
      both(g => {
        const frame = new T.Group(); frame.rotation.x = -0.55; frame.position.set(0, 0.05, -0.05); g.add(frame);
        box(frame, W, 0.05, D, 0, 0.5, 0, steel);
        box(frame, W, 0.9, 0.04, 0, 0.45, -D / 2, steel);
      });
      const goods = ['#8c3a2e', '#c2a35a', '#3f5361', '#6b7d4a'];
      for (let i = 0; i < 5; i++) box(closed, 0.24, 0.2, 0.18, -W / 2 + 0.25 + i * 0.32, 0.12, D / 2 + 0.05 + (i % 2) * 0.12, mat(goods[i % 4], { roughness: 0.8 }), false).rotation.y = i * 0.4;
      box(open, 0.24, 0.04, 0.3, 0.3, 0.02, D / 2 + 0.2, mat('#a38f6c', { roughness: 1 }), false).rotation.y = 0.9;
      return { closed, open, top: 0.7 };
    }
    case 'pallet': {
      // 이미 있는 짐 더미 위에 덮개(닫힘), 젖힌 덮개와 뜯은 상자(열림).
      const tarp = mat('#4e5a5c', { roughness: 0.95 }), top = 1.1;
      box(closed, W * 0.9, 0.36, D * 0.85, 0, top + 0.18, 0, tarp);
      box(closed, W * 0.95, 0.06, D * 0.9, 0, top + 0.37, 0, tarp, false);
      box(open, W * 0.5, 0.3, D * 0.45, -W * 0.15, top + 0.15, 0, mat('#a38f6c', { roughness: 1 }));
      box(open, W * 0.48, 0.02, D * 0.43, -W * 0.15, top + 0.29, 0, dark(), false);
      const fallen = box(open, W * 0.95, 0.04, D * 0.9, 0, 0.03, D * 0.95, tarp, false); fallen.rotation.y = 0.3;
      return { closed, open, top: top + 0.4 };
    }
    case 'notice': {
      // 게시판: 기둥 둘과 판, 꽂힌 쪽지(읽어도 그대로 남는다).
      both(g => {
        for (const sx of [-1, 1]) box(g, 0.06, 1.5, 0.06, sx * 0.3, 0.75, 0, wood);
        box(g, 0.72, 0.5, 0.05, 0, 1.2, 0.02, mat(PALETTE.wood[2], { map: tx.wood, tile: [0.6, 1.2] }));
        box(g, 0.22, 0.28, 0.01, -0.08, 1.2, 0.05, mat('#d8d2c0', { roughness: 1 }), false);
        box(g, 0.16, 0.12, 0.01, 0.17, 1.28, 0.05, mat('#c9c1a8', { roughness: 1 }), false);
        box(g, 0.03, 0.03, 0.02, -0.08, 1.32, 0.06, mat('#8c3a2e'), false);
      });
      return { closed, open, top: 1.5 };
    }
    case 'shedDoor': {
      // 창고 문은 건물에 그려져 있다. 잠긴 문엔 걸쇠와 자물쇠, 연 문은 밖으로 젖힌 문짝과 어두운 속.
      const wall = -D / 2 + 0.01;
      if (locked) {
        box(closed, 0.3, 0.05, 0.03, 0.3, 1.05, wall + 0.06, steel, false);
        box(closed, 0.1, 0.12, 0.05, 0.36, 0.97, wall + 0.08, mat('#8a7a3a', { roughness: 0.4, metalness: 0.6 }), false);
      }
      box(open, 0.96, 2.06, 0.02, 0, 1.03, wall + 0.035, dark(), false);
      hinged(open, [-0.5, 0, wall + 0.06], [0, -1.95, 0], 1.0, 2.1, 0.06, [0.5, 1.05, 0], mat('#5a4a3a', { map: tx.wood, tile: [1, 2.2] }));
      return { closed, open, top: 2.2 };
    }
    case 'trunk': {
      // 트렁크 뚜껑을 들어 올리고 속을 보인다(차체는 차가 그린다).
      const paint = mat(PALETTE.car[paintIndex % PALETTE.car.length], { roughness: 0.6, metalness: 0.25 });
      box(open, W > D ? W * 0.85 : D * 0.85, 0.02, 0.7, 0, 0.93, -0.75, dark(), false);
      hinged(open, [0, 0.98, -1.15], [-1.05, 0, 0], (W > D ? W : D) * 0.85, 0.05, 0.85, [0, 0, 0.42], paint);
      return { closed, open, top: 1.2 };
    }
    case 'vanDoors': {
      const span = Math.max(W, D), door = mat(PALETTE.car[paintIndex % PALETTE.car.length], { roughness: 0.6, metalness: 0.25 });
      box(open, span * 0.92, 1.45, 0.02, 0, 1.08, -0.3, dark(), false);
      for (const s of [-1, 1]) hinged(open, [s * span * 0.48, 0.35, -0.28], [0, s * 1.75, 0], span * 0.47, 1.5, 0.05, [-s * span * 0.235, 0.75, 0], door);
      return { closed, open, top: 2.1 };
    }
    case 'counter': {
      // 편의점 유리문(가운데 칸) 한 짝을 열어 둔다.
      const glass = mat(PALETTE.glass, { roughness: 0.2, metalness: 0.4 });
      hinged(open, [-0.65, 0, -0.22], [0, -1.4, 0], 0.62, 2.1, 0.05, [0.31, 1.05, 0], glass);
      box(open, 1.2, 2.1, 0.02, 0, 1.05, -0.24, dark(), false);
      return { closed, open, top: 2.3 };
    }
    case 'lumber': {
      // 판자 더미(6단계): 굄목 위에 길이가 다른 판자를 엇갈려 쌓고 끈으로 묶었다. 뒤지면 위 판자를 걷어 가
      // 굄목과 부러진 토막 몇 개만 남는다.
      const planks = PALETTE.wood.map(c => mat(c, { map: tx.wood, tile: [0.6, 1.2] }));
      both(g => { for (const sx of [-0.32, 0.32]) box(g, 0.12, 0.1, D * 0.9, sx * W, 0.05, 0, mat('#4f4130', { roughness: 0.95 })); });
      for (let row = 0; row < 4; row++) for (let k = 0; k < 4; k++) {
        const len = W * (0.82 + ((row * 3 + k) % 4) * 0.06);
        const p = box(closed, len, 0.045, 0.15, ((row + k) % 3 - 1) * 0.05, 0.13 + row * 0.05, -D * 0.33 + k * D * 0.22, planks[(row + k) % 3], row === 3);
        p.rotation.y = ((row * 5 + k) % 3 - 1) * 0.04;
      }
      for (const sx of [-0.25, 0.25]) box(closed, 0.03, 0.27, D * 0.95, sx * W, 0.2, 0, mat('#3a3428', { roughness: 0.9 }), false);
      box(open, W * 0.55, 0.04, 0.14, -0.1, 0.12, -0.1, planks[0], false).rotation.y = 0.35;
      box(open, W * 0.3, 0.04, 0.12, W * 0.25, 0.02, D * 0.45, planks[2], false).rotation.y = -0.6;
      return { closed, open, top: 0.34 };
    }
    case 'scrapheap': {
      // 고철 더미(6단계): 녹슨 철판, 구부러진 파이프, 바퀴 휠. 뒤지면 철판을 걷어 가 납작해진다.
      const rust = mat(PALETTE.rust, { roughness: 0.85, metalness: 0.35 }), metal = mat('#6f7069', { roughness: 0.6, metalness: 0.55 });
      const sheet1 = box(closed, W * 0.8, 0.04, D * 0.7, 0, 0.32, 0, rust); sheet1.rotation.set(0.28, 0.3, 0.15);
      const sheet2 = box(closed, W * 0.6, 0.04, D * 0.55, -0.12, 0.18, 0.05, metal); sheet2.rotation.set(-0.2, -0.5, 0.1);
      for (let k = 0; k < 3; k++) {
        const pipe = cylinder(closed, 0.04, 0.04, W * (0.7 + k * 0.1), 0.05 * k, 0.1 + k * 0.08, -0.15 + k * 0.12, k % 2 ? rust : metal, 7, false);
        pipe.rotation.set(0, 0.4 + k * 0.7, Math.PI / 2);
      }
      both(g => {
        const hub = cylinder(g, 0.22, 0.22, 0.12, W * 0.32, 0.07, -D * 0.2, mat('#3a3b37', { roughness: 0.6, metalness: 0.5 }), 10);
        hub.rotation.x = 0.1;
        box(g, W * 0.5, 0.05, D * 0.5, -0.1, 0.03, 0, rust, false).rotation.y = 0.2;
      });
      const bent = cylinder(open, 0.035, 0.035, W * 0.6, -0.2, 0.06, D * 0.25, metal, 7, false); bent.rotation.set(0, 1.1, Math.PI / 2);
      return { closed, open, top: 0.45 };
    }
    case 'drop': {
      // 쓰러진 좀비가 떨어뜨린 것: 때 묻은 천 가방 하나와 굴러 나온 깡통.
      const canvas = mat('#5d5440', { roughness: 0.95 }), strap = mat('#2d2a24', { roughness: 0.9 });
      both(g => {
        const bag = box(g, 0.42, 0.16, 0.3, 0, 0.08, 0, canvas);
        bag.rotation.y = 0.4;
        box(g, 0.44, 0.04, 0.06, 0.02, 0.17, 0.02, strap, false).rotation.y = 0.4;
        const can = cylinder(g, 0.05, 0.05, 0.13, 0.27, 0.05, 0.14, mat('#8b8f8a', { roughness: 0.45, metalness: 0.5 }), 8, false);
        can.rotation.z = Math.PI / 2;
      });
      return { closed, open, top: 0.2 };
    }
  }
}

/** 표식: 호박색 작은 마름모와, 손 닿는 곳을 짚는 바닥 고리. */
export class LootLayer {
  private readonly items = new Map<string, { loot: Lootable; closed: T.Group; open: T.Group; top: number; y: number }>();
  private readonly scene: T.Scene;
  private readonly tx: BuildingTextures;
  private readonly surface: (x: number, z: number) => number;
  private readonly glints: T.InstancedMesh;
  private readonly order: string[] = [];
  private readonly ring: T.Mesh;
  private readonly matrix = new T.Matrix4();
  private readonly quat = new T.Quaternion();
  private readonly scale = new T.Vector3();
  private readonly pos = new T.Vector3();
  private readonly status = new Map<string, LootStatus>();
  private focus: string | null = null;
  private time = 0;

  constructor(scene: T.Scene, lootables: readonly Lootable[], tx: BuildingTextures, surface: (x: number, z: number) => number) {
    this.scene = scene; this.tx = tx; this.surface = surface;
    for (const l of lootables) this.add(l);
    const glint = new T.OctahedronGeometry(0.14, 0);
    glint.scale(1, 1.5, 1);
    // 좀비가 떨어뜨린 것도 같은 표식을 쓰므로 그만큼 자리를 더 잡아 둔다.
    this.glints = new T.InstancedMesh(glint, new T.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.9, fog: false }), lootables.length + INTERACT.maxDrops + 2);
    this.glints.frustumCulled = false;
    scene.add(this.glints);
    this.ring = new T.Mesh(new T.RingGeometry(0.86, 1, 36), new T.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.75, depthWrite: false, side: T.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    scene.add(this.ring);
  }

  /** 뒤질 곳 하나를 짓는다. 판 중에 생긴 것(좀비가 떨어뜨린 것)도 이것으로 더한다. */
  add(l: Lootable) {
    const side = Math.abs(Math.sin(l.face)) > 0.5;
    const W = side ? l.d : l.w, D = side ? l.w : l.d;
    const { closed, open, top } = build(l.kind, W, D, this.tx, !!l.locked, l.paint);
    const y = this.surface(l.x, l.z);
    const place = (g: T.Group) => {
      const root = new T.Group();
      root.position.set(l.x, y, l.z); root.rotation.y = l.face; root.add(g);
      const merged = mergeStatic(root);
      this.scene.add(merged);
      return merged;
    };
    const c = place(closed), o = place(open);
    o.visible = false;
    this.items.set(l.id, { loot: l, closed: c, open: o, top, y });
    this.order.push(l.id);
    this.status.set(l.id, 'closed');
  }

  /** 판 중에 생긴 것을 치운다(다 주웠거나 너무 많아 오래된 것). 재질은 함께 쓰는 것이라 두고 모양만 버린다. */
  remove(id: string) {
    const it = this.items.get(id);
    if (!it) return;
    for (const g of [it.closed, it.open]) {
      this.scene.remove(g);
      g.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    }
    this.items.delete(id);
    this.status.delete(id);
    this.order.splice(this.order.indexOf(id), 1);
    if (this.focus === id) this.focus = null;
  }

  /** 지금 있는 것을 모두(처음부터 있던 곳 제외) 치운다. 새 탐험을 시작할 때. */
  clearDrops() {
    for (const id of [...this.order]) if (this.items.get(id)?.loot.drop) this.remove(id);
  }

  /** 상태가 바뀐 곳만 닫힘/열림을 바꾼다. 열었지만 남은 것이 있으면 열린 채 표식을 남긴다. */
  setStatus(id: string, s: LootStatus) {
    const it = this.items.get(id);
    if (!it || this.status.get(id) === s) return;
    this.status.set(id, s);
    const opened = s !== 'closed' && !it.loot.note;
    it.closed.visible = !opened; it.open.visible = opened;
  }

  setFocus(id: string | null) { this.focus = id; }

  update(dt: number) {
    this.time += dt;
    this.order.forEach((id, i) => {
      const it = this.items.get(id)!;
      const s = this.status.get(id);
      const show = s !== 'empty';
      // 위아래로 살짝 떠다니고 천천히 돈다. 비운 곳은 크기 0으로 감춘다.
      const bob = Math.sin(this.time * 2.4 + i) * 0.06;
      this.pos.set(it.loot.x, it.y + it.top + 0.55 + bob, it.loot.z);
      this.quat.setFromAxisAngle(T.Object3D.DEFAULT_UP, this.time * 1.2 + i);
      const k = !show ? 0 : id === this.focus ? 1.35 : s === 'open' ? 0.7 : 1;
      this.scale.set(k, k, k);
      this.glints.setMatrixAt(i, this.matrix.compose(this.pos, this.quat, this.scale));
    });
    this.glints.count = this.order.length;
    this.glints.instanceMatrix.needsUpdate = true;
    const f = this.focus ? this.items.get(this.focus) : null;
    this.ring.visible = !!f;
    if (f) {
      const r = Math.max(f.loot.w, f.loot.d) / 2 + 0.3;
      this.ring.position.set(f.loot.x, f.y + 0.05, f.loot.z);
      this.ring.scale.setScalar(r * (1 + Math.sin(this.time * 5) * 0.04));
    }
  }
}
