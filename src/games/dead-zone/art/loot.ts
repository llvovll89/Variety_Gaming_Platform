import * as T from 'three';
import { INTERACT } from '../config';
import type { LootStatus } from '../explore';
import type { Lootable, LootKind } from '../loot';
import type { BuildingTextures } from './buildings';
import { parkedType, shiny } from './carBody';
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
      const paint = shiny(PALETTE.car[paintIndex % PALETTE.car.length]), span = Math.max(W, D) * 0.85;
      if (parkedType(paintIndex) === 'suv') {
        // SUV: 지붕 끝에서 위로 젖히는 뒷문.
        box(open, span * 0.92, 0.98, 0.02, 0, 1.18, -0.33, dark(), false).rotation.x = -0.2;
        hinged(open, [0, 1.74, -0.48], [-0.2, 0, 0], span, 0.05, 1.15, [0, 0, 0.57], paint);
      } else {
        box(open, span, 0.02, 0.5, 0, 0.96, -0.6, dark(), false);
        hinged(open, [0, 1.0, -0.88], [-1.05, 0, 0], span, 0.05, 0.62, [0, 0, 0.31], paint);
      }
      return { closed, open, top: 1.2 };
    }
    case 'vanDoors': {
      const span = Math.max(W, D), door = mat(PALETTE.car[paintIndex % PALETTE.car.length], { roughness: 0.6, metalness: 0.25 });
      box(open, span * 0.92, 1.45, 0.02, 0, 1.08, -0.3, dark(), false);
      for (const s of [-1, 1]) hinged(open, [s * span * 0.48, 0.35, -0.28], [0, s * 1.75, 0], span * 0.47, 1.5, 0.05, [-s * span * 0.235, 0.75, 0], door);
      return { closed, open, top: 2.1 };
    }
    case 'counter': {
      // 계산대(9단계, 실내): 앞판과 상판, 금전등록기와 카드 단말기. 뒤지면 돈통이 빠져나오고 서랍이 열린다.
      const h = 0.95, body = mat('#6d6a60', { roughness: 0.7 }), top = mat('#3c3b37', { roughness: 0.5 });
      both(g => {
        box(g, W, h - 0.04, D, 0, (h - 0.04) / 2, 0, body);
        box(g, W + 0.06, 0.04, D + 0.06, 0, h - 0.02, 0, top);
        box(g, W, 0.12, 0.02, 0, 0.06, D / 2 + 0.01, mat('#2b2a27', { roughness: 0.9 }), false);
        // 앞판(손님 쪽, −z)의 껌·사탕 진열
        for (let i = 0; i < 4; i++) box(g, 0.18, 0.12, 0.08, -W / 2 + 0.3 + i * 0.22, 0.6, -D / 2 - 0.05, mat(['#8c3a2e', '#c2a35a', '#3f5361', '#6b7d4a'][i], { roughness: 0.8 }), false);
        box(g, 0.4, 0.22, 0.36, W * 0.25, h + 0.11, 0, mat('#2f3134', { roughness: 0.5, metalness: 0.3 }));
        const screen = box(g, 0.3, 0.2, 0.03, W * 0.25, h + 0.32, -0.08, mat('#1d2226', { roughness: 0.3, metalness: 0.4 }), false);
        screen.rotation.x = -0.3;
        box(g, 0.1, 0.03, 0.16, -W * 0.2, h + 0.015, 0.05, mat('#24262a', { roughness: 0.5 }), false);
      });
      box(closed, 0.36, 0.08, 0.02, W * 0.25, h - 0.1, D / 2 + 0.005, mat('#4b4d50', { metalness: 0.4 }), false);
      box(open, 0.38, 0.1, 0.34, W * 0.25, h - 0.1, D / 2 + 0.12, mat('#4b4d50', { metalness: 0.4 }));
      box(open, 0.32, 0.02, 0.28, W * 0.25, h - 0.05, D / 2 + 0.12, dark(), false);
      box(open, W * 0.4, 0.3, 0.02, -W * 0.2, 0.55, D / 2 + 0.005, dark(), false);
      box(open, 0.24, 0.02, 0.16, -W * 0.1, 0.01, D / 2 + 0.3, mat('#d8d2c0', { roughness: 1 }), false).rotation.y = 0.6;
      return { closed, open, top: h + 0.35 };
    }
    case 'drawer': case 'nightstand': {
      // 서랍장·협탁: 나뭇결 몸통, 앞면 서랍(손잡이). 뒤지면 위 서랍이 빠져 있고 하나는 반쯤 열렸다.
      const h = kind === 'nightstand' ? 0.58 : 0.9, rows = kind === 'nightstand' ? 2 : 3;
      const body = mat(PALETTE.wood[paintIndex % 2 ? 2 : 0], { map: tx.wood, tile: [0.6, 1.2] }), front = mat(PALETTE.wood[1], { map: tx.wood, tile: [0.6, 1.2] });
      const knob = mat('#8f8270', { roughness: 0.4, metalness: 0.5 }), rh = (h - 0.1) / rows;
      both(g => {
        box(g, W, h, D - 0.03, 0, h / 2, -0.015, body);
        box(g, W + 0.03, 0.03, D, 0, h + 0.015, 0, body);
      });
      for (let r = 0; r < rows; r++) {
        const y = 0.06 + rh * (r + 0.5);
        box(closed, W - 0.06, rh - 0.03, 0.03, 0, y, D / 2 - 0.01, front);
        box(closed, 0.12, 0.025, 0.03, 0, y, D / 2 + 0.015, knob, false);
        if (r === rows - 1) {
          // 위 서랍: 빠져서 앞으로 나왔다.
          box(open, W - 0.06, rh - 0.03, D * 0.75, 0, y, D / 2 - D * 0.3, front);
          box(open, W - 0.12, 0.02, D * 0.7, 0, y + rh / 2 - 0.03, D / 2 - D * 0.3, dark(), false);
        } else if (r === rows - 2) {
          box(open, W - 0.06, rh - 0.03, 0.03, 0, y, D / 2 + 0.14, front);
          box(open, W - 0.1, rh - 0.06, 0.15, 0, y, D / 2 + 0.06, dark(), false);
        } else box(open, W - 0.06, rh - 0.03, 0.03, 0, y, D / 2 - 0.01, front);
      }
      if (kind === 'nightstand') {
        both(g => {
          cylinder(g, 0.07, 0.09, 0.04, -W * 0.2, h + 0.05, -0.05, mat('#5b5246', { roughness: 0.6 }), 10, false);
          cylinder(g, 0.015, 0.015, 0.22, -W * 0.2, h + 0.17, -0.05, mat('#8f8270', { metalness: 0.5 }), 6, false);
          cylinder(g, 0.08, 0.12, 0.14, -W * 0.2, h + 0.33, -0.05, mat('#cbbf9f', { roughness: 0.9 }), 10, false);
        });
      }
      box(open, 0.2, 0.02, 0.26, W * 0.4, 0.01, D / 2 + 0.25, mat('#7a6f5d', { roughness: 1 }), false).rotation.y = 0.5;
      return { closed, open, top: h + (kind === 'nightstand' ? 0.4 : 0) };
    }
    case 'wardrobe': {
      // 옷장: 두 짝 문. 뒤지면 문이 열려 있고 옷걸이에 남은 옷과 바닥에 떨어진 옷.
      const h = 1.95, body = mat(PALETTE.wood[0], { map: tx.wood, tile: [0.6, 1.2] }), doorM = mat(PALETTE.wood[1], { map: tx.wood, tile: [0.6, 2] });
      const knob = mat('#8f8270', { roughness: 0.4, metalness: 0.5 });
      both(g => {
        box(g, W, h, D - 0.03, 0, h / 2, -0.015, body);
        box(g, W + 0.05, 0.06, D + 0.03, 0, h + 0.03, 0, body);
        box(g, W, 0.08, D, 0, 0.04, 0, mat('#3a3128', { roughness: 0.9 }), false);
      });
      for (const s of [-1, 1]) {
        box(closed, W / 2 - 0.03, h - 0.14, 0.03, s * W / 4, h / 2 + 0.03, D / 2 - 0.01, doorM);
        box(closed, 0.025, 0.16, 0.03, s * 0.05, h * 0.55, D / 2 + 0.015, knob, false);
        hinged(open, [s * W / 2, 0.1, D / 2 - 0.01], [0, s * 1.7, 0], W / 2 - 0.03, h - 0.14, 0.03, [-s * (W / 4 - 0.015), h / 2 - 0.07, 0], doorM);
      }
      box(open, W - 0.06, h - 0.16, 0.02, 0, h / 2 + 0.03, D / 2 - 0.04, dark(), false);
      box(open, W - 0.1, 0.02, 0.02, 0, h - 0.25, D / 2 - 0.1, knob, false);
      const cloth = ['#5d6470', '#6e3d32', '#7a6f5d'];
      for (let i = 0; i < 3; i++) box(open, 0.05, 0.7, 0.32, -W * 0.3 + i * W * 0.22, h - 0.62, D / 2 - 0.12, mat(cloth[i], { roughness: 1 }), false);
      box(open, 0.36, 0.03, 0.26, 0.1, 0.02, D / 2 + 0.35, mat(cloth[1], { roughness: 1 }), false).rotation.y = 0.8;
      return { closed, open, top: h };
    }
    case 'kitchenCab': {
      // 주방 하부장: 상판, 위 서랍 한 줄과 아래 문짝 둘. 뒤지면 서랍이 빠지고 문이 열렸다.
      const h = 0.9, body = mat('#b4ad9c', { roughness: 0.7 }), top = mat('#59564f', { roughness: 0.45 });
      const knob = mat('#8f8f88', { roughness: 0.3, metalness: 0.6 });
      both(g => {
        box(g, W, h - 0.04, D - 0.04, 0, (h - 0.04) / 2, -0.02, body);
        box(g, W + 0.02, 0.04, D + 0.02, 0, h - 0.02, 0, top);
        box(g, W, 0.08, 0.02, 0, 0.04, D / 2 - 0.06, mat('#2b2a27', { roughness: 0.9 }), false);
      });
      box(closed, W - 0.04, 0.16, 0.03, 0, h - 0.14, D / 2 - 0.02, body);
      box(closed, 0.16, 0.02, 0.03, 0, h - 0.14, D / 2 + 0.01, knob, false);
      for (const s of [-1, 1]) {
        box(closed, W / 2 - 0.04, 0.58, 0.03, s * W / 4, 0.41, D / 2 - 0.02, body);
        box(closed, 0.02, 0.12, 0.03, s * 0.06, 0.6, D / 2 + 0.01, knob, false);
      }
      box(open, W - 0.04, 0.16, D * 0.7, 0, h - 0.14, D / 2 - D * 0.25, body);
      box(open, W - 0.1, 0.02, D * 0.65, 0, h - 0.07, D / 2 - D * 0.25, dark(), false);
      box(open, W - 0.06, 0.56, 0.02, 0, 0.41, D / 2 - 0.05, dark(), false);
      box(open, W / 2 - 0.04, 0.58, 0.03, W / 4, 0.41, D / 2 - 0.02, body);
      hinged(open, [-W / 2, 0.12, D / 2 - 0.02], [0, -1.6, 0], W / 2 - 0.04, 0.58, 0.03, [W / 4 - 0.02, 0.29, 0], body);
      box(open, 0.14, 0.1, 0.14, -W * 0.15, 0.05, D / 2 + 0.25, mat('#8b8f8a', { roughness: 0.45, metalness: 0.5 }), false);
      return { closed, open, top: h };
    }
    case 'cabinet': {
      if (W <= 0.6 || D <= 0.36 && W < 1) {
        // 좁은 것: 철제 서류 캐비닛(서랍 넷) 또는 벽에 붙은 욕실 수납장.
        if (D <= 0.36) {
          const body = mat('#c9c6bb', { roughness: 0.5 }), mirror = mat('#8d9a9c', { roughness: 0.15, metalness: 0.6 });
          both(g => {
            box(g, W, 0.7, D - 0.04, 0, 1.45, -0.02, body);
            box(g, W - 0.1, 0.04, D, 0, 1.08, 0, body);
            box(g, W * 0.9, 0.6, 0.02, 0, 0.42, -D / 2 + 0.02, mat('#b7b3a6', { roughness: 0.5 }), false);
          });
          box(closed, W - 0.04, 0.64, 0.02, 0, 1.45, D / 2 - 0.02, mirror);
          box(open, W - 0.06, 0.62, 0.02, 0, 1.45, D / 2 - 0.05, dark(), false);
          for (const y of [1.28, 1.5]) box(open, W - 0.08, 0.015, D - 0.1, 0, y, -0.02, body, false);
          hinged(open, [-W / 2, 1.13, D / 2 - 0.02], [0, -1.9, 0], W - 0.04, 0.64, 0.02, [W / 2 - 0.02, 0.32, 0], mirror);
          return { closed, open, top: 1.8 };
        }
        const h = 1.32, body = mat('#7d8279', { roughness: 0.5, metalness: 0.35 }), knob = mat('#b4b4ab', { metalness: 0.6, roughness: 0.3 });
        both(g => box(g, W, h, D - 0.03, 0, h / 2, -0.015, body));
        for (let r = 0; r < 4; r++) {
          const y = 0.18 + r * 0.31;
          const outward = r === 2;
          box(outward ? open : closed, W - 0.04, 0.28, 0.03, 0, y, D / 2 - 0.01 + (outward ? 0.35 : 0), body);
          box(outward ? open : closed, 0.16, 0.03, 0.03, 0, y + 0.06, D / 2 + 0.02 + (outward ? 0.35 : 0), knob, false);
          if (!outward) { box(open, W - 0.04, 0.28, 0.03, 0, y, D / 2 - 0.01, body); box(open, 0.16, 0.03, 0.03, 0, y + 0.06, D / 2 + 0.02, knob, false); }
        }
        box(open, W - 0.08, 0.24, 0.36, 0, 0.8, D / 2 + 0.17, dark(), false);
        for (let i = 0; i < 3; i++) box(open, 0.28, 0.01, 0.2, (i - 1) * 0.15, 0.005, D / 2 + 0.4 + i * 0.08, mat('#d8d2c0', { roughness: 1 }), false).rotation.y = i * 0.7;
        return { closed, open, top: h };
      }
      // 넓은 것: 유리문 약장(조제실·소장실). 칸마다 약병과 상자.
      const h = 1.8, body = mat(paintIndex % 2 ? PALETTE.wood[1] : '#c3c4bb', paintIndex % 2 ? { map: tx.wood, tile: [0.6, 1.2] } : { roughness: 0.55 });
      const glass = mat(PALETTE.glass, { roughness: 0.15, metalness: 0.35 });
      both(g => {
        box(g, W, h, 0.03, 0, h / 2, -D / 2 + 0.015, body);
        for (const s of [-1, 1]) box(g, 0.03, h, D, s * (W / 2 - 0.015), h / 2, 0, body);
        box(g, W, 0.03, D, 0, h - 0.015, 0, body);
        box(g, W, 0.5, D - 0.03, 0, 0.25, 0.015, body);
        for (const y of [0.85, 1.25]) box(g, W - 0.06, 0.02, D - 0.05, 0, y, 0, body, false);
      });
      const goods = ['#e0dccf', '#8c3a2e', '#3f5361', '#c2a35a', '#d8d2c0'];
      for (let y = 0; y < 3; y++) for (let i = 0; i < Math.floor(W / 0.22); i++) {
        if ((i * 7 + y * 3) % 5 === 0) continue;
        box(closed, 0.12, 0.18, 0.12, -W / 2 + 0.15 + i * 0.22, 0.6 + y * 0.4, -0.02, mat(goods[(i + y) % 5], { roughness: 0.7 }), false);
        if ((i + y) % 3 === 0) box(open, 0.12, 0.18, 0.12, -W / 2 + 0.15 + i * 0.22, 0.6 + y * 0.4, -0.02, mat(goods[(i + y) % 5], { roughness: 0.7 }), false);
      }
      for (const s of [-1, 1]) {
        box(closed, W / 2 - 0.03, h - 0.56, 0.02, s * W / 4, 0.5 + (h - 0.53) / 2, D / 2 - 0.01, glass, false);
        hinged(open, [s * W / 2, 0.52, D / 2 - 0.01], [0, s * 1.5, 0], W / 2 - 0.03, h - 0.56, 0.02, [-s * (W / 4 - 0.015), (h - 0.56) / 2, 0], glass, false);
      }
      box(open, 0.12, 0.05, 0.2, 0.1, 0.03, D / 2 + 0.3, mat(goods[0], { roughness: 0.7 }), false).rotation.y = 0.5;
      return { closed, open, top: h };
    }
    case 'desk': {
      // 책상: 상판과 서랍 다리, 위에 모니터·서류. 뒤지면 서랍이 빠지고 서류가 흩어졌다(앞 +z가 의자 쪽).
      const h = 0.75, top = mat(paintIndex % 2 ? PALETTE.wood[0] : '#b9b4a6', paintIndex % 2 ? { map: tx.wood, tile: [0.6, 1.2] } : { roughness: 0.6 });
      const frame = mat('#5c5f5c', { roughness: 0.5, metalness: 0.4 }), drawerM = mat('#8a8d88', { roughness: 0.5, metalness: 0.3 });
      const ped = Math.min(0.42, W * 0.32);
      both(g => {
        box(g, W, 0.04, D, 0, h - 0.02, 0, top);
        box(g, 0.04, h - 0.04, D - 0.06, -W / 2 + 0.04, (h - 0.04) / 2, 0, frame);
        box(g, ped, h - 0.04, D - 0.06, W / 2 - ped / 2 - 0.02, (h - 0.04) / 2, 0, drawerM);
        box(g, W - 0.1, 0.35, 0.02, 0, h - 0.25, -D / 2 + 0.04, frame, false);
        // 모니터와 키보드, 서류 더미
        box(g, 0.48, 0.3, 0.03, -W * 0.12, h + 0.24, -D * 0.25, mat('#1d2226', { roughness: 0.35, metalness: 0.3 }), false);
        box(g, 0.08, 0.1, 0.08, -W * 0.12, h + 0.05, -D * 0.25, frame, false);
        box(g, 0.42, 0.02, 0.14, -W * 0.12, h + 0.01, D * 0.12, mat('#2b2d30', { roughness: 0.6 }), false);
      });
      for (let r = 0; r < 3; r++) {
        const y = 0.12 + r * 0.2, pulled = r === 2;
        box(closed, ped - 0.04, 0.17, 0.02, W / 2 - ped / 2 - 0.02, y, D / 2 - 0.02, drawerM);
        if (!pulled) box(open, ped - 0.04, 0.17, 0.02, W / 2 - ped / 2 - 0.02, y, D / 2 - 0.02, drawerM);
      }
      box(open, ped - 0.04, 0.17, D * 0.6, W / 2 - ped / 2 - 0.02, 0.52, D / 2 - D * 0.15, drawerM);
      box(open, ped - 0.1, 0.02, D * 0.55, W / 2 - ped / 2 - 0.02, 0.6, D / 2 - D * 0.15, dark(), false);
      box(closed, 0.3, 0.06, 0.22, W * 0.25, h + 0.03, -D * 0.1, mat('#d8d2c0', { roughness: 1 }), false);
      for (let i = 0; i < 4; i++) box(open, 0.24, 0.005, 0.3, W * 0.1 + i * 0.12 - 0.2, 0.004, D / 2 + 0.25 + (i % 2) * 0.15, mat(i % 2 ? '#d8d2c0' : '#c9c1a8', { roughness: 1 }), false).rotation.y = i * 0.9;
      return { closed, open, top: h + 0.4 };
    }
    case 'locker': {
      // 직원 사물함: 철제 칸 둘, 환기 구멍과 이름표. 뒤지면 한 칸이 열려 있다.
      const h = 1.85, body = mat('#5f6f73', { roughness: 0.45, metalness: 0.45 }), vent = mat('#2c3133', { roughness: 0.8 });
      const cw = W;
      both(g => {
        box(g, W, h, D - 0.03, 0, h / 2, -0.015, body);
        box(g, W + 0.02, 0.08, D, 0, 0.04, 0, mat('#2c3133', { roughness: 0.8 }), false);
      });
      // 앞은 세로로 칸 둘(위·아래)
      for (const [y, hh, opens] of [[1.33, 0.95, true], [0.5, 0.75, false]] as const) {
        const g = opens ? closed : null;
        const door = (target: T.Group) => {
          box(target, cw - 0.04, hh - 0.04, 0.02, 0, y, D / 2 - 0.01, body);
          for (let k = 0; k < 4; k++) box(target, cw * 0.5, 0.015, 0.01, 0, y + hh / 2 - 0.12 - k * 0.04, D / 2 + 0.005, vent, false);
          box(target, 0.12, 0.05, 0.01, 0, y - hh / 2 + 0.2, D / 2 + 0.005, mat('#d8d2c0', { roughness: 1 }), false);
        };
        if (g) door(g); else { door(closed); door(open); }
      }
      box(open, cw - 0.06, 0.91, 0.02, 0, 1.33, D / 2 - 0.04, dark(), false);
      hinged(open, [-W / 2, 0.88, D / 2 - 0.01], [0, -1.9, 0], cw - 0.04, 0.91, 0.02, [cw / 2 - 0.02, 0.455, 0], body);
      box(open, 0.06, 0.5, 0.28, 0.05, 1.3, 0, mat('#5d6470', { roughness: 1 }), false);
      return { closed, open, top: h };
    }
    case 'shelf': {
      // 진열대·선반: 철제 틀에 칸 넷. 뒤지기 전에는 상품이 빽빽하고, 뒤진 뒤에는 듬성듬성 남고 바닥에 몇 개 떨어졌다.
      const h = 1.55, frame = mat('#8a8d88', { roughness: 0.5, metalness: 0.45 }), back = mat('#c8c6bb', { roughness: 0.6 });
      const goods = paintIndex % 2 ? ['#7a5034', '#9a9b8f', '#4f6a7a', '#a38f6c'] : ['#8c3a2e', '#c2a35a', '#3f5361', '#6b7d4a', '#d8d2c0', '#b24f3a'];
      both(g => {
        box(g, W, h, 0.03, 0, h / 2, -D / 2 + 0.03, back);
        for (const s of [-1, 1]) box(g, 0.04, h, D, s * (W / 2 - 0.02), h / 2, 0, frame);
        for (let k = 0; k < 4; k++) box(g, W - 0.04, 0.025, D - 0.04, 0, 0.12 + k * 0.42, 0, frame);
        box(g, W, 0.1, 0.02, 0, 0.05, D / 2 - 0.02, mat('#2b2a27', { roughness: 0.9 }), false);
      });
      const per = Math.max(2, Math.floor((W - 0.1) / 0.2));
      for (let k = 0; k < 4; k++) for (let i = 0; i < per; i++) {
        const x = -W / 2 + 0.12 + i * ((W - 0.24) / Math.max(1, per - 1)), y = 0.135 + k * 0.42;
        const tall = 0.14 + ((i * 3 + k) % 3) * 0.06;
        const m = mat(goods[(i + k * 2) % goods.length], { roughness: 0.75 });
        box(closed, 0.15, tall, D * 0.55, x, y + tall / 2, 0.02, m, false);
        if ((i + k) % 4 === 0) box(open, 0.15, tall, D * 0.5, x, y + tall / 2, -0.05, m, false);
      }
      for (let i = 0; i < 3; i++) box(open, 0.15, 0.1, 0.2, -W * 0.2 + i * W * 0.2, 0.05, D / 2 + 0.2 + (i % 2) * 0.15, mat(goods[i], { roughness: 0.75 }), false).rotation.y = i * 1.1;
      return { closed, open, top: h };
    }
    case 'cooler': {
      // 음료 냉장고: 유리문 셋과 칸마다 병. 뒤지면 가운데 문이 열려 있고 병이 거의 없다.
      const h = 2.0, body = mat('#2f3336', { roughness: 0.5, metalness: 0.4 }), glass = mat(PALETTE.glass, { roughness: 0.12, metalness: 0.3 });
      const inner = mat('#3b4144', { roughness: 0.7 });
      both(g => {
        box(g, W, h, 0.05, 0, h / 2, -D / 2 + 0.025, body);
        for (const s of [-1, 1]) box(g, 0.05, h, D, s * (W / 2 - 0.025), h / 2, 0, body);
        box(g, W, 0.24, D, 0, h - 0.12, 0, body);
        box(g, W, 0.16, D, 0, 0.08, 0, body);
        box(g, W - 0.1, h - 0.4, 0.02, 0, h / 2, -D / 2 + 0.06, inner, false);
        for (let k = 0; k < 4; k++) box(g, W - 0.1, 0.02, D - 0.12, 0, 0.3 + k * 0.38, 0, mat('#6b6f6c', { metalness: 0.5 }), false);
        box(g, W - 0.2, 0.08, 0.01, 0, h - 0.12, D / 2 + 0.005, mat('#c8d7da', { roughness: 0.6 }), false);
      });
      const bottles = paintIndex % 2 ? ['#e0dccf', '#d9c27a', '#9cb6c5'] : ['#5a8a4f', '#b24f3a', '#c2a35a', '#3f5361'];
      for (let k = 0; k < 4; k++) for (let i = 0; i < Math.floor(W / 0.14); i++) {
        const x = -W / 2 + 0.12 + i * 0.14, y = 0.31 + k * 0.38;
        const c = mat(bottles[(i + k) % bottles.length], { roughness: 0.35 });
        cylinder(closed, 0.04, 0.04, 0.24, x, y + 0.12, -0.04, c, 6, false);
        if ((i * 5 + k) % 7 === 0) cylinder(open, 0.04, 0.04, 0.24, x, y + 0.12, -0.04, c, 6, false);
      }
      const dw = (W - 0.1) / 3;
      for (let i = 0; i < 3; i++) {
        const x = -W / 2 + 0.05 + dw * (i + 0.5);
        box(closed, dw - 0.02, h - 0.42, 0.03, x, h / 2 - 0.04, D / 2 - 0.015, glass, false);
        box(closed, 0.03, 0.5, 0.04, x + dw / 2 - 0.08, h / 2, D / 2 + 0.02, mat('#9a9b8f', { metalness: 0.5 }), false);
        if (i === 1) hinged(open, [x - dw / 2, 0.17, D / 2 - 0.015], [0, -1.4, 0], dw - 0.02, h - 0.42, 0.03, [dw / 2, (h - 0.42) / 2, 0], glass, false);
        else box(open, dw - 0.02, h - 0.42, 0.03, x, h / 2 - 0.04, D / 2 - 0.015, glass, false);
      }
      cylinder(open, 0.04, 0.04, 0.24, 0.2, 0.04, D / 2 + 0.35, mat(bottles[0], { roughness: 0.35 }), 6, false).rotation.z = Math.PI / 2;
      return { closed, open, top: h };
    }
    case 'crate': {
      // 보급 상자: 판자 나무 상자와 띠쇠, 찍힌 글씨. 뒤지면 뚜껑을 비스듬히 기대 두고 속의 짚이 보인다.
      const h = 0.7, plank = mat(PALETTE.wood[2], { map: tx.wood, tile: [0.6, 1.2] }), band = mat('#4f4a40', { metalness: 0.4, roughness: 0.6 });
      both(g => {
        box(g, W, h, D, 0, h / 2, 0, plank);
        for (const s of [-1, 1]) box(g, 0.05, h + 0.01, D + 0.01, s * W * 0.35, h / 2, 0, band, false);
        box(g, W * 0.4, 0.14, 0.01, 0, h * 0.55, D / 2 + 0.006, mat('#2f2b24', { roughness: 1 }), false);
      });
      box(closed, W + 0.03, 0.05, D + 0.03, 0, h + 0.025, 0, plank);
      box(open, W - 0.08, 0.02, D - 0.08, 0, h - 0.06, 0, mat('#b49a5a', { roughness: 1 }), false);
      const lid = box(open, W + 0.03, 0.05, D + 0.03, W * 0.15, h * 0.55, -D / 2 - 0.25, plank); lid.rotation.x = 1.2;
      box(open, 0.2, 0.12, 0.16, W * 0.5 + 0.1, 0.06, D * 0.3, mat('#8b8f8a', { roughness: 0.45, metalness: 0.5 }), false).rotation.y = 0.4;
      return { closed, open, top: h + 0.05 };
    }
    case 'toolchest': {
      // 공구 캐비닛: 바퀴 달린 붉은 서랍장(서랍 여섯), 위 상판에 공구. 뒤지면 서랍 둘이 빠져 있다.
      const h = 1.05, red = mat('#7d2e25', { roughness: 0.55, metalness: 0.35 }), handle = mat('#b4b4ab', { metalness: 0.6, roughness: 0.3 });
      both(g => {
        box(g, W, h - 0.1, D - 0.03, 0, 0.1 + (h - 0.1) / 2, -0.015, red);
        box(g, W + 0.03, 0.04, D + 0.02, 0, h + 0.02, 0, mat('#3a3b37', { roughness: 0.6 }));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) cylinder(g, 0.05, 0.05, 0.04, sx * (W / 2 - 0.08), 0.05, sz * (D / 2 - 0.08), mat('#1f1f1d'), 8, false).rotation.z = Math.PI / 2;
        box(g, W * 0.5, 0.03, 0.06, -W * 0.1, h + 0.055, 0, mat('#6f7069', { metalness: 0.6 }), false).rotation.y = 0.3;
      });
      for (let r = 0; r < 6; r++) {
        const y = 0.17 + r * 0.14, pulled = r === 3 || r === 5;
        const draw = (g: T.Group, out: number) => {
          box(g, W - 0.04, 0.12, 0.02, 0, y, D / 2 - 0.01 + out, red);
          box(g, W * 0.6, 0.02, 0.03, 0, y + 0.03, D / 2 + 0.015 + out, handle, false);
        };
        draw(closed, 0);
        if (pulled) { draw(open, D * 0.55); box(open, W - 0.08, 0.1, D * 0.55, 0, y, D / 2 - D * 0.22, dark(), false); } else draw(open, 0);
      }
      return { closed, open, top: h + 0.1 };
    }
    case 'memo': {
      // 쪽지(읽을 거리): 탁자·책상 위(높이 0.76m)의 종이 몇 장과 볼펜. 읽어도 그대로 남는다.
      const y = 0.76;
      both(g => {
        box(g, 0.24, 0.006, 0.3, 0, y + 0.003, 0, mat('#e2dccb', { roughness: 1 }), false).rotation.y = 0.15;
        box(g, 0.22, 0.006, 0.28, 0.05, y + 0.008, 0.03, mat('#d6cfb9', { roughness: 1 }), false).rotation.y = -0.25;
        cylinder(g, 0.006, 0.006, 0.14, -0.04, y + 0.016, 0.02, mat('#2f3e6a', { roughness: 0.5 }), 6, false).rotation.set(Math.PI / 2, 0, 0.6);
      });
      return { closed, open, top: y };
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
    case 'gunrack': {
      // 총기 보관함(10단계): 철망 문을 단 철제 장, 안에 세워 둔 총 실루엣. 뒤지면 문이 열리고 총대 대부분이 비었다.
      const h = 1.9, body = mat('#4d5254', { roughness: 0.5, metalness: 0.45 }), mesh = mat('#8a8f8c', { roughness: 0.4, metalness: 0.6 });
      const gun = mat('#1f2224', { roughness: 0.5, metalness: 0.4 }), stock = mat('#4a3a2c', { roughness: 0.8 });
      both(g => {
        box(g, W, h, 0.04, 0, h / 2, -D / 2 + 0.02, body);
        for (const s of [-1, 1]) box(g, 0.04, h, D, s * (W / 2 - 0.02), h / 2, 0, body);
        box(g, W, 0.05, D, 0, h - 0.025, 0, body);
        box(g, W, 0.3, D, 0, 0.15, 0, body);
        box(g, W - 0.1, 0.05, D * 0.6, 0, 0.32, -0.05, mat('#2c3133', { roughness: 0.8 }), false);
      });
      const n = Math.max(3, Math.floor(W / 0.16));
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + 0.12 + i * ((W - 0.24) / Math.max(1, n - 1));
        const put = (g: T.Group) => { box(g, 0.05, 1.05, 0.05, x, 0.9, -0.05, gun, false); box(g, 0.07, 0.32, 0.1, x, 0.5, -0.04, stock, false); };
        put(closed);
        if (i === n - 1) put(open);
      }
      for (let k = 0; k < 7; k++) box(closed, W - 0.06, 0.012, 0.012, 0, 0.4 + k * 0.22, D / 2 - 0.01, mesh, false);
      for (let k = 0; k < 5; k++) box(closed, 0.012, h - 0.4, 0.012, -W / 2 + 0.04 + k * ((W - 0.08) / 4), 0.2 + (h - 0.4) / 2, D / 2 - 0.01, mesh, false);
      if (locked) box(closed, 0.1, 0.14, 0.05, W / 2 - 0.1, 1.0, D / 2 + 0.02, mat('#8a7a3a', { roughness: 0.4, metalness: 0.6 }), false);
      const door = new T.Group();
      for (let k = 0; k < 7; k++) box(door, W - 0.06, 0.012, 0.012, W / 2, 0.2 + k * 0.22, 0, mesh, false);
      box(door, 0.03, h - 0.4, 0.03, 0.02, (h - 0.4) / 2, 0, body, false);
      box(door, 0.03, h - 0.4, 0.03, W - 0.06, (h - 0.4) / 2, 0, body, false);
      const pivot = new T.Group(); pivot.position.set(-W / 2 + 0.03, 0.3, D / 2 - 0.01); pivot.rotation.y = -1.7; pivot.add(door); open.add(pivot);
      return { closed, open, top: h };
    }
    case 'medcab': {
      // 의약품 장(10단계): 흰 철제 장에 붉은 십자, 유리문 둘. 칸마다 상자와 약병. 뒤지면 문이 열리고 거의 비었다.
      const h = 1.85, body = mat('#c9c8bf', { roughness: 0.45, metalness: 0.2 }), glass = mat(PALETTE.glass, { roughness: 0.12, metalness: 0.35 });
      both(g => {
        box(g, W, h, 0.03, 0, h / 2, -D / 2 + 0.015, body);
        for (const s of [-1, 1]) box(g, 0.03, h, D, s * (W / 2 - 0.015), h / 2, 0, body);
        box(g, W, 0.04, D, 0, h - 0.02, 0, body);
        box(g, W, 0.45, D - 0.03, 0, 0.225, 0.015, body);
        for (const y of [0.85, 1.3]) box(g, W - 0.06, 0.02, D - 0.05, 0, y, 0, body, false);
        box(g, 0.22, 0.06, 0.01, 0, 0.26, D / 2 + 0.01, mat('#a8322a', { roughness: 0.6 }), false);
        box(g, 0.06, 0.22, 0.01, 0, 0.26, D / 2 + 0.01, mat('#a8322a', { roughness: 0.6 }), false);
      });
      const goods = ['#e0dccf', '#d8d2c0', '#9cb6c5', '#c9a99a', '#b8c4a8'];
      for (let y = 0; y < 3; y++) for (let i = 0; i < Math.floor(W / 0.2); i++) {
        const m = mat(goods[(i + y) % 5], { roughness: 0.6 });
        box(closed, 0.14, 0.16, 0.16, -W / 2 + 0.15 + i * 0.2, 0.55 + y * 0.45, -0.02, m, false);
        if ((i + y * 2) % 4 === 0) box(open, 0.14, 0.16, 0.16, -W / 2 + 0.15 + i * 0.2, 0.55 + y * 0.45, -0.02, m, false);
      }
      for (const s of [-1, 1]) {
        box(closed, W / 2 - 0.03, h - 0.5, 0.02, s * W / 4, 0.45 + (h - 0.47) / 2, D / 2 - 0.01, glass, false);
        hinged(open, [s * W / 2, 0.47, D / 2 - 0.01], [0, s * 1.6, 0], W / 2 - 0.03, h - 0.5, 0.02, [-s * (W / 4 - 0.015), (h - 0.5) / 2, 0], glass, false);
      }
      if (locked) box(closed, 0.08, 0.12, 0.04, 0, 1.1, D / 2 + 0.02, mat('#8a7a3a', { roughness: 0.4, metalness: 0.6 }), false);
      box(open, 0.16, 0.05, 0.22, 0.15, 0.03, D / 2 + 0.3, mat(goods[0], { roughness: 0.6 }), false).rotation.y = 0.6;
      return { closed, open, top: h };
    }
    case 'canrack': {
      // 기름통 선반(10단계): 철제 선반 두 칸에 붉은 휘발유 통. 뒤지면 통이 하나 남는다.
      const h = 1.25, frame = mat('#6c7274', { roughness: 0.55, metalness: 0.45 }), red = mat('#7d2e25', { roughness: 0.55, metalness: 0.3 });
      both(g => {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.04, h, 0.04, sx * (W / 2 - 0.02), h / 2, sz * (D / 2 - 0.02), frame);
        for (const y of [0.08, 0.62, h - 0.02]) box(g, W, 0.03, D, 0, y, 0, frame, false);
        box(g, W * 0.4, 0.12, 0.01, 0, h - 0.12, D / 2 + 0.01, mat('#b49a3a', { roughness: 0.6 }), false);
      });
      const n = Math.max(2, Math.floor(W / 0.32));
      for (const y of [0.1, 0.64]) for (let i = 0; i < n; i++) {
        const x = -W / 2 + 0.2 + i * ((W - 0.4) / Math.max(1, n - 1));
        const can = (g: T.Group) => { box(g, 0.26, 0.4, 0.16, x, y + 0.2, 0, red); box(g, 0.05, 0.08, 0.05, x + 0.08, y + 0.44, 0, mat('#3a3b37', { metalness: 0.4 }), false); };
        can(closed);
        if (y === 0.1 && i === 0) can(open);
      }
      return { closed, open, top: h };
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
