import * as T from 'three';
import { CAMERA } from '../config';
import { BUILDINGS, roomAt, WALL, type BuildingDef, type BuildingId, type DoorDef, type DoorState, type FloorKind, type RoomDef, type WallLine, type WindowLook } from '../interiors';
import { seeded, type Decal } from '../world';
import type { BuildingTextures } from './buildings';
import { furniture } from './furniture';
import { box, mat, mergeStatic, PALETTE } from './kit';
import { buildDecals } from './scatter';

/**
 * 건물 안의 그림(9단계). 건물마다 한 번 지어 두고(처음 들어갈 때), 들어간 건물 하나만 보인다.
 *
 * - 벽: 벽 한 줄마다 묶음 하나. 플레이어와 카메라 사이(남·동쪽)에 있고 가까운 벽은 무릎 높이로 낮춘다(컷어웨이).
 *   낮아진 벽은 창·문 위 인방을 감추고 밑동만 남겨, 방의 모양은 그대로 읽힌다. 뒤쪽(북·서쪽) 벽은 그대로 선다.
 * - 천장 덮개: 지금 있는 방은 열고, 열린 문·통로로 이어진 방은 엷게, 그 밖의 뒤쪽 방은 어둡게 덮는다(벽 너머는 모른다).
 * - 문: 문짝은 경첩을 축으로 열리고 닫힌다(부서진 문은 바닥에 쓰러지거나 유리만 깨져 틀이 남는다).
 * - 빛: 창으로 드는 빛(낮의 세기를 따른다)과 등 자리(장면의 점광원 셋이 가까운 등을 맡는다).
 *
 * 재질: 가구·벽은 kit.mat(나눠 쓰는 재질)을 쓴다. 창빛·덮개처럼 세기가 바뀌는 재질만 건물마다 따로 만든다.
 */

const FLOOR: Record<FloorKind, (tx: BuildingTextures) => { color: string; map: T.Texture; tile: [number, number]; roughness: number }> = {
  wood: tx => ({ color: '#9b7f60', map: tx.boards, tile: [1.6, 1.6], roughness: 0.75 }),
  tile: tx => ({ color: '#c8c4b8', map: tx.tiles, tile: [1.2, 1.2], roughness: 0.5 }),
  vinyl: tx => ({ color: '#b9b8ad', map: tx.vinyl, tile: [1.2, 1.2], roughness: 0.6 }),
  concrete: tx => ({ color: '#8f8c84', map: tx.concrete, tile: [2.5, 2.5], roughness: 0.95 }),
  carpet: tx => ({ color: '#6b706e', map: tx.carpet, tile: [0.8, 0.8], roughness: 1 }),
};

/**
 * 문 모양: 나무(집·사무실 안쪽), 유리(약국·편의점), 철(창고·무기고), 창살(10단계: 유치장). 데이터(문의 glass·metal·bars,
 * 건물의 art.metal)로 정한다.
 */
type DoorLook = 'wood' | 'glass' | 'metal' | 'bars';
function lookOf(b: BuildingDef, d: DoorDef): DoorLook {
  if (d.bars) return 'bars';
  if (d.glass) return 'glass';
  if (d.metal || b.art?.metal) return 'metal';
  return 'wood';
}

/** 쇠창살 한 칸(문짝·벽 공용): 가로대 위아래와 세로 창살. 앞이 z, 폭은 x(0 ~ w). */
function barGrid(g: T.Object3D, x0: number, w: number, y0: number, h: number, m: T.Material) {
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
class DoorVisual {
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
function chainModel(w: number, side: 1 | -1) {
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
function barModel(w: number, side: 1 | -1, tx: BuildingTextures) {
  const g = new T.Group();
  const plank = mat(PALETTE.board, { map: tx.wood, tile: [1, 1] });
  for (const [y, r] of [[0.6, 0.12], [1.2, -0.1], [1.7, 0.08]] as const) {
    const p = box(g, w + 0.4, 0.16, 0.04, w / 2, y, side * 0.07, plank);
    p.rotation.z = r;
  }
  return g;
}
function lockModel(w: number, side: 1 | -1) {
  const g = new T.Group();
  box(g, 0.08, 0.16, 0.02, w - 0.12, 0.9, side * 0.035, mat('#b39a4a', { roughness: 0.35, metalness: 0.7 }), false);
  return g;
}

/** 창(안에서 본 것): 틀, 유리(낮빛이 비친다)·깨진 유리·판자. 창 아래 위는 벽이 채운다. */
function windowModel(g: T.Object3D, w: number, h: number, look: WindowLook, tx: BuildingTextures, sky: T.Material, paneM: T.Material) {
  const frame = mat('#6d675c', { roughness: 0.8 });
  box(g, w + 0.1, 0.06, WALL.t + 0.08, 0, -h / 2 - 0.03, 0, frame);
  box(g, w + 0.1, 0.06, WALL.t + 0.02, 0, h / 2 + 0.03, 0, frame);
  for (const s of [-1, 1]) box(g, 0.06, h, WALL.t + 0.02, s * (w / 2 + 0.02), 0, 0, frame);
  if (look === 'boarded') {
    box(g, w, h, 0.02, 0, 0, 0, mat(PALETTE.interior), false);
    const plank = mat(PALETTE.board, { map: tx.wood, tile: [1, 1] });
    for (let i = 0; i < 3; i++) { const p = box(g, w + 0.25, 0.17, 0.04, 0, -h * 0.3 + i * h * 0.3, 0.1, plank); p.rotation.z = (i - 1) * 0.07; const q = box(g, w + 0.25, 0.17, 0.04, 0, -h * 0.3 + i * h * 0.3, -0.1, plank); q.rotation.z = (1 - i) * 0.06; }
    // 판자 틈으로 새는 빛
    box(g, w * 0.9, 0.03, 0.01, 0, h * 0.15, 0, sky, false);
    return;
  }
  const pane = new T.Mesh(new T.PlaneGeometry(w, h), sky);
  g.add(pane);
  const back = new T.Mesh(new T.PlaneGeometry(w, h), sky); back.rotation.y = Math.PI; g.add(back);
  box(g, 0.04, h, 0.03, 0, 0, 0, frame, false);
  if (look === 'broken') {
    const glass = mat('#8a9a9c', { roughness: 0.15, metalness: 0.4 });
    for (const [x, y, s, r] of [[-w * 0.35, h * 0.3, 0.35, 0.3], [w * 0.3, -h * 0.25, 0.3, 2.2], [w * 0.38, h * 0.35, 0.22, 3.6]] as const) {
      const sh = new T.Mesh(new T.ConeGeometry(s * 0.6, s * 1.4, 3), glass);
      sh.position.set(x, y, 0.01); sh.rotation.z = r; sh.scale.z = 0.06;
      g.add(sh);
    }
  } else box(g, w, h, 0.01, 0, 0, 0.012, paneM, false);
}

interface WallGroup { root: T.Group; upper: T.Group; line: WallLine; scale: number; cut: boolean }
interface Cover { room: RoomDef; mesh: T.Mesh; material: T.MeshBasicMaterial; opacity: number }

export class InteriorView {
  readonly root = new T.Group();
  readonly def: BuildingDef;
  private readonly walls: WallGroup[] = [];
  private readonly covers: Cover[] = [];
  readonly doors = new Map<string, DoorVisual>();
  /** 낮빛(창·판자 틈)과 창 앞 바닥의 빛 웅덩이: 건물마다 따로(세기가 바뀐다). */
  private readonly sky: T.MeshStandardMaterial;
  private readonly pool: T.MeshBasicMaterial;
  /** 유리창(반투명, 낮빛이 비쳐 보인다). */
  private readonly pane = new T.MeshStandardMaterial({ color: '#28333a', roughness: 0.08, metalness: 0.5, transparent: true, opacity: 0.35 });
  private readonly owned: T.Material[] = [];
  /** 방 사이 이어짐(문·통로). 덮개를 엷게 할 때 쓴다. */
  private readonly links: { a: string; b: string; door?: string }[] = [];

  constructor(scene: T.Scene, def: BuildingDef, tx: BuildingTextures) {
    this.def = def;
    this.root.position.set(def.ox, 0, def.oz);
    this.root.visible = false;
    scene.add(this.root);
    this.sky = new T.MeshStandardMaterial({ color: '#000000', emissive: def.mood.window, emissiveIntensity: 0.6, roughness: 1, side: T.FrontSide });
    this.pool = new T.MeshBasicMaterial({ color: def.mood.window, transparent: true, opacity: 0.1, depthWrite: false, blending: T.AdditiveBlending });
    this.owned.push(this.sky, this.pool, this.pane);

    const statics = new T.Group();
    this.floors(statics, tx);
    for (const f of def.furniture) {
      const g = new T.Group();
      g.position.set(f.x, 0, f.z); g.rotation.y = f.face;
      const side = Math.abs(Math.sin(f.face)) > 0.5;
      furniture(g, f.kind, side ? f.d : f.w, side ? f.w : f.d, f.v ?? 0, tx);
      statics.add(g);
    }
    this.lampFixtures(statics);
    this.root.add(mergeStatic(statics));
    statics.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    for (const w of def.walls) this.wall(w, tx);
    this.makeCovers();
    this.decals();
  }

  /** 바닥(방마다 재질), 바닥 밑 판과 건물 둘레의 어두운 땅(창 너머가 허공으로 보이지 않게). */
  private floors(g: T.Group, tx: BuildingTextures) {
    const { w, d } = this.def;
    box(g, w + 6, 0.05, d + 6, 0, -0.06, 0, mat('#1a1c1a', { roughness: 1 }), false);
    box(g, w + 0.3, 0.06, d + 0.3, 0, -0.03, 0, mat('#3a3833', { roughness: 1 }), false);
    for (const r of this.def.rooms) {
      if (r.zone) continue;
      const f = FLOOR[r.floor](tx);
      for (const [x0, z0, x1, z1] of r.rects) box(g, x1 - x0, 0.02, z1 - z0, (x0 + x1) / 2, 0.0, (z0 + z1) / 2, mat(f.color, { map: f.map, tile: f.tile, roughness: f.roughness }), false);
    }
    // 현관·계산대 바닥(좁은 자리)은 그 재질로 덧깐다.
    for (const r of this.def.rooms) {
      if (!r.zone || r.floor === this.def.rooms.find(o => !o.zone && o.rects.some(c => c[0] <= r.rects[0][0] && c[2] >= r.rects[0][2]))?.floor) continue;
      const f = FLOOR[r.floor](tx);
      for (const [x0, z0, x1, z1] of r.rects) box(g, x1 - x0, 0.025, z1 - z0, (x0 + x1) / 2, 0.003, (z0 + z1) / 2, mat(f.color, { map: f.map, tile: f.tile, roughness: f.roughness }), false);
    }
  }

  /** 천장 등의 모양(빛은 장면이 넣는다). 백열등은 갓, 형광등은 긴 등, 비상등은 붉은 상자. */
  private lampFixtures(g: T.Group) {
    for (const r of this.def.rooms) for (const l of r.lamps ?? []) {
      if (l.kind === 'tube') {
        box(g, 1.25, 0.06, 0.22, l.x, WALL.h - 0.12, l.z, mat('#8a8d88', { metalness: 0.4, roughness: 0.5 }), false);
        box(g, 1.15, 0.04, 0.14, l.x, WALL.h - 0.17, l.z, mat('#d9e4e6', { emissive: l.broken ? '#4a5254' : '#cfe6ff', emissiveIntensity: l.broken ? 0.3 : 1.4, roughness: 0.4 }), false);
      } else if (l.kind === 'bulb') {
        box(g, 0.02, 0.5, 0.02, l.x, WALL.h - 0.25, l.z, mat('#2b2a27'), false);
        const shade = new T.Mesh(new T.ConeGeometry(0.22, 0.18, 10, 1, true), mat('#5a5346', { roughness: 0.7 }));
        shade.position.set(l.x, WALL.h - 0.55, l.z); g.add(shade);
        box(g, 0.1, 0.1, 0.1, l.x, WALL.h - 0.62, l.z, mat('#f0d9a8', { emissive: '#ffcf8a', emissiveIntensity: l.broken ? 0.4 : 1.6 }), false);
      } else {
        box(g, 0.36, 0.14, 0.12, l.x, WALL.h - 0.2, l.z, mat('#3b3c37', { roughness: 0.6 }), false);
        box(g, 0.3, 0.08, 0.02, l.x, WALL.h - 0.2, l.z + 0.07, mat('#c23a2a', { emissive: '#ff3a24', emissiveIntensity: 1.6 }), false);
      }
    }
  }

  /** 벽 한 줄: 막힌 조각(바닥부터 천장까지), 창 아래(밑동)·위(인방), 문·통로 위 인방, 방마다 칠한 안쪽 면. */
  private wall(line: WallLine, tx: BuildingTextures) {
    const horizontal = line.z0 === line.z1;
    const a = horizontal ? Math.min(line.x0, line.x1) : Math.min(line.z0, line.z1);
    const b = horizontal ? Math.max(line.x0, line.x1) : Math.max(line.z0, line.z1);
    const c = horizontal ? line.z0 : line.x0;
    const root = new T.Group(), core = new T.Group(), upper = new T.Group();
    root.add(core, upper);
    this.root.add(root);
    // 고정 조각은 따로 모았다가 벽 한 줄마다 재질별로 하나로 묶는다(그리기 호출을 줄인다). 움직이는 문은 core에 따로 단다.
    const coreS = new T.Group(), upperS = new T.Group();
    const coreM = mat('#77736a', { map: tx.plaster, tile: [2, 2] });
    const base = mat('#3a3128', { roughness: 0.8 });
    // 그 자리 양쪽의 방 색(바깥이면 칠하지 않는다).
    const paintAt = (t: number, side: 1 | -1) => {
      const p = horizontal ? { x: t, z: c + side * 0.3 } : { x: c + side * 0.3, z: t };
      return roomAt(this.def, this.def.ox + p.x, this.def.oz + p.z, false)?.paint ?? null;
    };
    const bars = mat('#4b4f50', { metalness: 0.6, roughness: 0.45 });
    const piece = (target: T.Group, t0: number, t1: number, y0: number, y1: number, skirting: boolean) => {
      const len = t1 - t0, mid = (t0 + t1) / 2, hh = y1 - y0;
      if (len <= 0.005 || hh <= 0.005) return;
      const at = (dx: number, dy: number, dn: number): [number, number, number] => horizontal ? [mid + dx, dy, c + dn] : [c + dn, dy, mid + dx];
      if (line.bars) {
        // 쇠창살 벽(10단계, 유치장): 몸은 막지만 너머가 보인다. 벽돌 대신 창살 한 칸을 세운다.
        const unit = new T.Group();
        unit.position.set(...at(0, 0, 0));
        unit.rotation.y = horizontal ? 0 : Math.PI / 2;
        target.add(unit);
        barGrid(unit, -len / 2, len, y0, hh, bars);
        return;
      }
      const [x, y, z] = at(0, (y0 + y1) / 2, 0);
      box(target, horizontal ? len : WALL.t, hh, horizontal ? WALL.t : len, x, y, z, coreM);
      for (const side of [-1, 1] as const) {
        const paint = paintAt(mid, side);
        if (!paint) continue;
        const [sx, sy, sz] = at(0, (y0 + y1) / 2, side * (WALL.t / 2 + 0.004));
        box(target, horizontal ? len : 0.006, hh, horizontal ? 0.006 : len, sx, sy, sz, mat(paint, { map: tx.plaster, tile: [2, 2], roughness: 0.95 }), false);
        if (skirting && y0 < 0.01) {
          const [bx, by, bz] = at(0, 0.05, side * (WALL.t / 2 + 0.012));
          box(target, horizontal ? len : 0.02, 0.1, horizontal ? 0.02 : len, bx, by, bz, base, false);
        }
      }
    };
    const opens = [...(line.open ?? [])].sort((p, q) => p.at - q.at);
    let from = a - WALL.t / 2;
    for (const o of opens) {
      const g0 = o.at - o.w / 2, g1 = o.at + o.w / 2;
      piece(coreS, from, g0, 0, WALL.h, true);
      if (o.window) {
        const wide = o.w >= 1.8, bottom = wide ? 0.45 : 0.9, top = 2.1;
        piece(coreS, g0, g1, 0, bottom, true);
        piece(upperS, g0, g1, top, WALL.h, false);
        const unit = new T.Group();
        unit.position.set(horizontal ? o.at : c, (bottom + top) / 2, horizontal ? c : o.at);
        unit.rotation.y = horizontal ? 0 : Math.PI / 2;
        upperS.add(unit);
        windowModel(unit, o.w, top - bottom, o.window, tx, this.sky, this.pane);
        if (o.window !== 'boarded') this.lightPool(o.at, c, o.w, horizontal);
      } else if (o.shutter) {
        // 내린 셔터(창고 앞): 철판 띠, 아래 바닥 틈으로 새는 빛.
        piece(upperS, g0, g1, 2.6, WALL.h, false);
        const unit = new T.Group();
        unit.position.set(horizontal ? o.at : c, 0, horizontal ? c : o.at);
        unit.rotation.y = horizontal ? 0 : Math.PI / 2;
        coreS.add(unit);
        box(unit, o.w, 2.6, 0.06, 0, 1.3, 0, mat('#6e7373', { roughness: 0.6, metalness: 0.45 }));
        for (let y = 0.15; y < 2.6; y += 0.22) box(unit, o.w, 0.03, 0.1, 0, y, 0, mat('#575c5c', { metalness: 0.5 }), false);
        box(unit, o.w - 0.1, 0.03, 0.01, 0, 0.02, -0.05, this.sky, false);
      } else {
        piece(upperS, g0, g1, WALL.doorH, WALL.h, false);
      }
      from = Math.max(from, g1);
    }
    piece(coreS, from, b + WALL.t / 2, 0, WALL.h, true);
    for (const [src, dst] of [[coreS, core], [upperS, upper]] as const) {
      dst.add(mergeStatic(src));
      src.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    }
    // 벽 윗면을 덮는 얇은 마감(낮아졌을 때 잘린 면이 어둡게 읽히도록 위에서는 짙은 색).
    this.walls.push({ root, upper, line, scale: 1, cut: false });
    // 이 벽에 달린 문
    for (const d of this.def.doors) {
      const onLine = horizontal ? d.axis === 'x' && Math.abs(d.z - c) < 0.01 && d.x >= a && d.x <= b : d.axis === 'z' && Math.abs(d.x - c) < 0.01 && d.z >= a && d.z <= b;
      if (onLine) this.door(core, d, tx);
    }
  }

  /** 창 앞 바닥에 드는 빛(가산 혼합 판). */
  private lightPool(at: number, c: number, w: number, horizontal: boolean) {
    const inward = horizontal ? (c > 0 ? -1 : 1) : (c > 0 ? -1 : 1);
    const m = new T.Mesh(new T.PlaneGeometry(horizontal ? w * 1.2 : 1.8, horizontal ? 1.8 : w * 1.2), this.pool);
    m.rotation.x = -Math.PI / 2;
    m.position.set(horizontal ? at : c + inward * 0.95, 0.03, horizontal ? c + inward * 0.95 : at);
    m.renderOrder = 1;
    this.root.add(m);
  }

  private door(parent: T.Group, d: DoorDef, tx: BuildingTextures) {
    const look = lookOf(this.def, d);
    const color = PALETTE.door[(d.id.length + d.x * 3) % PALETTE.door.length | 0] ?? PALETTE.door[0];
    const w = d.w - 0.04, h = WALL.doorH - 0.02;
    // 문짝은 방 안쪽(축 x 벽은 북쪽 −z, 축 z 벽은 서쪽 −x)으로 열린다.
    const x = d.axis === 'x' ? d.x - d.w / 2 + 0.02 : d.x, z = d.axis === 'x' ? d.z : d.z - d.w / 2 + 0.02;
    const base = d.axis === 'x' ? 0 : -Math.PI / 2, swing = d.axis === 'x' ? 1.45 : -1.45;
    // 안쪽 면(플레이어가 보는 쪽)의 덧붙임: 판자로 막은 뒷문, 열쇠 자물쇠. 사슬은 바깥에 있다.
    const inner: 1 | -1 = d.axis === 'x' ? -1 : 1;
    const extra = d.kind === 'barred' ? barModel(w, inner, tx) : d.kind === 'locked' ? lockModel(w, inner) : null;
    this.doors.set(d.id, new DoorVisual(parent, x, 0, z, base, swing, w, h, look, tx, color, extra));
  }

  /** 방마다 천장 덮개(어두운 판). */
  private makeCovers() {
    for (const r of this.def.rooms) {
      if (r.zone) continue;
      const material = new T.MeshBasicMaterial({ color: '#050605', transparent: true, opacity: 0, depthWrite: false });
      this.owned.push(material);
      const geos = r.rects.map(([x0, z0, x1, z1]) => {
        const g = new T.PlaneGeometry(x1 - x0 + WALL.t, z1 - z0 + WALL.t);
        g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, WALL.h + 0.03, (z0 + z1) / 2);
        return g;
      });
      const mesh = new T.Mesh(geos[0], material);
      for (const extraGeo of geos.slice(1)) { const m2 = new T.Mesh(extraGeo, material); m2.renderOrder = 3; mesh.add(m2); }
      mesh.renderOrder = 3;
      this.root.add(mesh);
      this.covers.push({ room: r, mesh, material, opacity: 0 });
    }
    // 방 사이 이어짐: 문(양쪽 방)과 통로(벽의 빈 구멍).
    const both = (x: number, z: number, axis: 'x' | 'z') => {
      const off = (s: number) => axis === 'x' ? { x, z: z + s * 0.4 } : { x: x + s * 0.4, z };
      const p = off(-1), q = off(1);
      const ra = roomAt(this.def, this.def.ox + p.x, this.def.oz + p.z, false), rb = roomAt(this.def, this.def.ox + q.x, this.def.oz + q.z, false);
      return ra && rb && ra !== rb ? [ra.id, rb.id] as const : null;
    };
    for (const d of this.def.doors) { const ab = both(d.x, d.z, d.axis); if (ab) this.links.push({ a: ab[0], b: ab[1], door: d.id }); }
    for (const w of this.def.walls) for (const o of w.open ?? []) {
      if (o.door || o.window || o.shutter) continue;
      const horizontal = w.z0 === w.z1;
      const ab = both(horizontal ? o.at : w.x0, horizontal ? w.z0 : o.at, horizontal ? 'x' : 'z');
      if (ab) this.links.push({ a: ab[0], b: ab[1] });
    }
  }

  /** 핏자국·종이·유리 조각·잔해(건물마다 같은 자리, 판 시드와 상관없이 고정). */
  private decals() {
    const rand = seeded(BUILDINGS.indexOf(this.def) * 131 + 17);
    const list: Decal[] = [];
    const add = (kind: Decal['kind'], x: number, z: number, s = 1) => list.push({ kind, x, z, s, rot: rand() * Math.PI * 2 });
    const inside = (x: number, z: number) => !!roomAt(this.def, this.def.ox + x, this.def.oz + z, false);
    // 좀비가 있던 자리와 문 앞의 핏자국
    for (const sp of this.def.zombies) if (rand() < 0.75) add('stain', sp.x + (rand() - 0.5), sp.z + (rand() - 0.5), 0.6 + rand() * 0.5);
    for (const d of this.def.doors) if (rand() < 0.5) add('stain', d.x + (d.axis === 'z' ? 0.5 : 0), d.z - (d.axis === 'x' ? 0.6 : 0), 0.4 + rand() * 0.3);
    // 깨진 창 아래 유리 조각
    for (const w of this.def.walls) for (const o of w.open ?? []) {
      if (o.window !== 'broken') continue;
      const horizontal = w.z0 === w.z1, c = horizontal ? w.z0 : w.x0, inward = c > 0 ? -1 : 1;
      for (let i = 0; i < 6; i++) {
        const t = o.at + (rand() - 0.5) * o.w, n = c + inward * (0.2 + rand() * 0.9);
        add('glass', horizontal ? t : n, horizontal ? n : t, 0.6 + rand() * 0.6);
      }
    }
    // 흩어진 종이와 잔해: 수와 종류는 건물 데이터(art)가 정한다(사무실·병원·연구시설은 종이가 많고, 창고는 판자).
    const art = this.def.art ?? {};
    const papers = art.papers ?? 7;
    for (let i = 0; i < papers; i++) {
      const x = (rand() - 0.5) * (this.def.w - 0.8), z = (rand() - 0.5) * (this.def.d - 0.8);
      if (inside(x, z)) add('paper', x, z, 0.7 + rand() * 0.5);
    }
    const debris = art.debris ?? 4, litter = art.litter?.length ? art.litter : (['can', 'debris'] as const);
    for (let i = 0; i < debris; i++) {
      const x = (rand() - 0.5) * (this.def.w - 1), z = (rand() - 0.5) * (this.def.d - 1);
      if (inside(x, z)) add(litter[Math.min(litter.length - 1, Math.floor(rand() * litter.length))], x, z, 0.5 + rand() * 0.4);
    }
    const g = new T.Group();
    this.root.add(g);
    buildDecals(g, list, () => 0);
    g.traverse(o => { if (o instanceof T.Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) this.owned.push(m); });
  }

  setVisible(v: boolean) { this.root.visible = v; }

  /** 문 상태를 맞춘다. */
  setDoor(id: string, state: DoorState) { this.doors.get(id)?.set(state); }

  /**
   * 매 프레임: 컷어웨이(가까운 앞쪽 벽을 낮춘다), 천장 덮개, 문 움직임, 낮빛 세기. snap이면 애니메이션 없이 바로.
   * day는 0(밤)~1(낮), open은 문 ID → 열려 지나갈 수 있는가.
   */
  update(dt: number, px: number, pz: number, day: number, open: (doorId: string) => boolean, snap = false) {
    const lx = px - this.def.ox, lz = pz - this.def.oz;
    const cx = Math.sin(CAMERA.yaw), cz = Math.cos(CAMERA.yaw);
    for (const w of this.walls) {
      const horizontal = w.line.z0 === w.line.z1;
      const a = horizontal ? Math.min(w.line.x0, w.line.x1) : Math.min(w.line.z0, w.line.z1);
      const b = horizontal ? Math.max(w.line.x0, w.line.x1) : Math.max(w.line.z0, w.line.z1);
      const qx = horizontal ? Math.max(a, Math.min(b, lx)) : w.line.x0, qz = horizontal ? w.line.z0 : Math.max(a, Math.min(b, lz));
      const vx = qx - lx, vz = qz - lz, dist = Math.hypot(vx, vz);
      // 카메라 쪽(남동)에 있고 가까운 벽만 낮춘다. 벽과 나란히 걸을 때는 벽에 닿은 쪽(dot ≈ 0)도 낮춘다.
      const cut = vx * cx + vz * cz > -0.15 && dist < 4.6;
      const want = cut ? 0.2 : 1;
      w.scale = snap ? want : w.scale + (want - w.scale) * Math.min(1, dt * 9);
      if (Math.abs(w.scale - want) < 0.005) w.scale = want;
      w.root.scale.y = w.scale;
      w.upper.visible = w.scale > 0.97;
      w.cut = cut;
    }
    for (const d of this.doors.values()) d.update(snap ? 10 : dt);

    // 천장 덮개: 지금 방은 열고, 열린 문·통로로 이어진 방은 엷게, 그 밖의 방 중 카메라 반대쪽(뒤)만 어둡게.
    const here = roomAt(this.def, px, pz, false)?.id ?? null;
    for (const c of this.covers) {
      let want = 0;
      if (c.room.id !== here) {
        const linked = this.links.some(l => (l.a === here && l.b === c.room.id || l.b === here && l.a === c.room.id) && (!l.door || open(l.door)));
        // 방 넓이에서 플레이어에게 가장 가까운 점이 카메라 쪽이면 덮지 않는다(그 방의 앞벽은 낮아져 있다).
        let best = Infinity, bx = 0, bz = 0;
        for (const [x0, z0, x1, z1] of c.room.rects) {
          const qx = Math.max(x0, Math.min(x1, lx)), qz = Math.max(z0, Math.min(z1, lz)), dd = Math.hypot(qx - lx, qz - lz);
          if (dd < best) { best = dd; bx = qx - lx; bz = qz - lz; }
        }
        const front = bx * cx + bz * cz > 0.2;
        want = linked ? 0.28 : front ? 0.35 : 0.9;
      }
      c.opacity = snap ? want : c.opacity + (want - c.opacity) * Math.min(1, dt * 6);
      c.material.opacity = c.opacity;
      c.mesh.visible = c.opacity > 0.01;
    }
    this.sky.emissiveIntensity = 0.12 + day * 0.9;
    this.pool.opacity = 0.03 + day * 0.16;
  }

  /** 지금 낮춘 벽의 수(시험용). */
  cutCount() { return this.walls.filter(w => w.cut).length; }
  /** 덮개 상태(시험용): 방 ID → 불투명도. */
  coverState() { return Object.fromEntries(this.covers.map(c => [c.room.id, Math.round(c.opacity * 100) / 100])); }

  dispose() {
    this.root.parent?.remove(this.root);
    this.root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    for (const m of this.owned) { const map = (m as T.MeshStandardMaterial).map; map?.dispose(); m.dispose(); }
  }
}

/**
 * 들어갈 수 있는 건물의 바깥 출입문(9단계): 문짝이 열리고 닫히는 모습(들어갈 때), 잠긴 문의 자물쇠·사슬,
 * 부서진 문. 문틀과 어두운 문간은 건물 그림(art/buildings.ts, 10단계 건물은 art/regionArt.ts)이 갖고, 여기서는
 * 문짝만 그린다. 문짝의 높이·폭·색은 건물 데이터(art.exterior)에서, 없으면 출입문 폭에 맞춘 기본값.
 */
export function exteriorSpec(b: BuildingDef) {
  const d = b.doors.find(x => x.entrance)!;
  return { y: 0.2, w: d.w - 0.1, h: 2.2, color: '#4b4f50', ...b.art?.exterior };
}

export class ExteriorDoors {
  readonly doors = new Map<BuildingId, DoorVisual>();

  constructor(scene: T.Object3D, tx: BuildingTextures) {
    const g = new T.Group();
    scene.add(g);
    for (const b of BUILDINGS) {
      const d = b.doors.find(x => x.entrance)!, spec = exteriorSpec(b);
      const look = lookOf(b, d);
      // 바깥에서 보이는 덧붙임: 창고 쪽문의 사슬, 약국 정문의 자물쇠.
      const extra = d.kind === 'breakable' ? chainModel(spec.w, 1) : d.kind === 'locked' ? lockModel(spec.w, 1) : null;
      this.doors.set(b.id, new DoorVisual(g, b.door.x - spec.w / 2, spec.y, b.door.z - 0.08, 0, 1.45, spec.w, spec.h, look, tx, spec.color, extra));
    }
  }

  set(id: BuildingId, state: DoorState) { this.doors.get(id)?.set(state); }
  update(dt: number) { for (const d of this.doors.values()) d.update(dt); }
}
