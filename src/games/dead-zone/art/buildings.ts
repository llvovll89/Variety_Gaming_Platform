import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded, type Solid } from '../world';
import { box, cylinder, mat, PALETTE, prism } from './kit';
import { blockwork, brick, carpetTex, cladding, concrete, corrugated, floorBoards, floorTiles, floorVinyl, pharmacySign, plaster, roofing, shingles, siding, signTexture, stucco, woodGrain } from './textures';

/**
 * 건물이 쓰는 질감. 장면마다 한 번 만든다. 9단계: 골함석(자재 창고), 약국 간판, 실내 벽(회반죽)과 바닥(마루·타일·
 * 장판·카펫).
 */
export interface BuildingTextures {
  siding: T.Texture; shingles: T.Texture; brick: T.Texture; concrete: T.Texture; wood: T.Texture; sign: T.Texture;
  metal: T.Texture; pharmacy: T.Texture; plaster: T.Texture; boards: T.Texture; tiles: T.Texture; vinyl: T.Texture; carpet: T.Texture;
  /** 42단계: 미장 벽, 외장 패널, 콘크리트 블록, 평지붕 방수층. */
  stucco: T.Texture; cladding: T.Texture; block: T.Texture; roofing: T.Texture;
}
export const buildingTextures = (): BuildingTextures => ({
  siding: siding(), shingles: shingles(), brick: brick(), concrete: concrete(), wood: woodGrain(), sign: signTexture(),
  metal: corrugated(), pharmacy: pharmacySign(), plaster: plaster(), boards: floorBoards(), tiles: floorTiles(), vinyl: floorVinyl(), carpet: carpetTex(),
  stucco: stucco(), cladding: cladding(), block: blockwork(), roofing: roofing(),
});

export type WindowState = 'glass' | 'broken' | 'boarded';

/**
 * 창 하나(벽 바깥면에 붙는다, 앞이 +z). 틀·창살·창턱, 상태에 따라 유리/깨진 유리와 어두운 속/판자.
 */
export function windowUnit(parent: T.Object3D, tx: BuildingTextures, state: WindowState, trim: string, w = 1.05, h = 1.25, shutters = false, rand = Math.random) {
  const frame = mat(trim, { roughness: 0.8 });
  // 속(어두운 방): 깨진 창은 안이 보인다.
  box(parent, w, h, 0.04, 0, 0, -0.02, mat(state === 'broken' ? PALETTE.interior : PALETTE.glass, { roughness: state === 'glass' ? 0.18 : 1, metalness: state === 'glass' ? 0.35 : 0 }), false);
  if (state === 'broken') {
    // 틀에 남은 유리 조각(삼각형)
    for (let k = 0; k < 3; k++) {
      const shard = new T.Mesh(new T.CircleGeometry(0.18 + rand() * 0.14, 3), mat('#56666a', { roughness: 0.2, metalness: 0.4 }));
      shard.position.set((rand() - 0.5) * w * 0.7, (k % 2 ? 1 : -1) * h * (0.25 + rand() * 0.15), 0.01);
      shard.rotation.z = rand() * Math.PI;
      parent.add(shard);
    }
  }
  // 틀(위아래·양옆)과 십자 창살
  box(parent, w + 0.16, 0.09, 0.1, 0, h / 2 + 0.04, 0.03, frame, false);
  box(parent, w + 0.16, 0.09, 0.1, 0, -h / 2 - 0.04, 0.03, frame, false);
  box(parent, 0.08, h, 0.1, -w / 2 - 0.04, 0, 0.03, frame, false);
  box(parent, 0.08, h, 0.1, w / 2 + 0.04, 0, 0.03, frame, false);
  if (state === 'glass') { box(parent, 0.05, h, 0.06, 0, 0, 0.02, frame, false); box(parent, w, 0.05, 0.06, 0, 0, 0.02, frame, false); }
  // 창턱
  box(parent, w + 0.3, 0.07, 0.2, 0, -h / 2 - 0.1, 0.08, frame, false);
  if (shutters) for (const sx of [-1, 1]) {
    const shutter = box(parent, 0.42, h + 0.1, 0.05, sx * (w / 2 + 0.3), 0, 0.03, mat('#3d4a42', { map: tx.wood, tile: [0.6, 1.2] }), false);
    // 한쪽 덧문은 경첩이 빠져 기울었다.
    if (sx === 1 && rand() < 0.4) { shutter.rotation.z = 0.25; shutter.position.y -= 0.12; }
  }
  if (state === 'boarded') {
    for (let k = 0; k < 3; k++) {
      const plank = box(parent, w + 0.35, 0.18, 0.05, (rand() - 0.5) * 0.1, -h / 2 + 0.25 + k * (h / 3), 0.09, mat(PALETTE.wood[k % 3], { map: tx.wood, tile: [1, 1] }), false);
      plank.rotation.z = (rand() - 0.5) * 0.4;
    }
  }
}

/**
 * 문(앞이 +z, 바닥이 y = 0). stepH가 있으면 땅까지 내려가는 콘크리트 계단을 둔다. leaf가 false면 문짝은 그리지
 * 않는다(9단계: 들어갈 수 있는 건물은 문짝을 art/interior.ts가 따로 그려 여닫는다).
 */
function door(parent: T.Object3D, tx: BuildingTextures, color: string, trim: string, reinforced: boolean, stepH = 0, leaf = true) {
  const frame = mat(trim, { roughness: 0.8 });
  if (leaf) box(parent, 1.0, 2.1, 0.06, 0, 1.05, 0, mat(color, { map: tx.wood, tile: [1, 2.2] }), false);
  box(parent, 1.2, 0.1, 0.1, 0, 2.15, 0.02, frame, false);
  for (const sx of [-1, 1]) box(parent, 0.1, 2.15, 0.1, sx * 0.55, 1.07, 0.02, frame, false);
  // 24단계: 쉘터도 들어갈 수 있으면 문짝(철문)을 art/interior.ts가 그리므로 덧댄 것도 그리지 않는다(열린 문에 빗장이 떠 있지 않게).
  if (reinforced && leaf) {
    // 쉘터: 문에 덧댄 철판과 가로 빗장
    box(parent, 0.86, 0.9, 0.04, 0, 0.6, 0.05, mat(PALETTE.steel, { roughness: 0.6, metalness: 0.5 }), false);
    box(parent, 1.4, 0.14, 0.1, 0, 1.35, 0.08, mat('#4c3b2c', { map: tx.wood, tile: [1, 1] }), false);
  } else if (leaf) {
    box(parent, 0.07, 0.07, 0.06, 0.36, 1.0, 0.05, mat('#9a9284', { metalness: 0.6, roughness: 0.4 }), false);
  }
  if (stepH > 0) box(parent, 1.4, stepH, 0.42, 0, -stepH / 2, 0.21, mat(PALETTE.foundation, { map: tx.concrete, tile: [1.5, 1.5] }));
}

/**
 * 박공지붕: 경사 판 둘(지붕널), 용마루, 처마 끝 판(fascia), 양 끝 삼각 벽. 용마루는 z 방향.
 * span은 벽 사이 폭(x), length는 용마루 길이(z).
 */
export function gableRoof(g: T.Object3D, tx: BuildingTextures, span: number, length: number, base: number, roofColor: string, wallMat: T.Material, trim: string) {
  const over = 0.45, rise = span * 0.3;
  const half = span / 2 + over, angle = Math.atan2(rise, span / 2);
  const slab = Math.hypot(half, half * Math.tan(angle)) + 0.05;
  const roof = mat(roofColor, { map: tx.shingles, tile: [2, 2] });
  for (const side of [-1, 1]) {
    const m = box(g, slab, 0.14, length + over * 2, side * (half - (slab * Math.cos(angle)) / 2) * 1, 0, 0, roof);
    m.rotation.z = -side * angle;
    // 경사 판의 가운데를 용마루 쪽으로 맞춘다.
    m.position.set(side * (slab / 2) * Math.cos(angle), base + rise - (slab / 2) * Math.sin(angle) + 0.07, 0);
    // 처마 끝 판(흰 테두리)
    const fascia = box(g, 0.06, 0.2, length + over * 2, side * slab * Math.cos(angle), base + rise - slab * Math.sin(angle) + 0.02, 0, mat(trim), false);
    fascia.rotation.z = 0;
  }
  box(g, 0.24, 0.12, length + over * 2 + 0.05, 0, base + rise + 0.09, 0, mat('#3a3531'));
  // 삼각 벽(박공): 벽 판자 재질 그대로
  const tri = prism([[-span / 2, 0], [span / 2, 0], [0, rise]], 0.08);
  for (const end of [-1, 1]) {
    const m = new T.Mesh(tri, wallMat);
    m.position.set(0, base, end * (length / 2 - 0.04));
    m.castShadow = m.receiveShadow = true; g.add(m);
  }
  // 빗물받이(남쪽·북쪽 처마)
  for (const side of [-1, 1]) box(g, 0.12, 0.1, length + 0.6, side * (span / 2 + over - 0.05), base + rise - slab * Math.sin(angle) - 0.06, 0, mat('#8a8a82', { metalness: 0.4, roughness: 0.6 }), false);
  return rise;
}

/** 모임지붕: 네 면이 모두 기운 지붕(사각뿔을 늘인다). */
function hipRoof(g: T.Object3D, tx: BuildingTextures, w: number, d: number, base: number, roofColor: string) {
  const rise = Math.min(w, d) * 0.28;
  const cone = new T.ConeGeometry(1, rise, 4, 1);
  cone.rotateY(Math.PI / 4);
  cone.scale((w + 0.9) / Math.SQRT2, 1, (d + 0.9) / Math.SQRT2);
  const m = new T.Mesh(cone, mat(roofColor, { map: tx.shingles, tile: [2, 2] }));
  m.position.y = base + rise / 2 + 0.05;
  m.castShadow = m.receiveShadow = true; g.add(m);
  box(g, w + 0.95, 0.16, d + 0.95, 0, base + 0.02, 0, mat('#d8d2c2'), false);
  return rise;
}

/**
 * 집. 변형마다 다르다:
 * 0 박공지붕·덧문·처마 차양, 1 모임지붕·아래쪽 벽돌, 2 이층집(창 두 줄), 3 지붕이 뚫려 방수포를 덮었다.
 * 쉘터는 창을 모두 판자로 막고 문에 철판을 덧댔으며 등불을 켰다.
 * 카메라가 남동쪽에서 보므로 창·문은 남쪽(+z)·동쪽(+x) 벽에 단다.
 */
export function house(g: T.Group, tx: BuildingTextures, s: Solid, shelter: boolean, enterable = false) {
  const w = s.w ?? 8, d = s.d ?? 8, h = s.h ?? 3.2, v = s.variant ?? 0, rot = s.rot ?? 0;
  const rand = seeded(Math.round(s.x * 31 + s.z * 17 + v));
  const twoStorey = h > 4.5;
  const paint = shelter ? '#9e9686' : PALETTE.paint[(v + (twoStorey ? 2 : 0)) % PALETTE.paint.length];
  const trim = shelter ? PALETTE.trim[2] : PALETTE.trim[v % PALETTE.trim.length];
  const wall = mat(paint, { map: tx.siding, tile: [3, 3.2] });
  const base = 0.45;

  // 기초(콘크리트), 벽(판자), 아래쪽 벽돌(변형 1)
  box(g, w + 0.12, base, d + 0.12, 0, base / 2, 0, mat(PALETTE.foundation, { map: tx.concrete, tile: [1.5, 1.5] }));
  box(g, w, h - base, d, 0, base + (h - base) / 2, 0, wall);
  if (v === 1 && !shelter) box(g, w + 0.06, 1.1, d + 0.06, 0, base + 0.55, 0, mat('#ffffff', { map: tx.brick, tile: [1.2, 0.6] }));
  // 모서리 판
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(g, 0.14, h - base, 0.14, sx * w / 2, base + (h - base) / 2, sz * d / 2, mat(trim), false);
  if (twoStorey) box(g, w + 0.08, 0.14, d + 0.08, 0, base + (h - base) / 2, 0, mat(trim), false);

  // 지붕
  const ridgeAlongZ = (d >= w) !== (Math.abs(Math.sin(rot)) > 0.5);
  const roofColor = shelter ? '#4f4b44' : PALETTE.roof[v % PALETTE.roof.length];
  let rise: number;
  if (v === 1 && !shelter) rise = hipRoof(g, tx, w, d, h, roofColor);
  else {
    const roof = new T.Group();
    roof.rotation.y = ridgeAlongZ ? 0 : Math.PI / 2;
    g.add(roof);
    rise = gableRoof(roof, tx, ridgeAlongZ ? w : d, ridgeAlongZ ? d : w, h, roofColor, wall, trim);
  }
  // 굴뚝(벽돌)
  const chimney = mat('#ffffff', { map: tx.brick, tile: [1.2, 0.6] });
  box(g, 0.7, rise + 1.3, 0.7, -w * 0.28, h + (rise + 1.3) / 2 - 0.2, -d * 0.12, chimney);
  box(g, 0.86, 0.12, 0.86, -w * 0.28, h + rise + 1.12, -d * 0.12, mat('#5d5750'));

  // 뚫린 지붕과 방수포(변형 3)
  if (v === 3 && !shelter) {
    // 카메라 쪽 경사면(용마루가 z면 동쪽, x면 남쪽)에 구멍을 내고 방수포를 반쯤 덮는다.
    const angle = Math.atan(0.6), span = ridgeAlongZ ? w : d;
    const onSlope = (o: T.Mesh, a: number, along: number, lift: number) => {
      const y = h + rise * (1 - 2 * a) + lift;
      if (ridgeAlongZ) { o.position.set(a * span, y, along); o.rotation.z = -angle; }
      else { o.position.set(along, y, a * span); o.rotation.x = angle; }
    };
    onSlope(box(g, ridgeAlongZ ? 1.5 : 1.3, 0.1, ridgeAlongZ ? 1.3 : 1.5, 0, 0, 0, mat(PALETTE.interior), false), 0.22, 0.8, 0.06);
    onSlope(box(g, ridgeAlongZ ? 2 : 2.6, 0.06, ridgeAlongZ ? 2.6 : 2, 0, 0, 0, mat('#4d6476', { roughness: 0.7 }), false), 0.14, -0.9, 0.12);
  }

  // 창과 문
  const stateOf = (): WindowState => shelter ? 'boarded' : rand() < 0.4 ? 'glass' : rand() < 0.6 ? 'broken' : 'boarded';
  const floors = twoStorey ? [base + 1.35, base + 1.35 + (h - base) / 2] : [base + 1.15];
  for (const side of [0, 1]) {
    const span = side === 0 ? w : d, count = Math.max(2, Math.floor(span / 2.5));
    floors.forEach((y, floor) => {
      for (let i = 0; i < count; i++) {
        const t = -span / 2 + (i + 0.5) * (span / count);
        const isDoor = floor === 0 && side === 0 && i === Math.floor(count / 2);
        const unit = new T.Group();
        unit.position.set(side === 0 ? t : w / 2 + 0.01, isDoor ? base : y, side === 0 ? d / 2 + 0.01 : t);
        unit.rotation.y = side === 0 ? 0 : Math.PI / 2;
        g.add(unit);
        if (isDoor) {
          door(unit, tx, PALETTE.door[v % PALETTE.door.length], trim, shelter, base, !enterable);
          // 들어갈 수 있는 집: 열린 문 너머의 어두운 속. 문짝(art/interior.ts)은 이 판보다 앞에 선다(HOUSE_DOOR_INSET).
          if (enterable) box(unit, 1.0, 2.1, 0.03, 0, 1.05, 0.025, mat(PALETTE.interior), false);
          // 문 위 차양(변형 0·쉘터): 받침 없이 벽에 단 작은 지붕이라 지나다닐 수 있다.
          if (v === 0 || shelter) {
            const canopy = box(unit, 1.8, 0.1, 1, 0, 2.55, 0.5, mat(roofColor, { map: tx.shingles, tile: [2, 2] }));
            canopy.rotation.x = 0.22;
          }
          continue;
        }
        windowUnit(unit, tx, stateOf(), trim, 1.05, twoStorey ? 1.15 : 1.25, v === 0 && !shelter, rand);
      }
    });
  }
  // 동쪽 벽의 실외기와 남쪽 처마의 홈통
  if (!shelter) box(g, 0.75, 0.6, 0.45, w / 2 + 0.24, base + 0.3, -d * 0.3, mat('#a3a69f', { metalness: 0.3, roughness: 0.6 }));
  box(g, 0.1, h + 0.1, 0.1, w / 2 - 0.12, h / 2, d / 2 + 0.1, mat('#8a8a82', { metalness: 0.4, roughness: 0.6 }), false);

  if (shelter) {
    // 등불: 멀리서도 쉘터를 알아보게 따뜻한 빛
    const lamp = box(g, 0.22, 0.3, 0.22, -1.3, 2.45, d / 2 + 0.25, new T.MeshStandardMaterial({ color: '#ffcf86', emissive: '#ffae4a', emissiveIntensity: 2.4 }), false);
    lamp.castShadow = false;
    box(g, 0.06, 0.06, 0.3, -1.3, 2.65, d / 2 + 0.12, mat(PALETTE.steel), false);
    const glow = new T.PointLight('#ffb35c', 10, 8, 1.6);
    glow.position.set(-1.3, 2.3, d / 2 + 0.9); g.add(glow);
    // 지붕 위 빗물 통과 손으로 쓴 판자 표지는 두지 않는다(글자 없이 불빛과 철문으로 알린다).
  }
}

/** 쉘터 창의 자리에 세운 판(44단계): 판자 틈으로 새는 빛. house의 창 배치(한 층, 남쪽과 동쪽 벽)와 같은 셈이다. */
export function shelterPanes(w: number, d: number): T.BufferGeometry {
  const parts: T.BufferGeometry[] = [];
  for (const side of [0, 1]) {
    const span = side ? d : w, count = Math.max(2, Math.floor(span / 2.5));
    for (let i = 0; i < count; i++) {
      if (!side && i === Math.floor(count / 2)) continue;
      const t = -span / 2 + (i + 0.5) * (span / count), g = new T.PlaneGeometry(1.03, 1.23);
      if (side) g.rotateY(Math.PI / 2);
      parts.push(g.translate(side ? w / 2 + 0.03 : t, 1.6, side ? t : d / 2 + 0.03));
    }
  }
  const out = mergeGeometries(parts)!;
  parts.forEach(p => p.dispose());
  return out;
}

/** 편의점: 블록 벽, 난간 지붕, 유리 전면(깨지고 막힌 칸), 처진 차양, 바랜 간판, 옥상 실외기. */
export function store(g: T.Group, tx: BuildingTextures, s: Solid, enterable = false) {
  const w = s.w ?? 18, d = s.d ?? 9, h = s.h ?? 4;
  const rand = seeded(311);
  box(g, w, h, d, 0, h / 2, 0, mat('#a19d92', { map: tx.block, tile: [0.8, 0.4] }));
  // 평지붕(검은 방수층)과 둘레 난간벽
  box(g, w - 0.1, 0.1, d - 0.1, 0, h + 0.05, 0, mat('#5b5952', { map: tx.roofing, tile: [3, 3], roughness: 1 }), false);
  const parapet = mat('#8e8b82', { map: tx.block, tile: [0.8, 0.4] });
  for (const sz of [-1, 1]) box(g, w + 0.2, 0.6, 0.2, 0, h + 0.3, sz * (d / 2), parapet);
  for (const sx of [-1, 1]) box(g, 0.2, 0.6, d + 0.2, sx * (w / 2), h + 0.3, 0, parapet);
  // 유리 전면: 칸마다 틀, 상태가 다르다.
  const bays = 5, bayW = (w - 3) / bays, front = d / 2 + 0.02;
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + 1.5 + bayW * (i + 0.5);
    const state: WindowState = i === 2 ? 'glass' : rand() < 0.5 ? 'broken' : i === 4 ? 'boarded' : 'glass';
    const unit = new T.Group(); unit.position.set(x, 1.5, front); g.add(unit);
    if (i === 2) {
      // 가운데 칸은 문(유리문 둘)
      box(unit, bayW - 0.3, 2.4, 0.04, 0, -0.1, -0.02, mat(PALETTE.interior), false);
      // 9단계: 들어갈 수 있으면 유리문은 art/interior.ts가 그린다(문틀만 둔다).
      if (!enterable) for (const sx of [-1, 1]) box(unit, 0.06, 2.4, 0.08, sx * 0.02, -0.1, 0.02, mat('#4b4f50', { metalness: 0.5 }), false);
      else box(unit, bayW - 0.1, 0.12, 0.1, 0, 1.15, 0.03, mat('#4b4f50', { metalness: 0.5 }), false);
    } else windowUnit(unit, tx, state, '#4b4f50', bayW - 0.3, 2.2, false, rand);
  }
  // 처진 차양: 두 조각, 한쪽이 찢겨 늘어졌다.
  const awning = mat('#5e3d34', { roughness: 0.9 });
  const left = box(g, w / 2 - 0.6, 0.1, 1.6, -w / 4 + 0.1, 3.05, d / 2 + 0.8, awning); left.rotation.x = 0.22;
  const right = box(g, w / 2 - 0.6, 0.1, 1.6, w / 4 - 0.1, 2.85, d / 2 + 0.75, awning); right.rotation.x = 0.42; right.rotation.z = -0.06;
  // 간판
  const sign = new T.Mesh(new T.PlaneGeometry(w * 0.45, 0.9), new T.MeshStandardMaterial({ map: tx.sign, roughness: 0.9 }));
  sign.position.set(0, h - 0.35, d / 2 + 0.09); g.add(sign);
  box(g, w * 0.45 + 0.2, 1.05, 0.12, 0, h - 0.35, d / 2 + 0.02, mat('#4b4f50', { metalness: 0.4 }), false);
  // 옆문(동쪽)과 옥상 실외기·환기구
  const side = new T.Group(); side.position.set(w / 2 + 0.01, 0, -1.5); side.rotation.y = Math.PI / 2; g.add(side);
  door(side, tx, '#5b6062', '#4b4f50', false);
  for (const [x, z] of [[-w / 4, -d / 6], [w / 5, d / 8]]) {
    box(g, 1.6, 0.9, 1.2, x, h + 0.9, z, mat('#a9aca6', { metalness: 0.3, roughness: 0.6 }));
    cylinder(g, 0.4, 0.4, 0.06, x, h + 1.38, z, mat('#4b4f50'), 12, false);
  }
  cylinder(g, 0.2, 0.2, 0.7, w / 3, h + 0.8, -d / 4, mat('#8a8d88', { metalness: 0.5 }), 8);
}

/** 창고: 판자 벽, 녹슨 함석지붕(한쪽으로 기울었다), 문. */
export function shed(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 4, d = s.d ?? 3, h = s.h ?? 2.4;
  box(g, w, h, d, 0, h / 2, 0, mat('#8a7458', { map: tx.wood, tile: [1, 2.4] }));
  const roof = box(g, w + 0.5, 0.08, d + 0.6, 0, h + 0.22, 0, mat('#7a5a44', { roughness: 0.7, metalness: 0.35 }));
  roof.rotation.x = 0.16;
  // 함석 골(줄무늬)
  for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.35) {
    const rib = box(g, 0.05, 0.05, d + 0.6, x, h + 0.27, 0, mat('#6a4c39', { roughness: 0.7, metalness: 0.35 }), false);
    rib.rotation.x = 0.16;
  }
  const unit = new T.Group(); unit.position.set(w / 5, 0, d / 2 + 0.01); g.add(unit);
  door(unit, tx, '#5a4a3a', '#4a3b2e', false);
}

/** 물탱크 탑: 다리 넷, 가새, 사다리, 녹물 자국, 탱크, 원뿔 지붕. 월드 어디서나 보이는 랜드마크. */
export function tower(g: T.Group, s: Solid) {
  const r = s.r ?? 2, h = s.h ?? 10;
  const steel = mat(PALETTE.steel, { roughness: 0.6, metalness: 0.4 });
  const legH = h * 0.62;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const leg = cylinder(g, 0.12, 0.17, legH, x * r * 0.7, legH / 2, z * r * 0.7, steel, 6);
    leg.rotation.set(z * 0.05, 0, -x * 0.05);
  }
  for (const y of [legH * 0.3, legH * 0.62, legH * 0.92]) {
    box(g, r * 1.4, 0.08, 0.08, 0, y, r * 0.7, steel, false);
    box(g, 0.08, 0.08, r * 1.4, r * 0.7, y, 0, steel, false);
  }
  // 사다리(남쪽 다리 사이)
  for (const sx of [-0.25, 0.25]) box(g, 0.05, legH + h * 0.28, 0.05, sx, (legH + h * 0.28) / 2, r * 0.72 + 0.3, steel, false);
  for (let y = 0.4; y < legH + h * 0.28; y += 0.4) box(g, 0.5, 0.04, 0.04, 0, y, r * 0.72 + 0.3, steel, false);
  cylinder(g, r, r, h * 0.28, 0, legH + h * 0.14, 0, mat('#959a96', { roughness: 0.7, metalness: 0.3 }), 18);
  for (const y of [legH + 0.1, legH + h * 0.27]) cylinder(g, r + 0.05, r + 0.05, 0.16, 0, y, 0, mat(PALETTE.rust, { roughness: 0.6, metalness: 0.4 }), 18, false);
  // 녹물이 흘러내린 자국(남쪽 면)
  for (let k = 0; k < 4; k++) box(g, 0.14 + k * 0.03, h * 0.16, 0.04, -0.8 + k * 0.55, legH + h * 0.12, r - 0.02 + Math.abs(-0.8 + k * 0.55) * -0.1, mat('#7d5a3c', { roughness: 0.9 }), false);
  const cap = new T.Mesh(new T.ConeGeometry(r + 0.3, h * 0.12, 18), mat('#70605a', { roughness: 0.8 }));
  cap.position.y = legH + h * 0.28 + h * 0.06; cap.castShadow = true; g.add(cap);
}

// ── 9단계: 들어갈 수 있는 새 건물의 겉모습. 창·문 자리는 실내(interiors.ts)와 맞춘다. 문짝은 art/interior.ts가 그린다.

export type Side = 'S' | 'N' | 'E' | 'W';
/** 벽면 하나에 붙는 자리(앞이 바깥). t는 그 벽을 따라 잰 위치(남·북 벽은 x, 동·서 벽은 z). */
export function onWall(g: T.Object3D, w: number, d: number, side: Side, t: number, y: number) {
  const unit = new T.Group();
  if (side === 'S') unit.position.set(t, y, d / 2 + 0.01);
  else if (side === 'N') { unit.position.set(t, y, -d / 2 - 0.01); unit.rotation.y = Math.PI; }
  else if (side === 'E') { unit.position.set(w / 2 + 0.01, y, t); unit.rotation.y = Math.PI / 2; }
  else { unit.position.set(-w / 2 - 0.01, y, t); unit.rotation.y = -Math.PI / 2; }
  g.add(unit);
  return unit;
}

/** 출입문 자리: 어두운 문간과 문틀(문짝은 따로). 바닥이 y = 0. */
export function doorway(parent: T.Object3D, w: number, h: number, frameColor: string, metal = false) {
  const frame = mat(frameColor, { roughness: metal ? 0.5 : 0.8, metalness: metal ? 0.5 : 0 });
  box(parent, w, h, 0.03, 0, h / 2, -0.01, mat(PALETTE.interior), false);
  box(parent, w + 0.2, 0.1, 0.1, 0, h + 0.05, 0.02, frame, false);
  for (const sx of [-1, 1]) box(parent, 0.1, h + 0.05, 0.1, sx * (w / 2 + 0.05), h / 2, 0.02, frame, false);
}

/** 평지붕의 난간벽과 방수층, 옥상 실외기. */
export function flatRoof(g: T.Object3D, tx: BuildingTextures, w: number, d: number, h: number, color: string, units: [number, number][]) {
  box(g, w - 0.1, 0.1, d - 0.1, 0, h + 0.05, 0, mat('#5b5952', { map: tx.roofing, tile: [3, 3], roughness: 1 }), false);
  const parapet = mat(color, { map: tx.stucco, tile: [2.4, 2.4] });
  for (const sz of [-1, 1]) box(g, w + 0.2, 0.5, 0.2, 0, h + 0.25, sz * (d / 2), parapet);
  for (const sx of [-1, 1]) box(g, 0.2, 0.5, d + 0.2, sx * (w / 2), h + 0.25, 0, parapet);
  for (const [x, z] of units) {
    box(g, 1.2, 0.75, 0.9, x, h + 0.48, z, mat('#a9aca6', { metalness: 0.3, roughness: 0.6 }));
    cylinder(g, 0.3, 0.3, 0.05, x, h + 0.88, z, mat('#4b4f50'), 12, false);
  }
}

/**
 * 동네 약국(옛 동쪽 집 자리): 아래는 벽돌, 위는 바랜 미장 벽, 평지붕. 앞(남쪽)은 진열창 둘과 유리문, 초록 십자
 * 간판과 해진 차양. 모서리에 내민 십자 표지.
 */
export function shop(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 8, d = s.d ?? 9, h = s.h ?? 3.4;
  const rand = seeded(733);
  box(g, w + 0.1, 0.18, d + 0.1, 0, 0.09, 0, mat(PALETTE.foundation, { map: tx.concrete, tile: [1.5, 1.5] }));
  box(g, w, h - 0.18, d, 0, 0.18 + (h - 0.18) / 2, 0, mat('#b9b5a6', { map: tx.stucco, tile: [2.4, 2.4] }));
  box(g, w + 0.05, 0.95, d + 0.05, 0, 0.18 + 0.47, 0, mat('#ffffff', { map: tx.brick, tile: [1.2, 0.6] }));
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(g, 0.16, h, 0.16, sx * w / 2, h / 2, sz * d / 2, mat('#8a8578'), false);
  flatRoof(g, tx, w, d, h, '#a8a497', [[-1.8, -2], [1.6, -1.2]]);
  // 앞: 진열창 둘(왼쪽 유리, 오른쪽 깨짐)과 유리문 자리
  for (const [t, state] of [[-2.45, 'glass'], [2.45, 'broken']] as const) windowUnit(onWall(g, w, d, 'S', t, 1.45), tx, state, '#3f4a44', 1.9, 1.7, false, rand);
  doorway(onWall(g, w, d, 'S', 0, 0.18), 1.1, 2.2, '#3f4a44', true);
  // 간판과 차양
  const sign = new T.Mesh(new T.PlaneGeometry(5.6, 0.8), new T.MeshStandardMaterial({ map: tx.pharmacy, roughness: 0.9 }));
  sign.position.set(0, h - 0.4, d / 2 + 0.09); g.add(sign);
  box(g, 5.8, 0.95, 0.12, 0, h - 0.4, d / 2 + 0.02, mat('#3f4a44', { metalness: 0.3 }), false);
  const awning = mat('#46634f', { roughness: 0.9 });
  const a1 = box(g, 2.3, 0.08, 1.0, -2.45, 2.6, d / 2 + 0.5, awning); a1.rotation.x = 0.32;
  const a2 = box(g, 2.3, 0.08, 1.0, 2.45, 2.45, d / 2 + 0.45, awning); a2.rotation.x = 0.55; a2.rotation.z = 0.08;
  // 모서리에 내민 초록 십자 표지
  const arm = mat('#4b4f50', { metalness: 0.4 });
  box(g, 0.06, 0.06, 0.6, w / 2 - 0.3, 2.95, d / 2 + 0.3, arm, false);
  const cross = mat('#3d7a4f', { roughness: 0.6 });
  box(g, 0.12, 0.62, 0.2, w / 2 - 0.3, 2.95, d / 2 + 0.62, cross);
  box(g, 0.12, 0.2, 0.62, w / 2 - 0.3, 2.95, d / 2 + 0.62, cross);
  // 옆·뒤 창(실내와 같은 자리)
  windowUnit(onWall(g, w, d, 'E', 2.0, 1.5), tx, 'glass', '#3f4a44', 1.0, 1.2, false, rand);
  windowUnit(onWall(g, w, d, 'W', -2.75, 1.5), tx, 'glass', '#3f4a44', 1.0, 1.2, false, rand);
  windowUnit(onWall(g, w, d, 'W', 2.0, 1.5), tx, 'boarded', '#3f4a44', 1.0, 1.2, false, rand);
  windowUnit(onWall(g, w, d, 'N', -2.75, 1.6), tx, 'boarded', '#3f4a44', 0.8, 1.0, false, rand);
  box(g, 0.1, h, 0.1, -w / 2 + 0.12, h / 2, d / 2 + 0.1, mat('#8a8a82', { metalness: 0.4, roughness: 0.6 }), false);
}

/**
 * 자재 창고(9단계에 새로 지었다): 콘크리트 기초 위 골함석 벽, 낮은 박공 함석지붕, 앞의 내린 셔터와 사슬 감긴 쪽문,
 * 높은 창, 녹물. 북동쪽 끝(숲 가장자리)에 서 있다.
 */
export function warehouse(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 8, d = s.d ?? 12, h = s.h ?? 5.2;
  const rand = seeded(919);
  const eave = h - 0.8;
  box(g, w + 0.14, 0.4, d + 0.14, 0, 0.2, 0, mat(PALETTE.foundation, { map: tx.concrete, tile: [1.5, 1.5] }));
  box(g, w, eave - 0.4, d, 0, 0.4 + (eave - 0.4) / 2, 0, mat('#8c9392', { map: tx.metal, tile: [1, eave] }));
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(g, 0.18, eave, 0.18, sx * w / 2, eave / 2, sz * d / 2, mat('#5f6566', { metalness: 0.4, roughness: 0.6 }), false);
  // 낮은 박공 함석지붕(용마루가 z 방향)
  const rise = h - eave, slab = Math.hypot(w / 2 + 0.35, rise), angle = Math.atan2(rise, w / 2 + 0.35);
  const roof = mat('#6d5d50', { roughness: 0.7, metalness: 0.35 });
  for (const side of [-1, 1]) {
    const m = box(g, slab, 0.08, d + 0.5, 0, 0, 0, roof);
    m.rotation.z = -side * angle;
    m.position.set(side * (slab / 2) * Math.cos(angle), eave + rise / 2 + 0.04, 0);
  }
  const gable = prism([[-w / 2, 0], [w / 2, 0], [0, rise]], 0.08);
  for (const end of [-1, 1]) {
    const m = new T.Mesh(gable, mat('#8c9392', { map: tx.metal, tile: [1, 1] }));
    m.position.set(0, eave, end * (d / 2 - 0.04)); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  // 앞: 내린 셔터(실내 x 0~3.2)와 셔터 통, 쪽문 자리(실내 x −2.4)
  const shutter = onWall(g, w, d, 'S', 1.6, 0.4);
  box(shutter, 3.2, 3.4, 0.06, 0, 1.7, 0, mat('#6e7373', { roughness: 0.6, metalness: 0.45 }), false);
  for (let y = 0.15; y < 3.4; y += 0.22) box(shutter, 3.2, 0.03, 0.08, 0, y, 0.01, mat('#575c5c', { metalness: 0.5 }), false);
  box(shutter, 3.5, 0.45, 0.4, 0, 3.6, 0.15, mat('#5a5f60', { metalness: 0.5, roughness: 0.5 }));
  for (const sx of [-1, 1]) box(shutter, 0.1, 3.4, 0.12, sx * 1.65, 1.7, 0.03, mat('#4b4f50', { metalness: 0.5 }), false);
  box(shutter, 1.6, 0.6, 0.02, -0.5, 0.9, 0.05, mat('#7a5034', { roughness: 0.8 }), false).rotation.z = 0.05;
  doorway(onWall(g, w, d, 'S', -2.4, 0.4), 1.1, 2.1, '#4b4f50', true);
  // 쪽문 위 갓등(꺼져 있다)과 디딤판
  box(onWall(g, w, d, 'S', -2.4, 2.75), 0.3, 0.16, 0.3, 0, 0, 0.18, mat('#3b3c37', { metalness: 0.4 }), false);
  box(g, 1.5, 0.4, 0.6, -2.4, 0.2, d / 2 + 0.3, mat(PALETTE.foundation, { map: tx.concrete, tile: [1.5, 1.5] }));
  // 높은 창(실내와 같은 자리)
  windowUnit(onWall(g, w, d, 'W', 2.5, 2.6), tx, 'glass', '#4b4f50', 1.2, 0.8, false, rand);
  windowUnit(onWall(g, w, d, 'E', -3.8, 2.6), tx, 'broken', '#4b4f50', 1.2, 0.8, false, rand);
  windowUnit(onWall(g, w, d, 'E', 2.6, 2.6), tx, 'boarded', '#4b4f50', 1.2, 0.8, false, rand);
  windowUnit(onWall(g, w, d, 'N', -2.2, 2.6), tx, 'glass', '#4b4f50', 1.4, 0.8, false, rand);
  // 홈통과 녹슨 드럼통 받침
  for (const sx of [-1, 1]) box(g, 0.12, eave, 0.12, sx * (w / 2 - 0.15), eave / 2, d / 2 + 0.1, mat('#7a6a5a', { metalness: 0.4, roughness: 0.6 }), false);
}

/**
 * 작은 사무실(9단계에 새로 지었다): 바랜 미장 벽, 아래 어두운 띠, 가로로 긴 창, 평지붕과 실외기, 유리 출입문 위의
 * 얇은 차양, 글씨가 지워진 간판.
 */
export function office(g: T.Group, tx: BuildingTextures, s: Solid) {
  const w = s.w ?? 8, d = s.d ?? 9, h = s.h ?? 3.6;
  const rand = seeded(577);
  box(g, w + 0.1, 0.2, d + 0.1, 0, 0.1, 0, mat(PALETTE.foundation, { map: tx.concrete, tile: [1.5, 1.5] }));
  box(g, w, h - 0.2, d, 0, 0.2 + (h - 0.2) / 2, 0, mat('#c2beb2', { map: tx.stucco, tile: [2.4, 2.4] }));
  box(g, w + 0.04, 0.6, d + 0.04, 0, 0.5, 0, mat('#6f706a', { map: tx.concrete, tile: [1.2, 1.2] }));
  box(g, w + 0.06, 0.12, d + 0.06, 0, h - 0.5, 0, mat('#8e8b82'), false);
  flatRoof(g, tx, w, d, h, '#aaa69a', [[-2, -1.5], [1.8, 1]]);
  cylinder(g, 0.12, 0.12, 0.8, 2.8, h + 0.4, -2.6, mat('#8a8d88', { metalness: 0.5 }), 8);
  const trim = '#4a4e4f';
  windowUnit(onWall(g, w, d, 'S', -1.6, 1.6), tx, 'glass', trim, 1.8, 1.2, false, rand);
  windowUnit(onWall(g, w, d, 'N', 1.8, 1.6), tx, 'glass', trim, 1.4, 1.2, false, rand);
  windowUnit(onWall(g, w, d, 'N', -2.2, 1.6), tx, 'broken', trim, 1.2, 1.2, false, rand);
  windowUnit(onWall(g, w, d, 'W', 2.0, 1.6), tx, 'broken', trim, 1.2, 1.2, false, rand);
  windowUnit(onWall(g, w, d, 'W', -2.5, 1.6), tx, 'glass', trim, 1.2, 1.2, false, rand);
  windowUnit(onWall(g, w, d, 'E', 2.0, 1.6), tx, 'glass', trim, 1.2, 1.2, false, rand);
  windowUnit(onWall(g, w, d, 'E', -2.6, 1.6), tx, 'boarded', trim, 1.0, 1.2, false, rand);
  doorway(onWall(g, w, d, 'S', 1.6, 0.2), 1.1, 2.2, trim, true);
  // 출입문 위 얇은 차양과 글씨가 지워진 간판
  box(g, 1.9, 0.1, 1.0, 1.6, 2.7, d / 2 + 0.5, mat('#5d6061', { metalness: 0.4, roughness: 0.5 }));
  box(g, 3.2, 0.7, 0.1, -1.4, h - 0.2 + 0.05, d / 2 + 0.06, mat('#d4d0c3', { roughness: 0.9 }), false);
  box(g, 2.6, 0.12, 0.02, -1.4, h - 0.12, d / 2 + 0.12, mat('#7d8a92', { roughness: 0.9 }), false);
  box(g, 0.1, h, 0.1, w / 2 - 0.12, h / 2, d / 2 + 0.1, mat('#8a8a82', { metalness: 0.4, roughness: 0.6 }), false);
}
