// 3세대 리그의 말: 해부 타원체(통·배·가슴·기갑·엉덩이·어깨와 넓적다리 근육), 굵기가 줄어드는 다리, 휜 목과 머리.
// 좌표는 말 기준(땅 y=0, 앞이 +x). ★3 금 굴레·안장, ★4 마갑(가슴판·목 갑옷·얼굴 가리개).
import { add, basisX, dotAt, ell, folds, lamellar, lerp, limb, mul, nrm, place, plates, pleats, R2D, rotZ, stroke, sub, v2 } from './r3core.mjs';

export const M_GOLD_HI = '#ffe6a0';
/** 다리 하나: 위 관절 J에서 [허벅지·앞팔, 정강이, 발목] 세 마디. 각도는 수직 아래에서 앞으로 +. */
function horseLeg(J, a1, a2, a3, L1, L2, far, front) {
  const dir = a => [Math.sin(a * R2D), -Math.cos(a * R2D), 0];
  const K = add(J, mul(dir(a1), L1)), F = add(K, mul(dir(a2), L2)), P = add(F, mul(dir(a3), 3));
  const o = { mat: 'horse', far };
  const part = `leg${front ? 'F' : 'H'}${far ? 'f' : 'n'}`;
  const mid = lerp(J, K, 0.55);
  // 2차 도트: 무릎 위 근육은 그대로 두고 무릎 아래(대롱뼈·발목)를 가늘게 해 관절이 드러나게, 발굽은 따로 테를 둘러 또렷하게.
  const V = v2(), k = V ? 0.92 : 1, k2 = V ? 0.78 : 1;
  return [
    // 앞팔·정강이 근육은 위가 굵고 무릎 쪽으로 가늘어진다.
    limb(J, mid, (front ? 3.8 : 4.1) * k, { ...o, rz: 3.2 * k, part }),
    limb(mid, K, (front ? 2.6 : 2.8) * k, { ...o, rz: 2.3 * k, part }),
    ell(K, front ? [2.6, 2.7, 2.4] : [3, 2.8, 2.4], { ...o, part }),
    limb(K, F, 1.7 * k2, { ...o, rz: 1.55 * k2, part }),
    ell(F, V ? [2, 2, 1.8] : [2.3, 2.2, 2], { ...o, part }),
    limb(F, P, 1.65 * k2, { ...o, part }),
    ell(add(P, [0.7, -0.4, 0]), V ? [2.6, 1.8, 2.2] : [2.8, 1.8, 2.4], { mat: 'hoof', far, part: V ? `hoof${part.slice(3)}` : part }),
  ];
}
export function horse(look, pose, star) {
  const h = { dy: 0, pitch: 0, neck: 0, tail: 0, legs: {}, ...pose.horse };
  const B0 = [0, 36, 0];
  const T = { p: q => add(add(B0, rotZ(sub(q, B0), h.pitch)), [0, h.dy, 0]), v: q => rotZ(q, h.pitch) };
  const N0 = [17, 43, 0], NT = { p: q => T.p(add(N0, rotZ(sub(q, N0), h.neck))), v: q => T.v(rotZ(q, h.neck)) };
  const P = [];
  const o = { mat: 'horse' };
  // 몸: 등선(기갑 솟음 → 허리 오목 → 엉덩이), 배선(가슴 아래 → 배 → 옆구리로 올라감)
  P.push(ell([-1, 35.4, 0], [16.4, 10.8, 10.2], { ...o, part: 'barrel' }));
  P.push(ell([-1.5, 30, 0], [13, 6.8, 9.2], { ...o, part: 'barrel' }));
  P.push(ell([14, 34.4, 0], [10.2, 12, 9], { ...o, part: 'chest' }));
  P.push(ell([10, 42.6, 0], [7.4, 4.8, 5], { ...o, part: 'chest' }));
  P.push(ell([-15, 38.2, 0], [11.2, 10.2, 10.4], { ...o, part: 'rump' }));
  for (const z of [1, -1]) {
    const far = z < 0;
    P.push(ell([13.4, 33.6, 4.2 * z], [5.4, 9.6, 4.6], { ...o, far, part: 'chest', ax: basisX([1, 0, 0], nrm([0.35, 1, 0])) }));
    P.push(ell([-16, 33.6, 4.6 * z], [8.2, 10, 5], { ...o, far, part: 'rump', ax: basisX([1, 0, 0], nrm([-0.3, 1, 0])) }));
  }
  place(P, T);
  // 목은 밑동이 두껍고 머리 쪽으로 가늘다. 목덜미(갈기 자리)는 둥글게 솟는다.
  const head = [
    ell([18.6, 44, 0], [7.6, 8.4, 5.6], { ...o, part: 'neck', ax: basisX(nrm([0.55, 0.84, 0])) }),
    limb([20.5, 47, 0], [27.4, 57.6, 0], 6.2, { ...o, rz: 4.8, part: 'neck' }),
    ell([21.6, 53.4, 0], [7, 3.2, 3.6], { ...o, part: 'neck', ax: basisX(nrm([0.6, 0.8, 0])) }),
    ell([28.6, 59.6, 0], [4.6, 4.2, 3.9], { ...o, part: 'hhead' }),
    ell([27.8, 57, 0], [3.8, 4.2, 3.7], { ...o, part: 'hhead' }),
    limb([28.8, 59, 0], [35, 51.6, 0], 3.1, { ...o, rz: 2.8, part: 'hhead' }),
    ell([35.4, 51.2, 0], [3, 2.9, 2.8], { ...o, part: 'hhead' }),
    limb([26.6, 63, 1.6], [25.6, 67.8, 2.1], 1.2, { ...o, rz: 0.9, part: 'ear' }),
    limb([26.6, 63, -1.6], [25.6, 67.8, -2.1], 1.2, { ...o, rz: 0.9, part: 'ear', far: true }),
  ];
  if (star >= 4 || look.barded) {
    // 마갑: 가슴판(비늘)·목 갑옷(갑편)·얼굴 가리개(금). 호표기(barded)는 ★1부터 입고, ★2까지는 금 대신 쇠 테.
    const g = star >= 3 ? 'gold' : 'steelDark';
    // 2차 도트: 탄 장수의 판 갑옷과 같은 말로, 붉은 끈을 엮은 작은 미늘 대신 넓은 판과 징.
    const mail = v2() ? plates(3.6, g, 4.2) : lamellar(3.2, 4.2, 'red');
    P.push(...place([ell([14.2, 35.2, 0], [10, 11.9, 9.2], { mat: 'barding', part: 'peytral', clip: [[[-1, 0, 0], -2], [[0, -1, 0], 9.5]], trim: { mat: g, w: 1.3 }, pat: mail })], T));
    // 마의(캐퍼리슨): 몸통 전체를 덮어 무릎 위까지 드리운다. 앞쪽(가슴)은 갑편, 뒤는 주름진 천에 금 테.
    const front = mail, drape = pleats(26);
    P.push(...place([ell([-1, 33, 0], [27.5, 15, 11.4], { mat: 'caparison', part: 'caparison', clip: [[[0, -1, 0], 12.5], [[0, 1, 0], 8.5]], trim: { mat: g, w: 1.6 }, pat: (p, pr) => (p[0] > 12 ? { ...(front(p, pr) ?? {}), mat: (front(p, pr)?.mat) ?? 'barding' } : drape(p, pr)) })], T));
    head.push(ell([19, 45, 0], [8.4, 9.2, 6.4], { mat: 'barding', part: 'crinet', ax: basisX(nrm([0.55, 0.84, 0])), clip: [[[-1, 0, 0], 6.5], [[0, -1, 0], 1]], trim: { mat: g, w: 1.2 }, pat: v2() ? plates(3.2, g, 4) : lamellar(3.2, 4, 'red') }));
    head.push(limb([28.8, 60, 0], [34.6, 52.6, 0], 3.7, { mat: g === 'gold' ? 'gold' : 'barding', rz: 3.3, part: 'chanfron', clip: [[[0, -1, 0], -1]], pat: p => (Math.abs(p[2]) < 0.8 && Math.abs(p[0]) < 1.4 ? { mat: 'red', dt: 1 } : null) }));
  }
  P.push(...place(head, NT));
  // 안장깔개·안장
  P.push(...place([
    ell([-1, 38, 0], [9.4, 10.9, 10.4], { mat: 'blanket', part: 'blanket', clip: [[[0, -1, 0], 9]], trim: { mat: star >= 3 ? 'gold' : 'robeDark', w: 1.3 }, pat: folds(0.9) }),
    ell([-1, 46.6, 0], [7.2, 2.7, 6.2], { mat: 'leather', part: 'saddle' }),
    ell([5.8, 48, 0], [1.7, 2.6, 2.6], { mat: star >= 3 ? 'gold' : 'leather', part: 'saddle' }),
    ell([-7.4, 48.4, 0], [1.7, 3.1, 4.4], { mat: star >= 3 ? 'gold' : 'leather', part: 'saddle' }),
  ], T));
  // 다리: 위 관절은 몸을 따라가고 아래는 땅을 향한다.
  const legs = { fn: [0, 0], ff: [0, 0], hn: [0, 0], hf: [0, 0], ...h.legs };
  for (const [k, z, front] of [['ff', -4.2, true], ['hf', -4.4, false], ['fn', 4.2, true], ['hn', 4.4, false]]) {
    const [sw, lift] = legs[k], far = z < 0;
    if (front) P.push(...horseLeg(T.p([14.6, 28, z]), sw + 2, sw - lift, sw - lift * 0.4 + 16, 12.6, 10.8, far, true));
    else P.push(...horseLeg(T.p([-15.6, 28.6, z]), sw - 20, sw + 3 - lift, sw + 3 - lift * 0.4 + 16, 12, 12.4, far, false));
  }
  // 말머리 부위 끝점(굴레·고삐·눈)
  const at = q => NT.p(q);
  return { prims: P, at, T, NT, h };
}
export function horseLines(buf, look, pose, star, H) {
  const { at, T, h } = H;
  // 갈기(목 위) · 앞머리
  stroke(buf, [at([26.2, 63.6, 1.4]), at([23.6, 60, 2.6]), at([20, 54.6, 3.2]), at([16, 49.4, 3.4]), at([11.6, 46.6, 2.6])], [3.5, 4.5, 4.5, 4, 2.5], (s, k) => ['mane', k < -0.3 ? 4 : Math.floor(s * 40) % 3 === 0 ? 1 : 2], 'mane');
  stroke(buf, [at([27.4, 64.4, 0.8]), at([29.8, 62.4, 1.6]), at([30.8, 60.4, 1.8])], [2.5, 2, 1], () => ['mane', 2], 'mane');
  // 꼬리
  const t = h.tail;
  stroke(buf, [T.p([-23.5, 45, 0]), T.p([-28 - t * 0.3, 43, 0]), T.p([-31.5 - t, 34, 0.5]), T.p([-31 - t * 1.6, 23, 1]), T.p([-29.5 - t * 2, 15, 1])], [3, 4, 4.5, 4, 2], (s, k) => ['mane', k < -0.4 ? 4 : (Math.floor(s * 30) + (k > 0.3 ? 1 : 0)) % 4 === 0 ? 1 : 2], 'tail');
  // 굴레: 코끈·볼끈·이마끈, 재갈
  const strap = star >= 3 ? 'gold' : 'leather';
  const col = () => [strap, 4];
  stroke(buf, [at([26.6, 62.2, 3.2]), at([29.4, 57.6, 3.6]), at([33.2, 53.4, 2.8])], 1, col, 'bridle');
  stroke(buf, [at([32.4, 55.4, 3]), at([35, 54.4, 2.6]), at([37.4, 52.8, 1.4])], 1, col, 'bridle');
  stroke(buf, [at([26.4, 63, 3.2]), at([28.8, 63.6, 1.2])], 1, col, 'bridle');
  const bit = at([33.4, 52.4, 3.2]);
  dotAt(buf, bit, M_GOLD_HI, ['bridle', 'hhead', 'chanfron']);
  // 눈·콧구멍
  dotAt(buf, at([29.2, 60.6, 3.6]), '#1a0e0c', ['hhead', 'chanfron']);
  dotAt(buf, at([29.2, 60.6, 3.6]), '#1a0e0c', ['hhead', 'chanfron'], 1, 0);
  dotAt(buf, at([29.2, 60.6, 3.6]), '#f0e0d0', ['hhead', 'chanfron'], 1, -1);
  dotAt(buf, at([37.4, 52.6, 2.2]), '#2a0e0c', ['hhead']);
  return bit;
}
