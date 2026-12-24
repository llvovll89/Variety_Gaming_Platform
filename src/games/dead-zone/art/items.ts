import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { itemInfo, ITEMS, type ItemId } from '../items';
import { partItem } from '../inventory';
import type { Lootable } from '../loot';
import { looseGear } from '../survivor';
import { FigureBuilder, type Brush } from './figure';

/**
 * 바닥에 놓인 아이템의 모양(27단계). 무기·투구·방탄조끼·배낭·조준경은 생존자가 들고 걸치는 것과 같은 도형을 눕혀 쓰고, 나머지는
 * 여기서 붓으로 그린다. 위에서 내려다보는 카메라라 실제보다 크게(SIZE) 놓아야 무엇인지 보인다.
 *
 * 그리기: 둘레에 놓인 것을 모두 한 메시로 합친다(물건 수와 상관없이 그리기 1번). 바닥이 바뀌거나 조금 걸었을 때만 다시 합친다.
 * 밑에는 분류 색의 옅은 원을 깔아(그리기 1번) 어두운 실내에서도 자리와 종류가 보인다.
 */

const tube = (top: number, bottom: number, length: number, sides = 8) => new T.CylinderGeometry(top, bottom, length, sides);
const LIE = Math.PI / 2;

/** 병: 몸통, 목, 뚜껑, 띠지. */
const bottle = (b: Brush, body: string, cap: string, label: string, r = 0.036, h = 0.2) => b.add(body, tube(r, r, h * 0.68), 0, r, 0, LIE).add(body, tube(r * 0.45, r, h * 0.18), 0, r, h * 0.43, LIE)
  .add(cap, tube(r * 0.5, r * 0.5, h * 0.12), 0, r, h * 0.57, LIE).add(label, tube(r * 1.04, r * 1.04, h * 0.26), 0, r, 0, LIE);
const can = (b: Brush, body: string, label: string, r: number, h: number) => b.add(body, tube(r, r, h, 10), 0, h / 2, 0).add(label, tube(r * 1.03, r * 1.03, h * 0.62, 10), 0, h / 2, 0);
/** 탄 상자: 종이 상자와 앞에 흩어진 탄 몇 발. */
const rounds = (b: Brush, card: string, band: string, tip: string, r: number, len: number) => {
  b.box(card, 0.2, 0.09, 0.13, 0, 0.045, -0.03).box(band, 0.204, 0.035, 0.134, 0, 0.05, -0.03);
  [[-0.07, 0.09, 0.4], [0, 0.11, -0.3], [0.07, 0.085, 0.9]].forEach(([x, z, a]) => b.add('#b08d3f', tube(r, r, len), x, r, z, LIE, 0, a).add(tip, tube(r * 0.5, r * 0.9, len * 0.4), x + Math.sin(-a) * len * 0.65, r, z + Math.cos(a) * len * 0.65, LIE, 0, a));
};
/** 십자가 그려진 상자(구급상자, 수술 도구). */
const kit = (b: Brush, shell: string, cross: string) => b.box(shell, 0.26, 0.1, 0.19, 0, 0.05, 0).box('#2d2a24', 0.1, 0.02, 0.03, 0, 0.06, 0.105).box(cross, 0.11, 0.006, 0.035, 0, 0.102, 0).box(cross, 0.035, 0.006, 0.11, 0, 0.102, 0);
const planks = (b: Brush) => { for (const [x, a, y] of [[-0.05, 0.1, 0.02], [0.05, -0.06, 0.02], [0, 0.35, 0.055]] as const) b.box(y > 0.03 ? '#8a7356' : '#77654f', 0.085, 0.032, 0.5, x, y, 0, 0, a); };
const jerrycan = (b: Brush, paint: string) => b.box(paint, 0.24, 0.12, 0.3, 0, 0.06, 0).box('#2a2c2b', 0.1, 0.05, 0.03, 0, 0.07, -0.165).add('#b7a45a', tube(0.025, 0.025, 0.05), 0.08, 0.07, -0.17, LIE).box('#1b1c1c', 0.14, 0.006, 0.03, 0, 0.122, 0, 0, 0.7).box('#1b1c1c', 0.14, 0.006, 0.03, 0, 0.122, 0, 0, -0.7);
const cloth = (b: Brush) => b.box('#9a8f7a', 0.24, 0.04, 0.18, 0, 0.02, 0, 0, 0.2).box('#857a66', 0.18, 0.035, 0.13, 0.02, 0.055, 0.01, 0, -0.25);
const key = (b: Brush) => b.add('#d8b45a', new T.TorusGeometry(0.045, 0.014, 5, 10), 0, 0.016, -0.09, LIE).box('#d8b45a', 0.022, 0.016, 0.13, 0, 0.014, 0.015).box('#d8b45a', 0.05, 0.016, 0.02, 0.02, 0.014, 0.06).box('#e8ded0', 0.09, 0.012, 0.055, 0.075, 0.01, -0.11, 0, 0.5);
const card = (b: Brush) => b.box('#dfe3df', 0.2, 0.014, 0.13, 0, 0.008, 0).box('#a8432f', 0.2, 0.004, 0.03, 0, 0.017, -0.035).box('#4a5b66', 0.05, 0.004, 0.055, -0.06, 0.017, 0.025);

/** 도형으로 그리는 것들. 여기 없는 것은 분류마다의 기본 모양(FALLBACK)이다. */
const DRAW: Partial<Record<ItemId, (b: Brush) => unknown>> = {
  ammo9: b => rounds(b, '#7b5a3a', '#c9b98f', '#a0703a', 0.012, 0.045),
  shells: b => { b.box('#8a2f26', 0.2, 0.1, 0.13, 0, 0.05, -0.03).box('#e2d2a4', 0.204, 0.03, 0.134, 0, 0.06, -0.03); for (const [x, a] of [[-0.06, 0.5], [0.05, -0.2]] as const) b.add('#a8362a', tube(0.021, 0.021, 0.07), x, 0.021, 0.09, LIE, 0, a).add('#b08d3f', tube(0.022, 0.022, 0.02), x + Math.sin(a) * 0.04, 0.021, 0.09 - Math.cos(a) * 0.04, LIE, 0, a); },
  ammo556: b => rounds(b, '#4b5233', '#c8b04a', '#7a4a2e', 0.013, 0.075),
  ammo762: b => rounds(b, '#3f4a55', '#c9a24a', '#8a4a2e', 0.017, 0.09),
  canned: b => can(b, '#a7abab', '#8f3a2a', 0.055, 0.11),
  crackers: b => b.box('#b89a63', 0.2, 0.05, 0.13, 0, 0.025, 0).box('#6a4a2a', 0.12, 0.004, 0.06, 0, 0.052, 0),
  ration: b => b.box('#6b6a48', 0.24, 0.05, 0.17, 0, 0.025, 0).box('#8a8963', 0.24, 0.02, 0.02, 0, 0.03, 0.09).box('#2b2c1f', 0.12, 0.004, 0.05, 0, 0.052, 0),
  jerky: b => b.box('#7a2f22', 0.17, 0.03, 0.22, 0, 0.015, 0).box('#d8c79a', 0.1, 0.004, 0.08, 0, 0.032, 0),
  veggies: b => { b.box('#7a6a48', 0.22, 0.07, 0.16, 0, 0.035, 0); for (const x of [-0.06, 0.01, 0.07]) b.add(x > 0.05 ? '#c4552d' : '#5f8a3c', new T.IcosahedronGeometry(0.045, 0), x, 0.09, 0.01); },
  water: b => bottle(b, '#a9c9d8', '#2f6a9a', '#3f86b8', 0.036, 0.24),
  soda: b => can(b, '#b9b9b4', '#b0392c', 0.04, 0.12),
  bandage: b => b.add('#ebe5d6', tube(0.055, 0.055, 0.08, 10), 0, 0.055, 0, LIE).add('#c9bfa8', tube(0.022, 0.022, 0.084, 8), 0, 0.055, 0, LIE).box('#ebe5d6', 0.075, 0.008, 0.14, 0, 0.005, 0.08, 0, LIE),
  antiseptic: b => bottle(b, '#6a3a1e', '#e6e0d0', '#e6e0d0', 0.045, 0.18),
  painkillers: b => b.add('#c8762f', tube(0.04, 0.04, 0.1), 0, 0.05, 0).add('#ece8dc', tube(0.044, 0.044, 0.03), 0, 0.115, 0).add('#ece8dc', tube(0.041, 0.041, 0.045), 0, 0.05, 0),
  saline: b => b.box('#cfe0e2', 0.15, 0.035, 0.23, 0, 0.018, 0).box('#3f86b8', 0.1, 0.004, 0.09, 0, 0.037, 0).add('#8fb7bf', tube(0.012, 0.012, 0.08), 0, 0.018, 0.15, LIE),
  medkit: b => kit(b, '#c23a2e', '#f0ebe0'),
  surgicalKit: b => kit(b, '#2f6a5a', '#f0ebe0'),
  adrenaline: b => b.add('#d8902f', tube(0.022, 0.022, 0.16), 0, 0.022, 0, LIE).add('#3a3c39', tube(0.026, 0.026, 0.04), 0, 0.022, -0.09, LIE).add('#c9d2d4', tube(0.004, 0.006, 0.07), 0, 0.022, 0.11, LIE),
  jacket: b => b.box('#4b3527', 0.3, 0.05, 0.3, 0, 0.025, 0).box('#3a291e', 0.13, 0.05, 0.3, -0.2, 0.025, 0.03, 0, 0.35).box('#3a291e', 0.13, 0.05, 0.3, 0.2, 0.025, 0.03, 0, -0.35).box('#6a4a34', 0.16, 0.03, 0.06, 0, 0.06, -0.13),
  hazmatSuit: b => b.box('#a8963f', 0.32, 0.07, 0.36, 0, 0.035, 0).box('#746830', 0.2, 0.05, 0.14, 0, 0.09, -0.08).box('#20262a', 0.12, 0.02, 0.06, 0, 0.12, -0.08),
  planks, scrap: b => b.box('#7a4a2e', 0.26, 0.014, 0.2, 0, 0.03, 0, 0.12, 0.3, 0.1).box('#6c7274', 0.2, 0.012, 0.15, 0.04, 0.06, 0.02, -0.15, -0.4).add('#6c7274', tube(0.022, 0.022, 0.32), -0.06, 0.08, 0.02, LIE, 0, 0.7),
  parts: b => { b.box('#4a4d4a', 0.18, 0.05, 0.13, 0, 0.025, 0); for (const [x, z] of [[-0.05, 0], [0.04, 0.03], [0.02, -0.04]]) b.add('#a7abab', tube(0.026, 0.026, 0.022, 6), x, 0.06, z); },
  cloth, tape: b => b.add('#8d9294', tube(0.075, 0.075, 0.05, 12), 0, 0.025, 0).add('#4a3a2a', tube(0.04, 0.04, 0.052, 10), 0, 0.026, 0),
  batteries: b => { for (const x of [-0.035, 0.012, 0.06]) b.add('#2a2c2b', tube(0.02, 0.02, 0.075), x, 0.02, 0, LIE).add('#c98a2f', tube(0.0205, 0.0205, 0.03), x, 0.02, 0.028, LIE); },
  flashlight: b => b.add('#2f3230', tube(0.024, 0.024, 0.19), 0, 0.035, -0.03, LIE).add('#2f3230', tube(0.038, 0.026, 0.06), 0, 0.035, 0.09, LIE).add('#f2e3a8', tube(0.033, 0.033, 0.008), 0, 0.035, 0.124, LIE),
  fuelCan: b => jerrycan(b, '#8f2f22'), emptyCan: b => jerrycan(b, '#5d6448'),
  carBattery: b => b.box('#2a2c2b', 0.24, 0.15, 0.16, 0, 0.075, 0).box('#b0392c', 0.24, 0.02, 0.16, 0, 0.155, 0).add('#a7abab', tube(0.016, 0.016, 0.03), -0.08, 0.18, -0.03).add('#a7abab', tube(0.016, 0.016, 0.03), 0.08, 0.18, -0.03),
  tire: b => b.add('#1e1f1d', new T.TorusGeometry(0.17, 0.06, 6, 14), 0, 0.06, 0, LIE).add('#6c7274', tube(0.11, 0.11, 0.05, 10), 0, 0.05, 0),
  bumper: b => b.box('#6c7274', 0.5, 0.05, 0.12, 0, 0.025, 0).box('#7a4a2e', 0.14, 0.004, 0.1, 0.12, 0.052, 0),
  hose: b => b.add('#3a4a34', new T.TorusGeometry(0.1, 0.02, 5, 14), 0, 0.02, 0, LIE).add('#4a5c42', new T.TorusGeometry(0.085, 0.02, 5, 14), 0.015, 0.05, 0.01, LIE),
  nails: b => b.box('#8a6a42', 0.17, 0.08, 0.12, 0, 0.04, 0).box('#3a3c39', 0.15, 0.006, 0.1, 0, 0.081, 0),
  hinge: b => b.box('#8b9092', 0.09, 0.012, 0.13, -0.05, 0.008, 0).box('#8b9092', 0.09, 0.012, 0.13, 0.05, 0.008, 0).add('#5d5f5c', tube(0.013, 0.013, 0.14), 0, 0.014, 0, LIE),
  seeds: b => b.box('#d8c79a', 0.12, 0.014, 0.17, 0, 0.008, 0).box('#5f8a3c', 0.08, 0.004, 0.08, 0, 0.017, 0),
  labCard: card, controlCard: card,
  // 39단계: 던지는 것.
  grenade: b => b.add('#4d5a34', new T.IcosahedronGeometry(0.075, 1), 0, 0.075, 0).add('#3a4427', tube(0.077, 0.077, 0.02, 10), 0, 0.075, 0).add('#8b9092', tube(0.026, 0.03, 0.05), 0, 0.165, 0).box('#a7abab', 0.02, 0.1, 0.035, 0.045, 0.14, 0, 0, 0, 0.35).add('#d8b45a', new T.TorusGeometry(0.03, 0.007, 4, 9), -0.05, 0.175, 0),
  molotov: b => bottle(b, '#5a7a4a', '#d8cfb8', '#c98a2f', 0.05, 0.25).add('#d8cfb8', tube(0.036, 0.02, 0.08, 6), 0.008, 0.055, 0.2, LIE, 0, 0.2),
  alarm: b => { b.add('#b0392c', tube(0.075, 0.075, 0.05, 14), 0, 0.085, 0, LIE).add('#f0ebe0', tube(0.062, 0.062, 0.054, 14), 0, 0.085, 0, LIE).box('#20262a', 0.008, 0.045, 0.006, 0, 0.1, 0.029).box('#20262a', 0.035, 0.008, 0.006, 0.014, 0.085, 0.029).box('#2a2c2b', 0.11, 0.035, 0.06, 0, 0.012, 0); for (const x of [-0.045, 0.045]) b.add('#d8b45a', new T.IcosahedronGeometry(0.03, 0), x, 0.17, 0); },
};
const FALLBACK = (b: Brush, item: ItemId) => (itemInfo(item).category === 'special' ? key(b) : itemInfo(item).kit ? planks(b) : cloth(b));

/** 도형으로 그리는 아이템 하나(39단계: 날아가는 것·손에 든 것). 바닥 층과 따로 쓰므로 부른 쪽이 치운다. */
export function drawItem(item: ItemId): T.BufferGeometry {
  const f = new FigureBuilder([{ parent: -1, x: 0, y: 0, z: 0 }], paint => paint), b = f.at(0);
  (DRAW[item] ?? (p => FALLBACK(p, item)))(b);
  return f.build(false).geometry;
}

/** 눕히는 법: 들고 있던 방향에서 바닥에 놓인 방향으로. 총은 옆으로, 조끼는 등을, 배낭은 앞을 바닥에 댄다. */
const LAY: Record<ReturnType<typeof looseGear>[number]['kind'], T.Matrix4> = {
  gun: new T.Matrix4().makeBasis(new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0)),
  part: new T.Matrix4().makeBasis(new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0)),
  melee: new T.Matrix4().makeRotationZ(LIE), head: new T.Matrix4(), vest: new T.Matrix4().makeRotationX(-LIE), pack: new T.Matrix4().makeRotationX(LIE),
};
const SIZE = { gun: 1.3, part: 1.8, melee: 1.2, head: 1.05, vest: 0.95, pack: 0.95, small: 1.7 } as const;

/** 가운데를 원점에, 바닥을 y 0에 맞추고 키운다. */
function settle(g: T.BufferGeometry, scale: number) {
  // 검은 총이 어두운 마룻바닥에 묻히지 않게 색을 조금 들어 올린다(밝은 색은 거의 그대로다).
  const c = g.attributes.color.array as Float32Array;
  for (let i = 0; i < c.length; i++) c[i] = c[i] * 1.1 + 0.035;
  g.computeBoundingBox();
  const b = g.boundingBox!;
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.scale(scale, scale, scale);
  return g;
}

/** 아이템마다의 바닥 모양(위치·법선·색). 처음 쓸 때 한 번 만든다. */
export class ItemShapes {
  private readonly shapes = new Map<ItemId, T.BufferGeometry>();

  constructor() {
    for (const { id, kind, object } of looseGear()) {
      const item = kind === 'part' ? partItem(id as Parameters<typeof partItem>[0]) : id as ItemId;
      object.updateMatrixWorld(true);
      const parts: T.BufferGeometry[] = [];
      object.traverse(o => { if (o instanceof T.Mesh) parts.push((o.geometry as T.BufferGeometry).applyMatrix4(o.matrixWorld)); });
      const g = mergeGeometries(parts, false).applyMatrix4(LAY[kind]);
      parts.forEach(p => p.dispose());
      this.shapes.set(item, settle(g, SIZE[kind]));
    }
  }

  get(item: ItemId): T.BufferGeometry {
    let g = this.shapes.get(item);
    if (!g) {
      const f = new FigureBuilder([{ parent: -1, x: 0, y: 0, z: 0 }], paint => paint), b = f.at(0);
      const draw = DRAW[item];
      if (draw) draw(b); else FALLBACK(b, item);
      g = settle(f.build(false).geometry, SIZE.small);
      this.shapes.set(item, g);
    }
    return g;
  }

  dispose() { this.shapes.forEach(g => g.dispose()); this.shapes.clear(); }
}

/** 밑에 까는 원의 색과 크기. 싸우는 데 쓰는 것은 호박색으로 크게, 재료는 옅게. */
const MARK = { gear: ['#e3a93c', 0.5], medical: ['#7fc98f', 0.42], food: ['#83b7cf', 0.4], key: ['#f2e8cf', 0.46], material: ['#6f6d62', 0.36] } as const;
function markOf(item: ItemId): keyof typeof MARK {
  const info = itemInfo(item);
  if (info.keep) return 'key';
  switch (info.category) {
    case 'weapon': case 'ammo': case 'armor': case 'attachment': case 'special': return 'gear';
    case 'medical': return 'medical';
    case 'food': case 'drink': return 'food';
    case 'tool': return info.torch ? 'gear' : 'material';
    default: return 'material';
  }
}

/** 그리는 거리(m)와 다시 합치는 간격. 카메라에 보이는 땅보다 조금 넓다. */
const NEAR = 34, STEP = 6;

function markTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,.75)'); grad.addColorStop(0.55, 'rgba(255,255,255,.42)'); grad.addColorStop(0.86, 'rgba(255,255,255,.3)'); grad.addColorStop(0.9, 'rgba(255,255,255,.95)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}

export interface Lying { ground: readonly Lootable[]; drops: readonly Lootable[]; version: number; itemsOf(id: string): readonly { item: ItemId }[] }

export class GroundLayer {
  private readonly shapes = new ItemShapes();
  private readonly mesh: T.Mesh;
  private readonly marks: T.InstancedMesh;
  private readonly ring: T.Mesh;
  private built: { of: Lying; version: number; x: number; z: number } | null = null;
  private focus: string | null = null;
  private lying: Lying | null = null;
  private time = 0;

  constructor(scene: T.Scene, private readonly surface: (x: number, z: number) => number) {
    this.mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1, flatShading: true }));
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    const disc = new T.PlaneGeometry(2, 2); disc.rotateX(-Math.PI / 2);
    this.marks = new T.InstancedMesh(disc, new T.MeshBasicMaterial({ map: markTexture(), transparent: true, opacity: 0.5, depthWrite: false, fog: false }), 256);
    this.marks.frustumCulled = false; this.marks.count = 0; this.marks.setColorAt(0, new T.Color());
    this.ring = new T.Mesh(new T.RingGeometry(0.86, 1, 32), new T.MeshBasicMaterial({ color: '#fff1cf', transparent: true, opacity: 0.9, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false;
    scene.add(this.mesh, this.marks, this.ring);
  }

  setFocus(id: string | null) { this.focus = id; }

  /** 바닥에 있는 것을 맞춘다(매 프레임 불러도 바뀐 것이 없으면 아무것도 하지 않는다). (x, z)는 카메라가 보는 곳. */
  sync(l: Lying, x: number, z: number) {
    this.lying = l;
    const b = this.built;
    if (b && b.of === l && b.version === l.version && Math.hypot(b.x - x, b.z - z) < STEP) return;
    this.built = { of: l, version: l.version, x, z };
    this.rebuild(l, x, z);
  }

  private rebuild(l: Lying, x: number, z: number) {
    const near = [...l.ground, ...l.drops].filter(o => Math.hypot(o.x - x, o.z - z) < NEAR + STEP);
    const put: { g: T.BufferGeometry; x: number; y: number; z: number; a: number }[] = [];
    const m = new T.Matrix4(), color = new T.Color();
    let marks = 0;
    for (const o of near) {
      const y = this.surface(o.x, o.z), items = l.itemsOf(o.id);
      if (!items.length) continue;
      // 27단계 앞의 세이브에는 여러 가지가 든 더미가 있다: 넷까지 둥글게 벌여 놓는다.
      items.slice(0, 4).forEach((s, i) => {
        const r = items.length > 1 ? 0.24 : 0, a = i * Math.PI / 2;
        put.push({ g: this.shapes.get(s.item), x: o.x + Math.sin(a) * r, y: y + 0.03, z: o.z + Math.cos(a) * r, a: o.face + i });
      });
      if (marks < this.marks.instanceMatrix.count) {
        const [hex, size] = MARK[markOf(items[0].item)];
        this.marks.setMatrixAt(marks, m.makeScale(size, 1, size).setPosition(o.x, y + 0.025, o.z));
        this.marks.setColorAt(marks, color.set(hex));
        marks++;
      }
    }
    this.marks.count = marks;
    this.marks.instanceMatrix.needsUpdate = true;
    this.marks.instanceColor!.needsUpdate = true;
    const n = put.reduce((sum, p) => sum + p.g.attributes.position.count, 0);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let at = 0;
    for (const p of put) {
      const P = p.g.attributes.position.array, N = p.g.attributes.normal.array, c = Math.cos(p.a), s = Math.sin(p.a);
      col.set(p.g.attributes.color.array, at);
      for (let i = 0; i < P.length; i += 3, at += 3) {
        pos[at] = P[i] * c + P[i + 2] * s + p.x; pos[at + 1] = P[i + 1] + p.y; pos[at + 2] = P[i + 2] * c - P[i] * s + p.z;
        nor[at] = N[i] * c + N[i + 2] * s; nor[at + 1] = N[i + 1]; nor[at + 2] = N[i + 2] * c - N[i] * s;
      }
    }
    this.mesh.geometry.dispose();
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    this.mesh.geometry = g;
    this.mesh.visible = n > 0;
  }

  update(dt: number) {
    this.time += dt;
    const f = this.focus && this.lying ? this.lying.ground.find(l => l.id === this.focus) ?? this.lying.drops.find(l => l.id === this.focus) : null;
    this.ring.visible = !!f;
    if (f) { this.ring.position.set(f.x, this.surface(f.x, f.z) + 0.04, f.z); this.ring.scale.setScalar(0.52 * (1 + Math.sin(this.time * 6) * 0.06)); }
  }

  clear() { this.built = null; this.lying = null; this.focus = null; this.mesh.visible = false; this.marks.count = 0; }

  dispose() { this.shapes.dispose(); }
}

/** 모든 아이템에 모양이 있는지 시험이 센다. */
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
