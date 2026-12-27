import * as T from 'three';
import { BUILDINGS, WALL, type BuildingDef, type WallLine } from '../interiors';
import { L } from '../lang';
import type { Roof } from '../regionWorld';
import { seeded, type Solid } from '../world';
import { doorway, flatRoof, gableRoof, onWall, windowUnit, type BuildingTextures, type Side, type WindowState } from './buildings';
import { box, cylinder, mat, PALETTE, prism } from './kit';
import { chainLink, clearLabels, labelTexture } from './textures';
import { reliefTent } from './woodlandArt';

/**
 * 10단계: 새 지역의 바깥 그림. 반쯤 낮은 폴리곤(도형 조립, 납작한 면), 바래고 탁한 색. 이미지 파일 없이 모두 코드로 짓는다.
 *
 * 건물 겉모습은 실내 데이터(interiors.ts의 BuildingDef)에서 창·문·셔터 자리를 읽어 만든다. 바깥 벽 위의 창은 실내와
 * 같은 자리·폭·높이로, 출입문은 문간(문짝은 art/interior.ts의 ExteriorDoors)으로, 막힌 비상문은 판자 덧댄 철문으로.
 * 그래서 평면을 고치면 겉모습도 저절로 맞는다. 건물마다 다른 것(벽 색·지붕·간판·덧붙임)은 STYLE 표에 있다.
 */

export type RegionBuildingKind = 'garage' | 'lodge' | 'market' | 'police' | 'hospital' | 'barracks' | 'lab' | 'autoshop';
export const REGION_BUILDING_KINDS: readonly RegionBuildingKind[] = ['garage', 'lodge', 'market', 'police', 'hospital', 'barracks', 'lab', 'autoshop'];

interface Style {
  wall: string; base: string; trim: string; roofColor: string;
  /** 벽 위쪽 띠(경찰서 청색, 마트 회청색 등). */
  band?: string;
  roof: 'flat' | 'gable' | 'metal';
  /** 바깥벽의 결(42단계): 판자, 미장, 외장 패널, 콘크리트 블록, 벽돌 허리벽이 있는 미장. 건물의 쓰임이 멀리서도 갈리게 한다. */
  skin: 'siding' | 'stucco' | 'cladding' | 'block';
  /** 아래 1.3m를 벽돌로 쌓았다. */
  brick?: boolean;
  sign: { text: string; bg: string; fg: string; w: number; stripes?: boolean };
  /** 2층 창 줄(병원). */
  storeys?: number;
}

const STYLE: Record<RegionBuildingKind, Style> = {
  garage: { skin: 'block', wall: '#b3ad9e', base: '#6f6c64', band: '#7d3d2e', trim: '#3f4a44', roof: 'flat', roofColor: '#a29e92', sign: { text: L('정비 편의점', 'Garage & Mart'), bg: '#d2c7a4', fg: '#6b2f24', w: 6 } },
  lodge: { wall: '#8a7660', base: '#5a4b3d', trim: '#3b3a35', roof: 'gable', roofColor: '#4a3f38', skin: 'siding', sign: { text: L('관리동', 'Lodge'), bg: '#6a5946', fg: '#e0d6bd', w: 2.6 } },
  market: { skin: 'cladding', wall: '#bdb8aa', base: '#76736b', band: '#3f5361', trim: '#3b4246', roof: 'flat', roofColor: '#a8a497', sign: { text: L('대형 마트', 'Supermarket'), bg: '#d9d6cc', fg: '#2f4a5c', w: 9 } },
  police: { skin: 'stucco', brick: true, wall: '#a9aca6', base: '#5f6466', band: '#2f4a6a', trim: '#2f3436', roof: 'flat', roofColor: '#9a9d97', sign: { text: L('경찰서', 'Police station'), bg: '#2f4a6a', fg: '#e4e6e0', w: 5 } },
  hospital: { skin: 'cladding', wall: '#c8c6bc', base: '#7d7a72', band: '#8a8d88', trim: '#4a4e4f', roof: 'flat', roofColor: '#aaa69a', storeys: 2, sign: { text: L('병원', 'Hospital'), bg: '#d9d8cf', fg: '#8c2f26', w: 4 } },
  barracks: { skin: 'block', wall: '#7e8268', base: '#55584a', trim: '#3a3d33', roof: 'metal', roofColor: '#4d5240', sign: { text: L('제3 보급대', '3rd Supply Unit'), bg: '#4b5233', fg: '#d8d2b0', w: 4 } },
  lab: { skin: 'cladding', wall: '#d2d3cc', base: '#86898a', band: '#2b3436', trim: '#3f4446', roof: 'flat', roofColor: '#b3b4ad', sign: { text: L('생명과학 연구동', 'Life Science Lab'), bg: '#e1e2dc', fg: '#2b3436', w: 7, stripes: true } },
  autoshop: { skin: 'stucco', wall: '#a8a291', base: '#5d5a53', band: '#b08a34', trim: '#3a3d3b', roof: 'flat', roofColor: '#96928a', sign: { text: L('자동차 정비', 'Auto Repair'), bg: '#b08a34', fg: '#23231f', w: 5 } },
};

/** 실내 바닥 높이와 같은 문턱(문짝 기본값 exteriorSpec의 y와 같다). */
const SILL = 0.2;

/** 바깥 벽 위의 열린 자리: 그 벽 면과 벽을 따라 잰 자리. */
function outerSide(def: BuildingDef, line: WallLine): Side | null {
  const hw = def.w / 2, hd = def.d / 2, eps = 0.01;
  if (line.z0 === line.z1) return Math.abs(line.z0 - hd) < eps ? 'S' : Math.abs(line.z0 + hd) < eps ? 'N' : null;
  return Math.abs(line.x0 - hw) < eps ? 'E' : Math.abs(line.x0 + hw) < eps ? 'W' : null;
}

/** 간판 재질과 철망 재질은 한 번 만들어 나눠 쓴다(장면을 버릴 때 clearRegionArt로 비운다). */
const boards = new Map<T.Texture, T.MeshStandardMaterial>();
let linkMaterial: T.MeshStandardMaterial | null = null;
export function clearRegionArt() { boards.clear(); linkMaterial = null; clearLabels(); }

function signBoard(parent: T.Object3D, text: string, bg: string, fg: string, w: number, h: number, stripes = false) {
  const map = labelTexture(text, bg, fg, stripes);
  let material = boards.get(map);
  if (!material) { material = new T.MeshStandardMaterial({ map, roughness: 0.9 }); boards.set(map, material); }
  const plane = new T.Mesh(new T.PlaneGeometry(w, h), material);
  plane.position.z = 0.07;
  parent.add(plane);
  box(parent, w + 0.16, h + 0.14, 0.1, 0, 0, 0, mat('#3a3b37', { metalness: 0.3, roughness: 0.6 }), false);
}

/** 지역 건물 하나(s.kind가 실내 건물 ID). 실내 데이터가 없으면(시험용 월드) 상자만. */
export function regionBuilding(g: T.Group, tx: BuildingTextures, s: Solid) {
  const kind = s.kind as RegionBuildingKind, st = STYLE[kind];
  const def = BUILDINGS.find(b => b.id === kind);
  const w = s.w ?? 10, d = s.d ?? 8, h = s.h ?? 4;
  const rand = seeded(Math.round(s.x * 13 + s.z * 7));
  const tiles: Record<Style['skin'], [number, number]> = { siding: [3, 3.2], stucco: [2.4, 2.4], cladding: kind === 'lab' ? [3, 1.5] : [2.4, 1.2], block: [0.8, 0.4] };
  const wallMat = mat(st.wall, { map: tx[st.skin], tile: tiles[st.skin] });
  const eave = st.roof === 'flat' ? h : h - (st.roof === 'gable' ? 1.4 : 1.0);
  box(g, w + 0.14, SILL, d + 0.14, 0, SILL / 2, 0, mat(PALETTE.foundation, { map: tx.concrete, tile: [1.5, 1.5] }));
  box(g, w, eave - SILL, d, 0, SILL + (eave - SILL) / 2, 0, wallMat);
  box(g, w + 0.04, 0.7, d + 0.04, 0, SILL + 0.35, 0, mat(st.base, { map: tx.stucco, tile: [2.4, 2.4] }));
  if (st.brick) box(g, w + 0.03, 1.3, d + 0.03, 0, SILL + 0.65, 0, mat('#ffffff', { map: tx.brick, tile: [1.2, 0.6] }));
  if (st.band) box(g, w + 0.06, 0.32, d + 0.06, 0, eave - 0.55, 0, mat(st.band, { roughness: 0.7 }), false);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(g, 0.18, eave, 0.18, sx * w / 2, eave / 2, sz * d / 2, mat(st.base, { roughness: 0.8 }), false);

  // 창·문·셔터: 실내 데이터의 바깥 벽에서 읽는다.
  if (def) {
    for (const line of def.walls) {
      const side = outerSide(def, line);
      if (!side) continue;
      for (const o of line.open ?? []) {
        if (o.window) {
          const wide = o.w >= 1.8, bottom = wide ? 0.45 : 0.9, top = 2.1;
          // 밑단(0.02m)과 벽돌 띠(0.015m)보다 앞에 달아, 창 아래쪽이 그 뒤로 묻히지 않게 한다.
          const unit = onWall(g, w, d, side, o.at, SILL + (bottom + top) / 2);
          unit.translateZ(0.02);
          windowUnit(unit, tx, o.window as WindowState, st.trim, o.w, top - bottom, st.skin === 'siding', rand);
          // 위층 창 줄(병원): 같은 자리 위에, 몇 개는 깨졌다.
          for (let k = 1; k < (st.storeys ?? 1); k++) {
            const state: WindowState = rand() < 0.3 ? 'broken' : rand() < 0.15 ? 'boarded' : 'glass';
            windowUnit(onWall(g, w, d, side, o.at, SILL + 3.3 * k + 1.5), tx, state, st.trim, Math.min(o.w, 1.6), 1.2, false, rand);
          }
        } else if (o.shutter) {
          const unit = onWall(g, w, d, side, o.at, SILL);
          box(unit, o.w, 2.6, 0.06, 0, 1.3, 0, mat('#6e7373', { roughness: 0.6, metalness: 0.45 }), false);
          for (let y = 0.15; y < 2.6; y += 0.22) box(unit, o.w, 0.03, 0.08, 0, y, 0.01, mat('#575c5c', { metalness: 0.5 }), false);
          box(unit, o.w + 0.3, 0.4, 0.36, 0, 2.8, 0.14, mat('#5a5f60', { metalness: 0.5, roughness: 0.5 }));
          box(unit, o.w * 0.4, 0.5, 0.02, -o.w * 0.2, 0.7, 0.05, mat(PALETTE.rust, { roughness: 0.9 }), false);
        } else if (o.door) {
          const door = def.doors.find(x => x.id === o.door);
          const metal = !!(door?.metal || def.art?.metal);
          const unit = onWall(g, w, d, side, o.at, SILL);
          doorway(unit, o.w, WALL.doorH + 0.1, st.trim, metal);
          if (door?.entrance) {
            // 출입문 앞 디딤판과 문 위 갓등(꺼져 있다)
            box(g, o.w + 0.8, SILL, 0.7, o.at, SILL / 2, d / 2 + 0.35, mat(PALETTE.foundation, { map: tx.concrete, tile: [1.5, 1.5] }));
            box(unit, 0.3, 0.14, 0.26, 0, WALL.doorH + 0.45, 0.16, mat('#3b3c37', { metalness: 0.4 }), false);
          } else {
            // 막힌 비상문: 닫힌 철문 위에 판자를 엇갈려 박았다.
            box(unit, o.w - 0.04, WALL.doorH - 0.02, 0.05, 0, WALL.doorH / 2, 0.02, mat('#5f6566', { roughness: 0.55, metalness: 0.4 }), false);
            for (const [y, r] of [[0.6, 0.15], [1.3, -0.12], [1.8, 0.1]] as const) box(unit, o.w + 0.4, 0.16, 0.04, 0, y, 0.08, mat(PALETTE.board, { map: tx.wood, tile: [1, 1] }), false).rotation.z = r;
          }
        }
      }
    }
  }
  if ((st.storeys ?? 1) > 1) box(g, w + 0.08, 0.16, d + 0.08, 0, SILL + 3.15, 0, mat(st.base, { roughness: 0.8 }), false);

  // 지붕
  if (st.roof === 'flat') flatRoof(g, tx, w, d, h, st.roofColor, [[-w / 4, -d / 5], [w / 5, d / 6]]);
  else if (st.roof === 'gable') {
    const r = new T.Group(); r.rotation.y = Math.PI / 2; g.add(r);
    gableRoof(r, tx, d, w, eave, st.roofColor, wallMat, st.trim);
  } else {
    // 낮은 박공 함석지붕(막사): 용마루가 긴 쪽(x)을 따른다.
    const rise = h - eave, half = d / 2 + 0.35, slab = Math.hypot(half, rise), angle = Math.atan2(rise, half);
    const roof = mat(st.roofColor, { map: tx.metal, tile: [2, 2], roughness: 0.7, metalness: 0.35 });
    for (const side of [-1, 1]) {
      const m = box(g, w + 0.5, 0.08, slab, 0, 0, 0, roof);
      m.rotation.x = side * angle;
      m.position.set(0, eave + rise / 2 + 0.04, side * (slab / 2) * Math.cos(angle));
    }
    const gable = prism([[-d / 2, 0], [d / 2, 0], [0, rise]], 0.08);
    for (const end of [-1, 1]) {
      const m = new T.Mesh(gable, wallMat);
      m.rotation.y = Math.PI / 2; m.position.set(end * (w / 2 - 0.04), eave, 0); m.castShadow = m.receiveShadow = true; g.add(m);
    }
  }

  // 간판: 평지붕은 남쪽 난간 위, 박공은 처마 밑.
  const sign = new T.Group();
  sign.position.set(0, st.roof === 'flat' ? h + 0.75 : eave - 0.45, d / 2 + 0.12);
  g.add(sign);
  signBoard(sign, st.sign.text, st.sign.bg, st.sign.fg, st.sign.w, st.roof === 'flat' ? 0.95 : 0.6, st.sign.stripes);
  if (st.roof === 'flat') for (const sx of [-1, 1]) box(g, 0.08, 0.8, 0.08, sx * st.sign.w * 0.35, h + 0.3, d / 2 + 0.05, mat('#3a3b37', { metalness: 0.4 }), false);

  // 건물마다 덧붙임
  switch (kind) {
    case 'market': {
      // 출입구 위 넓은 차양과 기둥, 벽에 붙은 카트 표시
      const door = def?.doors.find(x => x.entrance);
      const at = door ? door.x : 0;
      box(g, 5, 0.18, 2.2, at, 3.0, d / 2 + 1.1, mat('#4f5a60', { metalness: 0.3, roughness: 0.6 }));
      for (const sx of [-1, 1]) box(g, 0.14, 3.0, 0.14, at + sx * 2.3, 1.5, d / 2 + 2.0, mat('#5f6566', { metalness: 0.4 }), false);
      break;
    }
    case 'police': {
      // 옥상 안테나와 문 옆 청색 등(깨졌다)
      cylinder(g, 0.05, 0.08, 4, w / 2 - 1.2, h + 2, -d / 2 + 1.2, mat('#6c7274', { metalness: 0.5 }), 6, false);
      box(g, 0.24, 0.3, 0.2, (def?.doors.find(x => x.entrance)?.x ?? 0) + 0.95, 2.4, d / 2 + 0.12, mat('#2f4a78', { roughness: 0.3 }), false);
      break;
    }
    case 'hospital': {
      // 응급실 차양과 붉은 십자 표지
      const door = def?.doors.find(x => x.entrance);
      box(g, 4.2, 0.16, 2.6, door?.x ?? 0, 3.1, d / 2 + 1.3, mat('#c9c6bb', { roughness: 0.6 }));
      for (const sx of [-1, 1]) box(g, 0.14, 3.1, 0.14, (door?.x ?? 0) + sx * 1.95, 1.55, d / 2 + 2.45, mat('#8a8d88', { metalness: 0.3 }), false);
      const cross = mat('#8c2f26', { roughness: 0.6 });
      box(g, 0.25, 1.1, 0.12, w / 2 - 1.6, h - 1.2, d / 2 + 0.08, cross, false);
      box(g, 1.1, 0.25, 0.12, w / 2 - 1.6, h - 1.2, d / 2 + 0.08, cross, false);
      break;
    }
    case 'lab': {
      // 옥상 배기 덕트 둘, 출입문 옆 카드 단말기
      for (const x of [-w / 3, w / 3]) { cylinder(g, 0.35, 0.35, 1.6, x, h + 0.8, -d / 4, mat('#8d918b', { metalness: 0.5 }), 10); cylinder(g, 0.42, 0.42, 0.1, x, h + 1.65, -d / 4, mat('#5f6566', { metalness: 0.5 }), 10, false); }
      box(g, 0.16, 0.24, 0.06, (def?.doors.find(x => x.entrance)?.x ?? 0) + 0.95, 1.3, d / 2 + 0.04, mat('#24272a', { roughness: 0.4 }), false);
      break;
    }
    case 'autoshop': {
      // 셔터 사이 벽에 세운 헌 타이어와 문 옆 가격판(지워졌다)
      const rubber = mat(PALETTE.tire, { roughness: 0.85 });
      for (let k = 0; k < 3; k++) cylinder(g, 0.33, 0.33, 0.2, -2.4, 0.1 + k * 0.21, d / 2 + 0.42, rubber, 12);
      box(g, 1.1, 1.3, 0.06, -w / 2 + 0.9, 1.75, d / 2 + 0.04, mat('#d2c7a4', { roughness: 0.9 }), false);
      for (const y of [1.5, 1.75, 2.0]) box(g, 0.8, 0.07, 0.02, -w / 2 + 0.9, y, d / 2 + 0.08, mat('#7d7563', { roughness: 1 }), false);
      break;
    }
    case 'barracks': {
      // 처마 밑 투광등과 벽에 쌓인 모래주머니 한 줄
      for (const x of [-w / 3, w / 3]) box(g, 0.4, 0.2, 0.3, x, eave - 0.2, d / 2 + 0.2, mat('#3b3c37', { metalness: 0.4 }), false);
      break;
    }
    case 'lodge': {
      // 현관 지붕과 나무 기둥, 벽의 장작 걸이
      const door = def?.doors.find(x => x.entrance);
      const porch = box(g, 3, 0.1, 1.6, door?.x ?? 0, 2.55, d / 2 + 0.8, mat(st.roofColor, { map: tx.shingles, tile: [2, 2] }));
      porch.rotation.x = 0.12;
      for (const sx of [-1, 1]) box(g, 0.14, 2.5, 0.14, (door?.x ?? 0) + sx * 1.35, 1.25, d / 2 + 1.5, mat('#5a4a3b', { map: tx.wood, tile: [0.6, 1.6] }), false);
      break;
    }
  }
}

// ── 지역 소품.

/** 주유기 섬: 낮은 콘크리트 섬, 주유기 둘(호스·화면), 변형 1은 하나가 쓰러졌다. */
export function pump(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 4, d = s.d ?? 1.1, v = s.variant ?? 0, along = w >= d, len = Math.max(w, d);
  box(g, w, 0.22, d, 0, 0.11, 0, mat(PALETTE.concrete, { map: tx.concrete, tile: [1.5, 1.5] }));
  const body = mat('#b9b4a6', { roughness: 0.6 }), red = mat('#7d2e25', { roughness: 0.6 }), screen = mat('#1d2226', { roughness: 0.3, metalness: 0.3 });
  for (const k of [-1, 1]) {
    const u = new T.Group(); u.position.set(along ? k * len * 0.27 : 0, 0.22, along ? 0 : k * len * 0.27); g.add(u);
    if (v === 1 && k === 1) { u.rotation.z = along ? 1.35 : 0; u.rotation.x = along ? 0 : 1.35; u.position.y = 0.35; }
    box(u, 0.8, 1.55, 0.55, 0, 0.78, 0, body);
    box(u, 0.82, 0.32, 0.57, 0, 1.4, 0, red, false);
    box(u, 0.4, 0.26, 0.02, 0, 1.05, 0.29, screen, false);
    const hose = cylinder(u, 0.03, 0.03, 1.1, 0.45, 0.75, 0.1, mat('#1f1f1d', { roughness: 0.8 }), 6, false); hose.rotation.z = 0.3;
    box(u, 0.1, 0.25, 0.08, 0.5, 1.15, 0.1, mat('#2b2e30'), false);
  }
}

/** 지상 연료 탱크: 받침 위에 누운 원통, 사다리, 경고판. 긴 쪽(w·d)을 따른다. */
export function tank(g: T.Group, s: Solid) {
  const w = s.w ?? 2.6, d = s.d ?? 5.6, along = w >= d, len = Math.max(w, d), r = Math.min(w, d) / 2 - 0.1;
  const body = mat('#8a8d88', { roughness: 0.55, metalness: 0.45 });
  const c = cylinder(g, r, r, len - 0.2, 0, r + 0.35, 0, body, 14);
  c.rotation.set(along ? 0 : Math.PI / 2, 0, along ? Math.PI / 2 : 0);
  for (const k of [-0.3, 0.3]) box(g, along ? 0.3 : r * 2, 0.5, along ? r * 2 : 0.3, along ? k * len : 0, 0.25, along ? 0 : k * len, mat('#4b4f50', { metalness: 0.4 }));
  const plate = new T.Group(); plate.position.set(along ? 0 : r + 0.02, r + 0.5, along ? r + 0.02 : 0); plate.rotation.y = along ? 0 : Math.PI / 2; g.add(plate);
  signBoard(plate, L('위험물 경유', 'Danger Diesel'), '#c9b45a', '#2b2a24', 1.3, 0.34);
}

/** 길가 표지판·간판(글자는 s.text). 변형마다 모양이 다르다. */
export function signpost(g: T.Group, tx: BuildingTextures, s: Solid) {
  const v = s.variant ?? 0, h = s.h ?? 3, text = s.text ?? '';
  const steel = mat('#5f6566', { roughness: 0.55, metalness: 0.45 });
  const board = new T.Group(); g.add(board);
  if (v === 0 || v === 1) {
    // 높은 기둥 간판(주유소·마트): 기둥 둘, 위 큰 판, 아래 작은 가격판(지워졌다).
    for (const sx of [-0.6, 0.6]) box(g, 0.2, h, 0.2, sx, h / 2, 0, steel);
    board.position.set(0, h - 0.8, 0.12);
    signBoard(board, text, v === 0 ? '#d2c7a4' : '#d9d6cc', v === 0 ? '#6b2f24' : '#2f4a5c', 2.6, 1.1);
    const low = new T.Group(); low.position.set(0, h - 2.2, 0.12); g.add(low);
    signBoard(low, v === 0 ? L('경유  휘발유', 'Diesel  Gas') : L('24시', '24h'), '#3a3b37', '#c9c6bb', 2.0, 0.6);
    return;
  }
  // 낮은 판(경찰서·병원·군사·연구·캠핑장): 기둥 둘과 판 하나.
  const look = [
    { bg: '#2f4a6a', fg: '#e4e6e0' }, { bg: '#d9d8cf', fg: '#8c2f26' }, { bg: '#4b5233', fg: '#d8d2b0' },
    { bg: '#c9b45a', fg: '#1f2224', stripes: true }, { bg: '#6a5946', fg: '#e0d6bd' },
  ][Math.min(4, v - 2)];
  const post = v === 6 ? mat('#5a4a3b', { map: tx.wood, tile: [0.6, 1.6] }) : steel;
  for (const sx of [-0.75, 0.75]) box(g, 0.1, h, 0.1, sx, h / 2, 0, post);
  board.position.set(0, h - 0.5, 0.06);
  signBoard(board, text, look.bg, look.fg, 1.8, 0.62, look.stripes);
}

/** 트럭(앞이 +x, vehicle과 같은 규칙): 변형 0 화물 상자 트럭, 1 군용(올리브, 천 덮개), 2 농가 트럭(청회색, 나무 짐칸). */
export function truck(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 2.6, d = s.d ?? 8, v = s.variant ?? 0;
  const L = Math.max(w, d), W = Math.min(w, d), hl = L / 2;
  const body = new T.Group(); g.add(body);
  body.rotation.y = (w > d ? 0 : Math.PI / 2) + (Math.cos(s.rot ?? 0) < 0 ? Math.PI : 0) + (s.skew ?? 0);
  const paint = mat(v === 1 ? PALETTE.car[7] : v === 2 ? PALETTE.car[9] : '#b7b3a6', { roughness: 0.6, metalness: 0.25 });
  const dark = mat('#2a2b29', { roughness: 0.8 }), glass = mat(PALETTE.glass, { roughness: 0.15, metalness: 0.4 });
  // 차대와 앞 칸
  box(body, L - 0.2, 0.25, W - 0.3, 0, 0.62, 0, dark);
  box(body, 1.8, 1.5, W, hl - 0.95, 1.45, 0, paint);
  box(body, 0.05, 0.6, W - 0.3, hl - 0.04, 1.75, 0, glass, false);
  for (const sz of [-1, 1]) box(body, 0.7, 0.5, 0.04, hl - 0.85, 1.8, sz * (W / 2 + 0.01), glass, false);
  box(body, 0.14, 0.3, W + 0.06, hl + 0.04, 0.75, 0, mat('#3c3d3b', { metalness: 0.4 }), false);
  // 짐칸
  const cargoL = L - 2.1, cx = -hl + cargoL / 2;
  if (v === 1) {
    box(body, cargoL, 0.5, W, cx, 1.0, 0, paint);
    const canvas = mat('#5a5e45', { roughness: 0.95 });
    box(body, cargoL, 1.5, W - 0.04, cx, 2.0, 0, canvas);
    for (let k = 0; k < 4; k++) box(body, 0.06, 1.6, W + 0.02, cx - cargoL / 2 + 0.3 + k * (cargoL - 0.6) / 3, 2.0, 0, mat('#4b5233'), false);
  } else if (v === 2) {
    box(body, cargoL, 0.4, W, cx, 0.95, 0, paint);
    const slat = mat(PALETTE.wood[1], { map: tx.wood, tile: [0.6, 1.2] });
    for (const sz of [-1, 1]) for (let k = 0; k < 3; k++) box(body, cargoL, 0.14, 0.05, cx, 1.3 + k * 0.32, sz * (W / 2 - 0.03), slat, false);
    box(body, 0.05, 1.1, W, cx + cargoL / 2 - 0.03, 1.6, 0, slat, false);
    box(body, 0.05, 1.6, W, -hl + 0.03, 1.55, 0, slat, false);
  } else {
    box(body, cargoL, 2.4, W, cx, 2.0, 0, mat('#c9c6bb', { roughness: 0.7 }));
    box(body, cargoL + 0.02, 0.3, W + 0.02, cx, 0.95, 0, mat(PALETTE.rust, { roughness: 0.9 }), false);
  }
  // 바퀴
  for (const x of [hl - 1.0, -hl + 1.3, -hl + 2.4]) for (const sz of [-1, 1]) {
    const t = cylinder(body, 0.48, 0.48, 0.32, x, 0.48, sz * (W / 2 - 0.16), mat(PALETTE.tire), 12); t.rotation.x = Math.PI / 2;
  }
}

/** 초소: 창 넷의 작은 상자, 평지붕, 옆으로 내린 차단기. 변형 1은 흰 연구시설 초소. */
export function booth(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 2.4, d = s.d ?? 2.4, h = s.h ?? 2.8, v = s.variant ?? 0;
  const wall = mat(v ? '#d2d3cc' : '#7e8268', { map: tx.concrete, tile: [1.2, 1.2] });
  box(g, w, h, d, 0, h / 2, 0, wall);
  box(g, w + 0.4, 0.14, d + 0.4, 0, h + 0.07, 0, mat(v ? '#8d918b' : '#4d5240', { roughness: 0.7 }));
  const rand = seeded(Math.round(s.x * 3 + s.z));
  for (const side of ['S', 'E', 'W', 'N'] as const) windowUnit(onWall(g, w, d, side, 0, 1.55), tx, rand() < 0.4 ? 'broken' : 'glass', '#3a3d33', w * 0.55, 0.8, false, rand);
  // 차단기: 기둥과 비스듬히 내린 줄무늬 팔
  box(g, 0.3, 1.0, 0.3, w / 2 + 0.4, 0.5, d / 2 + 0.3, mat('#5f6566', { metalness: 0.4 }));
  const arm = new T.Group(); arm.position.set(w / 2 + 0.4, 1.0, d / 2 + 0.3); arm.rotation.z = -0.25; g.add(arm);
  for (let i = 0; i < 6; i++) box(arm, 0.6, 0.1, 0.1, 0.3 + i * 0.6, 0, 0, mat(i % 2 ? '#d8d2c0' : '#8c3a2e', { roughness: 0.6 }), false);
}

/** 화물 컨테이너: 골진 철벽, 한쪽 끝 문과 걸쇠, 녹물. 변형마다 색이 다르다. */
export function container(g: T.Group, tx: BuildingTextures, s: Solid) {
  // 14단계: 높이가 4m를 넘으면 두 단으로 쌓은 것(아래·위 색이 다르다).
  if ((s.h ?? 2.6) > 4) {
    const hh = (s.h ?? 5.2) / 2, upper = new T.Group();
    upper.position.y = hh; upper.rotation.y = 0.03; g.add(upper);
    container(g, tx, { ...s, h: hh });
    container(upper, tx, { ...s, h: hh, variant: (s.variant ?? 0) + 1 });
    return;
  }
  const w = s.w ?? 6.1, d = s.d ?? 2.5, h = s.h ?? 2.6, v = s.variant ?? 0, along = w >= d;
  const color = ['#5a6b4f', '#6e3d32', '#3f5361'][v % 3];
  box(g, w, h, d, 0, h / 2, 0, mat(color, { map: tx.metal, tile: along ? [1, h] : [1, h], roughness: 0.7, metalness: 0.3 }));
  box(g, w + 0.06, 0.12, d + 0.06, 0, h - 0.06, 0, mat('#3a3b37', { metalness: 0.4 }), false);
  const end = new T.Group(); end.position.set(along ? w / 2 + 0.01 : 0, 0, along ? 0 : d / 2 + 0.01); end.rotation.y = along ? Math.PI / 2 : 0; g.add(end);
  const span = along ? d : w;
  for (const k of [-1, 1]) for (const x of [k * span * 0.12, k * span * 0.38]) box(end, 0.05, h - 0.3, 0.06, x, h / 2, 0.02, mat('#4b4f50', { metalness: 0.5 }), false);
  box(end, span * 0.9, 0.3, 0.02, 0, 0.4, 0.03, mat(PALETTE.rust, { roughness: 0.9 }), false);
}

/** 이동식 발전기: 철함, 옆 환기 그릴, 배기관, 바퀴. */
export function generator(g: T.Group, s: Solid) {
  const w = s.w ?? 2, d = s.d ?? 1.4, h = s.h ?? 1.6, v = s.variant ?? 0;
  const body = mat(v ? '#b7b3a6' : '#4b5233', { roughness: 0.6, metalness: 0.35 });
  box(g, w, h - 0.3, d, 0, 0.3 + (h - 0.3) / 2, 0, body);
  for (let k = 0; k < 6; k++) box(g, w * 0.6, 0.04, 0.02, 0, 0.6 + k * 0.14, d / 2 + 0.01, mat('#2c3133'), false);
  cylinder(g, 0.07, 0.07, 0.6, w * 0.35, h + 0.3, -d * 0.2, mat('#3a3b37', { metalness: 0.5 }), 8, false);
  for (const sx of [-1, 1]) { const t = cylinder(g, 0.22, 0.22, 0.14, sx * (w / 2 - 0.3), 0.22, d / 2 - 0.1, mat(PALETTE.tire), 10, false); t.rotation.x = Math.PI / 2; }
  box(g, 0.6, 0.06, 0.06, -w / 2 - 0.3, 0.35, 0, mat('#3a3b37', { metalness: 0.4 }), false);
}

/** 위성 안테나: 기둥 위의 기운 접시(얕은 원뿔)와 수신부. */
export function dish(g: T.Group, s: Solid) {
  const r = s.r ?? 1.2, h = s.h ?? 4;
  const steel = mat('#8d918b', { roughness: 0.45, metalness: 0.5 });
  box(g, r * 1.4, 0.3, r * 1.4, 0, 0.15, 0, mat(PALETTE.concrete, { roughness: 0.9 }));
  cylinder(g, 0.12, 0.16, h - 0.8, 0, (h - 0.8) / 2 + 0.3, 0, steel, 8);
  const head = new T.Group(); head.position.set(0, h - 0.3, 0); head.rotation.set(-0.7, 0.6, 0); g.add(head);
  const plate = new T.Mesh(new T.ConeGeometry(r * 1.3, 0.45, 18, 1, true), mat('#c9c8bf', { roughness: 0.5, metalness: 0.2 }));
  plate.material.side = T.DoubleSide;
  plate.rotation.x = Math.PI; plate.castShadow = true; head.add(plate);
  cylinder(head, 0.03, 0.03, r * 1.1, 0, 0.5, 0, steel, 6, false);
  box(head, 0.16, 0.16, 0.16, 0, 1.05, 0, mat('#3a3b37'), false);
}

/** 텐트: 천 A자 텐트(변형마다 색), 변형 3은 숲속 은신처(기운 방수포와 가지), 4·5는 14단계 구호 텐트(art/woodlandArt.ts). */
export function tent(g: T.Group, s: Solid) {
  if ((s.variant ?? 0) >= 4) { reliefTent(g, s); return; }
  const w = s.w ?? 3, d = s.d ?? 2.6, h = s.h ?? 1.6, v = s.variant ?? 0, along = w >= d, len = Math.max(w, d), wid = Math.min(w, d);
  const color = ['#5d6447', '#6e5446', '#4f6a7c', '#4e5a5c'][v % 4];
  const cloth = mat(color, { roughness: 0.95 });
  const t = new T.Group(); t.rotation.y = along ? 0 : Math.PI / 2; g.add(t);
  if (v === 3) {
    // 은신처: 한쪽만 기운 방수포, 앞은 열렸다. 받침 가지와 깔개.
    const tarp = box(t, len, 0.03, wid * 1.1, 0, h * 0.55, 0, cloth); tarp.rotation.x = 0.55;
    for (const sx of [-1, 1]) box(t, 0.06, h, 0.06, sx * (len / 2 - 0.1), h / 2, -wid * 0.35, mat('#55493c'), false);
    box(t, len * 0.8, 0.04, wid * 0.6, 0, 0.02, 0.1, mat('#7a6f5d', { roughness: 1 }), false);
    return;
  }
  const shape = prism([[-wid / 2, 0], [wid / 2, 0], [0, h]], len);
  const m = new T.Mesh(shape, cloth); m.rotation.y = Math.PI / 2; m.castShadow = m.receiveShadow = true; t.add(m);
  // 앞 입구(어두운 삼각)와 줄
  const door = new T.Mesh(prism([[-wid * 0.25, 0], [wid * 0.25, 0], [0, h * 0.75]], 0.02), mat(PALETTE.interior));
  door.rotation.y = Math.PI / 2; door.position.x = len / 2 + 0.01; t.add(door);
  for (const sx of [-1, 1]) { const rope = box(t, 0.02, 0.02, 1.1, sx * (len / 2 + 0.3), h * 0.4, 0, mat('#8a8572'), false); rope.rotation.x = 0.9; }
}

/** 피크닉 탁자: 나무 상판과 양쪽 긴 의자, X자 다리. 변형 1은 엎어졌다. */
export function picnic(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 2, d = s.d ?? 1.6, v = s.variant ?? 0;
  const wood = mat(PALETTE.wood[2], { map: tx.wood, tile: [0.6, 1.2] });
  const t = new T.Group(); g.add(t);
  if (v === 1) { t.rotation.z = Math.PI * 0.48; t.position.set(-0.2, 0.5, 0); }
  box(t, w, 0.06, d * 0.5, 0, 0.75, 0, wood);
  for (const sz of [-1, 1]) box(t, w, 0.05, 0.28, 0, 0.45, sz * d * 0.42, wood);
  for (const sx of [-1, 1]) { const leg = box(t, 0.08, 0.85, d * 0.9, sx * (w / 2 - 0.25), 0.4, 0, wood, false); leg.scale.z = 1; }
}

/** 캐노피 기둥(주유소): 네모 철기둥과 받침. */
export function canopyPost(g: T.Group, s: Solid) {
  const h = s.h ?? 5.2;
  box(g, 0.36, h, 0.36, 0, h / 2, 0, mat('#b7b3a6', { roughness: 0.6, metalness: 0.2 }));
  box(g, 0.6, 0.4, 0.6, 0, 0.2, 0, mat(PALETTE.concrete, { roughness: 0.9 }), false);
  box(g, 0.38, 0.5, 0.38, 0, 0.9, 0, mat('#8c3a2e', { roughness: 0.6 }), false);
}

/** 철망 담(울타리 변형 3): 쇠기둥 3m마다, 위 철사, 마름모 그물(투명 질감, 1m에 한 장). */
export function chainFence(g: T.Group, s: Solid) {
  const w = s.w ?? 1, d = s.d ?? 1, along = w >= d, len = Math.max(w, d), h = 2.2;
  const steel = mat('#7d8279', { roughness: 0.5, metalness: 0.45 });
  const posts = Math.max(1, Math.round(len / 3));
  for (let i = 0; i <= posts; i++) {
    const t = -len / 2 + (i / posts) * len;
    box(g, 0.08, h, 0.08, along ? t : 0, h / 2, along ? 0 : t, steel);
  }
  box(g, along ? len : 0.04, 0.04, along ? 0.04 : len, 0, h - 0.04, 0, steel, false);
  linkMaterial ??= new T.MeshStandardMaterial({ map: chainLink(), alphaTest: 0.4, side: T.DoubleSide, roughness: 0.6, metalness: 0.4, color: '#9a9d97' });
  // 재질 하나를 나눠 쓰므로 반복은 UV로 준다(합칠 때 UV를 그대로 둔다).
  const plane = new T.PlaneGeometry(len, h - 0.1), uv = plane.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len, uv.getY(i) * (h - 0.1));
  const mesh = new T.Mesh(plane, linkMaterial);
  mesh.position.set(0, (h - 0.1) / 2 + 0.02, 0);
  mesh.rotation.y = along ? 0 : Math.PI / 2;
  g.add(mesh);
  // 위 가시철사(엇갈린 짧은 막대)
  const rand = seeded(Math.round(s.x * 7 + s.z * 3));
  for (let t = -len / 2; t < len / 2; t += 0.6) {
    const b = box(g, along ? 0.3 : 0.02, 0.02, along ? 0.02 : 0.3, along ? t : 0, h + 0.05 + rand() * 0.04, along ? 0 : t, steel, false);
    b.rotation.y = 0.7;
  }
}

/** 부딪히지 않는 지붕(주유소 캐노피, 진료 천막). 한 덩어리로 돌려준다(흐리게 할 때 이것만 바꾼다). */
export function roofMesh(tx: BuildingTextures, r: Roof): T.Group {
  const g = new T.Group();
  g.position.set(r.x, 0, r.z);
  if (r.kind === 'canopy') {
    box(g, r.w, 0.7, r.d, 0, r.h + 0.35, 0, mat('#b9b6ab', { map: tx.metal, tile: [2, 2], roughness: 0.7 }));
    // 붉은 띠는 옆면에만 두른다: 속까지 붉은 판이면 지붕이 흐려질 때 마당이 온통 분홍으로 덮인다.
    const red = mat('#8c3a2e', { roughness: 0.6 });
    for (const k of [-1, 1]) { box(g, r.w + 0.06, 0.34, 0.03, 0, r.h + 0.5, k * (r.d / 2 + 0.015), red, false); box(g, 0.03, 0.34, r.d, k * (r.w / 2 + 0.015), r.h + 0.5, 0, red, false); }
    // 밑면의 등(깨진 것 몇 개)과 녹물
    for (let i = 0; i < 4; i++) box(g, 1.2, 0.04, 0.6, -r.w * 0.36 + i * r.w * 0.24, r.h - 0.02, 0, mat(i === 2 ? '#3a3b37' : '#d8dcd2', { roughness: 0.3 }), false);
    box(g, r.w * 0.3, 0.02, r.d * 0.3, r.w * 0.2, r.h - 0.01, -r.d * 0.2, mat(PALETTE.rust, { roughness: 0.9 }), false);
    const sign = new T.Group(); sign.position.set(0, r.h + 0.42, r.d / 2 + 0.04); g.add(sign);
    signBoard(sign, L('셀프 주유', 'Self-service'), '#8c3a2e', '#e8e2d0', 4, 0.32);
  } else {
    // 진료 천막: 네 기둥 위의 낮은 사각뿔 천(바랜 흰색), 옆 붉은 십자.
    const cloth = mat('#c4c1b4', { roughness: 0.95 });
    const cone = new T.Mesh(new T.ConeGeometry(1, 1.2, 4, 1), cloth);
    cone.rotation.y = Math.PI / 4; cone.scale.set((r.w + 0.4) / Math.SQRT2, 1, (r.d + 0.4) / Math.SQRT2);
    cone.position.y = r.h + 0.6; cone.castShadow = true; g.add(cone);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.08, r.h, 0.08, sx * (r.w / 2 - 0.1), r.h / 2, sz * (r.d / 2 - 0.1), mat('#6c7274', { metalness: 0.4 }), false);
    const red = mat('#8c2f26', { roughness: 0.7 });
    box(g, 0.9, 0.25, 0.02, 0, r.h - 0.3, r.d / 2 + 0.01, red, false);
    box(g, 0.25, 0.9, 0.02, 0, r.h - 0.3, r.d / 2 + 0.01, red, false);
  }
  return g;
}
