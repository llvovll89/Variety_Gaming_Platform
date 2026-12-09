// 3세대 리그의 사람: 체형(갑주·경장·도포·웃통·치마), 머리·관모 23종, 얼굴 5종, 수염 5종, 소품, 성급 차림.
// 좌표는 "사람 공간"(엉덩이 [-1, 50, 0], 어깨 67줄, 머리 중심 [2, 76.4]): 기병은 말 공간과 같고, 보병은 발바닥(GROUND)이 땅에 닿게 옮긴다.
// 앞이 +x, 위가 +y, 관객 쪽(오른쪽 몸)이 +z. 오른손(가까운 손)이 무기를 든다.
import {
  add, band, basisX, scaleAt, basisY, bezier, box, cyl, dotAt, ell, folds, lamellar, lerp, limb, localToModel, merge, move, mul, nrm, onSurface,
  pivotZ, place, plates, pleats, quilt, R2D, rod, scales, strips, stroke, sub, then, len, dot, fillAt, lineAt, painting, v2,
} from './r3core.mjs';
import { mix } from './paint.mjs';

// ── v2 갑옷 무늬(기본 스타일, looks.ts에서 rig: 'v1'인 조운만 끈다) ── 띠를 감은 모양 대신 판 단위로: 판 테두리는 그늘·빛 한 줄씩, 가운데는 형태 명암만.
/** 흉갑: 가운데 세운 골(밝은 능선 + 그늘), 가슴 아래 판 경계, 배 쪽 가로 판 두 장, 어깨 쪽 징, 가슴 윗면 빛. */
const breast = rivet => (p, pr) => {
  const ry = pr.r[1], f = p[0] > pr.r[0] * 0.25;
  if (!f) return null;
  if (p[2] > -0.15 && p[2] < 0.45 && p[1] > -ry * 0.55) return { dt: 2 };
  if (p[2] <= -0.15 && p[2] > -0.85 && p[1] > -ry * 0.55) return { dt: -2 };
  const y = p[1] / ry;
  if (Math.abs(y + 0.28) < 0.06) return { dt: -3 };
  if (y < -0.28 && Math.abs(((y + 0.28) / 0.22) % 1) < 0.22) return { dt: -2 };
  if (y < -0.28 && Math.abs(((y + 0.28) / 0.22) % 1) > 0.78) return { dt: 1 };
  if (rivet && y > 0.3 && Math.abs(Math.abs(p[2]) - pr.r[2] * 0.62) < 0.45 && Math.abs(y - 0.42) < 0.08) return { mat: rivet, dt: 1 };
  if (y > 0.05 && p[2] > 0.9 && p[2] < pr.r[2] * 0.6) return { dt: 1 };
  return null;
};
/** 치마 갑옷을 앞·옆·뒤 판(폭 약 4.6)으로 나눈다: 판 사이 틈으로 안의 천이 보이고, 판 가장자리는 그늘. */
const panels = inner => (p, pr) => {
  const u = (Math.atan2(p[2] / pr.r[2], p[0] / pr.r[0]) * (pr.r[0] + pr.r[2])) / 2 / 4.6 + 0.5, fu = u - Math.floor(u);
  if (fu < 0.09) return { mat: 'robe', dt: -2 };
  if (fu < 0.16 || fu > 0.94) return { dt: -2 };
  return inner(p, pr);
};
/** 팔·다리 보호구: 통판. 양 끝에 테(그늘 한 줄 + 빛 한 줄), 가운데는 형태 명암만. */
const vambrace = (p, pr) => { const e = pr.r[0] - Math.abs(p[0]); return e < 0.55 ? { dt: -2 } : e < 1.1 ? { dt: 1 } : null; };
/** 무릎 덮개: 윗면 빛, 아랫단 그늘. */
const kneeCop = (p, pr) => (p[1] > pr.r[1] * 0.35 ? { dt: 1 } : p[1] < -pr.r[1] * 0.45 ? { dt: -2 } : null);
/** 견갑 판 한 장: 윗면 밝은 띠, 아랫단 짙은 그늘. */
const lame = (p, pr) => (p[1] < -pr.r[1] * 0.35 ? { dt: -2 } : p[1] > pr.r[1] * 0.3 ? { dt: 1 } : null);

/** 똑바로 선 발바닥 높이(사람 공간 y). */
export const GROUND = 21.9;
/**
 * 채색 모드 몸 비율(도트는 그대로). 크게 그리면 도트에서 묻히던 짧은 다리·큰 견갑·큰 머리가 인형처럼 보여
 * 다리를 1.2배 늘리고(엉덩이가 올라가 발바닥 높이가 바뀐다), 갑주 몸집·견갑을 줄이고, 머리를 0.9배로 한다.
 */
const PAINT_BODY = { leg: 1.2, heft: { armor: 1.0, light: 1.0, bare: 1.02 }, pad: 0.88, head: 0.9 };
/** 똑바로 선 발바닥 높이: 채색 모드는 다리가 길어 낮다(46.9 = 엉덩이 관절 49.6 − 발목 아래 2.7, 24.97 = 무릎·정강이 길이). */
export const groundY = () => (painting() ? 46.9 - 24.97 * PAINT_BODY.leg : v2() ? 46.9 - 24.97 * SLIM_V2.leg : GROUND);
export const HIP = [-1, 50, 0];
const HEFT = { armor: 1.12, light: 1.06, bare: 1.05 };
/**
 * v2 몸 비율(기본 도트는 모두 1): 다리 1.15배·엉덩이 폭 1.15배로 약 5등신, 몸통·허리를 조금 좁히고(tw·waist),
 * 팔다리 굵기 0.92배, 견갑 0.85배, 머리 0.95배, 두 다리를 앞뒤로 조금 더 벌린다(stance). 몸집(heft)도 덜 부풀린다.
 */
const SLIM_V2 = { tw: 0.92, waist: 0.84, sh: 0.95, leg: 1.15, limb: 0.92, pad: 0.85, head: 0.95, arm: 1, hip: 1.15, stance: 1, heft: { armor: 1.06, light: 1.03, bare: 1.03 } };
const SLIM_OFF = { tw: 1, waist: 1, sh: 1, leg: 1, limb: 1, pad: 1, head: 1, arm: 1, hip: 1, stance: 0, heft: HEFT };
const bodyK = () => (v2() ? SLIM_V2 : SLIM_OFF);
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
  const key = `${look.mail ?? 'lamellar'}|${star >= 3}|${painting()}`;
  if (!MAIL_CACHE.has(key)) MAIL_CACHE.set(key, makeMailPats(look.mail ?? 'lamellar', star >= 3, painting()));
  return MAIL_CACHE.get(key);
}
/** 경장 조끼는 ★3부터 금 장식이 들어간다(찰갑은 금 끈, 어린갑은 비늘 사이 금 끈, 흉갑은 가슴 선, 판갑·가죽은 금 징). */
function makeMailPats(mail, gold3, paint) {
  const rivet = gold3 ? 'gold' : 'steelDark', accent = gold3 ? 'gold' : undefined;
  // 채색 모드는 크게 그려 무늬가 굵어 보이므로 비늘을 잘게, 그늘은 부드럽게.
  if (paint && mail === 'scale') return { cuirass: scales(1.7, 2, undefined, true), skirt: scales(1.8, 2.1, undefined, true), limb: scales(1.5, 1.9, undefined, true), pad: scales(1.4, 1.8, undefined, true), vest: scales(1.6, 1.9, accent, true), mirror: true };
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
  const legs0 = { n: [4, 0], f: [-6, -2], ...pose.legs }, sp = bodyK().stance;
  // v2: 두 다리를 앞뒤로 더 벌려 한 기둥처럼 겹치지 않게.
  const legs = { n: [legs0.n[0] + sp, legs0.n[1] + sp * 0.5], f: [legs0.f[0] - sp, legs0.f[1] - sp * 0.5] };
  const thighMat = b === 'bare' ? 'robe' : 'robeDark', armored = b === 'armor';
  const LG = painting() ? PAINT_BODY.leg : bodyK().leg, lk = bodyK().limb;
  for (const z of [1, -1]) {
    const far = z < 0, [a1, a2] = legs[far ? 'f' : 'n'], o = { far };
    const Hj = [-0.8, 49.6, 3.3 * z * gw * bodyK().hip], K = add(Hj, mul(dir2(a1), 12.6 * LG)), A = add(K, mul(dir2(a2), 12.4 * LG));
    const d2 = dir2(a2), fd = [Math.cos(a2 * R2D), Math.sin(a2 * R2D), 0];
    const heel = add(A, mul(d2, 1.2)), toe = add(heel, mul(fd, v2() ? 4.8 : 4));
    P.push(limb(Hj, K, 3.1 * lk * (1 + (gw - 1) * 0.6), { ...o, mat: thighMat, part: `thigh${z}` }));
    const shinMat = armored ? 'boot' : b === 'robe' || b === 'dress' ? 'robeDark' : 'wrap';
    P.push(limb(K, A, 2.3 * lk, { ...o, mat: shinMat, part: `shin${z}`, pat: shinMat === 'wrap' ? (p => ((Math.floor(p[0] * 0.9 + p[1] * 0.5) & 1) ? { dt: -1 } : null)) : undefined }));
    if (armored) {
      P.push(limb(add(K, mul(d2, 1.4)), add(A, mul(d2, -3.4)), 2.6 * lk, { ...o, mat: 'armor', part: `greave${z}`, clip: [[[0, 0, -z], -0.4]], pat: v2() ? vambrace : mailPats(look, star).limb, trim: star >= 3 ? { mat: 'gold', w: 0.9 } : undefined }));
      // v2: 무릎 덮개를 정강이판보다 조금 앞·위에 따로 둔다.
      P.push(ell(v2() ? add(K, [0.5, 0.2, 0]) : K, [2.5 * lk, 2.4 * lk, 2.5 * lk], { ...o, mat: 'armor', part: `knee${z}`, pat: v2() ? kneeCop : undefined }));
    } else if (b === 'light' || b === 'bare') P.push(limb(add(A, mul(d2, -3.6)), heel, 2.45 * lk, { ...o, mat: 'boot', part: `shin${z}` }));
    P.push(limb(heel, toe, v2() ? 1.25 : 1.5, { ...o, rz: v2() ? 1.45 : 1.75, mat: b === 'dress' ? 'trim' : 'boot', part: `foot${z}` }));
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
  // v2: 몸통(tw)·허리(waist)를 옆(z)으로는 그만큼, 앞뒤(x)로는 절반만 좁힌다.
  const { tw, waist } = bodyK(), R = (rx, ry, rz) => [rx * gw * (0.5 + tw * 0.5), ry, rz * gw * tw];
  const RW = (rx, ry, rz) => [rx * gw * (0.5 + waist * 0.5), ry, rz * gw * waist];
  const belly = (look.gear ?? []).includes('belly');
  // 바탕 몸(웃통은 근육 무늬)
  const abs = p => (Math.abs(p[2]) < 0.35 && p[0] > 2 ? { dt: -1 } : p[0] > 2.6 && (Math.abs(p[1] - 1.2) < 0.3 || Math.abs(p[1] + 1.4) < 0.3) ? { dt: -1 } : null);
  const pecs = p => (p[0] > 2.8 && Math.abs(p[1] + 1.7) < 0.35 && Math.abs(p[2]) > 0.5 ? { dt: -1 } : Math.abs(p[2]) < 0.3 && p[0] > 3 && p[1] < 1 ? { dt: -1 } : null);
  P.push(ell([-1.2, 50.6, 0], RW(4.8, 3.8, 6), { mat: skinBody ? 'robe' : main, part: 'pelvis' }));
  P.push(ell([-0.4, 56, 0], RW(4.3, 4.7, 5.4), { mat: main, part: skinBody ? 'torso' : 'belly', pat: skinBody && !belly ? abs : undefined }));
  P.push(ell(chestC, R(5.1, 5.9, 6.7), { mat: main, part: skinBody ? 'torso' : 'chest', pat: skinBody ? pecs : b === 'robe' || b === 'dress' ? crossCollar : undefined }));
  if (belly) P.push(ell([1.6, 55, 0], R(5.6, 5.8, 6.1), { mat: main, part: skinBody ? 'torso' : 'belly', pat: skinBody ? (p => (Math.abs(p[2]) < 0.3 && Math.abs(p[1]) < 0.4 && p[0] > 3 ? { dt: -2 } : null)) : undefined }));
  const beltY = 52.9, mp = mailPats(look, star);
  if (b === 'armor') {
    const mirror = p => {
      const dy = p[1] - 0.2, dz = p[2] * 1.05;
      if (p[0] > 0 && dy * dy + dz * dz < 6.6) return { mat: 'gold', dt: dy * dy + dz * dz > 3.6 ? -1 : dy > 0.4 && dz > 0 ? 1 : 0 };
      return null;
    };
    P.push(ell(chestC, R(6, 6.6, 7.5), { mat: 'armor', part: 'cuirass', clip: [[[0, 1, 0], 4.2], [[0, -1, 0], 6]], pat: v2() ? breast(gold3 ? 'gold' : 'steelDark') : mp.mirror ? merge(mirror, mp.cuirass) : mp.cuirass, trim: { mat: edge, w: 1 } }));
    P.push(ell([-0.4, 55.6, 0], RW(belly ? 6.6 : 5.2, 4.8, belly ? 7 : 6.2), { mat: 'lame', part: 'tasset', clip: [[[0, 1, 0], 2.6]], pat: v2() ? plates(2.6, undefined, 2.6) : mp.skirt }));
    if (mounted) P.push(ell([-1.4, 49.6, 0], R(6.6, 6.2, 8), { mat: 'lame', part: 'skirt', clip: [[[0, 1, 0], 1.6], [[0, -1, 0], 5.6]], pat: mp.skirt, trim: { mat: edge, w: 1 } }));
    else {
      const sw = pose.skirt ?? 0;
      P.push(ell([-1.2 + sw * 0.3, 36, 0], R(6.8, 16, 8), { mat: 'robe', part: 'cloth', clip: [[[0, 1, 0], 13.5], [[0, -1, 0], 1]], pat: pleats(10, sw) }));
      P.push(ell([-1.3 + sw * 0.2, 40.6, 0], R(7.3, 12.4, 8.6), { mat: 'lame', part: 'skirt', clip: [[[0, 1, 0], 10.8], [[0, -1, 0], -0.8]], pat: v2() ? panels(lamellar(2.8, 3.2)) : mp.skirt, trim: { mat: edge, w: 1 } }));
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
  P.push(ell([-0.4, beltY, 0], RW(belly ? 6.9 : sash ? 5.5 : 5.6, sash ? 2 : 1.5, belly ? 7.2 : sash ? 6.5 : 6.6), {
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
  const P = [], b = look.build, B = bodyK(), gs = (1 + (gw - 1) * 0.55) * B.limb;
  const Sn = [0.4, 67 + br, 6.8 * gs / B.limb * B.sh], Sf = [0.4, 67 + br, -6.8 * gs / B.limb * B.sh];
  const res = {};
  for (const [S, z] of [[Sn, 1], [Sf, -1]]) {
    const far = z < 0, G = z > 0 ? grips.R : grips.L;
    const a = armIK(S, G, 8.6 * B.arm, 8.2 * B.arm, z > 0 ? [-0.2, -1, 0.5] : [-0.3, -1, -0.5]);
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
      P.push(limb(a.E, a.G, 2.2 * gs, { ...o, mat: b === 'armor' ? 'armor' : 'leather', part: `fa${z}`, pat: b === 'armor' ? (v2() ? vambrace : mailPats(look, star).limb) : (p => (Math.abs(p[0]) < 0.4 ? { dt: -1 } : null)) }));
      // v2: 손은 살빛, 팔뚝 방향으로 조금 긴 주먹(장갑 덩어리처럼 보이지 않게).
      if (v2()) P.push(ell(a.G, [1.75, 1.4, 1.5], { ...o, mat: 'skin', part: `hand${z}`, ax: basisX(sub(a.G, a.E)) }));
      else P.push(ell(a.G, [1.9, 1.9, 1.9], { ...o, mat: b === 'armor' ? 'leather' : 'skin', part: `hand${z}` }));
    }
    // 어깨: 갑주는 두 겹 갑편, 경장은 한 겹, 웃통은 ★4부터. ★4는 크고 금 장식.
    // 견갑은 ★1부터 몸집에 견줘 크게(멀리서도 어깨가 넓어 보이게), ★4는 더 크고 금 장식.
    const big = star >= 4, k = (big ? 1.3 : 1.12) * (painting() ? PAINT_BODY.pad : B.pad * (v2() ? look.padK ?? 1 : 1)), ax = basisX([1, 0, 0], nrm([0, 1, 0.35 * z]));
    const pad = { mat: 'armor', far, ax, pat: mailPats(look, star).pad, trim: { mat: star >= 3 ? 'gold' : 'lame', w: 1 } };
    if (v2() && (b === 'armor' || (big && b !== 'robe' && b !== 'dress'))) {
      // v2 견갑: 넓은 공 대신 어깨 선을 따라 비스듬히 내려앉은 얇은 판 한 장(윗면 빛·아랫단 그늘),
      // 그 아래로 좁은 판 두 장이 겹쳐 팔 위쪽을 덮는다.
      const shine = (p, pr) => (p[1] > pr.r[1] * 0.25 && p[0] > -pr.r[0] * 0.1 && p[2] * z > pr.r[2] * 0.1 ? { dt: p[1] > pr.r[1] * 0.55 ? 2 : 1 } : p[1] < -pr.r[1] * 0.4 ? { dt: -2 } : null);
      const slope = basisX([1, 0, 0], nrm([0, 1, 0.75 * z]));
      P.push(ell(add(S, [-0.2, 0.4, 1.3 * z]), [3.9 * k, 1.5 * k, 3.9 * k], { ...pad, ax: slope, pat: shine, part: `pa${z}` }));
      for (let i = 0; i < 2; i++) P.push(ell(add(S, [-0.1, -1.6 - i * 1.35, (2.3 + i * 0.35) * z]), [3.4 * k * (1 - i * 0.1), 1.05 * k, 2.6 * k], { ...pad, ax: slope, pat: lame, part: `p${'bc'[i]}${z}`, trim: undefined }));
    } else if (b === 'armor' || (big && b !== 'robe' && b !== 'dress')) {
      // 채색 모드는 견갑을 납작한 판처럼(위아래로 0.72배) 해 부푼 공처럼 보이지 않게.
      const fy = painting() ? 0.72 : 1;
      P.push(ell(add(S, [-0.3, 0.3, 0.9 * z]), [4.4 * k, 3 * k * fy, 3.8 * k], { ...pad, part: `pa${z}`, clip: [[[0, -1, 0], 1.6 * fy]] }));
      P.push(ell(add(S, [-0.2, -1.9 * fy, 1.4 * z]), [4 * k, 2.7 * k * fy, 3.4 * k], { ...pad, part: `pb${z}`, clip: [[[0, -1, 0], 1.4 * fy]] }));
    } else if (b === 'light') P.push(ell(add(S, [-0.2, 0, 0.8 * z]), [3.6, 2.6, 3.2], { ...pad, part: `pa${z}`, clip: [[[0, -1, 0], 1.4]] }));
    if (big && b !== 'robe' && b !== 'dress') P.push(ell(add(S, [0.4, 1.4 * k, 1.2 * z]), [2.4, 2, 2.4], { mat: 'gold', far, part: `pa${z}`, pat: p => (p[1] > 0.6 && p[0] > 0.3 ? { mat: 'red', dt: 1 } : null) }));
  }
  return { P, Sn, Sf, hands: res };
}

// ── 머리·관모 ──
function headPrims(look, star, br) {
  const hc = [2, 76.4 + br, 0], H = l => add(hc, l);
  const P = [], hat = look.hat, female = look.face === 'female';
  // 채색 모드: 크게 보이므로 얼굴을 조금 갸름하게(옆 폭 0.94배), 턱은 앞아래로 내어 턱선이 서게 한다.
  const pm = painting();
  const head = ell(hc, pm ? [4.4, 5.6, 4.05] : [4.4, 5.6, 4.3], { mat: 'skin', part: 'head' });
  P.push(head);
  if (pm) P.push(ell(H([1.7, -3.3, 0]), female ? [2.8, 2.5, 2.9] : [3.1, 2.8, 3.1], { mat: 'skin', part: 'head' }));
  else P.push(ell(H([1.2, -2.8, 0]), female ? [3, 2.5, 3.2] : [3.3, 2.7, 3.5], { mat: 'skin', part: 'head' }));
  P.push(ell(H([0.1, -0.5, 4.1]), [1, 1.5, 0.7], { mat: 'skin', part: 'head' }));
  // 채색 모드: 크게 그리면 코가 보여야 얼굴이 읽힌다(도트는 그늘 한 점으로 대신한다).
  // 코: 채색 모드와 v2는 얼굴에 콧등을 따로 세운다.
  if (painting() || v2()) P.push(ell(H([4.05, -1.25, FACE_Z]), [1, 1.55, 0.72], { mat: 'skin', part: 'head', ax: basisX(nrm([1, -0.25, 0])) }));
  const hairFull = () => {
    P.push(ell(H([-1.7, -0.6, 0]), [3.7, 5.1, 4.4], { mat: 'hair', part: 'hair', clip: [[[1, 0, 0], 0.4]] }));
    P.push(ell(H([-0.4, 0.9, 0]), [4.8, 5.2, 4.7], { mat: 'hair', part: 'hair', clip: [[nrm([1, -2.45, 0]), 0.79], [[0, -1, 0], 4.6]] }));
  };
  if (!HAIR_NONE.has(hat) && hat !== 'bald' && hat !== 'feathers') hairFull();
  // 채색 모드: 투구 아래로 앞머리·귀밑머리가 보여야 사람 얼굴로 읽힌다(도트는 투구 테로 충분했다).
  else if (painting() && METAL_HATS.has(hat)) P.push(ell(H([-0.2, 0.7, 0]), [4.75, 5.15, 4.62], { mat: 'hair', part: 'hair', clip: [[nrm([1, -1.6, 0]), 1.6], [[0, -1, 0], 3.4]] }));
  const gold3 = star >= 3;
  if (METAL_HATS.has(hat)) {
    const ribs = p => (Math.sin(Math.atan2(p[2], p[0]) * 8) > 0.86 && p[1] > 0.8 ? { dt: -1 } : null);
    // v2: 투구를 조금 올려(hy) 눈썹·눈이 투구 테 아래로 드러나게, 볼가리개는 짧게.
    const hy = v2() ? 0.8 : 0;
    P.push(ell(H([-0.3, 1.6 + hy, 0]), [5, 5.4, 4.9], { mat: 'hat', part: 'helm', clip: [[[0, -1, 0], 0]], trim: { mat: gold3 ? 'gold' : 'hatDark', w: 1 }, pat: ribs }));
    P.push(ell(H([-1.2, -0.6, 0]), [4.8, 4.6, 5.1], { mat: 'hatDark', part: 'guard', clip: [[[0, 1, 0], 2.4], [[0, -1, 0], v2() ? 2.6 : 3.6], [[1, 0, 0], v2() ? 0.2 : 1.8]], pat: lamellar(1.8, 2.6) }));
    if (hat !== 'crested') P.push(limb(H([-0.4, 6.6, 0]), H([-0.6, 8.8, 0]), 0.8, { mat: gold3 ? 'gold' : 'hat', part: 'helm' }));
    if (hat === 'helmet') P.push(ell(H([4.4, 1.7 + hy, 0]), [1.7, 0.45, 3.4], { mat: 'hat', part: 'helm' }));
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
/** 얼굴 가운데 줄(머리 지역 z). 두 눈(2.3, -1.4)의 가운데. */
const FACE_Z = 0.45;
/**
 * 채색 모드 얼굴: 아몬드꼴 눈(흰자·눈동자·빛 한 점), 윗눈꺼풀 먹선, 굵기가 줄어드는 눈썹, 콧방울, 입술 선.
 * 머리 겉면의 점들로 모양을 잡아 화면에 칠하므로 고개를 돌리면 함께 돈다. 얼굴 종류마다 눈 크기·눈썹 기울기가 다르다.
 */
function paintFace(buf, look, pose, head, M) {
  const F = l => localToModel(head, onSurface(head, l));
  const face = look.face ?? 'fierce', shut = pose.eyes === 'shut', parts = ['head'], fparts = ['head', 'beard'];
  const S = {
    calm: { up: 0.4, lo: 0.24, tilt: 0.14, brow: [1.1, 1.38, 1.24], bw: 1.0, iris: 0.3 },
    fierce: { up: 0.34, lo: 0.2, tilt: 0.2, brow: [0.85, 1.38, 1.3], bw: 1.15, iris: 0.27 },
    bold: { up: 0.46, lo: 0.36, tilt: 0.05, brow: [0.95, 1.6, 1.4], bw: 1.45, iris: 0.24 },
    old: { up: 0.26, lo: 0.18, tilt: -0.05, brow: [1.2, 1.25, 0.95], bw: 1.05, iris: 0.25 },
    female: { up: 0.42, lo: 0.3, tilt: 0.12, brow: [1.35, 1.6, 1.45], bw: 0.6, iris: 0.31 },
  }[face] ?? { up: 0.32, lo: 0.2, tilt: 0.16, brow: [0.9, 1.35, 1.25], bw: 1.1, iris: 0.27 };
  const browC = face === 'old' ? M.beard.ramp[4] : mix(M.hair.ramp[1], '#140c0a', 0.35);
  const LID = '#24160f', WHITE = '#ece3d6', IRIS = look.eyeColor ?? '#4a2e1c';
  for (const [zc, side] of [[2.3, 1], [-1.4, -1]]) {
    // side: 바깥 눈꼬리 쪽(+z 눈은 +z, 먼 눈은 -z). u는 안쪽(-1) → 바깥(+1).
    const at = (u, dy) => F([4, 0.1 + dy + Math.max(0, u) * S.tilt, zc + side * u * 1.0]);
    const N = 9, top = [], bot = [];
    for (let i = 0; i <= N; i++) { const u = -1 + (2 * i) / N, e = Math.sqrt(Math.max(0, 1 - u * u)); top.push(at(u, S.up * e)); bot.push(at(u, -S.lo * e)); }
    if (shut) { lineAt(buf, bot, 0.6, LID, parts); continue; }
    fillAt(buf, [...top, ...bot.slice().reverse()], WHITE, parts);
    const ring = (r, ry) => { const o = []; for (let a = 0; a < 360; a += 30) o.push(F([4, 0.12 + Math.sin(a * R2D) * ry, zc + Math.cos(a * R2D) * r])); return o; };
    fillAt(buf, ring(S.iris * 0.9, S.iris), IRIS, parts);
    fillAt(buf, ring(S.iris * 0.4, S.iris * 0.45), '#120a08', parts);
    lineAt(buf, [F([4, 0.12 + S.iris * 0.4, zc - side * S.iris * 0.35])], 0.3, '#fff6ea', parts);
    // 윗눈꺼풀: 바깥 눈꼬리로 갈수록 굵고 조금 길게 뺀다.
    lineAt(buf, [...top, at(1.22, 0.02)], top.map((_, i) => 0.32 + (i / N) * 0.38).concat([0.2]), LID, parts);
    lineAt(buf, bot.slice(3), 0.2, mix(M.skin.ramp[1], LID, 0.3), parts);
    // 눈썹: 안쪽(콧날 쪽)에서 바깥으로, 굵기가 줄어든다.
    const [yi, ym, yo] = S.brow;
    const brow = [F([4, yi, zc - side * 1.05]), F([4, ym, zc + side * 0.15]), F([4, yo, zc + side * 1.25])];
    lineAt(buf, brow, [S.bw, S.bw * 0.8, S.bw * 0.35], browC, parts);
  }
  // 코: 콧방울 그늘과 콧구멍.
  lineAt(buf, [F([4.3, -2.35, FACE_Z - 0.5]), F([4.5, -2.5, FACE_Z + 0.25])], 0.35, M.skin.ramp[0], parts, 4);
  lineAt(buf, [F([4, -1.0, FACE_Z + 0.85]), F([4.2, -2.1, FACE_Z + 0.95])], 0.3, M.skin.ramp[2], parts, 4);
  // 입: 윗입술 선과 아랫입술 빛.
  const lipC = face === 'female' ? '#b9474c' : mix(M.skin.ramp[0], '#3a1a14', 0.25);
  lineAt(buf, [F([4, -3.35, FACE_Z - 1]), F([4, -3.25, FACE_Z]), F([4, -3.4, FACE_Z + 1.15])], [0.28, 0.42, 0.25], lipC, fparts);
  lineAt(buf, [F([4, -3.85, FACE_Z - 0.4]), F([4, -3.85, FACE_Z + 0.6])], 0.3, face === 'female' ? '#e0868a' : M.skin.ramp[2], parts);
  if (face === 'female') lineAt(buf, [F([3.6, -1.6, FACE_Z + 2.4])], 1.2, mix(M.skin.ramp[3], '#e8857a', 0.35), parts);
  if (face === 'old') for (const z of [2.3, -1.4]) lineAt(buf, [F([4, -0.55, z - 0.6]), F([4, -0.7, z + 0.6])], 0.22, M.skin.ramp[1], parts);
  const beard = look.beard ?? 'none';
  if (beard !== 'none') {
    // 콧수염: 인중에서 입꼬리 쪽으로 두 가닥.
    const BC = M.beard.ramp[beard === 'long' || beard === 'full' ? 2 : 1];
    for (const sd of [1, -1]) lineAt(buf, [F([4, -2.75, FACE_Z]), F([4, -3.0, FACE_Z + sd * 0.9]), F([4, -3.6, FACE_Z + sd * 1.5])], [0.7, 0.6, 0.3], BC, fparts);
  }
  if (beard === 'wild') for (const [a, b] of [[[2.2, -5, 3.6], [1.4, -7.6, 5.4]], [[3.6, -6, 2.6], [4.4, -9.6, 3.6]], [[0, -4, 3.6], [-1.6, -6.4, 5]]]) stroke(buf, [F(a), add(F(a), sub(add(head.c, b), add(head.c, a)))], [2, 1], (s, k) => ['beard', k < 0 ? 3 : 1], 'beard', 0.8);
  if (look.eye === 'patch') {
    fillAt(buf, [F([4, 0.75, 1.3]), F([4, 0.75, 3.3]), F([4, -0.55, 3.1]), F([4, -0.55, 1.5])], '#1a1210', parts.concat(['hair', 'helm']));
    stroke(buf, [F([3, 1.6, 2.6]), F([1, 2.6, 3.8]), F([-2, 2.2, 4.2])], 1, () => ['leather', 1], 'strap', 0.6);
  }
}
function faceLines(buf, look, pose, star, T, head, hc, M) {
  if (painting()) { paintFace(buf, look, pose, head, M); return; }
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
    // v2 콧수염은 윗입술 위 한 줄만, 한 단 밝게(입을 덮는 검은 덩어리가 되지 않게).
    const BC = M.beard.ramp[beard === 'long' || beard === 'full' ? 2 : 1], thin = v2() && beard === 'mustache';
    for (const [dx, dy] of thin ? [[-1, -1], [0, -1], [1, -1]] : [[-1, -1], [0, -1], [1, -1], [-2, 0], [1, 0]]) dotAt(buf, mouth, thin ? M.beard.ramp[2] : BC, fparts, dx, dy);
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
    const plain = p => { const r = Math.hypot(p[0], p[2]); return r > 6.2 ? { mat: star >= 3 ? 'gold' : 'leather', dt: 0 } : r < 1.8 ? { mat: 'gold', dt: r < 0.8 ? 1 : 0 } : r > 3.8 && r < 4.4 ? { dt: -1 } : null; };
    // v2 방패: looks.ts shieldK만큼 크게, 쇠 테(안쪽 그늘·바깥 빛), 나무 면의 둥근 테 한 줄, 가운데 쇠 돌기(빛 한 점)와 그 둘레 테.
    const rim = star >= 3 ? 'gold' : 'steel';
    const plated = p => {
      const r = Math.hypot(p[0], p[2]);
      if (r > 6.25) return { mat: rim, dt: r > 6.7 ? -1 : 1 };
      if (r > 5.9) return { mat: rim, dt: -2 };
      if (r < 1.5) return { mat: rim, dt: p[0] + p[2] > 0.5 ? 2 : r > 1.1 ? -1 : 0 };
      if (r < 2.4) return { mat: rim, dt: r > 2.0 ? -2 : 0 };
      return r > 3.6 && r < 4.3 ? { dt: -1 } : null;
    };
    const sk = v2() ? look.shieldK ?? 1 : 1;
    P.push(cyl(c, [7 * sk, 0.7, 7 * sk], { mat: 'shield', part: 'shield', ax: [ax[0], ax[1], ax[2]], trim: undefined, pat: v2() ? plated : plain }));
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
  const br = pose.breathe ?? 0, gw = (1 + ((look.bulk ?? 1) - 1) * 0.75) * ((painting() ? PAINT_BODY.heft : bodyK().heft)[look.build] ?? 1);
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
  const headK = painting() ? PAINT_BODY.head : bodyK().head;
  up.push(...(headK === 1 ? [...hp.P, ...beardPrims(look, hp.hc)] : place([...hp.P, ...beardPrims(look, hp.hc)], scaleAt(add(hp.hc, [0, -4, 0]), headK))));
  const grips = { R: pose.handR, L: pose.handL };
  const A = arms(look, pose, star, gw, br, grips);
  up.push(...A.P);
  up.push(...gearPrims(look, pose, star, gw, br, mounted));
  if (star >= 4 && !mounted) up.push(...backFlags(look, pose, star, gw));
  prims.push(...place(up, U));
  const lines = (buf) => {
    headLines(buf, look, pose, star, headK === 1 ? U : then(scaleAt(add(hp.hc, [0, -4, 0]), headK), U), hp.hc);
    faceLines(buf, look, pose, star, U, hp.head, hp.hc, M);
    gearLines(buf, look, pose, star, U, gw, br);
  };
  return { prims, lines, U, grip: U.p(A.hands.R), gripL: U.p(A.hands.L), headC: U.p(hp.hc), gw };
}
