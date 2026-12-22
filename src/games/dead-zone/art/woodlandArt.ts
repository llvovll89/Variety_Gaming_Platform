import * as T from 'three';
import type { Solid } from '../world';
import type { BuildingTextures } from './buildings';
import { box, cylinder, mat, prism } from './kit';

/**
 * 14단계 서부 숲 외곽의 그림: 교회 본당, 첨탑(랜드마크), 묘비, 구호 텐트. 바깥 이미지 없이 코드로 짓고, 다른 정적 물체처럼
 * 칸마다 합친다(scene.ts). 교회는 흰 회벽과 이끼 낀 돌 밑동, 짙은 슬레이트 지붕이다. 카메라가 남동쪽에서 보므로 창과 문은
 * 남쪽(+z)·동쪽(+x) 면에 둔다.
 */

const plaster = (tx: BuildingTextures) => mat('#d9d4c5', { map: tx.plaster, tile: [3, 2] });
const stone = (tx: BuildingTextures) => mat('#8b8a80', { map: tx.concrete, tile: [1.4, 1.4] });
const slate = (tx: BuildingTextures) => mat('#3e4347', { map: tx.shingles, tile: [3, 2] });
const glassOf = (k: number) => mat(['#3a4a5e', '#5a3a3e', '#3e5446', '#4a4532'][k % 4], { roughness: 0.25, metalness: 0.3 });
const darkWood = (tx: BuildingTextures) => mat('#4a3426', { map: tx.wood, tile: [0.6, 1.4] });

/** 뾰족한 창 하나(z 면에 붙는다): 유리 판과 위의 삼각 머리, 돌 테두리. 깨진 창은 판자를 덧댔다. */
function lancet(g: T.Object3D, tx: BuildingTextures, x: number, y: number, z: number, w: number, h: number, k: number, boarded: boolean) {
  const frame = stone(tx);
  box(g, w + 0.2, h + 0.2, 0.08, x, y + h / 2, z, frame, false);
  box(g, w, h, 0.1, x, y + h / 2, z + 0.01, glassOf(k), false);
  const head = new T.Mesh(prism([[-w / 2 - 0.1, 0], [0, w * 0.7], [w / 2 + 0.1, 0]], 0.1), frame);
  head.position.set(x, y + h + 0.1, z); g.add(head);
  if (boarded) for (const dy of [0.35, 0.95]) { const p = box(g, w + 0.3, 0.16, 0.05, x, y + h * dy, z + 0.07, darkWood(tx), false); p.rotation.z = dy > 0.5 ? 0.12 : -0.08; }
}

/**
 * 교회 본당(들어갈 수 없다, 실내는 아직 없다): 돌 밑동, 흰 회벽, 가파른 박공지붕(용마루 x 방향), 남북 벽의 뾰족창과 버팀벽,
 * 서쪽 끝의 반원 제단(앱스)과 둥근 창, 남쪽 가운데 칸의 옆문(문짝을 열면 뒤질 곳 그림이 덮는다). 동쪽 끝은 첨탑(steeple)이 붙는다.
 * 충돌 상자(w·d) 안에 다 들어간다: 앱스는 상자 서쪽 끝까지(CHURCH_APSE), 버팀벽은 남북 끝까지(CHURCH_BUTTRESS) 나온다.
 */
export const CHURCH_APSE = 2.6;
export const CHURCH_BUTTRESS = 0.4;
export function church(root: T.Group, tx: BuildingTextures, s: Solid) {
  // 본당 벽은 앱스·버팀벽 몫을 뺀 길이·폭이고, 앱스 몫의 반만큼 동쪽으로 옮겨 선다.
  const w = (s.w ?? 18.6) - CHURCH_APSE, d = (s.d ?? 9.8) - CHURCH_BUTTRESS * 2, top = s.h ?? 8, wallH = 4.8, plinth = 0.7;
  const g = new T.Group(); g.position.x = CHURCH_APSE / 2; root.add(g);
  const wall = plaster(tx), base = stone(tx), roof = slate(tx);
  box(g, w + 0.2, plinth, d + 0.2, 0, plinth / 2, 0, base);
  box(g, w, wallH - plinth, d, 0, plinth + (wallH - plinth) / 2, 0, wall);
  // 박공 끝벽(서쪽만, 동쪽은 첨탑에 붙는다)과 지붕 두 장
  const rise = top - wallH, half = d / 2 + 0.45;
  const gable = new T.Mesh(prism([[-d / 2, 0], [0, rise], [d / 2, 0]], 0.12), wall);
  gable.rotation.y = Math.PI / 2; gable.position.set(-w / 2 + 0.06, wallH, 0); gable.castShadow = true; gable.receiveShadow = true; g.add(gable);
  const east = new T.Mesh(prism([[-d / 2, 0], [0, rise], [d / 2, 0]], 0.12), wall);
  east.rotation.y = Math.PI / 2; east.position.set(w / 2 - 0.06, wallH, 0); g.add(east);
  for (const sz of [-1, 1]) {
    const len = Math.hypot(half, rise + 0.1);
    const panel = box(g, w + 0.5, 0.14, len, 0, wallH + rise / 2, sz * half / 2, roof);
    panel.rotation.x = sz * Math.atan2(rise + 0.1, half);
  }
  box(g, w + 0.5, 0.16, 0.2, 0, top + 0.08, 0, mat('#2c3033', { roughness: 0.7 }), false);
  // 서쪽 반원 제단과 원뿔 지붕, 박공의 둥근 창
  const ar = CHURCH_APSE;
  cylinder(g, ar - 0.1, ar - 0.1, wallH - 0.6, -w / 2, (wallH - 0.6) / 2, 0, wall, 12);
  cylinder(g, ar, ar, plinth, -w / 2, plinth / 2, 0, base, 12);
  const cap = cylinder(g, 0.2, ar + 0.15, 1.8, -w / 2, wallH - 0.6 + 0.9, 0, roof, 12); cap.castShadow = true;
  const rose = cylinder(g, 0.7, 0.7, 0.1, -w / 2 - 0.02, wallH + rise * 0.4, 0, glassOf(1), 12, false); rose.rotation.z = Math.PI / 2;
  // 남북 벽: 버팀벽 사이 뾰족창 넷(몇 개는 판자로 막았다)
  const bays = 4, step = (w - 2) / bays;
  for (const sz of [-1, 1]) {
    for (let i = 0; i <= bays; i++) {
      const x = -w / 2 + 1 + i * step;
      const bt = CHURCH_BUTTRESS;
      box(g, 0.5, wallH - 1, bt + 0.1, x, (wallH - 1) / 2, sz * (d / 2 + bt / 2 - 0.05), base);
      const sl = box(g, 0.5, 0.8, bt, x, wallH - 1.3, sz * (d / 2 + bt / 2 - 0.1), base, false); sl.rotation.x = sz * 0.5;
    }
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + 1 + (i + 0.5) * step;
      // 옆문(남쪽 셋째 칸): 돌 테두리와 뾰족 머리, 닫힌 나무 문짝. 열면 뒤질 곳 그림(art/loot.ts)이 젖힌 문짝과 어두운 속을 덮는다.
      if (sz > 0 && i === 2) {
        // 문짝은 벽에 바짝 붙여(앞면 +0.03) 연 문의 어두운 속(+0.045~)이 그 앞을 덮게 한다. 테두리는 문 구멍(폭 0.96) 밖에만.
        const fz = d / 2;
        box(g, 1.0, 2.1, 0.06, x, 1.05, fz, darkWood(tx), false);
        for (const sx of [-1, 1]) box(g, 0.2, 2.3, 0.12, x + sx * 0.62, 1.15, fz + 0.04, base, false);
        const head = new T.Mesh(prism([[-0.72, 0], [0, 0.6], [0.72, 0]], 0.12), base);
        head.position.set(x, 2.15, fz + 0.04); g.add(head);
        continue;
      }
      const win = new T.Group(); win.position.set(0, 0, sz * (d / 2 + 0.02)); if (sz < 0) win.rotation.y = Math.PI; g.add(win);
      lancet(win, tx, sz > 0 ? x : -x, 1.6, 0, 0.9, 2.1, i + (sz > 0 ? 0 : 2), (i + (sz > 0 ? 1 : 0)) % 3 === 0);
    }
  }
}

/**
 * 교회 첨탑(랜드마크, 높이 h): 돌 밑동, 흰 네모 탑(12m), 처마 띠, 사방이 뚫린 종루와 종, 네모 뾰족 지붕, 꼭대기 십자가.
 * 동쪽 면(+x)이 정문(두 짝 나무문과 돌계단, 위에 둥근 창)이다. 충돌 상자는 계단까지 덮는다: 탑은 상자 서쪽에 붙어 서고
 * 동쪽 STEEPLE_STEPS m가 계단이다.
 */
export const STEEPLE_STEPS = 0.6;
export function steeple(root: T.Group, tx: BuildingTextures, s: Solid) {
  const g = new T.Group(); g.position.x = -STEEPLE_STEPS / 2; root.add(g);
  const w = (s.d ?? 4) - 0.3, H = s.h ?? 19, tower = 12, belfry = 2.8, spireH = H - tower - belfry - 1.2;
  const wall = plaster(tx), base = stone(tx), roof = slate(tx), dark = mat('#2a2826', { roughness: 0.8 });
  box(g, w + 0.3, 1, w + 0.3, 0, 0.5, 0, base);
  box(g, w, tower - 1, w, 0, 1 + (tower - 1) / 2, 0, wall);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(g, 0.35, tower - 1, 0.35, sx * (w / 2 - 0.05), 1 + (tower - 1) / 2, sz * (w / 2 - 0.05), base, false);
  box(g, w + 0.4, 0.35, w + 0.4, 0, tower + 0.17, 0, base);
  // 종루: 기둥 넷과 어두운 안, 종, 위 처마
  const bw = w - 0.5, by = tower + 0.35;
  box(g, bw - 0.6, belfry, bw - 0.6, 0, by + belfry / 2, 0, dark, false);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(g, 0.6, belfry, 0.6, sx * (bw / 2 - 0.3), by + belfry / 2, sz * (bw / 2 - 0.3), wall);
  for (const sx of [-1, 1]) { box(g, bw, 0.5, 0.25, 0, by + belfry - 0.25, sx * (bw / 2 - 0.12), wall); box(g, 0.25, 0.5, bw, sx * (bw / 2 - 0.12), by + belfry - 0.25, 0, wall); }
  cylinder(g, 0.25, 0.6, 1, 0, by + belfry - 1.1, 0, mat('#6d5a35', { roughness: 0.45, metalness: 0.6 }), 10, false);
  box(g, w + 0.2, 0.3, w + 0.2, 0, by + belfry + 0.15, 0, base);
  // 뾰족 지붕(네모)과 십자가
  const spire = new T.Mesh(new T.ConeGeometry((w * 0.75) * Math.SQRT2 / 2, spireH, 4, 1), roof);
  spire.rotation.y = Math.PI / 4; spire.position.y = by + belfry + 0.3 + spireH / 2; spire.castShadow = true; spire.receiveShadow = true; g.add(spire);
  const cy = by + belfry + 0.3 + spireH, iron = mat('#2d2f30', { roughness: 0.5, metalness: 0.6 });
  box(g, 0.12, 1.2, 0.12, 0, cy + 0.5, 0, iron);
  box(g, 0.12, 0.12, 0.7, 0, cy + 0.75, 0, iron, false);
  // 정문(동쪽): 돌계단, 두 짝 나무문, 뾰족 머리, 위의 둥근 창과 시계 자리
  const fx = w / 2;
  box(g, STEEPLE_STEPS, 0.3, 2.6, fx + STEEPLE_STEPS / 2, 0.15, 0, base);
  box(g, 0.45, 0.3, 2.2, fx + 0.225, 0.45, 0, base);
  box(g, 0.08, 2.6, 1.8, fx + 0.03, 1.9, 0, darkWood(tx), false);
  box(g, 0.1, 2.6, 0.06, fx + 0.06, 1.9, 0, dark, false);
  const arch = new T.Mesh(prism([[-1.1, 0], [0, 0.9], [1.1, 0]], 0.12), base);
  arch.rotation.y = Math.PI / 2; arch.position.set(fx + 0.04, 3.2, 0); g.add(arch);
  const rose = cylinder(g, 0.65, 0.65, 0.1, fx + 0.03, 6.6, 0, glassOf(0), 12, false); rose.rotation.z = Math.PI / 2;
  const ring = cylinder(g, 0.8, 0.8, 0.06, fx + 0.01, 6.6, 0, base, 12, false); ring.rotation.z = Math.PI / 2;
  const clock = cylinder(g, 0.75, 0.75, 0.1, fx + 0.03, 10, 0, mat('#cfc8b4', { roughness: 0.6 }), 14, false); clock.rotation.z = Math.PI / 2;
  for (const [a, l] of [[0.3, 0.5], [2.1, 0.35]] as const) { const hand = box(g, 0.04, l, 0.05, fx + 0.09, 10 + Math.cos(a) * l / 2, Math.sin(a) * l / 2, iron, false); hand.rotation.x = a; }
  // 남쪽 면의 좁은 창 둘
  const south = new T.Group(); south.position.set(0, 0, w / 2 + 0.02); g.add(south);
  lancet(south, tx, 0, 4.2, 0, 0.6, 1.4, 2, false);
  lancet(south, tx, 0, 8, 0, 0.6, 1.4, 3, true);
}

/** 묘비: 0 둥근 비석, 1 십자가, 2 낮은 비석과 앞의 평판, 3 뒤로 기운 비석. 이끼 낀 돌. skew만큼 돌아 섰다. */
export function grave(g: T.Group, tx: BuildingTextures, s: Solid) {
  const v = s.variant ?? 0, h = s.h ?? 1;
  const t = new T.Group(); t.rotation.y = s.skew ?? 0; g.add(t);
  const rock = mat(v % 2 ? '#7f8079' : '#94938a', { map: tx.concrete, tile: [0.4, 0.4] }), moss = mat('#56613f', { roughness: 1 });
  if (v === 1) {
    box(t, 0.5, 0.2, 0.3, 0, 0.1, 0, rock);
    box(t, 0.16, h + 0.1, 0.14, 0, 0.2 + (h + 0.1) / 2, 0, rock);
    box(t, 0.62, 0.15, 0.14, 0, h * 0.78, 0, rock);
    return;
  }
  const stoneH = v === 2 ? h * 0.55 : h * 0.75;
  const head = new T.Group(); if (v === 3) { head.rotation.x = -0.28; head.position.z = -0.05; } t.add(head);
  box(head, 0.7, stoneH, 0.16, 0, stoneH / 2, 0, rock);
  if (v !== 2) { const top = cylinder(head, 0.35, 0.35, 0.16, 0, stoneH, 0, rock, 10); top.rotation.x = Math.PI / 2; }
  box(head, 0.72, 0.12, 0.18, 0, 0.06, 0, moss, false);
  box(t, 0.8, 0.1, 0.3, 0, 0.05, 0, rock, false);
  if (v === 2) box(t, 0.66, 0.08, 1.4, 0, 0.04, 0.85, rock, false);
}

/**
 * 구호 텐트(tent variant 4·5): 흰 벽 천막과 박공 천 지붕, 옆면과 지붕의 붉은 십자, 앞(+x 끝) 입구 자락, 당김줄.
 * 5는 무너진 텐트: 한쪽 기둥이 꺾여 지붕이 내려앉았다.
 */
export function reliefTent(g: T.Group, s: Solid) {
  const w = s.w ?? 4.4, d = s.d ?? 3, h = s.h ?? 2.4, along = w >= d, len = Math.max(w, d), wid = Math.min(w, d);
  const canvas = mat('#d6d2c3', { roughness: 0.95 }), red = mat('#a23a32', { roughness: 0.9 }), pole = mat('#6b6d68', { metalness: 0.4 });
  const t = new T.Group(); t.rotation.y = along ? 0 : Math.PI / 2; g.add(t);
  const wallH = h * 0.55, rise = h - wallH;
  if ((s.variant ?? 4) === 5) {
    // 무너진 텐트: 서 있는 뒤쪽 벽 조각, 기울어 내려앉은 지붕 천, 꺾인 기둥
    box(t, len * 0.4, wallH, 0.05, -len * 0.3, wallH / 2, -wid / 2, canvas);
    const roof = box(t, len, 0.05, wid * 1.1, 0, wallH * 0.55, 0, canvas); roof.rotation.z = 0.22; roof.rotation.x = 0.12;
    const crossAt = (x: number) => { const a = box(t, 0.9, 0.06, 0.25, x, wallH * 0.62, 0.05, red, false); a.rotation.z = 0.22; const b = box(t, 0.25, 0.06, 0.9, x, wallH * 0.62, 0.05, red, false); b.rotation.z = 0.22; };
    crossAt(-0.3);
    const p = box(t, 0.07, h, 0.07, len / 2 - 0.3, h * 0.35, wid * 0.3, pole, false); p.rotation.z = 0.9;
    box(t, 0.07, wallH, 0.07, -len / 2 + 0.1, wallH / 2, -wid / 2 + 0.1, pole, false);
    return;
  }
  box(t, len, wallH, wid, 0, wallH / 2, 0, canvas);
  const roofM = new T.Mesh(prism([[-wid / 2 - 0.15, 0], [0, rise], [wid / 2 + 0.15, 0]], len + 0.2), canvas);
  roofM.rotation.y = Math.PI / 2; roofM.position.y = wallH; roofM.castShadow = roofM.receiveShadow = true; t.add(roofM);
  // 붉은 십자: 남쪽(+z) 옆면 가운데와 지붕 남쪽 면
  box(t, 1, 0.28, 0.03, 0, wallH * 0.55, wid / 2 + 0.01, red, false);
  box(t, 0.28, 1, 0.03, 0, wallH * 0.55, wid / 2 + 0.01, red, false);
  const slope = Math.atan2(rise, wid / 2 + 0.15), mid = (wid / 2 + 0.15) / 2;
  const rc = new T.Group(); rc.position.set(0, wallH + rise / 2 + 0.03, mid); rc.rotation.x = slope; t.add(rc);
  box(rc, 1, 0.02, 0.28, 0, 0, 0, red, false); box(rc, 0.28, 0.02, 0.9, 0, 0, 0, red, false);
  // 입구(+x 끝): 어두운 안과 걷어 올린 자락
  box(t, 0.03, wallH * 0.95, wid * 0.4, len / 2 + 0.01, wallH * 0.48, 0, mat('#2d2a25'), false);
  const flap = box(t, 0.04, wallH * 0.8, wid * 0.22, len / 2 + 0.05, wallH * 0.55, wid * 0.3, canvas, false); flap.rotation.y = 0.5;
  // 당김줄과 말뚝(긴 쪽)
  for (const sz of [-1, 1]) for (const sx of [-0.35, 0.35]) {
    const rope = box(t, 0.02, 0.02, 1.2, sx * len, wallH * 0.6, sz * (wid / 2 + 0.45), mat('#8a8572'), false); rope.rotation.x = sz * 0.95;
  }
}

/** 정적으로 그리는 서부 숲 외곽 물체(scene.ts의 buildSolid가 여기로 보낸다). 구호 텐트는 tent 그림이 부른다. */
export function woodlandProp(g: T.Group, tx: BuildingTextures, s: Solid) {
  if (s.kind === 'church') church(g, tx, s);
  else if (s.kind === 'steeple') steeple(g, tx, s);
  else if (s.kind === 'grave') grave(g, tx, s);
}
