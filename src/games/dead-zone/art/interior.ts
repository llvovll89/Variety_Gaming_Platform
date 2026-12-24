import * as T from 'three';
import { BUILDINGS, type BuildingDef, type BuildingId, type DoorDef, type DoorState } from '../interiors';
import { windowStand } from '../shelterHome';
import type { Chunks } from './chunks';
import type { BuildingTextures } from './buildings';
import { box, mat, PALETTE } from './kit';

/**
 * 문 그림(9단계): 바깥 출입문(ExteriorDoors)과 실내 그림(interiorView.ts의 InteriorView)이 함께 쓰는 문짝·자물쇠·사슬·막대.
 * 실내 그림은 10단계에 interiorView.ts로 떼어, 판을 시작한 뒤 따로 불러 둔다(처음 여는 묶음을 줄인다).
 */

export type DoorLook = 'wood' | 'glass' | 'metal' | 'bars';
export function lookOf(b: BuildingDef, d: DoorDef): DoorLook {
  if (d.bars) return 'bars';
  if (d.glass) return 'glass';
  if (d.metal || b.art?.metal) return 'metal';
  return 'wood';
}

/** 쇠창살 한 칸(문짝·벽 공용): 가로대 위아래와 세로 창살. 앞이 z, 폭은 x(0 ~ w). */
export function barGrid(g: T.Object3D, x0: number, w: number, y0: number, h: number, m: T.Material) {
  box(g, w, 0.06, 0.06, x0 + w / 2, y0 + 0.03, 0, m);
  box(g, w, 0.06, 0.06, x0 + w / 2, y0 + h - 0.03, 0, m);
  box(g, w, 0.04, 0.05, x0 + w / 2, y0 + h * 0.45, 0, m, false);
  const n = Math.max(2, Math.round(w / 0.13));
  for (let i = 0; i <= n; i++) box(g, 0.035, h, 0.035, x0 + (i / n) * w, y0 + h / 2, 0, m, false);
}

/** 문짝(경첩이 원점, +x로 뻗는다, 바닥 y = 0). */
function leafModel(g: T.Object3D, w: number, h: number, look: DoorLook, tx: BuildingTextures, color: string) {
  const handle = mat('#9a9284', { metalness: 0.6, roughness: 0.4 });
  if (look === 'bars') {
    barGrid(g, 0, w, 0, h, mat('#4b4f50', { metalness: 0.6, roughness: 0.45 }));
    box(g, 0.08, 0.16, 0.08, w - 0.1, 1.0, 0, mat('#3b3c37', { metalness: 0.5 }), false);
    return;
  }
  if (look === 'glass') {
    const frame = mat('#4b4f50', { metalness: 0.5, roughness: 0.45 });
    box(g, w, 0.1, 0.05, w / 2, h - 0.05, 0, frame);
    box(g, w, 0.18, 0.05, w / 2, 0.09, 0, frame);
    for (const x of [0.04, w - 0.04]) box(g, 0.08, h, 0.05, x, h / 2, 0, frame);
    box(g, w - 0.08, h - 0.28, 0.015, w / 2, h / 2 + 0.04, 0, mat(PALETTE.glass, { roughness: 0.12, metalness: 0.35 }), false);
    box(g, 0.04, 0.5, 0.1, w - 0.16, 1.05, 0, handle, false);
    return;
  }
  const body = look === 'metal' ? mat('#5f6566', { roughness: 0.55, metalness: 0.4 }) : mat(color, { map: tx.wood, tile: [1, 2.2] });
  box(g, w, h, 0.05, w / 2, h / 2, 0, body);
  if (look === 'wood') {
    // 판 문: 위아래 두 칸의 얕은 판넬
    for (const [y, ph] of [[h * 0.7, h * 0.36], [h * 0.27, h * 0.36]] as const) for (const s of [-1, 1]) box(g, w - 0.24, ph, 0.012, w / 2, y, s * 0.03, mat(color, { map: tx.wood, tile: [1, 2.2], roughness: 0.8 }), false);
  } else {
    box(g, w - 0.2, 0.3, 0.012, w / 2, h - 0.4, 0.03, mat('#2c3133', { roughness: 0.8 }), false);
    box(g, w * 0.9, 0.06, 0.06, w / 2, 0.06, 0, mat('#4b4f50', { metalness: 0.5 }), false);
  }
  for (const s of [-1, 1]) box(g, 0.12, 0.03, 0.04, w - 0.12, 1.0, s * 0.04, handle, false);
}

/** 부서진 문: 나무·철 문짝은 바닥에 쓰러지고, 유리문은 틀만 남고 유리 조각이 흩어진다. */
function brokenModel(g: T.Object3D, w: number, h: number, look: DoorLook, tx: BuildingTextures, color: string, side: 1 | -1) {
  if (look === 'glass') {
    const frame = mat('#4b4f50', { metalness: 0.5, roughness: 0.45 }), glass = mat('#8a9a9c', { roughness: 0.15, metalness: 0.4 });
    box(g, w, 0.1, 0.05, w / 2, h - 0.05, 0, frame);
    box(g, 0.08, h, 0.05, 0.04, h / 2, 0, frame);
    // 틀에 남은 뾰족한 조각
    const shard = new T.Mesh(new T.ConeGeometry(0.18, 0.7, 3), glass); shard.position.set(0.3, h - 0.45, 0); shard.rotation.z = Math.PI; shard.scale.z = 0.08; g.add(shard);
    for (let i = 0; i < 9; i++) {
      const p = new T.Mesh(new T.CircleGeometry(0.06 + (i % 3) * 0.03, 3), glass);
      p.rotation.x = -Math.PI / 2; p.rotation.z = i * 1.7;
      p.position.set(0.15 + (i % 5) * w * 0.17, 0.012, side * (0.15 + Math.floor(i / 3) * 0.22) + Math.sin(i) * 0.08);
      g.add(p);
    }
    return;
  }
  const leaf = new T.Group();
  leaf.rotation.set(side * -(Math.PI / 2 - 0.08), 0, 0.2);
  leaf.position.set(0.15, 0.04, side * 0.12);
  g.add(leaf);
  leafModel(leaf, w * 0.98, h, look, tx, color);
  box(g, 0.06, 0.4, 0.06, 0.02, 1.6, 0, mat('#4b4f50', { metalness: 0.5 }), false).rotation.z = 0.5;
}

/** 여닫는 문 하나의 그림과 움직임. */
export class DoorVisual {
  readonly pivot = new T.Group();
  private readonly leaf = new T.Group();
  private readonly broken = new T.Group();
  private angle = 0;
  private state: DoorState | null = null;

  /**
   * base: 닫혔을 때 문짝의 돌림(축 x 벽은 0, 축 z 벽은 −π/2). swing: 열릴 때 더하는 각도(방 안쪽으로).
   * extra: 잠긴 문의 덧붙임(사슬·판자) — 잠겼을 때만 보인다.
   */
  constructor(parent: T.Object3D, x: number, y: number, z: number, base: number, private readonly swing: number,
    w: number, h: number, look: DoorLook, tx: BuildingTextures, color: string, private readonly extra: T.Object3D | null) {
    this.pivot.position.set(x, y, z);
    this.pivot.rotation.y = base;
    parent.add(this.pivot);
    this.pivot.add(this.leaf, this.broken);
    leafModel(this.leaf, w, h, look, tx, color);
    brokenModel(this.broken, w, h, look, tx, color, swing > 0 ? -1 : 1);
    this.broken.visible = false;
    if (extra) this.pivot.add(extra);
  }

  set(state: DoorState) {
    if (state === this.state) return;
    const first = this.state === null;
    this.state = state;
    this.leaf.visible = state !== 'broken';
    this.broken.visible = state === 'broken';
    if (this.extra) this.extra.visible = state === 'locked';
    // 처음 받은 상태(이어하기 등)는 애니메이션 없이 바로 그 각도로 둔다.
    if (first) { this.angle = state === 'open' ? this.swing : 0; this.leaf.rotation.y = this.angle; }
  }

  update(dt: number) {
    const want = this.state === 'open' ? this.swing : 0;
    if (Math.abs(want - this.angle) < 1e-3) return;
    this.angle += Math.sign(want - this.angle) * Math.min(Math.abs(want - this.angle), dt * 5.5);
    this.leaf.rotation.y = this.angle;
  }
}

/** 사슬 감긴 쪽문(창고 바깥)과 안에서 판자로 막은 문(편의점 뒷문)의 덧붙임. 문짝 좌표(경첩 원점). */
export function chainModel(w: number, side: 1 | -1) {
  const g = new T.Group();
  const link = mat('#6f7069', { metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 7; i++) {
    const l = new T.Mesh(new T.TorusGeometry(0.035, 0.01, 4, 8), link);
    l.position.set(w - 0.3 + i * 0.07, 1.0 + Math.sin(i * 0.9) * 0.05, side * 0.05);
    l.rotation.set(0, i % 2 ? Math.PI / 2 : 0, 0.3);
    g.add(l);
  }
  box(g, 0.1, 0.12, 0.05, w + 0.08, 0.93, side * 0.06, mat('#8a7a3a', { roughness: 0.4, metalness: 0.6 }), false);
  return g;
}
export function barModel(w: number, side: 1 | -1, tx: BuildingTextures) {
  const g = new T.Group();
  const plank = mat(PALETTE.board, { map: tx.wood, tile: [1, 1] });
  for (const [y, r] of [[0.6, 0.12], [1.2, -0.1], [1.7, 0.08]] as const) {
    const p = box(g, w + 0.4, 0.16, 0.04, w / 2, y, side * 0.07, plank);
    p.rotation.z = r;
  }
  return g;
}
export function lockModel(w: number, side: 1 | -1) {
  const g = new T.Group();
  box(g, 0.08, 0.16, 0.02, w - 0.12, 0.9, side * 0.035, mat('#b39a4a', { roughness: 0.35, metalness: 0.7 }), false);
  return g;
}

/** 창(안에서 본 것): 틀, 유리(낮빛이 비친다)·깨진 유리·판자. 창 아래 위는 벽이 채운다. */

/**
 * 들어갈 수 있는 건물의 바깥 출입문(9단계): 문짝이 열리고 닫히는 모습(들어갈 때), 잠긴 문의 자물쇠·사슬,
 * 부서진 문. 문틀과 어두운 문간은 건물 그림(art/buildings.ts, 10단계 건물은 art/regionArt.ts)이 갖고, 여기서는
 * 문짝만 그린다. 문짝의 높이·폭·색은 건물 데이터(art.exterior)에서, 없으면 출입문 폭에 맞춘 기본값.
 */
export function exteriorSpec(b: BuildingDef) {
  const d = b.doors.find(x => x.entrance)!;
  return { y: 0.2, w: d.w - 0.1, h: 2.2, color: '#4b4f50', inset: 0, ...b.art?.exterior };
}

export class ExteriorDoors {
  readonly doors = new Map<BuildingId, DoorVisual>();
  /** 습격 무리에 뜯긴 쉘터 창(24단계): 벽 그림의 판자 앞을 덮는 뚫린 모습. 뜯겼을 때만 보인다. */
  private readonly torn = new Map<string, T.Object3D>();

  /** chunks: 문이 선 칸의 묶음을 준다(먼 문과 화면 밖의 문은 훑지 않게, 35단계). */
  constructor(chunks: Pick<Chunks, 'at'>, tx: BuildingTextures) {
    for (const b of BUILDINGS) {
      const d = b.doors.find(x => x.entrance)!, spec = exteriorSpec(b);
      const g = chunks.at(b.door.x, b.door.z, spec.w, spec.w);
      const look = lookOf(b, d);
      // 바깥에서 보이는 덧붙임: 창고 쪽문의 사슬, 약국 정문의 자물쇠.
      const extra = d.kind === 'breakable' ? chainModel(spec.w, 1) : d.kind === 'locked' ? lockModel(spec.w, 1) : null;
      this.doors.set(b.id, new DoorVisual(g, b.door.x - spec.w / 2, spec.y, b.door.z - 0.08 - spec.inset, 0, 1.45, spec.w, spec.h, look, tx, spec.color, extra));
      for (const w of b.home?.windows ?? []) {
        // 벽면은 서는 자리에서 0.9m 안쪽이다. 앞이 +z인 그림을 동쪽 벽이면 돌려 단다.
        const at = windowStand(b, w), east = w.axis === 'z', hole = new T.Group();
        hole.position.set(at.x - (east ? 0.9 : 0), 1.6, at.z - (east ? 0 : 0.9));
        hole.rotation.y = east ? Math.PI / 2 : 0;
        box(hole, w.w + 0.1, 1.2, 0.03, 0, 0, 0.14, mat(PALETTE.interior), false);
        const plank = mat(PALETTE.board, { map: tx.wood, tile: [1, 1] });
        box(hole, 0.5, 0.17, 0.05, -0.42, 0.42, 0.17, plank, false).rotation.z = 0.5;
        box(hole, 0.42, 0.17, 0.05, 0.46, -0.4, 0.17, plank, false).rotation.z = -0.35;
        box(hole, 1.1, 0.05, 0.17, 0.2, -1.55, 0.55, plank, false).rotation.y = 0.5;
        hole.visible = false;
        g.add(hole);
        this.torn.set(w.id, hole);
      }
    }
  }

  set(id: BuildingId, state: DoorState) { this.doors.get(id)?.set(state); }
  /** 쉘터 창이 뜯겼는가(24단계). */
  setWindow(id: string, broken: boolean) { const t = this.torn.get(id); if (t) t.visible = broken; }
  update(dt: number) { for (const d of this.doors.values()) d.update(dt); }
}
