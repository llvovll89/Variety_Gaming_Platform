// 3세대 리그의 사람: 체형(갑주·경장·도포·웃통·치마), 머리·관모 23종, 얼굴 5종, 수염 5종, 소품, 성급 차림.
// 좌표는 "사람 공간"(엉덩이 [-1, 50, 0], 어깨 67줄, 머리 중심 [2, 76.4]): 기병은 말 공간과 같고, 보병은 발바닥(GROUND)이 땅에 닿게 옮긴다.
// 앞이 +x, 위가 +y, 관객 쪽(오른쪽 몸)이 +z. 오른손(가까운 손)이 무기를 든다.
import {
  add, band, basisX, basisY, bezier, box, cyl, dotAt, ell, folds, lamellar, lerp, limb, localToModel, merge, move, mul, nrm, onSurface,
  pivotZ, place, plates, pleats, quilt, R2D, rod, scales, strips, stroke, sub, then, len, dot,
} from './r3core.mjs';

/** 똑바로 선 발바닥 높이(사람 공간 y). */
export const GROUND = 21.9;
export const HIP = [-1, 50, 0];
const HEFT = { armor: 1.12, light: 1.06, bare: 1.05 };
const METAL_HATS = new Set(['helmet', 'plume', 'winged', 'horned', 'crested']);
const HAIR_NONE = new Set(['helmet', 'plume', 'winged', 'horned', 'crested', 'hood', 'nemes']);

/** 어깨 S에서 손 목표 G로 두 마디 팔. 닿지 않으면 쭉 편다. */
function armIK(S, G, L1, L2, pole) {
  let d = sub(G, S); const dl = len(d);
  if (dl > L1 + L2 - 0.1) { G = add(S, mul(d, (L1 + L2 - 0.1) / dl)); d = sub(G, S); }
  const D = len(d), u = mul(d, 1 / D);
  const a = (L1 * L1 - L2 * L2 + D * D) / (2 * D), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const pv = nrm(sub(pole, mul(u, dot(pole, u))));
  return { E: add(add(S, mul(u, a)), mul(pv, hh)), G };
}
/**
 * 갑옷 결(look.mail): 장수마다 갑옷이 달라 보이게 한다. 같은 자리(몸통·치마·팔다리·견갑)에 다른 무늬를 쓴다.
 *  lamellar 찰갑(기본), scale 어린갑(물고기 비늘), plate 판갑(넓은 판과 징), muscle 청동 흉갑(근육 본뜬 판, 가죽 띠 치마), leather 가죽 누빔.
 */
const MAIL_CACHE = new Map();
function mailPats(look, star) {
  const key = `${look.mail ?? 'lamellar'}|${star >= 3}`;
  if (!MAIL_CACHE.has(key)) MAIL_CACHE.set(key, makeMailPats(look.mail ?? 'lamellar', star >= 3));
  return MAIL_CACHE.get(key);
}
/** 경장 조끼는 ★3부터 금 장식이 들어간다(찰갑은 금 끈, 어린갑은 비늘 사이 금 끈, 흉갑은 가슴 선, 판갑·가죽은 금 징). */
function makeMailPats(mail, gold3) {
  const rivet = gold3 ? 'gold' : 'steelDark', accent = gold3 ? 'gold' : undefined;
  switch (mail) {
    case 'scale': return { cuirass: scales(2.4, 2.8), skirt: scales(2.4, 2.8), limb: scales(2, 2.6), pad: scales(2, 2.6), vest: scales(2.2, 2.6, accent), mirror: true };
    case 'plate': return { cuirass: plates(5.2, rivet), skirt: plates(3.2, rivet), limb: plates(3), pad: plates(2.2), vest: plates(4.4, rivet), mirror: false };
    case 'muscle': return { cuirass: muscle(), skirt: strips(1.9), limb: plates(6), pad: plates(2.6), vest: muscle(accent), mirror: false };
    case 'leather': return { cuirass: quilt(2.6, rivet), skirt: quilt(2.6), limb: quilt(2.4), pad: quilt(2.4), vest: quilt(2.4, rivet), mirror: false };
    default: return { cuirass: lamellar(3, 3.4, 'lace'), skirt: lamellar(2.8, 3.4, 'lace'), limb: lamellar(2.2, 4), pad: lamellar(2.4, 3), vest: lamellar(2.5, 3, accent), mirror: true };
  }
}
/** 청동 흉갑: 가슴 아래 선(line을 주면 그 재질), 가운데 골, 배 두 줄, 가슴 윗면 빛. */
const muscle = line => p => {
  if (p[0] > 2.6 && Math.abs(p[1] + 1.4) < 0.45 && Math.abs(p[2]) > 0.6) return line ? { mat: line, dt: 0 } : { dt: -2 };
  if (Math.abs(p[2]) < 0.35 && p[0] > 3 && p[1] < 1.6) return { dt: -1 };
  if (p[0] > 3 && p[1] < -2.6 && (Math.abs(p[1] + 3.6) < 0.3 || Math.abs(p[1] + 5.2) < 0.3)) return { dt: -1 };
  if (p[0] > 3 && p[1] > -0.8 && p[1] < 1.8 && p[2] > 1 && p[2] < 3.6) return { dt: 1 };
  return null;
};
/** 팔다리 끝 쪽 띠(소매 끝동·손목 띠). */
const cuff = (w, mat, dt = 0) => (p, pr) => (p[0] > pr.r[0] - w ? { mat, dt } : null);
const dir2 = a => [Math.sin(a * R2D), -Math.cos(a * R2D), 0];

// ── 다리 ──
function standLegs(look, pose, star, gw) {
  const P = [], b = look.build;
  const legs = { n: [4, 0], f: [-6, -2], ...pose.legs };
  const thighMat = b === 'bare' ? 'robe' : 'robeDark', armored = b === 'armor';
  for (const z of [1, -1]) {
    const far = z < 0, [a1, a2] = legs[far ? 'f' : 'n'], o = { far };
    const Hj = [-0.8, 49.6, 3.3 * z * gw], K = add(Hj, mul(dir2(a1), 12.6)), A = add(K, mul(dir2(a2), 12.4));
    const d2 = dir2(a2), fd = [Math.cos(a2 * R2D), Math.sin(a2 * R2D), 0];
    const heel = add(A, mul(d2, 1.2)), toe = add(heel, mul(fd, 4));
    P.push(limb(Hj, K, 3.1 * (1 + (gw - 1) * 0.6), { ...o, mat: thighMat, part: `thigh${z}` }));
    const shinMat = armored ? 'boot' : b === 'robe' || b === 'dress' ? 'robeDark' : 'wrap';
    P.push(limb(K, A, 2.3, { ...o, mat: shinMat, part: `shin${z}`, pat: shinMat === 'wrap' ? (p => ((Math.floor(p[0] * 0.9 + p[1] * 0.5) & 1) ? { dt: -1 } : null)) : undefined }));
    if (armored) {
      P.push(limb(add(K, mul(d2, 1.4)), add(A, mul(d2, -3.4)), 2.6, { ...o, mat: 'armor', part: `greave${z}`, clip: [[[0, 0, -z], -0.4]], pat: mailPats(look, star).limb, trim: star >= 3 ? { mat: 'gold', w: 0.9 } : undefined }));
      P.push(ell(K, [2.5, 2.4, 2.5], { ...o, mat: 'armor', part: `knee${z}` }));
    } else if (b === 'light' || b === 'bare') P.push(limb(add(A, mul(d2, -3.6)), heel, 2.45, { ...o, mat: 'boot', part: `shin${z}` }));
    P.push(limb(heel, toe, 1.5, { ...o, rz: 1.75, mat: b === 'dress' ? 'trim' : 'boot', part: `foot${z}` }));
  }
  return P;
}
function seatedLegs(look, star) {
  const P = [], b = look.build;
  for (const z of [1, -1]) {
    const far = z < 0, o = { far };
    const Hj = [-0.6, 49.4, 4.2 * z], K = [7.6, 44.6, 11.2 * z], A = [6.6, 34.4, 11.6 * z], Ft = [10, 33.6, 11.4 * z];
    P.push(limb(Hj, K, 3, { ...o, mat: b === 'bare' ? 'robe' : 'robeDark', part: `thigh${z}` }));
    P.push(limb(K, A, 2.3, { ...o, mat: b === 'armor' ? 'boot' : 'wrap', part: `shin${z}`, pat: b === 'armor' ? undefined : p => ((Math.floor(p[0] * 0.9 + p[1] * 0.5) & 1) ? { dt: -1 } : null) }));
    if (b === 'armor') P.push(limb(add(K, [0.4, -1.2, 0.3 * z]), add(A, [0.6, 3.4, 0.3 * z]), 2.6, { ...o, mat: 'armor', part: `greave${z}`, clip: [[[0, 0, -z], -0.4]], pat: mailPats(look, star).limb, trim: star >= 3 ? { mat: 'gold', w: 0.9 } : undefined }));
    else P.push(limb(add(A, [0.2, 3.6, 0]), A, 2.45, { ...o, mat: 'boot', part: `shin${z}` }));
    P.push(limb(A, Ft, 1.7, { ...o, mat: 'boot', part: `foot${z}` }));
  }
  return P;
}

// ── 몸통 ──
function torso(look, pose, star, gw, mounted, br) {
  const P = [], b = look.build, g = (x, z) => [x * gw, z * gw];
  const chestC = [0.6, 62.8 + br, 0];
  const skinBody = b === 'bare', main = skinBody ? 'skin' : 'robe';
  const gold3 = star >= 3, edge = gold3 ? 'gold' : 'lame';
  const R = (rx, ry, rz) => [rx * gw, ry, rz * gw];
  const belly = (look.gear ?? []).includes('belly');
  // 바탕 몸(웃통은 근육 무늬)
  const abs = p => (Math.abs(p[2]) < 0.35 && p[0] > 2 ? { dt: -1 } : p[0] > 2.6 && (Math.abs(p[1] - 1.2) < 0.3 || Math.abs(p[1] + 1.4) < 0.3) ? { dt: -1 } : null);
  const pecs = p => (p[0] > 2.8 && Math.abs(p[1] + 1.7) < 0.35 && Math.abs(p[2]) > 0.5 ? { dt: -1 } : Math.abs(p[2]) < 0.3 && p[0] > 3 && p[1] < 1 ? { dt: -1 } : null);
  P.push(ell([-1.2, 50.6, 0], R(4.8, 3.8, 6), { mat: skinBody ? 'robe' : main, part: 'pelvis' }));
  P.push(ell([-0.4, 56, 0], R(4.3, 4.7, 5.4), { mat: main, part: skinBody ? 'torso' : 'belly', pat: skinBody && !belly ? abs : undefined }));
  P.push(ell(chestC, R(5.1, 5.9, 6.7), { mat: main, part: skinBody ? 'torso' : 'chest', pat: skinBody ? pecs : b === 'robe' || b === 'dress' ? crossCollar : undefined }));
  if (belly) P.push(ell([1.6, 55, 0], R(5.6, 5.8, 6.1), { mat: main, part: skinBody ? 'torso' : 'belly', pat: skinBody ? (p => (Math.abs(p[2]) < 0.3 && Math.abs(p[1]) < 0.4 && p[0] > 3 ? { dt: -2 } : null)) : undefined }));
  const beltY = 52.9, mp = mailPats(look, star);
  if (b === 'armor') {
    const mirror = p => {
      const dy = p[1] - 0.2, dz = p[2] * 1.05;
      if (p[0] > 0 && dy * dy + dz * dz < 6.6) return { mat: 'gold', dt: dy * dy + dz * dz > 3.6 ? -1 : dy > 0.4 && dz > 0 ? 1 : 0 };
      return null;
    };
    P.push(ell(chestC, R(6, 6.6, 7.5), { mat: 'armor', part: 'cuirass', clip: [[[0, 1, 0], 4.2], [[0, -1, 0], 6]], pat: mp.mirror ? merge(mirror, mp.cuirass) : mp.cuirass, trim: { mat: edge, w: 1 } }));
    P.push(ell([-0.4, 55.6, 0], R(belly ? 6.6 : 5.2, 4.8, belly ? 7 : 6.2), { mat: 'lame', part: 'tasset', clip: [[[0, 1, 0], 2.6]], pat: mp.skirt }));
    if (mounted) P.push(ell([-1.4, 49.6, 0], R(6.6, 6.2, 8), { mat: 'lame', part: 'skirt', clip: [[[0, 1, 0], 1.6], [[0, -1, 0], 5.6]], pat: mp.skirt, trim: { mat: edge, w: 1 } }));
    else {
      const sw = pose.skirt ?? 0;
      P.push(ell([-1.2 + sw * 0.3, 36, 0], R(6.8, 16, 8), { mat: 'robe', part: 'cloth', clip: [[[0, 1, 0], 13.5], [[0, -1, 0], 1]], pat: pleats(10, sw) }));
      P.push(ell([-1.3 + sw * 0.2, 40.6, 0], R(7.3, 12.4, 8.6), { mat: 'lame', part: 'skirt', clip: [[[0, 1, 0], 10.8], [[0, -1, 0], -0.8]], pat: mp.skirt, trim: { mat: edge, w: 1 } }));
    }
  } else if (b === 'light') {
    P.push(ell([0.2, 60.4 + br, 0], R(5.7, 9.4, 7.2), { mat: 'armor', part: 'vest', clip: [[[0, 1, 0], 6.6], [[0, -1, 0], 6.8]], pat: mp.vest, trim: { mat: gold3 ? 'gold' : 'leather', w: 0.9 } }));
    if (!mounted) {
      const sw = pose.skirt ?? 0;
      P.push(ell([-1.2 + sw * 0.3, 36.4, 0], R(6.6, 16, 7.8), { mat: 'robe', part: 'cloth', clip: [[[0, 1, 0], 14.5], [[0, -1, 0], 0.6]], pat: merge(p => (p[1] < 0.6 ? { mat: gold3 ? 'gold' : 'trim', dt: 0 } : null), pleats(9, sw)) }));
    } else P.push(ell([-1.2, 49.6, 0], R(6.2, 5.6, 7.6), { mat: 'robe', part: 'cloth', clip: [[[0, 1, 0], 2], [[0, -1, 0], 4.6]], pat: p => (p[1] < -3.6 ? { mat: gold3 ? 'gold' : 'trim', dt: 0 } : null) }));
  } else if (b === 'robe' || b === 'dress') {
    const sw = pose.skirt ?? 0, dress = b === 'dress';
    const hemTop = dress ? -2.2 : -1.6;
    P.push(ell([-1 + sw * 0.2, 26, 0], R(dress ? 9.6 : 8.6, 26, dress ? 10.6 : 9.6), {
      mat: 'robe', part: 'robeSkirt', clip: [[[0, 1, 0], 23.5], [[0, -1, 0], dress ? 3.2 : 2.6]],
      pat: merge(p => (p[1] < hemTop ? { mat: star >= 5 ? 'gold' : 'trim', dt: 0 } : null), pleats(dress ? 13 : 11, sw)),
    }));
  } else if (b === 'bare') {
    if (!mounted) {
      const sw = pose.skirt ?? 0;
      P.push(ell([4.2 + sw * 0.3, 44, 0], [2.6, 7.6, 4], { mat: 'robe', part: 'flap', clip: [[[0, 1, 0], 6.4], [[0, -1, 0], 5.4], [[-1, 0, 0], -1]], pat: merge(p => (p[1] < -3.8 ? { mat: 'trim', dt: 0 } : null), folds(1.6)) }));
    }
  }
  // 허리띠(도포·치마는 넓은 띠)
  const sash = b === 'robe' || b === 'dress' || b === 'bare';
  P.push(ell([-0.4, beltY, 0], R(belly ? 6.9 : sash ? 5.5 : 5.6, sash ? 2 : 1.5, belly ? 7.2 : sash ? 6.5 : 6.6), {
    mat: star >= 5 ? 'red' : sash ? 'sash' : 'leather', part: 'belt',
    pat: p => (p[0] > 3.8 && Math.abs(p[2]) < 1.6 && !sash ? { mat: 'gold', dt: Math.abs(p[2]) < 0.6 ? 1 : 0 } : sash && Math.abs(p[1]) > 1.3 ? { mat: star >= 3 ? 'gold' : 'sash', dt: -1 } : null),
  }));
  // 깃·목
  if (!skinBody) P.push(ell([0.9, 67.8 + br, 0], [3.8 * gw, 1.7, 4.6 * gw], { mat: b === 'armor' ? 'red' : 'trim', part: 'collar' }));
  P.push(limb([0.9, 67.6 + br, 0], [1.5, 71.4 + br, 0], 2.2 * (1 + (gw - 1) * 0.6), { mat: 'skin', part: 'neck' }));
  return { P, chestC, g };
}
/** 도포 섶: 오른쪽 위에서 왼쪽 아래로 여민 깃. */
const crossCollar = p => (p[0] > 1.4 && Math.abs(p[2] - (p[1] - 2.6) * 0.75) < 0.75 ? { mat: 'trim', dt: 0 } : null);

// ── 팔 ──
function arms(look, pose, star, gw, br, grips) {
  const P = [], b = look.build, gs = 1 + (gw - 1) * 0.55;
  const Sn = [0.4, 67 + br, 6.8 * gs], Sf = [0.4, 67 + br, -6.8 * gs];
  const res = {};
  for (const [S, z] of [[Sn, 1], [Sf, -1]]) {
    const far = z < 0, G = z > 0 ? grips.R : grips.L;
    const a = armIK(S, G, 8.6, 8.2, z > 0 ? [-0.2, -1, 0.5] : [-0.3, -1, -0.5]);
    res[z > 0 ? 'R' : 'L'] = a.G;
    const o = { far };
    if (b === 'robe' || b === 'dress') {
      P.push(limb(S, a.E, 2.7, { ...o, mat: 'robe', part: `ua${z}` }));
      P.push(limb(a.E, a.G, 2.5, { ...o, mat: 'robe', part: `fa${z}`, pat: cuff(1.2, star >= 5 ? 'gold' : 'trim') }));
      // 넓은 소매가 아래로 처진다.
      const mid = lerp(a.E, a.G, 0.62);
      P.push(ell(add(mid, [0, -2.3, 0]), [3.2, 2.6, 1.9], { ...o, mat: 'robe', part: `fa${z}`, ax: basisX(sub(a.G, a.E)), pat: cuff(0.8, star >= 5 ? 'gold' : 'trim') }));
      P.push(ell(a.G, [1.7, 1.7, 1.7], { ...o, mat: 'skin', part: `hand${z}` }));
    } else if (b === 'bare') {
      P.push(limb(S, a.E, 2.6 * gs, { ...o, mat: 'skin', part: `ua${z}` }));
      P.push(limb(a.E, a.G, 2.2 * gs, { ...o, mat: 'skin', part: `fa${z}`, pat: cuff(2, 'leather') }));
      P.push(ell(a.G, [1.9, 1.9, 1.9], { ...o, mat: 'skin', part: `hand${z}` }));
    } else {
      P.push(limb(S, a.E, 2.4 * gs, { ...o, mat: 'robe', part: `ua${z}` }));
      P.push(limb(a.E, a.G, 2.2 * gs, { ...o, mat: b === 'armor' ? 'armor' : 'leather', part: `fa${z}`, pat: b === 'armor' ? mailPats(look, star).limb : (p => (Math.abs(p[0]) < 0.4 ? { dt: -1 } : null)) }));
      P.push(ell(a.G, [1.9, 1.9, 1.9], { ...o, mat: b === 'armor' ? 'leather' : 'skin', part: `hand${z}` }));
    }
    // 어깨: 갑주는 두 겹 갑편, 경장은 한 겹, 웃통은 ★4부터. ★4는 크고 금 장식.
    // 견갑은 ★1부터 몸집에 견줘 크게(멀리서도 어깨가 넓어 보이게), ★4는 더 크고 금 장식.
    const big = star >= 4, k = big ? 1.3 : 1.12, ax = basisX([1, 0, 0], nrm([0, 1, 0.35 * z]));
    const pad = { mat: 'armor', far, ax, pat: mailPats(look, star).pad, trim: { mat: star >= 3 ? 'gold' : 'lame', w: 1 } };
    if (b === 'armor' || (big && b !== 'robe' && b !== 'dress')) {
      P.push(ell(add(S, [-0.3, 0.3, 0.9 * z]), [4.4 * k, 3 * k, 3.8 * k], { ...pad, part: `pa${z}`, clip: [[[0, -1, 0], 1.6]] }));
      P.push(ell(add(S, [-0.2, -1.9, 1.4 * z]), [4 * k, 2.7 * k, 3.4 * k], { ...pad, part: `pb${z}`, clip: [[[0, -1, 0], 1.4]] }));
    } else if (b === 'light') P.push(ell(add(S, [-0.2, 0, 0.8 * z]), [3.6, 2.6, 3.2], { ...pad, part: `pa${z}`, clip: [[[0, -1, 0], 1.4]] }));
    if (big && b !== 'robe' && b !== 'dress') P.push(ell(add(S, [0.4, 1.4 * k, 1.2 * z]), [2.4, 2, 2.4], { mat: 'gold', far, part: `pa${z}`, pat: p => (p[1] > 0.6 && p[0] > 0.3 ? { mat: 'red', dt: 1 } : null) }));
  }
  return { P, Sn, Sf, hands: res };
}

// ── 머리·관모 ──
function headPrims(look, star, br) {
  const hc = [2, 76.4 + br, 0], H = l => add(hc, l);
  const P = [], hat = look.hat, female = look.face === 'female';
  const head = ell(hc, [4.4, 5.6, 4.3], { mat: 'skin', part: 'head' });
  P.push(head);
  P.push(ell(H([1.2, -2.8, 0]), female ? [3, 2.5, 3.2] : [3.3, 2.7, 3.5], { mat: 'skin', part: 'head' }));
  P.push(ell(H([0.1, -0.5, 4.1]), [1, 1.5, 0.7], { mat: 'skin', part: 'head' }));
  const hairFull = () => {
    P.push(ell(H([-1.7, -0.6, 0]), [3.7, 5.1, 4.4], { mat: 'hair', part: 'hair', clip: [[[1, 0, 0], 0.4]] }));
    P.push(ell(H([-0.4, 0.9, 0]), [4.8, 5.2, 4.7], { mat: 'hair', part: 'hair', clip: [[nrm([1, -2.45, 0]), 0.79], [[0, -1, 0], 4.6]] }));
  };
  if (!HAIR_NONE.has(hat) && hat !== 'bald' && hat !== 'feathers') hairFull();
  const gold3 = star >= 3;
  if (METAL_HATS.has(hat)) {
    const ribs = p => (Math.sin(Math.atan2(p[2], p[0]) * 8) > 0.86 && p[1] > 0.8 ? { dt: -1 } : null);
    P.push(ell(H([-0.3, 1.6, 0]), [5, 5.4, 4.9], { mat: 'hat', part: 'helm', clip: [[[0, -1, 0], 0]], trim: { mat: gold3 ? 'gold' : 'hatDark', w: 1 }, pat: ribs }));
    P.push(ell(H([-1.2, -0.6, 0]), [4.8, 4.6, 5.1], { mat: 'hatDark', part: 'guard', clip: [[[0, 1, 0], 2.4], [[0, -1, 0], 3.6], [[1, 0, 0], 1.8]], pat: lamellar(1.8, 2.6) }));
    if (hat !== 'crested') P.push(limb(H([-0.4, 6.6, 0]), H([-0.6, 8.8, 0]), 0.8, { mat: gold3 ? 'gold' : 'hat', part: 'helm' }));
    if (hat === 'helmet') P.push(ell(H([4.4, 1.7, 0]), [1.7, 0.45, 3.4], { mat: 'hat', part: 'helm' }));
    if (hat === 'winged') for (const z of [1, -1]) P.push(limb(H([-0.4, 3.4, 4.5 * z]), H([-4.4, 9.4, 6.4 * z]), 0.45, { rz: 2, up: [0, 0, 1], mat: gold3 ? 'gold' : 'steel', part: `wing${z}`, far: z < 0 }));
    if (hat === 'horned') for (const z of [1, -1]) {
      P.push(limb(H([0.4, 3.8, 4.3 * z]), H([1.8, 7.8, 6.2 * z]), 1.2, { mat: 'horn', part: `horn${z}`, far: z < 0 }));
      P.push(limb(H([1.8, 7.8, 6.2 * z]), H([3.8, 10.6, 5.8 * z]), 0.75, { mat: 'horn', part: `horn${z}`, far: z < 0 }));
    }
    if (hat === 'crested') {
      P.push(ell(H([1.0, -1.6, 0]), [4.2, 3.8, 4.8], { mat: 'hat', part: 'helm', clip: [[[0, 1, 0], 3.2], [[1, 0, 0], 0.9]] }));
      P.push(ell(H([-0.8, 7.6, 0]), [6.2, 2.8, 0.9], { mat: 'plume', part: 'crest', clip: [[[0, -1, 0], 1.4]], pat: p => (Math.floor((p[0] + 9) * 0.9) % 3 === 0 ? { dt: -1 } : null) }));
      P.push(ell(H([-0.6, 6.6, 0]), [4.4, 0.8, 1.2], { mat: gold3 ? 'gold' : 'hatDark', part: 'crest' }));
    }
  } else if (hat === 'feathers') {
    P.push(ell(H([-1.7, -0.6, 0]), [3.7, 5.1, 4.4], { mat: 'hair', part: 'hair', clip: [[[1, 0, 0], 0.4]] }));
    P.push(ell(H([-0.3, 1.3, 0]), [4.9, 5, 4.8], { mat: 'gold', part: 'crown', clip: [[[0, -1, 0], -0.6]], pat: p => (p[1] < 1.7 ? { dt: p[1] < 1.1 ? -1 : 1 } : Math.abs(p[2]) < 0.9 && p[0] > 2 ? { mat: 'red', dt: 0 } : null) }));
    P.push(limb(H([3.2, 3.6, 0]), H([4.4, 8.6, 0]), 1.4, { mat: 'gold', rz: 2.4, part: 'crest', pat: p => (Math.abs(p[2]) < 0.7 && Math.abs(p[0]) < 1.2 ? { mat: 'red', dt: 1 } : null) }));
    P.push(ell(H([-0.8, 6.6, 0]), [1.8, 1.5, 1.8], { mat: 'red', part: 'knob' }));
  } else if (hat === 'crown') {
    P.push(ell(H([-0.9, 5.9, 0]), [2.7, 2.5, 2.3], { mat: 'hat', part: 'cap', clip: [[[0, -1, 0], 1.1]], pat: p => (p[1] < -0.4 ? { mat: gold3 ? 'gold' : 'hatDark', dt: 0 } : null) }));
    P.push(limb(H([-0.9, 6.5, -3.8]), H([-0.9, 6.5, 3.8]), 0.38, { mat: 'gold', part: 'pin' }));
  } else if (hat === 'lordcap') {
    P.push(ell(H([-0.5, 3.6, 0]), [5, 4.2, 4.85], { mat: 'hat', part: 'cap', clip: [[[0, -1, 0], 0.6]], trim: { mat: gold3 ? 'gold' : 'hatDark', w: 0.9 } }));
    P.push(ell(H([-0.9, 8.2, 0]), [4.4, 3.4, 1.5], { mat: 'hat', part: 'cap', ax: basisX(nrm([1, -0.3, 0])), clip: [[[0, -1, 0], 1]], trim: { mat: gold3 ? 'gold' : 'hatDark', w: 0.8 } }));
    P.push(ell(H([4.4, 3.8, 0]), [0.7, 1, 1], { mat: 'gold', part: 'cap' }));
  } else if (hat === 'scholar') {
    P.push(ell(H([-0.6, 2.4, 0]), [5.1, 5, 4.9], { mat: 'hat', part: 'cap', clip: [[[0, -1, 0], 0.2], [nrm([1, -1.2, 0]), 3.1]], pat: p => (Math.sin(Math.atan2(p[2], p[0]) * 7) > 0.7 ? { dt: -1 } : null) }));
  } else if (hat === 'hood') {
    P.push(ell(H([-0.5, 1, 0]), [5.3, 6.4, 5.1], { mat: 'hat', part: 'hood', holes: [ell(H([4.8, -2, 0.6]), [4.4, 3.7, 4.2])], pat: folds(1.3) }));
    P.push(ell(H([-1.4, -7.2, 0]), [5.4, 2.6, 6.8], { mat: 'hat', part: 'cowl', pat: folds(1.2, 1), trim: undefined }));
  } else if (hat === 'hairpin') {
    P.push(ell(H([-2.6, 5, 0]), [2.9, 2.6, 2.6], { mat: 'hair', part: 'bun' }));
    P.push(ell(H([-3.4, -3.4, 0]), [2.4, 5.4, 3.4], { mat: 'hair', part: 'hair' }));
    P.push(limb(H([0.4, 7.2, 1.8]), H([-5.6, 3, 1.4]), 0.35, { mat: 'gold', part: 'pin' }));
    P.push(ell(H([0.2, 7.2, 1.8]), [0.9, 0.9, 0.9], { mat: 'red', part: 'pin' }));
  } else if (hat === 'ponytail') {
    P.push(ell(H([-4.3, 2.6, 0]), [1.1, 1.5, 1.8], { mat: 'hat', part: 'ribbon' }));
  } else if (hat === 'topknot') {
    P.push(ell(H([-0.6, 6.5, 0]), [2.1, 2, 2.1], { mat: 'hair', part: 'bun' }));
    P.push(ell(H([-0.6, 5.6, 0]), [2.3, 0.6, 2.3], { mat: 'hat', part: 'bun' }));
  } else if (hat === 'headband' || hat === 'bandana') {
    P.push(ell(H([-0.3, 2.4, 0]), [5, hat === 'bandana' ? 2.2 : 1, 4.85], { mat: 'hat', part: 'band', pat: p => (Math.abs(p[1]) < 0.25 ? { dt: -1 } : null) }));
    if (gold3) P.push(ell(H([4.7, 2.4, 0]), [0.6, 0.9, 1.1], { mat: 'gold', part: 'band' }));
  } else if (hat === 'wild') {
    for (const [tip, base] of [[[-6.6, 3.6, 0], [-3, 2, 0]], [[-5.4, 7, 2.4], [-2, 4, 1.4]], [[-5.4, 7, -2.4], [-2, 4, -1.4]], [[-2, 9, 0], [-1, 5, 0]], [[1.4, 8.4, 2], [0.6, 5, 1]], [[-7, -0.2, 2.6], [-3.4, -0.6, 2]], [[-6.6, 0.6, -2.6], [-3.4, -0.6, -2]], [[2.8, 7, -1.6], [1, 4.8, -1]]]) P.push(limb(H(base), H(tip), 1.4, { mat: 'hair', part: 'hair' }));
  } else if (hat === 'bald') {
    P.push(ell(H([-1.8, -1.4, 0]), [3.8, 3.4, 4.5], { mat: 'hair', part: 'hair', clip: [[[1, 0, 0], 0.4], [[0, 1, 0], 1]] }));
  } else if (hat === 'laurel') {
    for (let a = -165; a <= 165; a += 30) {
      const c = Math.cos(a * R2D), s = Math.sin(a * R2D);
      P.push(ell(H([4.9 * c - 0.3, 2.8 - 0.6 * c, 4.85 * s]), [1.5, 0.75, 0.55], { mat: 'hat', part: 'laurel', ax: basisX([-s, 0.35, c]) }));
    }
  } else if (hat === 'tophat') {
    P.push(cyl(H([-0.3, 4.1, 0]), [6.4, 0.35, 6.1], { mat: 'hat', part: 'tophat' }));
    P.push(cyl(H([-0.4, 8.2, 0]), [4.4, 4, 4.3], { mat: 'hat', part: 'tophat', pat: band(-3.9, -2.6, 'trim') }));
  } else if (hat === 'nemes') {
    const stripes = p => (Math.floor((p[1] + 30) * 0.8) % 2 ? { mat: 'gold', dt: 0 } : null);
    P.push(ell(H([-0.6, 1.6, 0]), [5.4, 6, 5.3], { mat: 'hat', part: 'nemes', clip: [[nrm([1, -0.25, 0]), 3], [[0, -1, 0], 6.2]], pat: stripes }));
    for (const z of [1, -1]) P.push(limb(H([0.4, -2, 4.6 * z]), H([1.2, -11, 5.4 * z]), 0.9, { rz: 2.4, up: [1, 0, 0], mat: 'hat', part: `lappet${z}`, far: z < 0, pat: stripes }));
    P.push(limb(H([-4, -1, 0]), H([-5, -9, 0]), 1.6, { rz: 3, mat: 'hat', part: 'nemes', pat: stripes }));
    P.push(ell(H([4.9, 3.4, 0]), [0.8, 1.2, 0.6], { mat: 'gold', part: 'nemes' }));
  } else if (hat === 'kingcrown') {
    P.push(cyl(H([-0.3, 3.6, 0]), [5, 1.3, 4.9], { mat: 'hat', part: 'crown', holes: [ell(H([-0.3, 3.6, 0]), [4.4, 3, 4.3])] }));
    for (const a of [-70, -20, 25, 70, 115, 160]) {
      const c = Math.cos(a * R2D), s = Math.sin(a * R2D);
      P.push(limb(H([4.8 * c - 0.3, 4.6, 4.7 * s]), H([5.1 * c - 0.3, 7.4, 5 * s]), 0.75, { mat: 'hat', part: 'crown' }));
    }
    P.push(ell(H([4.85, 3.6, 0]), [0.6, 0.8, 0.9], { mat: 'red', part: 'crown' }));
  } else if (hat === 'furcap') {
    P.push(ell(H([-0.3, 2.6, 0]), [5.6, 2.1, 5.5], { mat: 'fur', part: 'fur', pat: p => (Math.sin(Math.atan2(p[2], p[0]) * 14) > 0.6 ? { dt: -1 } : null) }));
    P.push(ell(H([-0.5, 4.4, 0]), [4.6, 4.4, 4.5], { mat: 'hat', part: 'cap', clip: [[[0, -1, 0], 0.4]] }));
    P.push(ell(H([-0.6, 8.6, 0]), [1, 1, 1], { mat: 'gold', part: 'cap' }));
    for (const z of [1, -1]) P.push(ell(H([-0.6, -0.8, 4.3 * z]), [2, 3.4, 1.1], { mat: 'fur', part: `flap${z}`, far: z < 0 }));
  } else if (hat === 'bob') {
    P.push(ell(H([-0.5, 0.6, 0]), [5, 5.5, 4.9], { mat: 'hair', part: 'hair', clip: [[nrm([1, -0.6, 0]), 2.9], [[0, -1, 0], 4.6]] }));
  }
  return { P, head, hc };
}
/** 깃·술·끈·머리 꼬리: 머리 둘레의 얇은 것(광선 칠 뒤에 긋는다). */
function headLines(buf, look, pose, star, T, hc) {
  const H = l => T.p(add(hc, l)), sw = pose.sway ?? 0, hat = look.hat;
  if (hat === 'plume' || (hat === 'helmet' && star >= 3)) {
    const long = hat === 'plume';
    const pts = bezier(long ? [[-0.6, 8.6, 0], [-2.6, 11.4, 0], [-8 - sw, 10.6, 0.4], [-12.5 - sw * 1.5, 3 - sw * 0.3, 0.8]] : [[-0.6, 8.6, 0], [-1.8, 10.6, 0], [-4.6 - sw, 10, 0], [-6.6 - sw, 6.6, 0]]).map(H);
    stroke(buf, pts, pts.map((_, i) => (long ? 3.4 : 2.6) - (i / pts.length) * 2.2), (s, k) => ['plume', k < -0.3 ? 5 : (Math.floor(s * 18) % 3 === 0 ? 2 : 3)], 'plume', 0.4);
  }
  if (hat === 'feathers') {
    for (const z of [1.6, -1.6]) {
      const far = z < 0;
      const pts = bezier([[-0.8, 5.2, z], [-2.5, 15.5, z * 2], [-16 - sw, 17 - sw * 0.3, z * 3], [-23 - sw * 2, 7.5 - sw * 0.6, z * 3.6]]).map(H);
      stroke(buf, pts, pts.map((_, i) => { const t = i / (pts.length - 1); return t < 0.6 ? 2 : 2 - (t - 0.6) * 2.5; }), (s, k) => {
        const bnd = Math.floor(s * 11) % 3 === 0;
        return [bnd ? 'bar' : 'feather', (bnd ? 2 : k < 0 ? 5 : 3) - (far ? 1 : 0)];
      }, far ? 'featherF' : 'featherN', 0.2);
    }
    stroke(buf, [H([-3.6, 0.5, 0]), H([-5.4, -3.5, 0.4]), H([-6 - sw * 0.5, -8.5, 0.6])], [2.6, 2.2, 1.4], (s, k) => ['hair', k < -0.3 ? 4 : 2], 'hairtail');
  }
  if (hat === 'scholar') for (const z of [1.6, -1.2]) {
    const pts = bezier([[-4.6, 1.6, z], [-6.6, -1, z * 1.2], [-7.4 - sw, -6, z * 1.4], [-8.6 - sw * 1.4, -11, z * 1.6]], 8).map(H);
    stroke(buf, pts, 2, (s, k) => ['hat', (k < 0 ? 4 : 2) - (z < 0 ? 1 : 0)], 'ribbon', 0.3);
  }
  if (hat === 'headband' || hat === 'bandana') for (const z of [1.2, -0.4]) {
    const pts = bezier([[-4.8, 2.4, z * 0.6], [-7.2 - sw * 0.5, 1.6, z], [-9.4 - sw, -0.6, z * 1.4], [-11.4 - sw * 1.5, -3 + (z < 0 ? -1.4 : 0), z * 1.6]], 8).map(H);
    stroke(buf, pts, [2.4, 2.2, 2, 2, 1.8, 1.6, 1.5, 1.3, 1], (s, k) => ['hat', (k < 0 ? 4 : 3) - (z < 0 ? 1 : 0)], 'ribbon', 0.3);
  }
  if (hat === 'ponytail') {
    const pts = bezier([[-4.8, 2.4, 0], [-8 - sw, 1, 0.4], [-9.6 - sw * 1.4, -5, 0.8], [-8.4 - sw * 1.8, -13, 1]], 12).map(H);
    stroke(buf, pts, pts.map((_, i) => 3.4 - (i / pts.length) * 2.4), (s, k) => ['hair', k < -0.3 ? 4 : Math.floor(s * 20) % 4 === 0 ? 1 : 2], 'hairtail', 0.3);
  }
  if (hat === 'hood') {
    const pts = bezier([[-4.4, 3, 0], [-7.6, 2, 0], [-9 - sw, -2, 0.3], [-9.4 - sw * 1.4, -6.4, 0.6]], 8).map(H);
    stroke(buf, pts, [3.6, 3.4, 3, 2.6, 2.2, 1.8, 1.4, 1.2, 1], (s, k) => ['hat', k < -0.3 ? 4 : 2], 'hoodtip', 0.2);
  }
}

// ── 얼굴·수염 ──
function beardPrims(look, hc) {
  const H = l => add(hc, l), P = [], beard = look.beard ?? 'none', o = { mat: 'beard', part: 'beard' };
  if (beard === 'goatee') P.push(limb(H([3.9, -6.4, 0.3]), H([4.3, -9.4, 0.4]), 1.2, { ...o, rz: 1.3 }));
  if (beard === 'full' || beard === 'wild' || beard === 'long') P.push(ell(H([1.1, -3.4, 0]), [3.9, 3.4, 4.1], { ...o, clip: [[[0, 1, 0], 0.2], [[-1, 0, 0], 1.4]], pat: p => (Math.sin(p[2] * 2.6 + p[0]) > 0.75 ? { dt: -1 } : null) }));
  if (beard === 'full' || beard === 'wild') P.push(ell(H([3.3, -6.6, 0.2]), [2.4, 2.4, 2.8], { ...o, pat: p => (Math.sin(p[2] * 2.6) > 0.75 ? { dt: -1 } : null) }));
  if (beard === 'long') {
    P.push(limb(H([3.4, -5.8, 0.3]), H([3.8, -13, 0.5]), 2.4, { ...o, rz: 2.8, pat: p => (Math.sin(p[2] * 2.4) > 0.6 ? { dt: -1 } : null) }));
    P.push(limb(H([3.8, -12, 0.5]), H([3.4, -18.4, 0.6]), 1.4, { ...o, rz: 1.8, pat: p => (Math.sin(p[2] * 2.4) > 0.6 ? { dt: -1 } : null) }));
  }
  return P;
}
function faceLines(buf, look, pose, star, T, head, hc, M) {
  const F = l => localToModel(head, onSurface(head, l));
  const face = look.face ?? 'fierce', shut = pose.eyes === 'shut';
  const browC = face === 'old' ? M.beard.ramp[4] : M.hair.ramp[1], parts = ['head'], fparts = ['head', 'beard'];
  const en = F([3.2, 0.1, 2.3]), ef = F([3.9, 0.1, -1.4]);
  const EYE = '#1e1410', WHITE = '#efe6da';
  if (shut) { dotAt(buf, en, browC, parts); dotAt(buf, en, browC, parts, -1, 0); dotAt(buf, ef, browC, parts); }
  else if (face === 'bold') {
    dotAt(buf, en, EYE, parts); dotAt(buf, en, WHITE, parts, -1, 0); dotAt(buf, en, WHITE, parts, 0, 1); dotAt(buf, en, WHITE, parts, -1, 1); dotAt(buf, en, WHITE, parts, 1, 0);
    dotAt(buf, ef, EYE, parts); dotAt(buf, ef, WHITE, parts, -1, 0);
  } else if (face === 'calm') {
    dotAt(buf, en, EYE, parts); dotAt(buf, en, M.skin.ramp[0], parts, -1, 0); dotAt(buf, en, M.skin.ramp[1], parts, -1, -1); dotAt(buf, en, M.skin.ramp[1], parts, 0, -1);
    dotAt(buf, ef, EYE, parts);
  } else if (face === 'female') {
    dotAt(buf, en, EYE, parts); dotAt(buf, en, EYE, parts, 0, 1); dotAt(buf, en, '#f4ece4', parts, -1, 0); dotAt(buf, en, EYE, parts, -1, -1); dotAt(buf, en, EYE, parts, 0, -1); dotAt(buf, en, EYE, parts, 1, -1);
    dotAt(buf, ef, EYE, parts); dotAt(buf, ef, EYE, parts, 0, 1);
    dotAt(buf, F([3.4, -1.6, 3]), '#e89a8a', parts);
  } else {
    dotAt(buf, en, EYE, parts); dotAt(buf, en, WHITE, parts, -1, 0); dotAt(buf, en, browC, parts, -1, -1); dotAt(buf, en, browC, parts, 0, -1);
    dotAt(buf, ef, EYE, parts);
  }
  // 눈썹: 사나운 얼굴은 콧날 쪽이 내려오고, 부릅뜬 얼굴은 굵다. 여자는 가늘고 높다.
  if (face === 'female') { dotAt(buf, en, M.hair.ramp[2], parts, -1, -3); dotAt(buf, en, M.hair.ramp[2], parts, 0, -3); }
  else if (face === 'calm' || face === 'old') { dotAt(buf, en, browC, parts, -1, -2); dotAt(buf, en, browC, parts, 0, -2); dotAt(buf, en, browC, parts, 1, -2); dotAt(buf, ef, browC, parts, 0, -2); }
  else {
    dotAt(buf, en, browC, parts, -1, -2); dotAt(buf, en, browC, parts, 0, -2); dotAt(buf, en, browC, parts, 1, -1); dotAt(buf, ef, browC, parts, 0, -2); dotAt(buf, ef, browC, parts, -1, -2);
    if (face === 'bold') { dotAt(buf, en, browC, parts, -1, -3); dotAt(buf, en, browC, parts, 0, -3); dotAt(buf, en, browC, parts, 2, -1); }
  }
  if (face === 'old') { dotAt(buf, en, M.skin.ramp[1], parts, -2, 1); dotAt(buf, F([3, -2, 3.2]), M.skin.ramp[1], parts); }
  // 코 그늘, 입
  dotAt(buf, F([4.4, -1.3, 0.6]), M.skin.ramp[1], parts);
  const mouth = F([3.5, -3.3, 1.2]);
  const beard = look.beard ?? 'none';
  if (face === 'female') { dotAt(buf, mouth, '#c0454a', parts); }
  else { dotAt(buf, mouth, M.skin.ramp[0], fparts); dotAt(buf, mouth, M.skin.ramp[0], fparts, -1, 0); }
  // 콧수염: 입 위 두 가닥
  if (beard !== 'none') {
    const BC = M.beard.ramp[beard === 'long' || beard === 'full' ? 2 : 1];
    for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-2, 0], [1, 0]]) dotAt(buf, mouth, BC, fparts, dx, dy);
  }
  if (beard === 'wild') for (const [a, b] of [[[2.2, -5, 3.6], [1.4, -7.6, 5.4]], [[3.6, -6, 2.6], [4.4, -9.6, 3.6]], [[0, -4, 3.6], [-1.6, -6.4, 5]]]) stroke(buf, [F(a), add(F(a), sub(add(head.c, b), add(head.c, a)))], [2, 1], (s, k) => ['beard', k < 0 ? 3 : 1], 'beard', 0.8);
  if (look.eye === 'patch') {
    for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [0, 1]]) dotAt(buf, en, '#1a1210', parts.concat(['hair', 'helm']), dx, dy);
    stroke(buf, [F([3, 1.6, 2.6]), F([1, 2.6, 3.8]), F([-2, 2.2, 4.2])], 1, () => ['leather', 1], 'strap', 0.6);
  }
}

// ── 소품 ──
function gearPrims(look, pose, star, gw, br, mounted) {
  const P = [], gear = look.gear ?? [], sw = pose.sway ?? 0;
  if (gear.includes('quiver')) {
    const a = [-6.8 * gw, 54 + br, -1.6], b = [-5.4 * gw, 69 + br, 3.2];
    P.push(rod(a, b, 2.1, { mat: 'quiver', part: 'quiver', pat: p => (Math.abs(p[1] - 4.4) < 0.5 || Math.abs(p[1] + 5) < 0.5 ? { mat: star >= 3 ? 'gold' : 'trim', dt: 0 } : null) }));
  }
  if (gear.includes('gourd')) {
    const c = [3.6, 49.8, 6.2 * gw];
    P.push(ell(c, [1.9, 2.2, 1.9], { mat: 'gourd', part: 'gourd' }));
    P.push(ell(add(c, [0, 2.6, 0]), [1.3, 1.3, 1.3], { mat: 'gourd', part: 'gourd' }));
    P.push(ell(add(c, [0, 1.2, 0]), [0.9, 0.5, 0.9], { mat: 'red', part: 'gourd' }));
  }
  if (gear.includes('bells')) for (const [x, z] of [[3.2, 5.2], [5, 3], [0.6, 6.4]]) P.push(ell([x, 50.4 - (x === 5 ? 0.6 : 0), z * gw], [1.1, 1.1, 1.1], { mat: 'gold', part: 'bell' }));
  if (gear.includes('shield')) {
    const ax = basisY(nrm([1, 0.1, 0.5]));
    const c = pose.shieldAt ?? [7.6, 59, -3.4];
    P.push(cyl(c, [7, 0.7, 7], { mat: 'shield', part: 'shield', ax: [ax[0], ax[1], ax[2]], trim: undefined, pat: p => { const r = Math.hypot(p[0], p[2]); return r > 6.2 ? { mat: star >= 3 ? 'gold' : 'leather', dt: 0 } : r < 1.8 ? { mat: 'gold', dt: r < 0.8 ? 1 : 0 } : r > 3.8 && r < 4.4 ? { dt: -1 } : null; } }));
    P.push(ell(add(c, mul(ax[1], 0.8)), [1.6, 0.9, 1.6], { mat: 'gold', part: 'shield', ax }));
  }
  if (gear.includes('cape') || star >= 2) {
    const gold = star >= 3 || (gear.includes('cape') && star >= 2);
    if (!mounted) P.push(limb([-3.8, 67, 0], [-7.6 - sw, 12, 0], 1.6, { mat: 'cape', rz: 8.8 * gw, part: 'cape', up: [1, 0, 0], pat: pleats(7, sw), clip: [[[1, 0, 0], 9.4]], trim: gold ? { mat: 'gold', w: 1.1 } : undefined }));
    else P.push(limb([-3.4, 66.5, 0], [-16.5 - sw, 44.5 + sw * 0.4, 0], 1.7, { mat: 'cape', rz: 10, part: 'cape', up: [1, 0.6, 0], pat: folds(1.25, sw), clip: [[[-1, 0, 0], 9.6]], trim: gold ? { mat: 'gold', w: 1.1 } : undefined }));
  }
  return P;
}
function gearLines(buf, look, pose, star, U, gw, br) {
  const gear = look.gear ?? [], sw = pose.sway ?? 0;
  if (gear.includes('quiver')) {
    // 화살 깃(흰·붉은) 셋이 통 위로 나온다.
    const top = [-5.4 * gw, 69 + br, 3.2], up = nrm([0.09, 1, 0.3]);
    for (const [k, dz, c] of [[0, -1, 'fletchW'], [1, 0.2, 'fletchR'], [2, 1.3, 'fletchW']]) {
      const base = add(top, [-0.6 + k * 0.8, -0.5, dz]);
      stroke(buf, [U.p(base), U.p(add(base, mul(up, 3.6 + k * 0.5)))], [2, 1.4], (s, kk) => [c, kk < 0 ? 5 : 3], 'fletch', 0.4);
    }
    // 멜빵: 가슴을 비스듬히
    stroke(buf, [U.p([1.4, 66.6 + br, 6.2 * gw]), U.p([4.6 * gw, 61 + br, 4.4 * gw]), U.p([5 * gw, 56, -0.6]), U.p([3.4 * gw, 52.6, -5])], 1.5, () => ['leather', 2], 'strap', 1.6);
  }
  if (gear.includes('shawl')) {
    // 피백: 어깨 뒤로 걸쳐 두 팔에 감기며 날린다.
    const pts = bezier([[-4, 70 + br, -7], [-11 - sw, 66, -4], [-12 - sw * 1.5, 54, 6], [-6 - sw, 44 - sw * 0.5, 9]], 14).map(U.p);
    stroke(buf, pts, pts.map((_, i) => 2.6 - Math.abs(i / 14 - 0.5) * 1.6), (s, k) => ['shawl', k < 0 ? 5 : 3], 'shawl', 0.2);
    const pts2 = bezier([[2, 66 + br, 8], [4, 58, 9.6], [-1 - sw * 0.5, 48, 9.4], [-4 - sw, 38, 9]], 10).map(U.p);
    stroke(buf, pts2, 2, (s, k) => ['shawl', k < 0 ? 5 : 3], 'shawl', 0.6);
  }
  if (gear.includes('bells')) for (const [x, z] of [[3.2, 5.2], [5, 3], [0.6, 6.4]]) stroke(buf, [U.p([x, 52.2, z * gw]), U.p([x, 51.4 - (x === 5 ? 0.6 : 0), z * gw])], 1, () => ['red', 2], 'bellcord', 0.2);
}

// ── ★4 등 깃발(보병) ──
function backFlags(look, pose, star, gw) {
  const P = [], sw = pose.sway ?? 0;
  for (const [z, lean] of [[-2.2, -11], [2.4, -2]]) {
    const foot = [-5.4 * gw, 58, z], top = [-5.4 * gw + lean, 92, z * 1.6];
    P.push(rod(foot, top, 0.5, { mat: 'wood', part: `pole${z}` }));
    P.push(ell(add(top, [0, 1, 0]), [0.9, 1.4, 0.9], { mat: 'gold', part: `pole${z}` }));
    // 기는 장대 뒤쪽으로 붙어 아래로 늘어진다: 폭 5, 길이 13, 끝은 제비꼬리.
    const back = nrm([-1, 0, 0.15 * Math.sign(z)]), down = nrm(sub(foot, top));
    const ax = [back, mul(down, -1), nrm([back[1] * down[2] - back[2] * down[1], back[2] * down[0] - back[0] * down[2], back[0] * down[1] - back[1] * down[0]])];
    const fc = add(add(top, mul(down, 7.6)), mul(back, 2.7 + sw * 0.1));
    P.push(box(fc, [2.6, 6.6, 0.22], { mat: z < 0 ? 'flagDark' : 'flag', part: `flag${z}`, ax, far: z < 0, clip: [[nrm([0.5, -1, 0]), 5.2]],
      pat: p => (p[0] > 1.9 || p[1] > 5.8 ? { mat: star >= 5 ? 'gold' : 'trim', dt: 0 } : Math.abs(p[0] - 0.2) < 0.9 && Math.abs(p[1] - 1.8) < 1.6 ? { mat: star >= 5 ? 'red' : 'gold', dt: 0 } : null) }));
  }
  return P;
}

/**
 * 사람 한 명. G = 사람 공간 → 모형 공간 변환(기병은 말 변환, 보병은 땅으로 내리고 넘어짐을 얹은 변환).
 * pose: body {dx, dy, lean}, legs {n, f}, handR, handL, sway, skirt, eyes, shieldAt.
 */
export function person(look, pose, star, M, G, mounted) {
  // 체형마다 기본 몸집: 갑주·경장·웃통은 어깨와 팔다리를 넓혀 묵직하게, 도포·치마는 그대로 두어 실루엣이 갈린다.
  const br = pose.breathe ?? 0, gw = (1 + ((look.bulk ?? 1) - 1) * 0.75) * (HEFT[look.build] ?? 1);
  const body = { dx: 0, dy: 0, lean: 0, ...pose.body };
  const B = then(move([body.dx, body.dy, 0]), G);
  const U = pivotZ(HIP, body.lean, B);
  const prims = [];
  // 다리(기울지 않는다)
  prims.push(...place(mounted ? seatedLegs(look, star) : standLegs(look, pose, star, gw), mounted ? G : B));
  const up = [];
  const T = torso(look, pose, star, gw, mounted, br);
  up.push(...T.P);
  const hp = headPrims(look, star, br);
  up.push(...hp.P, ...beardPrims(look, hp.hc));
  const grips = { R: pose.handR, L: pose.handL };
  const A = arms(look, pose, star, gw, br, grips);
  up.push(...A.P);
  up.push(...gearPrims(look, pose, star, gw, br, mounted));
  if (star >= 4 && !mounted) up.push(...backFlags(look, pose, star, gw));
  prims.push(...place(up, U));
  const lines = (buf) => {
    headLines(buf, look, pose, star, U, hp.hc);
    faceLines(buf, look, pose, star, U, hp.head, hp.hc, M);
    gearLines(buf, look, pose, star, U, gw, br);
  };
  return { prims, lines, U, grip: U.p(A.hands.R), gripL: U.p(A.hands.L), headC: U.p(hp.hc), gw };
}
