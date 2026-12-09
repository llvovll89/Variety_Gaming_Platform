// 3세대 리그의 무기: 손(grip)과 방향(u, 날 쪽)을 받아 입체와 얇은 선(자루·시위·술)을 만든다.
// 날은 화면과 나란히 눕혀(넓은 면이 관객을 보게) 칸이 작아도 모양이 읽히게 한다. 자루 선은 광선 칠 뒤에 긋는다.
import { add, basisX, basisY, box, cross, cyl, ell, len, mul, nrm, place, rod, scaleAt, stroke, sub, then, TOWARD, v2 } from './r3core.mjs';
import { GROUND } from './r3person.mjs';

/** 장병기 자루: 밝은 쪽·어두운 쪽 두 줄, ★3부터 금 고리. */
function shaft(buf, at, from, to, star, mat = 'shaft', w = 2) {
  const bands = star >= 3 ? [from + 1, -6, 8, to - 4] : [from + 1, to - 4];
  return () => stroke(buf, [at(from), at(to)], w, (s, k) => {
    const pos = from + s * (to - from);
    if (bands.some(b => Math.abs(pos - b) < 0.8)) return ['gold', k < 0 ? 5 : 3];
    return [mat, k < 0 ? 4 : 2];
  }, 'shaft', 0.3);
}
/** 술(창·극 목에 다는 붉은 술): 아래로 늘어지며 뒤로 날린다. */
function tassel(buf, base, sw) {
  stroke(buf, [base, add(base, [-1.5 - sw, -2.5, 0.5]), add(base, [-2.5 - sw * 1.5, -6.5, 0.8])], [3, 3, 1.5], (s, k) => ['tassel', k < 0 ? 4 : 2], 'tassel', 1.5);
}
/** 날의 바탕: u(길이)·w(화면 안 옆)·nb(두께). w는 앞(+x)을 향하게 고른다. */
function frameOf(u) {
  u = nrm(u);
  let w = cross(u, TOWARD);
  if (len(w) < 1e-3) w = [1, 0, 0];
  w = nrm(w);
  if (w[0] < 0 || (Math.abs(w[0]) < 0.05 && w[1] < 0)) w = mul(w, -1);
  return { u, w, nb: nrm(cross(u, w)) };
}

function sword(P, grip, u, star, len0 = 7.2, part = 'blade') {
  const { w, nb } = frameOf(u), ax = [nrm(u), w, nb], at = k => add(grip, mul(nrm(u), k));
  const fit = star >= 3 ? 'gold' : 'steelDark';
  // v2: 날 한쪽은 밝고 다른 쪽은 그늘, 가운데 피홈(가는 그늘 줄), 날끝 빛.
  const sharp = v2();
  P.push(ell(at(2.4 + len0), [len0, sharp ? 1.05 : 0.95, 0.35], { mat: 'steel', ax, part, pat: sharp ? (p => (p[1] > 0.42 ? { dt: 2 } : p[1] < -0.42 ? { dt: -1 } : Math.abs(p[1]) < 0.14 && p[0] < len0 * 0.55 ? { dt: -2 } : p[0] > len0 * 0.75 ? { dt: 1 } : null)) : p => (Math.abs(p[1]) < 0.28 ? { dt: 1 } : null) }));
  P.push(ell(at(1.9), [0.6, 2.3, 1], { mat: fit, ax, part: 'guard' }));
  P.push(ell(at(-0.4), [2.1, 0.65, 0.65], { mat: 'leather', ax, part: 'hilt' }));
  P.push(ell(at(-2.9), [0.9, 0.9, 0.9], { mat: fit, ax, part: 'hilt' }));
}

/** 바퀴: 축이 z(옆)인 원기둥에 쇠 테·바퀴살·쇠 굴대. */
function wheel(c, R, star) {
  return cyl(c, [R, 0.75, R], {
    mat: 'wood', ax: basisY([0, 0, 1]), part: 'wheel',
    pat: p => { const r = Math.hypot(p[0], p[2]); if (r > R - 0.9) return { mat: star >= 3 ? 'gold' : 'iron', dt: 0 }; if (r < 1) return { mat: 'iron', dt: 1 }; return Math.abs(Math.sin(Math.atan2(p[2], p[0]) * 3)) < 0.28 ? null : { dt: -1 }; },
  });
}
/**
 * 공성 병기(땅에 놓인다): 투석기(catapult)와 대포(cannon). 사람 앞(+x)에 두고 사람은 뒤에서 방아끈을 당긴다.
 * 좌표는 사람 공간(땅 GROUND)에서 짓고, 사람보다 커 보이게 뒤 끝(ENGINE_AT)을 기준으로 ENGINE_K배 키운 뒤 ground가 화면 쪽으로 옮긴다
 * (사람이 쓰러져도 병기는 그대로 선다). 프레임(96칸) 오른쪽 끝에 닿지 않게 길이를 30칸 안쪽으로 둔다.
 * arm: 투석기 팔 각도(도, 0이 앞, 90이 위). loaded: 돌을 얹었나. recoil: 대포가 뒤로 밀린 거리.
 */
const ENGINE_K = 1.25, ENGINE_AT = [6, GROUND, 0];
function engine(P, L, buf, kind, o) {
  const T = then(scaleAt(ENGINE_AT, ENGINE_K), o.ground), y0 = GROUND, star = o.star;
  const fit = star >= 3 ? 'gold' : 'iron', Q = [];
  let tip, hook;
  if (kind === 'catapult') {
    // 투석기(평형추식): 바퀴 달린 받침 위 ㅅ자 기둥 꼭대기에 긴 팔. 긴 쪽 끝에 돌 바구니, 짧은 쪽에 평형추 상자.
    // 당겨 둔 팔은 긴 쪽이 뒤로 내려와 사람 무릎께에 바구니가 걸리고, 쏘면 앞 위로 넘어가며 돌을 던진다.
    for (const z of [4.4, -4.4]) for (const x of [11, 25]) Q.push(wheel([x, y0 + 2.8, z], 2.8, star));
    for (const z of [3.6, -3.6]) Q.push(box([18, y0 + 4.4, z], [9.5, 1.1, 0.9], { mat: 'wood', part: 'frame', pat: p => (Math.abs(p[0]) > 8.4 ? { mat: fit, dt: 0 } : null) }));
    for (const x of [9.5, 26.5]) Q.push(box([x, y0 + 4.4, 0], [1, 1, 4.2], { mat: 'wood', part: 'frame' }));
    const pv = [18, y0 + 19, 0];
    for (const z of [3.3, -3.3]) for (const x of [11.5, 24.5]) Q.push(rod([x, y0 + 4.8, z], [pv[0], pv[1] + 0.6, z], 0.85, { mat: 'wood', part: 'post' }));
    Q.push(rod([pv[0], pv[1], -4.2], [pv[0], pv[1], 4.2], 0.9, { mat: 'iron', part: 'axle' }));
    const a = (o.arm ?? 225) * Math.PI / 180, d = [Math.cos(a), Math.sin(a), 0], up = [-d[1], d[0], 0];
    const end = add(pv, mul(d, 15)), cw = add(pv, mul(d, -5));
    Q.push(rod(cw, end, 0.85, { mat: 'wood', part: 'arm', pat: p => (Math.abs(p[1]) < 0.7 ? { mat: fit, dt: 0 } : null) }));
    // 평형추: 짧은 쪽 끝에 매달린 쇠테 두른 상자(늘 아래로 늘어진다)
    Q.push(box(add(cw, [0, -2.6, 0]), [2.4, 2.2, 2.6], { mat: 'wood', part: 'weight', pat: p => (Math.abs(p[1]) > 1.6 || Math.abs(p[0]) > 1.9 ? { mat: fit, dt: 0 } : null) }));
    // 바구니: 긴 쪽 끝, 팔과 직각으로 벌어진 오목한 그릇. 돌은 그 안에.
    Q.push(ell(add(end, mul(up, 0.4)), [2.3, 1.4, 2.4], { mat: 'wood', ax: basisX(d, up), part: 'basket', clip: [[[0, 1, 0], 0.5]], trim: { mat: fit, w: 0.8 } }));
    if (o.loaded !== false) Q.push(ell(add(end, mul(up, 1.8)), [1.9, 1.8, 1.9], { mat: 'stone', part: 'stone', pat: p => (p[0] + p[1] > 1.6 ? { dt: 1 } : p[0] - p[1] > 1.4 ? { dt: -1 } : null) }));
    tip = add(end, mul(up, 2.2));
    hook = [9.5, y0 + 5.4, 1];
  } else {
    // 대포: 두 바퀴 포가 위의 청동 포신. 꼬리(포가 다리)는 뒤로 땅에 닿는다.
    const rc = -(o.recoil ?? 0);
    for (const z of [4.4, -4.4]) Q.push(wheel([16 + rc, y0 + 5, z], 5, star));
    Q.push(rod([16 + rc, y0 + 5, -3.8], [16 + rc, y0 + 5, 3.8], 0.9, { mat: 'iron', part: 'axle' }));
    for (const z of [1.6, -1.6]) Q.push(rod([17.5 + rc, y0 + 6.6, z], [6 + rc, y0 + 0.9, z * 1.4], 1.1, { mat: 'wood', part: 'trail' }));
    const br = [11.5 + rc, y0 + 7.8, 0], mz = [27.5 + rc, y0 + 9.4, 0], bd = nrm(sub(mz, br));
    Q.push(cyl(lerp3(br, mz, 0.5), [2.1, len(sub(mz, br)) / 2, 2.1], { mat: 'bronze', ax: basisY(bd), part: 'barrel', pat: p => (Math.abs(p[1] + 3) < 0.6 || Math.abs(p[1] - 5.5) < 0.6 ? { dt: 1 } : null) }));
    Q.push(ell(br, [2.8, 2.8, 2.8], { mat: 'bronze', part: 'barrel' }));
    Q.push(ell(add(br, mul(bd, -3)), [1.1, 1.1, 1.1], { mat: 'bronze', part: 'barrel' }));
    Q.push(cyl(mz, [2.6, 0.7, 2.6], { mat: 'bronze', ax: basisY(bd), part: 'muzzle', pat: p => (Math.hypot(p[0], p[2]) < 1.2 ? { mat: 'ink', dt: 0 } : null) }));
    tip = add(mz, mul(bd, 2));
    hook = add(br, [0, 2.4, 0]);
  }
  P.push(...place(Q, T));
  // 방아끈: 사람 손에서 걸쇠(투석기) · 화문(대포)으로 늘어진다.
  const h = T.p(hook);
  L.push(() => stroke(buf, [o.grip, add(lerp3(o.grip, h, 0.55), [0, -1.6, 0]), h], 1, () => ['rope', 3], 'rope', 0.3));
  return T.p(tip);
}
const lerp3 = (a, b, t) => add(a, mul(sub(b, a), t));

/** 쇠뇌: 손(방아쇠)에서 앞으로 뻗은 개머리, 앞 끝에 가로로 휜 활(시위는 당겨 걸었거나 풀렸다), 걸린 화살. */
function crossbow(P, L, buf, o) {
  const { grip, star } = o, u = nrm(o.u);
  const ax = basisX(u, [0, 1, 0]), up = ax[1];
  // 활은 옆(z)으로 뻗으면 3/4 시점에서 짧게 줄어 보여, 위로 기울여(45도) 가로 활이 읽히게 한다.
  const side = nrm(add(ax[2], up));
  const at = k => add(grip, mul(u, k));
  P.push(box(at(3.4), [9.4, 1, 0.8], { mat: 'wood', ax, part: 'stock', pat: p => (p[0] < -6.5 ? { mat: star >= 3 ? 'gold' : 'leather', dt: 0 } : null) }));
  P.push(box(add(at(-0.6), mul(up, -1.6)), [0.5, 1, 0.4], { mat: 'iron', ax, part: 'trigger' }));
  P.push(ell(at(12), [1.2, 1.4, 1.6], { mat: star >= 3 ? 'gold' : 'iron', ax, part: 'nut' }));
  const limb = k => add(add(at(12), mul(side, k)), mul(u, -0.06 * k * k));
  const pts = []; for (let i = 0; i <= 20; i++) pts.push(limb(-9 + i * 0.9));
  const nock = o.loaded === false ? at(11) : at(3.6);
  L.push(() => {
    stroke(buf, [limb(9), nock, limb(-9)], 1, () => ['string', 4], 'string', 0.2);
    stroke(buf, pts, pts.map((_, i) => (Math.abs(i - 10) < 3 ? 2.6 : 2)), (s, k) => (Math.abs(s - 0.5) > 0.46 ? [star >= 3 ? 'gold' : 'horn', 4] : ['steelDark', k < 0 ? 5 : 3]), 'prod', 0.5);
    if (o.loaded !== false) {
      stroke(buf, [add(at(3.8), mul(up, 1)), add(at(13.6), mul(up, 1))], 1, () => ['arrow', 4], 'arrow', 1);
      stroke(buf, [add(at(4), mul(up, 1)), add(at(5.8), mul(up, 1))], 2, (s, k) => ['fletchR', k < 0 ? 4 : 2], 'arrow', 1.2);
    }
  });
  if (o.loaded !== false) P.push(ell(add(at(14.4), mul(up, 1)), [1.3, 0.7, 0.45], { mat: 'steel', ax, part: 'arrowhead' }));
  return at(15);
}

/**
 * kind: looks.ts 무기. o: {grip, u, up, down, star, sway, gripL, uL, draw, nock, open}.
 * 돌려주는 것: {prims, lines(), tip(효과 기준점)}.
 */
export function weapon(buf, kind, o) {
  const { grip, star } = o, sw = o.sway ?? 0;
  const u = nrm(o.u), { w, nb } = frameOf(u), ax = [u, w, nb];
  const at = k => add(grip, mul(u, k));
  const P = [], L = [];
  const up = o.up ?? 32, down = o.down ?? 18;
  let tip = at(up);
  switch (kind) {
    case 'glaive': {
      L.push(shaft(buf, at, -down, up - 1, star));
      const c = add(at(up + 3), mul(w, 2.8));
      P.push(ell(c, [7.6, 3.4, 0.55], { mat: 'steel', ax, part: 'blade', holes: [ell(add(add(c, mul(w, -3.4)), mul(u, -2.6)), [7.4, 3.2, 2], { ax })], pat: p => (p[1] > 2.2 ? { dt: 1 } : null) }));
      P.push(ell(add(at(up - 1.4), mul(w, -1.5)), [1.8, 1, 0.45], { mat: 'steel', ax, part: 'blade' }));
      P.push(ell(at(up - 1), [2, 1.5, 1.5], { mat: star >= 3 ? 'gold' : 'steelDark', ax, part: 'socket' }));
      P.push(ell(at(-down - 1), [1.6, 0.8, 0.8], { mat: 'steelDark', ax, part: 'butt' }));
      tip = add(at(up + 8), mul(w, 3));
      break;
    }
    case 'halberd': {
      L.push(shaft(buf, at, -down, up - 2, star));
      P.push(ell(at(up + 5), [5.6, 1.5, 0.55], { mat: 'steel', ax, part: 'blade' }));
      for (const s of [1, -1]) {
        const c = add(at(up - 0.4), mul(w, 3.2 * s));
        P.push(ell(c, [4.4, 3.1, 0.5], { mat: 'steel', ax, part: 'blade', holes: [ell(add(c, mul(w, 2 * s)), [3.7, 2.7, 2], { ax })] }));
      }
      P.push(ell(at(up - 2.6), [1.7, 1.6, 1.6], { mat: 'gold', ax, part: 'socket' }));
      L.push(() => tassel(buf, at(up - 4.5), sw));
      tip = at(up + 10);
      break;
    }
    case 'spear': case 'hoe': {
      L.push(shaft(buf, at, -down, up - 1, star));
      P.push(ell(at(up + 4.4), [4.8, 1.5, 0.5], { mat: 'steel', ax, part: 'blade', pat: p => (Math.abs(p[1]) < 0.3 ? { dt: 1 } : null) }));
      P.push(ell(at(up - 0.4), [1.5, 1.1, 1.1], { mat: star >= 3 ? 'gold' : 'steelDark', ax, part: 'socket' }));
      P.push(ell(at(-down - 0.8), [1.4, 0.8, 0.8], { mat: 'steelDark', ax, part: 'butt' }));
      L.push(() => tassel(buf, at(up - 1.6), sw));
      tip = at(up + 9);
      break;
    }
    case 'snake': {
      L.push(shaft(buf, at, -down, up - 1, star));
      for (let i = 0; i < 7; i++) P.push(ell(add(at(up + 0.8 + i * 1.55), mul(w, Math.sin(i * 1.35) * 1.2)), [1.25, 1.05 - i * 0.07, 0.45], { mat: 'steel', ax, part: 'blade' }));
      P.push(ell(at(up + 11.6), [1.3, 0.6, 0.4], { mat: 'steel', ax, part: 'blade' }));
      P.push(ell(at(up - 0.6), [1.5, 1.1, 1.1], { mat: star >= 3 ? 'gold' : 'steelDark', ax, part: 'socket' }));
      L.push(() => tassel(buf, at(up - 1.8), sw));
      tip = at(up + 12);
      break;
    }
    case 'staff': {
      L.push(shaft(buf, at, -down, up, star, 'gold'));
      P.push(ell(at(up + 1.2), [1.4, 2.2, 2.2], { mat: 'gold', ax, part: 'orb' }));
      P.push(ell(at(up + 3.6), [1.9, 1.6, 1.6], { mat: 'gem', ax, part: 'orb' }));
      tip = at(up + 4);
      break;
    }
    case 'banner': {
      L.push(shaft(buf, at, -down, up, star, 'wood'));
      let back = cross(u, [0, 0, 1]); back = mul(nrm(back), -1);
      const fax = basisX(back, u);
      const fc = add(at(up - 7.4), add(mul(back, 6.6), mul(fax[2], 0)));
      P.push(box(fc, [6.4, 6.2, 0.35], { mat: 'banner', ax: [fax[0], fax[1], fax[2]], part: 'banner', pat: p => (p[0] > 5.4 || Math.abs(p[1]) > 5.2 ? { mat: 'gold', dt: 0 } : Math.hypot(p[0] + 0.4, p[1]) < 2.6 ? { mat: 'trim', dt: Math.hypot(p[0] + 0.4, p[1]) < 1.4 ? 1 : 0 } : Math.sin(p[0] * 0.8 + sw) > 0.8 ? { dt: -1 } : null) }));
      P.push(ell(at(up + 2), [2.2, 1, 0.5], { mat: 'gold', ax, part: 'finial' }));
      tip = at(up);
      break;
    }
    case 'sword': sword(P, grip, u, star); tip = at(15); break;
    case 'dagger': sword(P, grip, u, star, 3.4); tip = at(8); break;
    case 'twin': {
      sword(P, grip, u, star, 6.2);
      if (o.gripL) sword(P, o.gripL, o.uL ?? u, star, 6.2, 'bladeL');
      tip = at(13);
      break;
    }
    case 'axe': {
      L.push(shaft(buf, at, -4, 17, star, 'shaft'));
      const c = add(at(14.4), mul(w, 3));
      P.push(ell(c, [3.6, 3.2, 0.55], { mat: 'steel', ax, part: 'blade', clip: [[[0, -1, 0], 2.2]], pat: p => (p[1] > 2.2 ? { dt: 1 } : null) }));
      P.push(ell(add(at(14.4), mul(w, -1.3)), [1.3, 1.3, 0.7], { mat: 'steelDark', ax, part: 'blade' }));
      P.push(ell(at(17.4), [1, 0.8, 0.8], { mat: star >= 3 ? 'gold' : 'steelDark', ax, part: 'blade' }));
      tip = add(at(14.4), mul(w, 6));
      break;
    }
    case 'mallet': case 'club': {
      L.push(shaft(buf, at, -6, 13, star, 'shaft'));
      P.push(rod(add(at(15.4), mul(w, -3.6)), add(at(15.4), mul(w, 3.6)), 2.8, { mat: 'iron', part: 'head', side: u, pat: p => (Math.abs(p[1]) < 0.5 || Math.abs(p[1]) > 2.9 ? { mat: star >= 3 ? 'gold' : 'steelDark', dt: 0 } : null) }));
      for (const s of [1, -1]) P.push(ell(add(at(15.4), mul(w, 4 * s)), [1, 1, 1], { mat: 'steelDark', part: 'head' }));
      tip = at(16);
      break;
    }
    case 'whip': {
      P.push(ell(at(-0.6), [2.4, 0.75, 0.75], { mat: 'leather', ax, part: 'hilt' }));
      P.push(ell(at(1.9), [0.6, 1.6, 1.4], { mat: star >= 3 ? 'gold' : 'steelDark', ax, part: 'hilt' }));
      for (let i = 0; i < 9; i++) P.push(ell(at(3.2 + i * 1.55), [0.95, 1.2 - i * 0.04, 1.2 - i * 0.04], { mat: 'iron', ax, part: 'blade' }));
      tip = at(17);
      break;
    }
    case 'bow': {
      // 활대: 손잡이가 가장 앞, 끝은 쏘는 사람 쪽으로 휜다. 시위는 끝에서 당긴 손(또는 손잡이 뒤)으로.
      const aim = nrm(sub(o.aim ?? [1, 0, 0], mul(u, (o.aim ?? [1, 0, 0])[1] * u[1])));
      const bowAt = k => add(add(grip, mul(u, k)), mul(aim, -2.6 * (k / 13) ** 2 + (Math.abs(k) > 11 ? (Math.abs(k) - 11) * 0.9 : 0)));
      const pts = []; for (let k = -13; k <= 13; k += 1) pts.push(bowAt(k));
      const tips = [bowAt(13), bowAt(-13)];
      const nock = o.nock ?? add(grip, mul(aim, -3.4));
      L.push(() => {
        stroke(buf, [tips[0], nock, tips[1]], 1, () => ['string', 4], 'string', 0.2);
        stroke(buf, pts, pts.map((_, i) => (Math.abs(i - 13) < 2 ? 2.6 : Math.abs(i - 13) > 11 ? 1.4 : 2)), (s, k) => (Math.abs(s - 0.5) < 0.06 ? ['leather', 3] : Math.abs(s - 0.5) > 0.47 ? [star >= 3 ? 'gold' : 'horn', 4] : ['bowwood', k < 0 ? 4 : 2]), 'bow', 0.5);
        if (o.arrow) {
          const head = add(grip, mul(aim, 6));
          stroke(buf, [nock, head], 1, () => ['arrow', 4], 'arrow', 1);
          stroke(buf, [add(nock, mul(aim, 0.4)), add(nock, mul(aim, 2.6))], 2, (s, k) => ['fletchR', k < 0 ? 4 : 2], 'arrow', 1.2);
        }
      });
      if (o.arrow) P.push(ell(add(grip, mul(aim, 6.8)), [1.4, 0.7, 0.35], { mat: 'steel', ax: basisX(aim, u), part: 'arrowhead' }));
      tip = add(grip, mul(aim, 7));
      break;
    }
    case 'fan': {
      P.push(rod(at(-2.4), at(3.2), 0.5, { mat: 'wood', part: 'hilt' }));
      P.push(ell(at(3.4), [1.3, 1.5, 0.7], { mat: star >= 3 ? 'gold' : 'trim', ax, part: 'fanbase' }));
      P.push(ell(at(9), [6, 5, 0.35], { mat: 'fan', ax: [u, w, nb], part: 'fan', clip: [[[-1, 0, 0], 4.6]], pat: p => { const a = Math.atan2(p[1], p[0] + 5.4); return Math.sin(a * 11) > 0.9 ? { dt: 0 } : p[0] > 4.8 ? { mat: star >= 3 ? 'gold' : 'trim', dt: 0 } : { dt: 1 }; } }));
      tip = at(12);
      break;
    }
    case 'scroll': {
      const side = [0, 0, 1];
      if (!o.open) {
        P.push(rod(add(grip, mul(side, -3.8)), add(grip, mul(side, 3.8)), 1.5, { mat: 'paper', part: 'scroll', pat: p => (Math.abs(p[1]) > 3.1 ? { mat: 'trim', dt: 0 } : null) }));
        for (const s of [1, -1]) P.push(ell(add(grip, mul(side, 4.4 * s)), [0.9, 0.7, 0.9], { mat: 'wood', part: 'scroll' }));
      } else {
        const a = o.gripL ?? add(grip, [0, -10, 0]), mid = mul(add(grip, a), 0.5), vert = nrm(sub(grip, a)), hh = len(sub(grip, a)) / 2;
        const fax = basisX(vert, [1, 0, 0]);
        const face = [fax[1], fax[0], fax[2]];
        P.push(box(add(mid, mul(face[2], 0)), [4.6, hh, 0.25], { mat: 'paper', ax: face, part: 'sheet', pat: p => (Math.abs(p[0]) < 3.6 && (Math.floor((p[0] + 4) * 1.1) % 2 === 0) && Math.floor((p[1] + 20) * 1.4) % 3 !== 0 && Math.abs(p[1]) < hh - 1 ? { mat: 'ink', dt: 0 } : null) }));
        for (const e of [grip, a]) P.push(cyl(e, [1.3, 5, 1.3], { mat: 'trim', ax: [face[1], face[0], face[2]], part: 'roll' }));
      }
      tip = add(grip, [6, -4, 0]);
      break;
    }
    case 'crossbow': tip = crossbow(P, L, buf, o); break;
    case 'catapult': case 'cannon': tip = engine(P, L, buf, kind, o); break;
    default: sword(P, grip, u, star); tip = at(15);
  }
  return { prims: P, lines: () => L.forEach(f => f()), tip };
}
