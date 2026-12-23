import * as T from 'three';
import type { FurnKind } from '../interiors';
import type { BuildingTextures } from './buildings';
import { box, cylinder, mat, PALETTE } from './kit';
import { vehicle } from './props';

/**
 * 건물 안 가구(9단계, 뒤질 수 없는 것). 손으로 짠 낮은 폴리곤 모형으로, 실제 크기(침대 2m, 식탁 높이 0.75m,
 * 문 높이 2.1m)를 따른다. 색은 바래고 때 묻은 쪽으로, 건물마다 재질 결(나뭇결·철제·천)을 달리한다.
 *
 * 좌표: 가운데가 원점, 바닥이 y = 0, 앞(+z)이 사람이 다가가는 쪽. W는 앞에서 본 폭, D는 깊이. 돌림은 부르는 쪽이 준다.
 */

const SHOE = ['#3a3530', '#5d4a3a', '#2f3e4a', '#6e3d32'];
const BOOK = ['#6e3d32', '#3f5361', '#5a5e45', '#8c7a5a', '#4b3f52', '#2f3a33', '#a38f6c'];
const GOODS = ['#8c3a2e', '#c2a35a', '#3f5361', '#6b7d4a', '#d8d2c0', '#b24f3a', '#5d6470'];
const FABRIC = ['#5f6a5c', '#6e5446', '#4f5a66'];

function legs(g: T.Object3D, W: number, D: number, h: number, r: number, m: T.Material, inset = 0.05) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, r, h, r, sx * (W / 2 - inset), h / 2, sz * (D / 2 - inset), m, false);
}

function chairModel(g: T.Object3D, W: number, D: number, wood: T.Material) {
  legs(g, W * 0.9, D * 0.9, 0.44, 0.04, wood);
  box(g, W * 0.95, 0.05, D * 0.95, 0, 0.46, 0, wood);
  for (const sx of [-1, 1]) box(g, 0.04, 0.5, 0.04, sx * (W * 0.45 - 0.03), 0.72, -D * 0.44, wood, false);
  box(g, W * 0.9, 0.18, 0.03, 0, 0.88, -D * 0.44, wood, false);
}

function deskModel(g: T.Object3D, W: number, D: number, top: T.Material, frame: T.Material, monitor: boolean) {
  const h = 0.75;
  box(g, W, 0.04, D, 0, h - 0.02, 0, top);
  box(g, 0.04, h - 0.04, D - 0.06, -W / 2 + 0.04, (h - 0.04) / 2, 0, frame);
  box(g, Math.min(0.42, W * 0.3), h - 0.04, D - 0.06, W / 2 - 0.23, (h - 0.04) / 2, 0, frame);
  box(g, W - 0.1, 0.35, 0.02, 0, h - 0.25, -D / 2 + 0.04, frame, false);
  if (monitor) {
    box(g, 0.5, 0.32, 0.03, -W * 0.1, h + 0.26, -D * 0.25, mat('#1d2226', { roughness: 0.35, metalness: 0.3 }), false);
    box(g, 0.08, 0.1, 0.08, -W * 0.1, h + 0.05, -D * 0.25, frame, false);
    box(g, 0.42, 0.02, 0.14, -W * 0.1, h + 0.01, D * 0.12, mat('#2b2d30', { roughness: 0.6 }), false);
  }
}

function shelfGoods(g: T.Object3D, W: number, D: number, y: number, seed: number, fill: number) {
  const per = Math.max(2, Math.floor((W - 0.1) / 0.2));
  for (let i = 0; i < per; i++) {
    const r = Math.abs(Math.sin(seed * 12.9898 + i * 78.233)) % 1;
    if (r > fill) continue;
    const tall = 0.12 + ((i + seed) % 3) * 0.06;
    box(g, 0.15, tall, D * 0.8, -W / 2 + 0.12 + i * ((W - 0.24) / Math.max(1, per - 1)), y + tall / 2, 0, mat(GOODS[(i + seed) % GOODS.length], { roughness: 0.75 }), false);
  }
}

/** 가구 하나를 짓는다(g에 더한다). v는 같은 가구의 변형(색·크기). */
export function furniture(g: T.Group, kind: FurnKind, W: number, D: number, v: number, tx: BuildingTextures) {
  const wood = mat(PALETTE.wood[v % 3], { map: tx.wood, tile: [0.6, 1.2] });
  const darkWood = mat('#4f4130', { map: tx.wood, tile: [0.6, 1.2] });
  const steel = mat('#7d8279', { roughness: 0.5, metalness: 0.4 });
  const white = mat('#c9c6bb', { roughness: 0.45 });
  switch (kind) {
    case 'bed': {
      box(g, W, 0.3, D, 0, 0.15, 0, darkWood);
      box(g, W - 0.08, 0.22, D - 0.12, 0, 0.41, 0.04, mat('#cbc4b0', { roughness: 0.95 }));
      box(g, W + 0.04, 1.0, 0.08, 0, 0.5, -D / 2 + 0.04, darkWood);
      for (const sx of [-1, 1]) box(g, W * 0.38, 0.12, 0.34, sx * W * 0.22, 0.58, -D / 2 + 0.3, mat('#ddd6c4', { roughness: 1 }));
      // 걷어 젖힌 이불과 핏자국 얼룩
      const blanket = box(g, W - 0.02, 0.07, D * 0.55, 0.03, 0.55, D * 0.18, mat(FABRIC[v % 3], { roughness: 1 }));
      blanket.rotation.z = 0.03;
      box(g, W * 0.6, 0.05, 0.4, -0.1, 0.56, -D * 0.12, mat(FABRIC[v % 3], { roughness: 1 }), false).rotation.y = 0.35;
      box(g, 0.34, 0.005, 0.26, W * 0.15, 0.525, -D * 0.05, mat('#4a1a14', { roughness: 0.6 }), false).rotation.y = 0.6;
      break;
    }
    case 'sofa': {
      const fabric = mat(FABRIC[(v + 1) % 3], { roughness: 1 });
      box(g, W, 0.42, D, 0, 0.21, 0, fabric);
      box(g, W, 0.48, 0.22, 0, 0.66, -D / 2 + 0.11, fabric);
      for (const sx of [-1, 1]) box(g, 0.18, 0.62, D, sx * (W / 2 - 0.09), 0.31, 0, fabric);
      const n = W > 1.6 ? 3 : 2, cw = (W - 0.36) / n;
      for (let i = 0; i < n; i++) {
        const c = box(g, cw - 0.03, 0.12, D - 0.3, -W / 2 + 0.18 + cw * (i + 0.5), 0.48, 0.08, mat(FABRIC[(v + 1) % 3], { roughness: 1 }), false);
        if (i === n - 1) { c.rotation.z = 0.12; c.position.y += 0.03; }
      }
      box(g, 0.3, 0.005, 0.5, -W * 0.15, 0.545, 0.05, mat('#2f2a26', { roughness: 0.6 }), false).rotation.y = 0.3;
      break;
    }
    case 'coffeeTable': {
      legs(g, W, D, 0.38, 0.05, darkWood);
      box(g, W, 0.05, D, 0, 0.405, 0, wood);
      box(g, 0.24, 0.01, 0.3, -W * 0.15, 0.435, D * 0.1, mat('#c9c1a8', { roughness: 1 }), false).rotation.y = 0.4;
      cylinder(g, 0.045, 0.04, 0.1, W * 0.2, 0.48, -D * 0.2, mat('#d8d2c0', { roughness: 0.5 }), 8, false);
      break;
    }
    case 'tvStand': {
      box(g, W, 0.48, D, 0, 0.24, 0, darkWood);
      box(g, W - 0.06, 0.18, 0.02, 0, 0.14, D / 2, mat('#1f1d1a', { roughness: 0.9 }), false);
      box(g, 0.98, 0.58, 0.05, 0, 0.82, -0.06, mat('#151719', { roughness: 0.3, metalness: 0.4 }));
      box(g, 0.25, 0.04, 0.18, 0, 0.5, -0.06, mat('#151719', { roughness: 0.3 }), false);
      // 금 간 화면
      box(g, 0.9, 0.005, 0.01, 0.02, 0.86, -0.033, mat('#5c6468', { roughness: 0.3 }), false).rotation.z = 0.45;
      break;
    }
    case 'diningTable': {
      legs(g, W, D, 0.72, 0.06, darkWood);
      box(g, W, 0.05, D, 0, 0.745, 0, wood);
      cylinder(g, 0.12, 0.1, 0.03, -W * 0.25, 0.785, D * 0.1, mat('#d8d2c0', { roughness: 0.5 }), 12, false);
      cylinder(g, 0.035, 0.035, 0.12, -W * 0.05, 0.83, -D * 0.2, mat('#5a8a4f', { roughness: 0.3 }), 8, false);
      break;
    }
    case 'chair': chairModel(g, W, D, wood); break;
    case 'chairDown': {
      // 넘어진 의자: 등받이가 바닥에 닿게 뒤로 눕혔다.
      const c = new T.Group(); c.rotation.x = -Math.PI / 2 + 0.12; c.position.set(0, 0.24, 0.1); g.add(c);
      chairModel(c, 0.45, 0.45, wood);
      break;
    }
    case 'sink': case 'stove': case 'counterRun': {
      const body = mat('#b4ad9c', { roughness: 0.7 }), top = mat('#59564f', { roughness: 0.45 });
      box(g, W, 0.86, D - 0.04, 0, 0.43, -0.02, body);
      box(g, W + 0.02, 0.04, D + 0.02, 0, 0.88, 0, top);
      box(g, W, 0.08, 0.02, 0, 0.04, D / 2 - 0.06, mat('#2b2a27', { roughness: 0.9 }), false);
      for (const sx of [-1, 1]) box(g, W / 2 - 0.04, 0.62, 0.02, sx * W / 4, 0.43, D / 2 - 0.03, body, false);
      // 위 수납장(벽에 붙었다)
      box(g, W, 0.68, 0.34, 0, 1.82, -D / 2 + 0.17, body);
      box(g, W - 0.04, 0.02, 0.02, 0, 1.48, -D / 2 + 0.345, mat('#8f8f88', { metalness: 0.6, roughness: 0.3 }), false);
      if (kind === 'sink') {
        box(g, W * 0.6, 0.02, D * 0.6, 0, 0.895, 0.02, mat('#8b8f8a', { roughness: 0.3, metalness: 0.6 }), false);
        box(g, W * 0.55, 0.01, D * 0.55, 0, 0.9, 0.02, mat('#2f3332', { roughness: 0.4 }), false);
        cylinder(g, 0.02, 0.02, 0.28, 0, 1.0, -D / 2 + 0.1, mat('#9a9b8f', { metalness: 0.7, roughness: 0.3 }), 6, false);
        box(g, 0.03, 0.03, 0.18, 0, 1.13, -D / 2 + 0.18, mat('#9a9b8f', { metalness: 0.7, roughness: 0.3 }), false);
        for (let i = 0; i < 3; i++) cylinder(g, 0.1, 0.09, 0.03 + i * 0.02, W * 0.3 - i * 0.06, 0.915 + i * 0.02, -0.02, mat('#d8d2c0', { roughness: 0.5 }), 10, false);
      } else if (kind === 'stove') {
        box(g, W - 0.08, 0.4, 0.02, 0, 0.42, D / 2 - 0.01, mat('#1b1d1e', { roughness: 0.25, metalness: 0.3 }), false);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) cylinder(g, 0.1, 0.1, 0.02, sx * W * 0.23, 0.905, sz * D * 0.2, mat('#232425', { roughness: 0.6 }), 12, false);
        cylinder(g, 0.14, 0.13, 0.16, -W * 0.23, 0.99, D * 0.2, mat('#6f7069', { roughness: 0.4, metalness: 0.5 }), 12, false);
        // 후드
        box(g, W, 0.12, 0.46, 0, 1.5, -D / 2 + 0.23, mat('#8a8d88', { metalness: 0.5, roughness: 0.4 }));
      } else {
        box(g, 0.5, 0.3, 0.36, -W * 0.15, 1.05, -0.05, mat('#d1cdc1', { roughness: 0.5 }));
        box(g, 0.3, 0.2, 0.02, -W * 0.2, 1.05, 0.135, mat('#1d2226', { roughness: 0.2 }), false);
        cylinder(g, 0.08, 0.09, 0.2, W * 0.3, 1.0, 0, mat('#8b8f8a', { roughness: 0.3, metalness: 0.6 }), 10, false);
      }
      break;
    }
    case 'bathtub': {
      box(g, W, 0.55, D, 0, 0.275, 0, white);
      box(g, W - 0.14, 0.02, D - 0.14, 0, 0.53, 0, mat('#6e7470', { roughness: 0.4 }), false);
      box(g, W - 0.2, 0.005, D - 0.2, 0, 0.54, 0, mat('#4a3f2f', { roughness: 0.3 }), false);
      cylinder(g, 0.025, 0.025, 0.2, -W / 2 + 0.08, 0.66, 0, mat('#9a9b8f', { metalness: 0.7, roughness: 0.3 }), 6, false);
      box(g, W, 0.03, 0.03, 0, 2.0, D / 2, steel, false);
      box(g, W * 0.4, 1.4, 0.02, -W * 0.28, 1.3, D / 2, mat('#8fa3a0', { roughness: 0.9 }), false);
      break;
    }
    case 'toilet': {
      box(g, W * 0.6, 0.38, D * 0.5, 0, 0.19, 0.05, white);
      cylinder(g, W * 0.48, W * 0.42, 0.1, 0, 0.42, 0.08, white, 12);
      box(g, W, 0.4, 0.2, 0, 0.62, -D / 2 + 0.1, white);
      box(g, W * 0.85, 0.03, D * 0.6, 0, 0.48, 0.06, mat('#b7b3a6', { roughness: 0.5 }), false).rotation.x = -0.15;
      break;
    }
    case 'shoeRack': {
      box(g, W, 0.42, D, 0, 0.21, 0, wood);
      box(g, W - 0.04, 0.02, D, 0, 0.2, 0, darkWood, false);
      for (let i = 0; i < 3; i++) box(g, 0.12, 0.08, 0.26, -W / 2 + 0.15 + i * 0.26, 0.46, 0, mat(SHOE[i % 4], { roughness: 0.8 }), false).rotation.y = i * 0.2;
      box(g, 0.12, 0.08, 0.26, W / 2 + 0.25, 0.04, D * 0.8, mat(SHOE[3], { roughness: 0.8 }), false).rotation.y = 1.1;
      break;
    }
    case 'rug': {
      const tones = [['#5c4a3c', '#7a6450'], ['#3f4a52', '#6b6f68']][v % 2];
      box(g, W, 0.012, D, 0, 0.006, 0, mat(tones[0], { roughness: 1, map: tx.carpet, tile: [0.6, 0.6] }), false);
      box(g, W - 0.24, 0.014, D - 0.24, 0, 0.007, 0, mat(tones[1], { roughness: 1, map: tx.carpet, tile: [0.6, 0.6] }), false);
      break;
    }
    case 'plant': {
      cylinder(g, W * 0.32, W * 0.24, 0.42, 0, 0.21, 0, mat('#7a4e36', { roughness: 0.9 }), 10);
      cylinder(g, W * 0.3, W * 0.3, 0.02, 0, 0.41, 0, mat('#3a2f25', { roughness: 1 }), 10, false);
      for (let i = 0; i < 5; i++) {
        const leaf = new T.Mesh(new T.ConeGeometry(0.06, 0.5 + (i % 2) * 0.2, 4), mat(i % 2 ? '#6b6a42' : '#7d6a45', { roughness: 0.9 }));
        leaf.position.set(Math.sin(i * 1.3) * 0.08, 0.66, Math.cos(i * 1.3) * 0.08);
        leaf.rotation.set(Math.cos(i * 2.1) * 0.6, 0, Math.sin(i * 2.1) * 0.6);
        g.add(leaf);
      }
      break;
    }
    case 'gondola': {
      // 가운데 등판을 둔 양면 진열대. 반쯤 털렸다.
      const frame = mat('#8a8d88', { roughness: 0.5, metalness: 0.45 }), back = mat('#c8c6bb', { roughness: 0.6 });
      box(g, W, 0.12, D, 0, 0.06, 0, mat('#3c3d3a', { roughness: 0.8 }));
      box(g, W, 1.45, 0.04, 0, 0.78, 0, back);
      for (const sx of [-1, 1]) box(g, 0.04, 1.5, D, sx * (W / 2 - 0.02), 0.75, 0, frame);
      for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
        const y = 0.12 + k * 0.45;
        box(g, W - 0.06, 0.025, D / 2 - 0.04, 0, y + 0.01, side * D / 4, frame, false);
        const row = new T.Group(); row.position.set(0, 0, side * D / 4); g.add(row);
        shelfGoods(row, W - 0.1, D / 2 - 0.1, y + 0.025, k * 3 + (side > 0 ? 1 : 2) + v, 0.45);
      }
      box(g, W, 0.16, 0.02, 0, 1.6, 0, mat('#b24f3a', { roughness: 0.7 }), false);
      break;
    }
    case 'coolerUnit': {
      // 벽면 음료 냉장고(뒤지는 칸 옆의 같은 모양). 거의 비었다.
      const body = mat('#2f3336', { roughness: 0.5, metalness: 0.4 }), glass = mat(PALETTE.glass, { roughness: 0.12, metalness: 0.3 });
      box(g, W, 2.0, 0.05, 0, 1.0, -D / 2 + 0.025, body);
      for (const sx of [-1, 1]) box(g, 0.05, 2.0, D, sx * (W / 2 - 0.025), 1.0, 0, body);
      box(g, W, 0.24, D, 0, 1.88, 0, body);
      box(g, W, 0.16, D, 0, 0.08, 0, body);
      box(g, W - 0.1, 1.6, 0.02, 0, 1.0, -D / 2 + 0.06, mat('#3b4144', { roughness: 0.7 }), false);
      for (let k = 0; k < 4; k++) {
        box(g, W - 0.1, 0.02, D - 0.12, 0, 0.3 + k * 0.38, 0, mat('#6b6f6c', { metalness: 0.5 }), false);
        for (let i = 0; i < Math.floor(W / 0.14); i++) if ((i * 7 + k * 3 + v) % 5 === 0)
          cylinder(g, 0.04, 0.04, 0.24, -W / 2 + 0.12 + i * 0.14, 0.43 + k * 0.38, -0.04, mat(['#5a8a4f', '#b24f3a', '#c2a35a', '#e0dccf'][(i + k + v) % 4], { roughness: 0.35 }), 6, false);
      }
      const dw = (W - 0.1) / 2;
      for (let i = 0; i < 2; i++) box(g, dw - 0.02, 1.58, 0.03, -W / 2 + 0.05 + dw * (i + 0.5), 0.96, D / 2 - 0.015, glass, false);
      box(g, W - 0.2, 0.08, 0.01, 0, 1.88, D / 2 + 0.005, mat('#c8d7da', { roughness: 0.6 }), false);
      break;
    }
    case 'magRack': {
      box(g, W, 0.06, D, 0, 0.03, 0, steel);
      for (let k = 0; k < 3; k++) {
        const tier = box(g, W, 0.02, D * 0.5, 0, 0.35 + k * 0.32, -k * 0.04, steel, false); tier.rotation.x = -0.3;
        for (let i = 0; i < Math.floor(W / 0.25); i++) {
          const m = box(g, 0.2, 0.26, 0.01, -W / 2 + 0.15 + i * 0.25, 0.48 + k * 0.32, D * 0.1 - k * 0.04, mat(GOODS[(i + k * 2) % GOODS.length], { roughness: 0.9 }), false);
          m.rotation.x = -0.3;
        }
      }
      box(g, W, 1.2, 0.03, 0, 0.6, -D / 2, steel, false);
      break;
    }
    case 'shelfDown': {
      // 넘어진 선반: 옆으로 누운 철제 선반과 쏟아진 물건.
      const frame = mat('#8a8d88', { roughness: 0.5, metalness: 0.45 });
      const s = new T.Group(); s.rotation.x = -Math.PI / 2 + 0.08; s.position.set(0, 0.2, -D * 0.2); g.add(s);
      box(s, W, 1.4, 0.03, 0, 0.7, -0.18, mat('#c8c6bb', { roughness: 0.6 }));
      for (const sx of [-1, 1]) box(s, 0.04, 1.4, 0.4, sx * (W / 2 - 0.02), 0.7, 0, frame);
      for (let k = 0; k < 3; k++) box(s, W - 0.04, 0.03, 0.4, 0, 0.2 + k * 0.45, 0, frame, false);
      for (let i = 0; i < 9; i++) {
        const b = box(g, 0.16 + (i % 3) * 0.05, 0.1 + (i % 2) * 0.06, 0.14, -W / 2 + 0.2 + i * (W - 0.4) / 8, 0.06, D * 0.35 + Math.sin(i * 2.3) * 0.2, mat(GOODS[i % GOODS.length], { roughness: 0.8 }), false);
        b.rotation.y = i * 0.9;
      }
      break;
    }
    case 'racking': {
      // 적재 랙: 주황 기둥과 파란 보, 칸마다 상자.
      const upright = mat('#b5612f', { roughness: 0.6, metalness: 0.3 }), beam = mat('#3f5a78', { roughness: 0.5, metalness: 0.35 });
      const h = 2.4, cols = Math.max(2, Math.round(W / 1.2) + 1);
      for (let i = 0; i < cols; i++) for (const sz of [-1, 1]) box(g, 0.08, h, 0.08, -W / 2 + 0.04 + i * (W - 0.08) / (cols - 1), h / 2, sz * (D / 2 - 0.04), upright);
      for (const y of [0.15, 0.95, 1.75]) {
        for (const sz of [-1, 1]) box(g, W, 0.1, 0.05, 0, y, sz * (D / 2 - 0.04), beam, false);
        box(g, W - 0.1, 0.03, D - 0.1, 0, y + 0.04, 0, mat('#6a5946', { map: tx.wood, tile: [0.6, 1.2] }), false);
        for (let i = 0; i < Math.floor(W / 0.6); i++) {
          if ((i * 5 + Math.round(y * 10) + v) % 4 === 0) continue;
          const bh = 0.3 + ((i + Math.round(y * 3)) % 3) * 0.12;
          box(g, 0.5, bh, D * 0.7, -W / 2 + 0.35 + i * 0.6, y + 0.055 + bh / 2, 0, mat(['#9a8463', '#8a7658', '#a48f6c'][i % 3], { roughness: 0.95 }));
        }
      }
      break;
    }
    case 'boxes': {
      const tones = ['#9a8463', '#8a7658', '#a48f6c'];
      const layers = v ? 3 : 2;
      for (let l = 0; l < layers; l++) {
        const n = l === layers - 1 && v ? 1 : 2;
        for (let i = 0; i < n; i++) {
          const bw = W / 2 - 0.04, bh = v ? 0.42 : 0.37;
          const b = box(g, bw, bh, D - 0.06 - l * 0.04, (i - (n - 1) / 2) * (W / 2), bh / 2 + l * bh, 0, mat(tones[(i + l) % 3], { roughness: 0.95 }));
          b.rotation.y = ((i + l) % 3 - 1) * 0.06;
          box(g, bw + 0.005, 0.05, 0.01, b.position.x, b.position.y + bh * 0.2, (D - 0.06 - l * 0.04) / 2 + 0.003, mat('#c9b98f', { roughness: 0.9 }), false);
        }
      }
      break;
    }
    case 'drums': {
      const colors = ['#3f5a78', '#7a4a2e', '#5a5e45'];
      const spots: [number, number][] = [[-W * 0.22, -D * 0.2], [W * 0.22, -D * 0.15], [0, D * 0.25]];
      spots.forEach(([x, z], i) => {
        cylinder(g, 0.29, 0.29, 0.88, x, 0.44, z, mat(colors[i], { roughness: 0.6, metalness: 0.35 }), 14);
        for (const y of [0.3, 0.6]) cylinder(g, 0.3, 0.3, 0.03, x, y, z, mat('#3a3b37', { metalness: 0.5 }), 14, false);
        cylinder(g, 0.05, 0.05, 0.02, x + 0.12, 0.89, z, mat('#3a3b37'), 8, false);
      });
      break;
    }
    case 'workbench': {
      // 작업대: 두꺼운 상판, 아래 선반, 뒤 타공판의 공구와 바이스.
      legs(g, W, D, 0.72, 0.08, mat('#4f4a40', { metalness: 0.4, roughness: 0.6 }));
      box(g, W, 0.06, D, 0, 0.72, 0, mat('#6a5946', { map: tx.wood, tile: [0.6, 1.2] }));
      box(g, W - 0.1, 0.03, D - 0.1, 0, 0.18, 0, darkWood, false);
      box(g, W, 1.0, 0.03, 0, 1.4, -D / 2 + 0.015, mat('#a89a7c', { roughness: 0.9 }));
      const tool = mat('#3a3b37', { metalness: 0.5, roughness: 0.5 });
      for (let i = 0; i < 6; i++) box(g, 0.04, 0.24 + (i % 3) * 0.08, 0.03, -W / 2 + 0.3 + i * 0.28, 1.45, -D / 2 + 0.05, i % 2 ? tool : mat('#7d2e25', { roughness: 0.6 }), false);
      box(g, 0.18, 0.12, 0.2, W / 2 - 0.2, 0.81, D / 2 - 0.12, mat('#3f5a78', { metalness: 0.4, roughness: 0.5 }));
      box(g, 0.35, 0.12, 0.25, -W * 0.25, 0.81, 0, mat('#8a7658', { roughness: 0.95 }), false);
      break;
    }
    case 'officeDesk': deskModel(g, W, D, mat('#b9b4a6', { roughness: 0.6 }), mat('#5c5f5c', { roughness: 0.5, metalness: 0.4 }), true); break;
    case 'officeChair': {
      const black = mat('#26282a', { roughness: 0.7 });
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const leg = box(g, 0.04, 0.04, 0.3, Math.sin(a) * 0.14, 0.06, Math.cos(a) * 0.14, black, false); leg.rotation.y = a; }
      cylinder(g, 0.03, 0.03, 0.36, 0, 0.24, 0, steel, 6, false);
      box(g, W * 0.9, 0.08, D * 0.9, 0, 0.46, 0, black);
      box(g, W * 0.85, 0.5, 0.06, 0, 0.8, -D * 0.42, black);
      break;
    }
    case 'meetingTable': {
      box(g, W, 0.05, D, 0, 0.735, 0, mat('#8f8676', { map: tx.wood, tile: [0.6, 1.2] }));
      for (const sx of [-1, 1]) { box(g, 0.08, 0.71, D * 0.6, sx * (W / 2 - 0.3), 0.355, 0, steel); box(g, 0.1, 0.03, D * 0.8, sx * (W / 2 - 0.3), 0.015, 0, steel, false); }
      for (let i = 0; i < 3; i++) box(g, 0.22, 0.006, 0.3, -W * 0.3 + i * 0.4, 0.763, (i % 2 ? 1 : -1) * D * 0.2, mat(i % 2 ? '#d8d2c0' : '#c9c1a8', { roughness: 1 }), false).rotation.y = i * 0.5;
      break;
    }
    case 'whiteboard': {
      box(g, W, 1.1, 0.04, 0, 1.45, 0, mat('#8a8d88', { metalness: 0.5, roughness: 0.4 }), false);
      box(g, W - 0.06, 1.04, 0.02, 0, 1.45, 0.02, mat('#e4e2da', { roughness: 0.3 }), false);
      const ink = [mat('#2f3e6a', { roughness: 0.5 }), mat('#8c3a2e', { roughness: 0.5 })];
      for (let i = 0; i < 5; i++) box(g, 0.3 + (i % 3) * 0.2, 0.025, 0.005, -W * 0.25 + (i % 2) * 0.3, 1.8 - i * 0.16, 0.032, ink[i === 3 ? 1 : 0], false);
      const x = box(g, 0.5, 0.03, 0.005, W * 0.25, 1.3, 0.032, ink[1], false); x.rotation.z = 0.7;
      const x2 = box(g, 0.5, 0.03, 0.005, W * 0.25, 1.3, 0.032, ink[1], false); x2.rotation.z = -0.7;
      box(g, W * 0.6, 0.03, 0.06, 0, 0.88, 0.04, mat('#8a8d88', { metalness: 0.5 }), false);
      break;
    }
    case 'filing': {
      const body = mat('#7d8279', { roughness: 0.5, metalness: 0.35 });
      box(g, W, 1.32, D - 0.03, 0, 0.66, -0.015, body);
      for (let r = 0; r < 4; r++) {
        box(g, W - 0.04, 0.28, 0.02, 0, 0.18 + r * 0.31, D / 2 - 0.01, body, false);
        box(g, 0.16, 0.03, 0.03, 0, 0.24 + r * 0.31, D / 2 + 0.01, mat('#b4b4ab', { metalness: 0.6, roughness: 0.3 }), false);
      }
      break;
    }
    case 'printer': {
      box(g, W, 0.85, D, 0, 0.425, 0, mat('#c9c6bb', { roughness: 0.5 }));
      box(g, W * 0.9, 0.12, D * 0.9, 0, 0.91, 0, mat('#b7b3a6', { roughness: 0.5 }));
      box(g, W * 0.6, 0.02, D * 0.3, 0, 0.98, -D * 0.2, mat('#3a3b37', { roughness: 0.4 }), false);
      box(g, 0.2, 0.06, 0.12, W * 0.3, 0.98, D * 0.3, mat('#2b2d30', { roughness: 0.5 }), false);
      for (let i = 0; i < 4; i++) box(g, W * 0.8, 0.02, 0.01, 0, 0.2 + i * 0.16, D / 2 + 0.005, mat('#8a8d88', { roughness: 0.5 }), false);
      break;
    }
    case 'waterCooler': {
      box(g, W, 0.95, D, 0, 0.475, 0, mat('#d1cdc1', { roughness: 0.5 }));
      cylinder(g, W * 0.42, W * 0.42, 0.45, 0, 1.2, 0, mat('#7aa3b8', { roughness: 0.15, metalness: 0.1 }), 12, false);
      box(g, 0.06, 0.05, 0.05, 0, 0.75, D / 2 + 0.02, mat('#3f5a78'), false);
      break;
    }
    case 'bookshelf': {
      box(g, W, 1.9, 0.03, 0, 0.95, -D / 2 + 0.015, darkWood);
      for (const sx of [-1, 1]) box(g, 0.03, 1.9, D, sx * (W / 2 - 0.015), 0.95, 0, darkWood);
      for (let k = 0; k < 5; k++) {
        const y = 0.05 + k * 0.45;
        box(g, W - 0.04, 0.03, D, 0, y, 0, darkWood, false);
        if (k === 4) continue;
        let x = -W / 2 + 0.06;
        for (let i = 0; x < W / 2 - 0.1; i++) {
          const bw = 0.04 + ((i * 3 + k) % 3) * 0.015, bh = 0.26 + ((i + k) % 4) * 0.03;
          if ((i * 7 + k * 5) % 9 === 0) { x += 0.12; continue; }
          const b = box(g, bw, bh, D * 0.75, x + bw / 2, y + 0.015 + bh / 2, 0, mat(BOOK[(i + k * 2) % BOOK.length], { roughness: 0.85 }), false);
          if ((i + k) % 11 === 5) { b.rotation.z = 0.35; b.position.x += 0.05; }
          x += bw + 0.005;
        }
      }
      for (let i = 0; i < 3; i++) box(g, 0.05, 0.28, 0.2, W * 0.5 + 0.2, 0.025, -0.2 + i * 0.25, mat(BOOK[i * 2], { roughness: 0.85 }), false).rotation.set(Math.PI / 2, i * 0.8, 0);
      break;
    }
    case 'mopSink': {
      box(g, W, 0.55, D, 0, 0.275, 0, mat('#b7b3a6', { roughness: 0.5 }));
      box(g, W - 0.1, 0.02, D - 0.1, 0, 0.54, 0, mat('#3a3d3b', { roughness: 0.4 }), false);
      cylinder(g, 0.14, 0.12, 0.3, W * 0.55, 0.15, D * 0.4, mat('#c2a35a', { roughness: 0.6 }), 10);
      const mop = cylinder(g, 0.015, 0.015, 1.3, -W * 0.3, 0.75, -D * 0.3, mat('#8a7658', { roughness: 0.8 }), 6, false); mop.rotation.z = 0.25;
      break;
    }
    case 'smallTable': {
      cylinder(g, 0.04, 0.04, 0.7, 0, 0.35, 0, steel, 8);
      cylinder(g, 0.25, 0.28, 0.03, 0, 0.015, 0, steel, 12, false);
      box(g, W, 0.04, D, 0, 0.72, 0, mat('#c9c6bb', { roughness: 0.6 }));
      cylinder(g, 0.045, 0.04, 0.1, 0.1, 0.79, 0.1, mat('#d8d2c0', { roughness: 0.5 }), 8, false);
      break;
    }
    case 'palletStack': {
      // 팔레트 위에 쌓은 상자(높이 1.1m). 맨 위 덮개는 뒤질 곳(포장된 짐 더미)이 그린다.
      const pallet = mat('#8a7658', { map: tx.wood, tile: [0.6, 1.2] });
      for (const sz of [-1, 0, 1]) box(g, W, 0.1, 0.1, 0, 0.05, sz * (D / 2 - 0.05), pallet);
      box(g, W, 0.03, D, 0, 0.115, 0, pallet);
      const tones = ['#9a8463', '#8a7658', '#a48f6c'];
      for (let l = 0; l < 2; l++) for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++)
        box(g, W / 2 - 0.03, 0.47, D / 2 - 0.03, (i - 0.5) * W / 2, 0.13 + 0.235 + l * 0.48, (k - 0.5) * D / 2, mat(tones[(i + k + l) % 3], { roughness: 0.95 }));
      break;
    }
    // ── 10단계: 새 지역 건물의 가구.
    case 'carLift': {
      // 정비소 리프트: 기둥 둘과 팔, 들어 올린 녹슨 차체(바퀴 하나 빠졌다), 바닥의 기름 받이.
      const yellow = mat('#a08a3c', { roughness: 0.6, metalness: 0.3 }), rust = mat(PALETTE.rust, { roughness: 0.9 });
      for (const sx of [-1, 1]) {
        box(g, 0.32, 2.6, 0.32, sx * (W / 2 - 0.2), 1.3, 0, yellow);
        box(g, 0.12, 0.1, D * 0.7, sx * (W / 2 - 0.55), 1.05, 0, steel, false);
      }
      const car = mat(PALETTE.car[1], { roughness: 0.6, metalness: 0.25 });
      box(g, W - 1.0, 0.55, D * 0.85, 0, 1.4, 0, car);
      box(g, W * 0.45, 0.45, D * 0.7, -0.1, 1.9, 0, mat(PALETTE.interior), false);
      box(g, W - 1.1, 0.1, D * 0.86, 0, 1.12, 0, rust, false);
      for (const [x, z] of [[-W / 2 + 0.9, D / 2 - 0.25], [W / 2 - 0.9, D / 2 - 0.25], [-W / 2 + 0.9, -D / 2 + 0.25]] as const)
        cylinder(g, 0.3, 0.3, 0.22, x, 1.2, z, mat(PALETTE.tire), 10, false).rotation.x = Math.PI / 2;
      box(g, 1.2, 0.08, 0.7, 0.4, 0.04, 0, mat('#2a2b29', { roughness: 0.3, metalness: 0.4 }), false);
      break;
    }
    case 'tires': {
      // 타이어 더미: 쌓은 것과 기대 세운 것.
      const rubber = mat(PALETTE.tire, { roughness: 0.85 });
      for (let k = 0; k < 4; k++) cylinder(g, 0.33, 0.33, 0.2, -W * 0.2, 0.1 + k * 0.21, 0, rubber, 12);
      const lean = cylinder(g, 0.33, 0.33, 0.2, W * 0.25, 0.34, 0, rubber, 12); lean.rotation.set(Math.PI / 2, 0, 0.2);
      break;
    }
    case 'seatRow': {
      // 대기 의자 줄: 쇠 다리 위 플라스틱 의자 서넛, 하나는 부서졌다.
      const seat = mat(v % 2 ? '#4f5a66' : '#6b5446', { roughness: 0.55 });
      const n = Math.max(2, Math.round(W / 0.55));
      box(g, W, 0.06, 0.08, 0, 0.36, 0, steel, false);
      for (const sx of [-1, 1]) box(g, 0.06, 0.4, D * 0.7, sx * (W / 2 - 0.1), 0.2, 0, steel, false);
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + (i + 0.5) * (W / n);
        if (i === n - 1 && v % 2 === 0) continue;
        box(g, W / n - 0.06, 0.05, D * 0.8, x, 0.44, 0, seat);
        box(g, W / n - 0.06, 0.4, 0.05, x, 0.68, -D * 0.4, seat, false);
      }
      break;
    }
    case 'carts': {
      // 쇼핑 카트 줄(겹쳐 밀어 넣었다).
      const wire = mat('#8d918b', { roughness: 0.4, metalness: 0.6 });
      const n = Math.max(2, Math.round(D / 0.35));
      for (let i = 0; i < n; i++) {
        const z = -D / 2 + 0.4 + i * ((D - 0.8) / Math.max(1, n - 1));
        box(g, W * 0.85, 0.5, 0.03, 0, 0.75, z, wire, false);
        box(g, W * 0.85, 0.03, 0.6, 0, 0.5, z + 0.2, wire, false);
      }
      for (const sx of [-1, 1]) box(g, 0.03, 0.03, D, sx * W * 0.42, 1.02, 0, wire, false);
      box(g, W * 0.9, 0.04, 0.05, 0, 1.0, D / 2, mat('#8c3a2e', { roughness: 0.6 }), false);
      break;
    }
    case 'bunk': {
      // 이층 침대(막사): 쇠틀, 위·아래 매트리스와 군용 담요.
      const frame = mat('#4b5233', { roughness: 0.6, metalness: 0.35 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.05, 1.7, 0.05, sx * (W / 2 - 0.03), 0.85, sz * (D / 2 - 0.03), frame);
      for (const y of [0.35, 1.3]) {
        box(g, W, 0.05, D, 0, y, 0, frame, false);
        box(g, W - 0.08, 0.14, D - 0.1, 0, y + 0.1, 0, mat('#8a8572', { roughness: 0.95 }));
        box(g, W - 0.06, 0.04, D * 0.5, 0, y + 0.19, D * 0.18, mat('#4f5638', { roughness: 0.95 }), false);
      }
      break;
    }
    case 'hospBed': {
      // 병상: 높은 쇠틀, 머리 판, 흐트러진 시트, 링거대.
      box(g, W, 0.08, D, 0, 0.55, 0, steel);
      legs(g, W, D, 0.55, 0.05, steel);
      box(g, W - 0.06, 0.14, D - 0.08, 0, 0.66, 0, mat('#c9c4b4', { roughness: 0.95 }));
      box(g, W, 0.5, 0.05, 0, 0.9, -D / 2 + 0.02, mat('#b7b3a6', { roughness: 0.5 }));
      const sheet = box(g, W - 0.02, 0.05, D * 0.5, 0.05, 0.76, D * 0.15, mat('#9db1b5', { roughness: 0.95 }), false); sheet.rotation.y = 0.12;
      cylinder(g, 0.015, 0.015, 1.8, W / 2 + 0.15, 0.9, -D / 2 + 0.3, steel, 6, false);
      box(g, 0.14, 0.22, 0.04, W / 2 + 0.15, 1.65, -D / 2 + 0.3, mat('#d8e0dc', { roughness: 0.3 }), false);
      break;
    }
    case 'curtain': {
      // 병상 가림막: 천장 레일에 걸린 바랜 천(아래가 들렸다). 밟고 지나가지 못하는 칸막이.
      box(g, W, 0.03, 0.04, 0, 2.3, 0, steel, false);
      const cloth = mat(v % 2 ? '#7f9ea0' : '#9aa79a', { roughness: 0.95 });
      const n = Math.max(2, Math.round(W / 0.5));
      for (let i = 0; i < n; i++) box(g, W / n + 0.02, 1.9, 0.03, -W / 2 + (i + 0.5) * (W / n), 1.3, (i % 2 ? 0.03 : -0.03), cloth, false);
      break;
    }
    case 'gurney': {
      // 이동 침대: 바퀴 달린 낮은 틀, 얼룩진 시트.
      box(g, W, 0.06, D, 0, 0.78, 0, steel);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        box(g, 0.04, 0.72, 0.04, sx * (W / 2 - 0.06), 0.4, sz * (D / 2 - 0.1), steel, false);
        cylinder(g, 0.05, 0.05, 0.04, sx * (W / 2 - 0.06), 0.05, sz * (D / 2 - 0.1), mat(PALETTE.tire), 8, false).rotation.z = Math.PI / 2;
      }
      box(g, W - 0.06, 0.06, D - 0.1, 0, 0.84, 0, mat('#c9c4b4', { roughness: 0.95 }));
      box(g, W * 0.5, 0.01, D * 0.3, 0.05, 0.875, 0.1, mat('#5a2620', { roughness: 0.9 }), false);
      break;
    }
    case 'wheelchair': {
      const frame = mat('#6c7274', { roughness: 0.45, metalness: 0.55 });
      box(g, W * 0.8, 0.05, D * 0.7, 0, 0.48, 0, mat('#2f3236', { roughness: 0.8 }));
      box(g, W * 0.8, 0.45, 0.05, 0, 0.75, -D * 0.35, mat('#2f3236', { roughness: 0.8 }), false);
      for (const sx of [-1, 1]) {
        cylinder(g, 0.28, 0.28, 0.03, sx * W * 0.45, 0.3, -0.05, frame, 14, false).rotation.z = Math.PI / 2;
        cylinder(g, 0.06, 0.06, 0.03, sx * W * 0.35, 0.06, D * 0.35, frame, 8, false).rotation.z = Math.PI / 2;
      }
      break;
    }
    case 'mapTable': {
      // 작전 지도 탁자: 넓은 탁자 위 지도와 핀, 무전기 한 대.
      legs(g, W, D, 0.8, 0.07, darkWood);
      box(g, W, 0.05, D, 0, 0.82, 0, mat('#5a5e45', { roughness: 0.8 }));
      box(g, W * 0.85, 0.005, D * 0.8, 0, 0.85, 0, mat('#c9bf9a', { roughness: 1 }), false);
      for (let i = 0; i < 6; i++) box(g, 0.03, 0.06, 0.03, -W * 0.3 + (i * 0.37 % 0.6) * W, 0.88, -D * 0.25 + (i * 0.29 % 0.5) * D, mat(i % 2 ? '#8c3a2e' : '#3f5361'), false);
      box(g, 0.3, 0.14, 0.18, W * 0.32, 0.92, D * 0.25, mat('#3b3f33', { roughness: 0.6 }), false);
      break;
    }
    case 'radioRack': {
      // 무전기 선반: 철제 선반 칸마다 무전 장비(꺼진 표시창).
      const olive = mat('#4b5233', { roughness: 0.6, metalness: 0.3 });
      box(g, W, 1.8, 0.04, 0, 0.9, -D / 2 + 0.02, steel);
      for (const sx of [-1, 1]) box(g, 0.04, 1.8, D, sx * (W / 2 - 0.02), 0.9, 0, steel);
      for (let k = 0; k < 3; k++) {
        box(g, W - 0.06, 0.03, D - 0.04, 0, 0.3 + k * 0.55, 0, steel, false);
        box(g, W * 0.7, 0.28, D * 0.7, -W * 0.08, 0.46 + k * 0.55, 0, olive);
        box(g, W * 0.2, 0.08, 0.01, -W * 0.15, 0.5 + k * 0.55, D * 0.36, mat('#2a3a2c', { emissive: '#2a4a2c', emissiveIntensity: 0.2 }), false);
      }
      break;
    }
    case 'labBench': {
      // 실험대: 검은 상판, 하부장, 비커·플라스크 몇 개(하나는 깨졌다).
      box(g, W, 0.86, D - 0.04, 0, 0.43, -0.02, mat('#b9bcb5', { roughness: 0.55 }));
      box(g, W + 0.04, 0.05, D + 0.04, 0, 0.885, 0, mat('#22262a', { roughness: 0.35 }));
      const glass = mat('#8fa6a8', { roughness: 0.1, metalness: 0.2 });
      for (let i = 0; i < 4; i++) cylinder(g, 0.05, 0.06, 0.16 + (i % 2) * 0.08, -W * 0.35 + i * W * 0.22, 0.99 + (i % 2) * 0.04, -D * 0.15, glass, 8, false);
      box(g, 0.3, 0.012, 0.2, W * 0.3, 0.915, D * 0.15, mat('#5a2620', { roughness: 0.9 }), false);
      break;
    }
    case 'fumeHood': {
      // 흄 후드: 유리 창을 내린 높은 장, 위로 배기관.
      box(g, W, 0.9, D, 0, 0.45, 0, mat('#b9bcb5', { roughness: 0.55 }));
      box(g, W, 1.1, 0.06, 0, 1.45, -D / 2 + 0.03, mat('#c9ccc5', { roughness: 0.5 }));
      for (const sx of [-1, 1]) box(g, 0.06, 1.1, D, sx * (W / 2 - 0.03), 1.45, 0, mat('#c9ccc5', { roughness: 0.5 }));
      box(g, W, 0.25, D, 0, 2.1, 0, mat('#a9aca5', { roughness: 0.5 }));
      box(g, W - 0.1, 0.7, 0.02, 0, 1.25, D / 2 - 0.05, mat(PALETTE.glass, { roughness: 0.1, metalness: 0.3 }), false);
      cylinder(g, 0.14, 0.14, 0.5, 0, 2.45, -D * 0.1, steel, 10, false);
      break;
    }
    case 'serverRack': {
      // 서버 선반: 검은 장 셋, 앞면의 꺼진 표시등 띠.
      const black = mat('#24272a', { roughness: 0.5, metalness: 0.3 });
      box(g, W, 2.0, D, 0, 1.0, 0, black);
      const n = Math.max(1, Math.round(W / 0.6));
      for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++)
        box(g, W / n - 0.1, 0.12, 0.01, -W / 2 + (i + 0.5) * (W / n), 0.3 + k * 0.2, D / 2 + 0.005, mat(k % 3 ? '#3b3f43' : '#4f6a4f', { roughness: 0.4 }), false);
      break;
    }
    case 'decon': {
      // 제독 샤워 칸: 바닥 배수판과 위의 샤워 꼭지, 노란 경고 띠.
      box(g, W, 0.06, D, 0, 0.03, 0, mat('#8d918b', { roughness: 0.4, metalness: 0.5 }));
      for (const sx of [-1, 1]) box(g, 0.06, 2.2, 0.06, sx * (W / 2 - 0.03), 1.1, -D / 2 + 0.03, steel, false);
      box(g, W, 0.06, 0.06, 0, 2.2, -D / 2 + 0.03, steel, false);
      cylinder(g, 0.12, 0.08, 0.08, 0, 2.1, -D * 0.1, steel, 10, false);
      box(g, W, 0.1, 0.01, 0, 0.12, D / 2, mat('#b49a3a', { roughness: 0.6 }), false);
      break;
    }
    case 'parkedCar': vehicle(g, { kind: 'car', x: 0, z: 0, w: W, d: D, variant: v }); break;
    case 'schoolDesk': {
      // 1인용 책걸상(앞이 칠판 쪽): 쇠다리에 나무판. 변형 1은 의자가 넘어졌다.
      const frame = mat('#5f7a74', { roughness: 0.5, metalness: 0.4 }), top = mat('#a38a5e', { map: tx.wood, tile: [0.6, 1.2] });
      const z = D / 2 - 0.24;
      box(g, W, 0.04, 0.44, 0, 0.66, z, top);
      box(g, W - 0.08, 0.12, 0.36, 0, 0.57, z, frame, false);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.035, 0.62, 0.035, sx * (W / 2 - 0.05), 0.32, z + sz * 0.17, frame, false);
      const c = new T.Group(); c.position.set(0, 0, -D / 2 + 0.16); g.add(c);
      if (v === 1) { c.rotation.z = Math.PI / 2 - 0.1; c.position.set(0.24, 0.2, -D / 2 + 0.16); }
      box(c, 0.38, 0.03, 0.34, 0, 0.4, 0, top);
      box(c, 0.38, 0.18, 0.03, 0, 0.68, -0.15, top, false);
      for (const sx of [-1, 1]) { box(c, 0.03, 0.78, 0.03, sx * 0.17, 0.39, -0.15, frame, false); box(c, 0.03, 0.4, 0.03, sx * 0.17, 0.2, 0.14, frame, false); }
      break;
    }
    case 'lunchTable': {
      // 급식실 긴 탁자와 붙박이 긴 의자 둘. 식판이 남았다. 변형 1은 한쪽 의자가 넘어졌다.
      const top = mat('#b9b6a6', { roughness: 0.5 }), bench = mat('#58786f', { roughness: 0.6 });
      box(g, W, 0.05, D * 0.5, 0, 0.73, 0, top);
      for (const sx of [-1, 1]) { box(g, 0.06, 0.7, D * 0.4, sx * W * 0.38, 0.36, 0, steel, false); box(g, 0.06, 0.06, D * 0.92, sx * W * 0.38, 0.05, 0, steel, false); }
      for (const sz of [-1, 1]) {
        const down = v === 1 && sz === 1;
        const b = box(g, W, 0.05, 0.28, 0, down ? 0.16 : 0.43, sz * (D / 2 - 0.15), bench); if (down) b.rotation.x = 1.3;
        if (!down) for (const sx of [-1, 1]) box(g, 0.05, 0.42, 0.05, sx * W * 0.38, 0.21, sz * (D / 2 - 0.15), steel, false);
      }
      const tray = mat('#9aa0a0', { roughness: 0.35, metalness: 0.5 }), food = mat('#6d5a3a', { roughness: 0.9 });
      for (const [x, z, r] of [[-0.8, 0.1, 0.1], [0.2, -0.12, -0.3], [0.95, 0.08, 0.5]] as const) {
        const t = box(g, 0.38, 0.025, 0.27, x, 0.77, z, tray, false); t.rotation.y = r;
        box(g, 0.11, 0.02, 0.09, x - 0.07, 0.79, z, food, false);
      }
      break;
    }
    case 'hoop': {
      // 세워 놓는 농구대: 무거운 받침, 기둥, 백보드와 테두리(그물은 뜯겼다).
      const pole = mat('#4a5f6d', { roughness: 0.5, metalness: 0.45 }), rim = mat('#a8522f', { roughness: 0.5, metalness: 0.4 });
      box(g, W, 0.3, D, 0, 0.15, 0, mat('#3f4446', { roughness: 0.7 }));
      box(g, 0.14, 2.3, 0.14, 0, 1.3, -D * 0.2, pole);
      box(g, 1.6, 0.95, 0.05, 0, 2.55, D * 0.1, mat('#d5d2c6', { roughness: 0.5 }));
      box(g, 0.55, 0.05, 0.02, 0, 2.62, D * 0.1 + 0.035, rim, false); box(g, 0.55, 0.05, 0.02, 0, 2.28, D * 0.1 + 0.035, rim, false);
      const ring = new T.Mesh(new T.TorusGeometry(0.23, 0.018, 5, 14), rim); ring.rotation.x = Math.PI / 2; ring.position.set(0, 2.25, D * 0.1 + 0.28); g.add(ring);
      break;
    }
    // ── 22단계
    case 'stairs': {
      // 무너진 계단: 아래 몇 단만 남고 위는 내려앉은 디딤판과 난간 조각.
      const steps = 5, run = W / (steps + 3);
      for (let i = 0; i < steps; i++) {
        const h = (i + 1) * 0.19;
        box(g, run, h, D - 0.06, -W / 2 + run * (i + 0.5), h / 2, 0, i % 2 ? wood : darkWood);
      }
      for (let i = 0; i < 4; i++) {
        const plank = box(g, W * 0.42, 0.05, 0.2, W * (0.16 + i * 0.05), 0.12 + i * 0.16, (i % 2 ? 1 : -1) * D * 0.18, i % 2 ? darkWood : wood, i === 3);
        plank.rotation.set(0.1 * i, 0.35 * (i % 2 ? 1 : -1), -0.5 + i * 0.16);
      }
      for (let i = 0; i < 3; i++) box(g, 0.05, 0.75, 0.05, -W / 2 + run * (i * 2 + 0.5), 0.19 * (i * 2 + 1) + 0.37, D / 2 - 0.06, darkWood, false);
      const rail = box(g, run * 4.6, 0.06, 0.07, -W / 2 + run * 2.5, 1.32, D / 2 - 0.06, darkWood, false);
      rail.rotation.z = Math.atan2(0.19, run);
      break;
    }
    case 'pew': {
      // 신도석: 좌판, 등받이, 양 끝 판. 앞(+z)이 앉아서 보는 쪽.
      box(g, W, 0.06, D * 0.62, 0, 0.44, D * 0.12, wood);
      const back = box(g, W, 0.55, 0.06, 0, 0.74, -D / 2 + 0.1, wood); back.rotation.x = -0.12;
      for (const sx of [-1, 1]) box(g, 0.07, 0.92, D * 0.9, sx * (W / 2 - 0.035), 0.46, 0, darkWood);
      box(g, W - 0.14, 0.1, 0.04, 0, 0.2, -D * 0.2, darkWood, false);
      break;
    }
    case 'altar': {
      // 윗면은 0.75m(위에 놓는 쪽지의 높이, art/loot.ts의 memo).
      const cloth = mat('#c8c0ac', { roughness: 1 });
      box(g, W, 0.7, D * 0.86, 0, 0.35, 0, darkWood);
      box(g, W + 0.06, 0.05, D, 0, 0.725, 0, cloth);
      box(g, W * 0.3, 0.45, 0.02, 0, 0.5, D / 2, mat('#6b2f2a', { roughness: 1 }), false);
      box(g, 0.06, 0.62, 0.06, 0, 1.06, -D * 0.22, wood, false); box(g, 0.34, 0.06, 0.06, 0, 1.2, -D * 0.22, wood, false);
      for (const sx of [-1, 1]) { cylinder(g, 0.05, 0.07, 0.06, sx * W * 0.34, 0.78, 0, steel, 8, false); cylinder(g, 0.03, 0.03, 0.18 + (sx > 0 ? 0.08 : 0), sx * W * 0.34, 0.9, 0, cloth, 6, false); }
      break;
    }
    case 'hay': {
      // 네모 건초 묶음: v 0은 두 단, 1은 한 단. 끈 두 줄.
      const straw = [mat('#b59a57', { roughness: 1 }), mat('#a08647', { roughness: 1 })], twine = mat('#6d5b3a', { roughness: 1 });
      const bale = (x: number, y: number, z: number, w: number, d: number, k: number, turn: number) => {
        const b = new T.Group(); b.position.set(x, y, z); b.rotation.y = turn; g.add(b);
        box(b, w, 0.46, d, 0, 0.23, 0, straw[k % 2]);
        for (const sx of [-1, 1]) box(b, 0.03, 0.475, d + 0.015, sx * w * 0.24, 0.235, 0, twine, false);
      };
      if (v === 1) { bale(0, 0, 0, W * 0.92, D * 0.86, 0, 0.05); break; }
      bale(-W * 0.25, 0, 0, W * 0.48, D * 0.94, 0, 0); bale(W * 0.25, 0, 0, W * 0.47, D * 0.9, 1, 0.03);
      bale(-W * 0.04, 0.46, -D * 0.05, W * 0.6, D * 0.78, 1, 0.12);
      break;
    }
    case 'cot': {
      // 대피소 접이침대: 낮은 쇠틀에 천, 담요와 베개. 변형 1은 담요가 바닥으로 흘렀고 얼룩이 있다.
      const frame = mat('#6b6f68', { roughness: 0.5, metalness: 0.45 }), cloth = mat('#6f7a5c', { roughness: 0.95 });
      for (const sx of [-1, 1]) { box(g, 0.05, 0.05, D, sx * (W / 2 - 0.03), 0.36, 0, frame, false); for (const z of [-D * 0.4, 0, D * 0.4]) box(g, 0.04, 0.36, 0.04, sx * (W / 2 - 0.05), 0.18, z, frame, false); }
      box(g, W - 0.08, 0.05, D - 0.06, 0, 0.37, 0, cloth);
      box(g, W * 0.6, 0.09, 0.3, 0, 0.44, -D / 2 + 0.24, mat('#c4bda8', { roughness: 0.95 }), false);
      const blanket = mat(v === 1 ? '#7a4f42' : '#8a8f86', { roughness: 0.95 });
      if (v === 1) {
        box(g, W * 0.55, 0.05, D * 0.5, W * 0.22, 0.42, D * 0.12, blanket, false);
        box(g, 0.05, 0.34, D * 0.44, W / 2 + 0.02, 0.24, D * 0.12, blanket, false);
        box(g, W * 0.4, 0.008, D * 0.22, -W * 0.18, 0.4, 0, mat('#4d2019', { roughness: 0.9 }), false);
      } else box(g, W - 0.04, 0.06, D * 0.5, 0, 0.42, D * 0.2, blanket, false);
      break;
    }
  }
}
