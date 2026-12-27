import * as T from 'three';
import { CAMERA } from '../config';
import { L } from '../lang';
import { BUILDINGS, roomAt, WALL, type BuildingDef, type DoorDef, type DoorState, type FloorKind, type RoomDef, type WallLine, type WindowLook } from '../interiors';
import { seeded, type Decal } from '../world';
import type { BuildingTextures } from './buildings';
import { furniture } from './furniture';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, mat, mergeStatic, PALETTE } from './kit';
import { indoorDay } from './surface';
import { daylightMap } from '../indoorDaylight';
import { windowLight } from './textures';
import { buildDecals } from './scatter';
import { barGrid, barModel, DoorVisual, lockModel, lookOf } from './interior';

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
 *
 * 10단계: art/interior.ts에서 떼어 냈다. 이 파일과 가구(furniture.ts)는 따로 묶여, 판을 시작한 뒤 뒤에서 불러 두고
 * 건물에 들어갈 때 쓴다(scene.ts의 loadInterior). 문짝·자물쇠 모양은 art/interior.ts와 함께 쓴다.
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

/** 비상구 표지 그림: 초록 판에 흰 화살표와 "출구". 건물마다 한 장(실내를 지울 때 함께 지운다). */
function exitTexture(): T.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1f9d55'; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#e9fff1'; g.lineWidth = 6; g.strokeRect(5, 5, 246, 118);
  g.fillStyle = '#ffffff';
  // 아래(문 쪽)를 가리키는 화살표.
  g.beginPath(); g.moveTo(34, 52); g.lineTo(62, 52); g.lineTo(62, 30); g.lineTo(78, 30); g.lineTo(78, 52); g.lineTo(106, 52); g.lineTo(70, 100); g.closePath(); g.fill();
  g.font = '800 56px Pretendard, "Noto Sans KR", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(L('출구', 'EXIT'), 172, 68);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
interface Cover { room: RoomDef; mesh: T.Mesh; material: T.MeshBasicMaterial; opacity: number }

const MOON = new T.Color('#7f9fe0');

export class InteriorView {
  readonly root = new T.Group();
  readonly def: BuildingDef;
  private readonly walls: WallGroup[] = [];
  private readonly covers: Cover[] = [];
  readonly doors = new Map<string, DoorVisual>();
  /** 습격 무리가 뜯는 창(24단계): 판자가 붙은 모습과 뜯긴 모습. 둘 중 하나만 보인다. */
  private readonly gaps = new Map<string, { whole: T.Object3D; torn: T.Object3D; floor: T.Object3D }>();
  /** 낮빛(창·판자 틈)과 창 앞 바닥의 빛 웅덩이: 건물마다 따로(세기가 바뀐다). */
  private readonly sky: T.MeshStandardMaterial;
  private readonly pool: T.MeshBasicMaterial;
  private readonly beams: T.BufferGeometry[] = [];
  /** 유리창(반투명, 낮빛이 비쳐 보인다). */
  private readonly pane = new T.MeshStandardMaterial({ color: '#28333a', roughness: 0.08, metalness: 0.5, transparent: true, opacity: 0.35 });
  private readonly owned: T.Material[] = [];
  /** 창에서 드는 빛의 지도(indoorDaylight.ts)와 놓인 자리. 창빛의 성격(mood.day)을 정한 건물에만 있다. */
  private readonly dayMap: T.DataTexture | null = null;
  private readonly dayRect = new T.Vector4();
  /** 방 사이 이어짐(문·통로). 덮개를 엷게 할 때 쓴다. */
  private readonly links: { a: string; b: string; door?: string }[] = [];
  /** 바깥 출입문 표시: 문 위에 뜬 "출구" 표지(벽·덮개에 가리지 않는다)와 문 앞 바닥의 화살표. */
  private exitSign: T.Sprite | null = null;
  private exitArrows: T.MeshBasicMaterial | null = null;
  private exitTime = 0;
  private readonly glow = new T.Color();

  constructor(scene: T.Scene, def: BuildingDef, tx: BuildingTextures) {
    this.def = def;
    this.root.position.set(def.ox, 0, def.oz);
    if (def.mood.day) {
      const day = daylightMap(def);
      this.dayMap = new T.DataTexture(day.data, day.cols, day.rows, T.RGFormat);
      this.dayMap.minFilter = this.dayMap.magFilter = T.LinearFilter; this.dayMap.needsUpdate = true;
      this.dayRect.set(def.ox + day.x0, def.oz + day.z0, 1 / (day.cols * day.cell), 1 / (day.rows * day.cell));
    }
    this.root.visible = false;
    scene.add(this.root);
    this.sky = new T.MeshStandardMaterial({ color: '#000000', emissive: def.mood.window, emissiveIntensity: 0.6, roughness: 1, side: T.FrontSide });
    this.pool = new T.MeshBasicMaterial({ map: windowLight(), color: def.mood.window, vertexColors: true, transparent: true, opacity: 0.1, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending });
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
    this.root.add(mergeStatic(statics, { tint: true, worn: 'indoor' }));
    statics.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    for (const w of def.walls) this.wall(w, tx);
    if (this.beams.length) {
      const light = new T.Mesh(mergeGeometries(this.beams)!, this.pool);
      this.beams.forEach(g => g.dispose());
      light.renderOrder = 1; this.root.add(light);
    }
    this.makeCovers();
    this.decals();
    this.exitMarker();
  }

  /**
   * 바깥 출입문(나가는 문)을 알아보게: 문 위에 초록 "출구" 표지를 띄우고(언제나 위에 그려 벽 너머에서도 보인다),
   * 문 안쪽 바닥에 문을 가리키는 화살표 셋을 깐다. 둘 다 천천히 깜빡인다.
   */
  private exitMarker() {
    const d = this.def.doors.find(o => o.entrance);
    if (!d) return;
    // 안쪽 = 들어서는 자리(entry) 쪽. 문을 가리키는 방향(바깥 쪽)은 그 반대.
    const ox = d.axis === 'x' ? 0 : Math.sign(d.x - this.def.entry.x) || 1;
    const oz = d.axis === 'x' ? Math.sign(d.z - this.def.entry.z) || 1 : 0;
    const map = exitTexture();
    const sign = new T.SpriteMaterial({ map, depthTest: false, depthWrite: false, transparent: true });
    this.exitSign = new T.Sprite(sign);
    this.exitSign.scale.set(1.3, 0.65, 1);
    this.exitSign.position.set(d.x - ox * 0.3, 2.7, d.z - oz * 0.3);
    this.exitSign.renderOrder = 20;
    this.root.add(this.exitSign);
    this.exitArrows = new T.MeshBasicMaterial({ color: '#3ddc84', transparent: true, opacity: 0.55, depthWrite: false });
    this.owned.push(sign, this.exitArrows);
    const face = Math.atan2(ox, oz);
    for (let i = 0; i < 3; i++) {
      const g = new T.Group();
      const back = 0.55 + i * 0.5;
      g.position.set(d.x - ox * back, 0.035, d.z - oz * back);
      g.rotation.y = face;
      // V 모양(꼭짓점이 문 쪽): 두 막대를 비스듬히.
      for (const side of [-1, 1]) {
        const bar = new T.Mesh(new T.BoxGeometry(0.07, 0.01, 0.36), this.exitArrows);
        bar.position.set(side * 0.1, 0, -0.07);
        bar.rotation.y = -side * 0.75;
        g.add(bar);
      }
      this.root.add(g);
    }
  }

  /** 바깥 출입문 표시 자리(세상 좌표, 문 가운데). 출입문이 없으면 null. */
  exitPoint(): { x: number; z: number } | null {
    const d = this.def.doors.find(o => o.entrance);
    return d ? { x: this.def.ox + d.x, z: this.def.oz + d.z } : null;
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
        const shade = new T.Mesh(new T.ConeGeometry(0.22, 0.18, 10, 1, true), mat('#5a5346', { roughness: 0.7, emissive: '#ffcf8a', emissiveIntensity: l.broken ? 0.01 : 0.05 }));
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
        if (o.breach) this.breach(o.breach, unit, o.w, top - bottom, upper, core, horizontal ? { x: o.at, z: c } : { x: c, z: o.at }, tx);
        else {
          upperS.add(unit);
          windowModel(unit, o.w, top - bottom, o.window, tx, this.sky, this.pane);
        }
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
      dst.add(mergeStatic(src, { tint: true, worn: 'indoor' }));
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

  /** 뜯기는 창(24단계): 두 모습을 따로 묶어 두고 상태에 따라 바꿔 보인다. 떨어진 판자는 벽이 낮아져도 보이게 밑동 쪽에 둔다. */
  private breach(id: string, at: T.Group, w: number, h: number, upper: T.Group, core: T.Group, wall: { x: number; z: number }, tx: BuildingTextures) {
    const pack = (src: T.Group) => {
      const m = mergeStatic(src);
      src.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
      return m;
    };
    const unit = (look: WindowLook) => {
      const holder = new T.Group(), g = at.clone();
      holder.add(g);
      windowModel(g, w, h, look, tx, this.sky, this.pane);
      return pack(holder);
    };
    const whole = unit('boarded'), torn = unit('broken');
    const debris = new T.Group(), plank = mat(PALETTE.board, { map: tx.wood, tile: [1, 1] });
    const inX = Math.abs(wall.x) < this.def.w / 2 - 0.01 ? 0 : -Math.sign(wall.x), inZ = inX ? 0 : -Math.sign(wall.z);
    for (const [n, t, r] of [[0.55, -0.25, 0.5], [0.95, 0.3, -0.7], [0.75, 0.05, 1.5]] as const) {
      box(debris, 1.0, 0.04, 0.17, wall.x + inX * n + (inX ? 0 : t), 0.04, wall.z + inZ * n + (inZ ? 0 : t), plank, false).rotation.y = r;
    }
    const floor = pack(debris);
    upper.add(whole, torn);
    core.add(floor);
    torn.visible = floor.visible = false;
    this.gaps.set(id, { whole, torn, floor });
  }

  /** 창 상태를 맞춘다(24단계). */
  setWindow(id: string, broken: boolean) {
    const g = this.gaps.get(id);
    if (!g) return;
    g.whole.visible = !broken;
    g.torn.visible = g.floor.visible = broken;
  }

  /** 창 앞 바닥에 드는 빛(가산 혼합 판). */
  /**
   * 창 하나의 빛(44단계에 다시 그림): 바닥에 비스듬히 드리운 창살 무늬와, 뒤쪽(서쪽·북쪽) 벽이면 창에서 그 자리까지 내려오는 옅은
   * 빛줄기. 카메라 쪽 벽은 가까이 가면 낮아지므로 빛줄기가 허공에 남지 않게 바닥에만 둔다. 모두 한 덩어리로 합쳐 한 번에 그린다.
   */
  private lightPool(at: number, c: number, w: number, horizontal: boolean) {
    const inward = c > 0 ? -1 : 1, lean = horizontal ? 0.75 : -0.6, back = c < 0;
    // t는 벽을 따라, n은 벽에서 방 안쪽으로.
    const put = (t: number, y: number, n: number): [number, number, number] => horizontal ? [at + t, y, c + inward * n] : [c + inward * n, y, at + t];
    const quad = (p: [number, number, number][], u: [number, number], bright: number) => {
      const g = new T.BufferGeometry(), [a, b, d, e] = p;
      g.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...d, ...a, ...d, ...e], 3));
      g.setAttribute('uv', new T.Float32BufferAttribute([u[0], 1, u[1], 1, u[1], 0, u[0], 1, u[1], 0, u[0], 0], 2));
      g.setAttribute('color', new T.Float32BufferAttribute(new Array(18).fill(bright), 3));
      this.beams.push(g);
    };
    const h = w / 2, near = 0.55, far = 2.9;
    quad([put(-h + lean * 0.2, 0.035, near), put(h + lean * 0.2, 0.035, near), put(h * 1.15 + lean, 0.035, far), put(-h * 1.15 + lean, 0.035, far)], [0, 0.5], back ? 1 : 0.8);
    if (back) quad([put(-h, 2.05, 0.1), put(h, 2.05, 0.1), put(h * 1.15 + lean, 0.05, far), put(-h * 1.15 + lean, 0.05, far)], [0.5, 1], 0.42);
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
    buildDecals(g, list, () => 0, true);
    g.traverse(o => { if (o instanceof T.Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) this.owned.push(m); });
  }

  setVisible(v: boolean) { this.root.visible = v; if (v) { indoorDay.map.value = this.dayMap; indoorDay.rect.value.copy(this.dayRect); } }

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
    // 출구 표시: 표지는 살짝 오르내리고, 바닥 화살표는 천천히 깜빡인다.
    this.exitTime += dt;
    if (this.exitSign) this.exitSign.position.y = 2.7 + Math.sin(this.exitTime * 2.2) * 0.06;
    if (this.exitArrows) this.exitArrows.opacity = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(this.exitTime * 3.4));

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
    // 밤에는 창으로 푸른 달빛이 옅게 든다.
    this.sky.emissiveIntensity = 0.14 + day * 0.95;
    this.pool.opacity = this.dayMap ? 0.12 + day * 0.22 : 0.09 + day * 0.33;
    this.glow.set(this.def.mood.window).lerp(MOON, 1 - day);
    this.sky.emissive.copy(this.glow); this.pool.color.copy(this.glow);
  }

  /** 지금 낮춘 벽의 수(시험용). */
  cutCount() { return this.walls.filter(w => w.cut).length; }
  /** 덮개 상태(시험용): 방 ID → 불투명도. */
  coverState() { return Object.fromEntries(this.covers.map(c => [c.room.id, Math.round(c.opacity * 100) / 100])); }

  dispose() {
    this.root.parent?.remove(this.root);
    this.root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    for (const m of this.owned) { const map = (m as T.MeshStandardMaterial).map; map?.dispose(); m.dispose(); }
    if (indoorDay.map.value === this.dayMap) indoorDay.map.value = null;
    this.dayMap?.dispose();
    this.exitSign = null; this.exitArrows = null;
  }
}
