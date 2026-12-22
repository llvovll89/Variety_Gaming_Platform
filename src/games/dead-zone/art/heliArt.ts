import * as T from 'three';
import type { Solid } from '../world';
import { box, cylinder, mat, PALETTE, prism } from './kit';

/**
 * 추락한 의무 후송 헬기의 그림(남쪽 숲). 기체(heli)와 끊어진 꼬리(helitail). 바깥 이미지 없이 코드로 짓고 칸마다 합친다.
 * 몸 높이의 그림은 충돌 상자(w·d) 안에 들고, 상자 밖으로 나가는 날개깃은 머리 위(2.6m 넘게)에 있거나 땅에 납작하게 눕힌다.
 */

const OLIVE = '#5c6348', BURNT = '#322c27';
const paint = () => mat(OLIVE, { roughness: 0.65, metalness: 0.25 });
const burnt = () => mat(BURNT, { roughness: 0.95 });
const dark = () => mat('#232524', { roughness: 0.8 });

/** 옆모습 다각형을 두께 t로 뽑은 덩어리. */
function slab(g: T.Object3D, points: [number, number][], t: number, m: T.Material, z = 0) {
  const mesh = new T.Mesh(prism(points, t), m);
  mesh.position.z = z; mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  return mesh;
}

/** 기체: 앞(−x)이 땅에 박혀 기울었다. 남쪽 옆문이 열려 들것이 보이고, 뒤쪽은 불에 탔다. */
export function heli(g: T.Group, s: Solid) {
  const w = s.w ?? 7.4, W = 1.9, hl = w / 2 - 0.35;
  const b = new T.Group(); b.rotation.set(0.07, 0, 0.05); b.position.y = 0.05; g.add(b);
  const p = paint(), k = burnt(), d = dark(), glass = mat(PALETTE.glass, { roughness: 0.15, metalness: 0.4 });
  // 코와 조종석, 가운데 객실(남쪽이 뚫렸다), 탄 뒤쪽
  slab(b, [[-hl, 0.35], [-hl + 0.5, 0.15], [-1.5, 0.15], [-1.5, 2.05], [-2.1, 2], [-hl + 0.55, 1.15], [-hl, 0.85]], W, p);
  slab(b, [[-hl + 0.62, 1.2], [-2.12, 1.96], [-2.02, 1.5], [-hl + 0.95, 1.05]], W + 0.04, glass);
  for (const sz of [-1, 1]) box(b, 0.75, 0.62, 0.05, -1.95, 1.45, sz * (W / 2 + 0.01), glass, false);
  box(b, 2.7, 0.2, W, -0.15, 0.25, 0, d);
  box(b, 2.7, 1.75, 0.12, -0.15, 1.15, -W / 2 + 0.06, p);
  box(b, 2.7, 0.14, W, -0.15, 2.05, 0, p);
  for (const x of [-1.45, 1.15]) box(b, 0.12, 1.8, 0.14, x, 1.15, W / 2 - 0.07, p);
  box(b, 2.5, 1.6, 0.04, -0.15, 1.1, -W / 2 + 0.14, d, false);
  slab(b, [[1.15, 0.2], [2.5, 0.35], [hl, 1.1], [hl, 1.7], [2.3, 2.05], [1.15, 2.1]], W - 0.06, k);
  // 밀려난 옆문(뒤쪽 벽에 걸쳤다)과 붉은 십자, 북쪽 벽·지붕의 십자
  const cross = (parent: T.Object3D, x: number, y: number, z: number, flat: boolean) => {
    const white = mat('#cfcabb', { roughness: 0.85 }), red = mat('#a23a32', { roughness: 0.85 }), t = 0.03;
    if (flat) { box(parent, 1.1, t, 1.1, x, y, z, white, false); box(parent, 0.8, t, 0.26, x, y + 0.02, z, red, false); box(parent, 0.26, t, 0.8, x, y + 0.021, z, red, false); }
    else { box(parent, 0.9, 0.9, t, x, y, z, white, false); box(parent, 0.66, 0.2, t, x, y, z + 0.02, red, false); box(parent, 0.2, 0.66, t, x, y, z + 0.021, red, false); }
  };
  const door = new T.Group(); door.position.set(1.75, 1.15, W / 2 + 0.06); door.rotation.z = -0.12; b.add(door);
  box(door, 1.3, 1.6, 0.07, 0, 0, 0, p); cross(door, 0, 0.05, 0.05, false);
  // 객실 안: 들것(담요)과 벤치
  box(b, 1.9, 0.06, 0.55, -0.1, 0.62, 0.25, mat('#8d8a78', { roughness: 0.95 }), false);
  box(b, 1.1, 0.12, 0.5, 0.15, 0.7, 0.25, mat('#6e3d32', { roughness: 1 }), false);
  for (const x of [-0.95, 0.75]) box(b, 0.05, 0.3, 0.5, x, 0.45, 0.25, d, false);
  box(b, 2.3, 0.1, 0.4, -0.15, 0.7, -0.55, mat('#4b4a3c', { roughness: 1 }), false);
  // 지붕 엔진부와 배기구, 주 회전축
  slab(b, [[-1.2, 2.1], [2.1, 2.1], [1.8, 2.5], [-0.7, 2.55]], 1.25, k);
  cross(b, -0.75, 2.14, 0, true);
  for (const sz of [-1, 1]) { const e = cylinder(b, 0.17, 0.2, 0.6, 1.9, 2.3, sz * 0.45, d, 8); e.rotation.z = Math.PI / 2; }
  cylinder(b, 0.11, 0.14, 0.42, 0.4, 2.7, 0, d, 8);
  box(b, 0.55, 0.12, 0.55, 0.4, 2.88, 0, d);
  // 남은 날개깃 둘(머리 위로 길게)과 밑동만 남은 하나
  const blade = mat('#4a4d49', { roughness: 0.7, metalness: 0.2 }), tip = mat('#c9b45a', { roughness: 0.7 });
  for (const [a, l, droop] of [[2.75, 4.6, 0.02], [-0.5, 4.2, 0.03], [1.1, 0.9, 0.2]]) {
    const arm = new T.Group(); arm.position.set(0.4, 2.98, 0); arm.rotation.set(0, a, -droop); b.add(arm);
    box(arm, l, 0.05, 0.38, l / 2, 0, 0, blade);
    if (l > 2) box(arm, 0.35, 0.055, 0.385, l - 0.4, 0, 0, tip, false);
  }
  // 꺾인 활주부(스키드): 남쪽 것만 보인다
  for (const sz of [-1, 1]) { box(g, 3.9, 0.09, 0.09, -0.4, 0.06, sz * 1.25, d); for (const x of [-1.4, 0.7]) { const l = box(g, 0.07, 0.5, 0.07, x, 0.22, sz * 1.12, d, false); l.rotation.x = -sz * 0.55; } }
  // 떨어져 나간 날개깃(땅에 납작하게)
  for (const [x, z, a, l] of [[2.6, 4.4, 0.35, 4.6]]) { const r = box(g, l, 0.05, 0.4, x, 0.05, z, blade); r.rotation.y = a; }
}

/** 끊어진 꼬리: 서쪽(−x) 끝은 찢어져 탔고, 동쪽 끝에 수직 날개와 꼬리 회전날개가 섰다. */
export function helitail(g: T.Group, s: Solid) {
  const w = s.w ?? 6, h = s.h ?? 2.4, hl = w / 2;
  const t = new T.Group(); t.rotation.x = 0.06; g.add(t);
  const p = paint(), k = burnt(), d = dark();
  slab(t, [[-hl + 0.7, 0.12], [hl - 0.5, 0.42], [hl - 0.5, 0.78], [-hl + 0.7, 0.92]], 0.62, p);
  slab(t, [[-hl + 0.05, 0.3], [-hl + 0.75, 0.1], [-hl + 0.75, 0.94], [-hl + 0.3, 0.7]], 0.56, k);
  box(t, 0.35, 0.66, 0.64, 0.4, 0.55, 0, mat('#c9b45a', { roughness: 0.7 }), false);
  slab(t, [[hl - 1.9, 0.6], [hl - 0.45, 0.45], [hl - 0.05, h], [hl - 0.85, h]], 0.15, p);
  slab(t, [[hl - 1.02, h - 0.42], [hl - 0.15, h - 0.42], [hl - 0.05, h + 0.01], [hl - 0.85, h + 0.01]], 0.17, mat('#a23a32', { roughness: 0.85 }));
  box(t, 0.9, 0.07, 1.3, hl - 2, 0.74, 0, p);
  // 꼬리 회전날개(수직 날개 남쪽 면): 두 짝 중 하나는 휘었다
  const hub = cylinder(t, 0.1, 0.1, 0.2, hl - 0.6, h - 0.75, 0.16, d, 8); hub.rotation.x = Math.PI / 2;
  for (const [a, l] of [[-0.5, 0.75], [1.6, 0.5], [2.7, 0.8]]) { const m = box(t, 0.14, l, 0.03, hl - 0.6 + Math.sin(a) * l * 0.5, h - 0.75 + Math.cos(a) * l * 0.5, 0.25, mat('#8a8d86', { roughness: 0.6, metalness: 0.3 }), false); m.rotation.z = -a; }
}

/** 정적으로 그리는 추락 현장 물체(scene.ts의 buildSolid가 여기로 보낸다). */
export function heliProp(g: T.Group, s: Solid) {
  if (s.kind === 'heli') heli(g, s);
  else if (s.kind === 'helitail') helitail(g, s);
}
