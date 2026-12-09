// 3세대 리그의 동작: 무기 갈래(휘두름·찌름·베기·내려찍기·활·쇠뇌·공성·부채·두루마리·지팡이·깃발)마다 대기·걷기·공격·맞음·쓰러짐.
// 손 위치는 사람 공간(엉덩이 [-1, 50, 0], 가까운 어깨 [0.4, 67, 6.8]), 무기 방향 u는 기울기 전 사람 공간.
// 효과(fx)는 화면 좌표가 아니라 무기 끝(tip) 기준으로 frame이 그린다.
const n = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
export const CLASS = {
  glaive: 'swing', halberd: 'swing', spear: 'thrust', snake: 'thrust', hoe: 'thrust',
  sword: 'slash', twin: 'slash', dagger: 'slash', whip: 'slash', axe: 'chop', mallet: 'chop', club: 'chop',
  bow: 'bow', fan: 'fan', scroll: 'scroll', staff: 'staff', banner: 'banner',
  crossbow: 'xbow', catapult: 'siege', cannon: 'siege',
};
const STAND = { n: [4, 0], f: [-6, -2] };
const STEP = [{ n: [22, -2], f: [-18, 6] }, { n: [4, 2], f: [16, -18] }, { n: [-18, 6], f: [22, -2] }, { n: [16, -18], f: [4, 2] }];
const LUNGE = { n: [26, 4], f: [-17, 7] };
const REST_L = [-1.6, 52, -8.6];

/** 갈래별 대기 손·무기(보병). */
function holdFoot(cls, kind) {
  switch (cls) {
    case 'swing': return { handR: [11.6, 56, 6.6], handL: REST_L, u: n([0.3, 1, 0.02]), up: 30, down: 18 };
    case 'thrust': return { handR: [11.6, 56, 6.6], handL: REST_L, u: n([0.22, 1, 0.02]), up: 32, down: 18 };
    case 'slash': return kind === 'twin'
      ? { handR: [9.4, 58, 7.6], handL: [7.4, 56, -6.4], u: n([0.5, 1, 0.05]), uL: n([0.9, 0.7, -0.1]) }
      : { handR: [9.4, 58, 7.6], handL: REST_L, u: n(kind === 'whip' ? [0.55, 1, 0] : [0.5, 1, 0.05]) };
    case 'chop': return kind === 'mallet' || kind === 'club'
      ? { handR: [6, 60, 8.4], handL: REST_L, u: n([-0.75, 1, 0.05]) }
      : { handR: [8.5, 55, 8.6], handL: REST_L, u: n([0.3, 1, 0.05]) };
    case 'bow': return { handR: [3, 53.5, 8.8], handL: [7, 55, -5.4], u: n([0.28, 1, 0]), aim: [1, 0, 0] };
    case 'fan': return { handR: [7.6, 61, 7.8], handL: [2, 54, -6.4], u: n([0.35, 1, 0.25]) };
    case 'scroll': return { handR: [8, 59.5, 4.6], handL: [8, 59.5, -3.6], u: [1, 0, 0] };
    case 'staff': return { handR: [11.6, 57, 6.6], handL: REST_L, u: n([0.08, 1, 0]), up: 26, down: 34 };
    case 'banner': return { handR: [11.6, 58, 6.6], handL: REST_L, u: n([0.05, 1, 0]), up: 40, down: 33 };
    // 쇠뇌는 어깨에 메고 걷는다. 공성 병기는 앞에 놓고 손에 방아끈을 쥔다(투석기 팔은 당겨 걸어 둔 채).
    case 'xbow': return { handR: [9, 58, 7.6], handL: REST_L, u: n([0.45, 1, 0.05]) };
    case 'siege': return { handR: [9.5, 55, 8.6], handL: REST_L, u: n([0.3, 1, 0]), arm: 225 };
    default: return { handR: [9.5, 56, 8.6], handL: REST_L, u: n([0.3, 1, 0]) };
  }
}
function attackFoot(cls, kind, H) {
  const L = { legs: LUNGE, body: { dx: 2.4, dy: -1.2, lean: -6 } };
  switch (cls) {
    case 'swing': return [
      { ...H, handR: [3, 70, 8.4], handL: [1, 64, 6], u: n([-0.85, 0.55, 0.05]), body: { lean: 7, dx: -1 }, legs: { n: [10, 0], f: [-12, -2] }, sway: 2 },
      { ...H, ...L, handR: [14, 61, 8.6], handL: [8, 60, 6], u: n([0.95, 0.4, 0.05]), sway: 3, fx: 'slash' },
      { ...H, ...L, body: { dx: 2.4, dy: -1.2, lean: -9 }, handR: [14, 52, 8.6], handL: [8, 54, 6], u: n([0.95, -0.35, 0.05]), sway: 2, fx: 'slash2' },
      { ...H, body: { lean: -2, dx: 0.6 }, sway: 1 },
    ];
    case 'thrust': return [
      { ...H, handR: [1, 61, 8.6], handL: [-4, 60, 4], u: n([1, 0.14, 0.02]), up: 22, down: 24, body: { lean: 5, dx: -1 }, legs: { n: [8, 0], f: [-12, -2] }, sway: 2 },
      { ...H, ...L, handR: [14, 62, 7.4], handL: [6, 61, 5], u: n([1, 0.16, 0]), up: 21, down: 22, sway: 3, fx: 'thrust' },
      { ...H, ...L, body: { dx: 2, dy: -1, lean: -5 }, handR: [12, 62, 7.6], handL: [4, 61, 5], u: n([1, 0.16, 0]), up: 21, down: 22, sway: 2 },
      { ...H, body: { lean: -2 }, sway: 1 },
    ];
    case 'slash': case 'chop': {
      const heavy = cls === 'chop', twin = kind === 'twin';
      return [
        { ...H, handR: heavy ? [1, 74, 7] : [4, 72, 7.6], u: n(heavy ? [-0.9, 0.45, 0] : [-0.55, 0.9, 0]), body: { lean: 6, dx: -1 }, legs: { n: [10, 0], f: [-12, -2] }, sway: 2, ...(twin ? { handL: [1, 70, -5], uL: n([-0.5, 1, 0]) } : {}) },
        { ...H, ...L, handR: [13, 65, 8], u: n(heavy ? [0.75, 0.7, 0] : [1, 0.25, 0]), sway: 3, fx: 'slash', ...(twin ? { handL: [11, 66, -4], uL: n([0.6, 0.8, 0]) } : {}) },
        { ...H, ...L, body: { dx: 2.4, dy: -1.6, lean: -10 }, handR: [13, 51, 8], u: n(heavy ? [0.85, -0.55, 0] : [0.65, -0.75, 0]), sway: 2, fx: heavy ? 'impact' : 'slash2', ...(twin ? { handL: [12, 56, -3], uL: n([1, 0.1, 0]) } : {}) },
        { ...H, body: { lean: -2 }, sway: 1 },
      ];
    }
    case 'bow': return [
      { ...H, handL: [14, 66, -1.6], u: n([0.06, 1, 0]), handR: [9, 66, 4], nockR: true, draw: 0.2, body: { lean: 2 }, sway: 1 },
      { ...H, handL: [14.6, 66, -1.6], u: n([0.04, 1, 0]), handR: [0.6, 68.6, 5], nockR: true, arrow: true, body: { lean: 3, dx: -0.6 }, legs: { n: [12, 0], f: [-14, -2] }, sway: 2 },
      { ...H, handL: [14.6, 66, -1.6], u: n([0.04, 1, 0]), handR: [-1.6, 69.6, 6.4], body: { lean: 4, dx: -0.6 }, legs: { n: [12, 0], f: [-14, -2] }, sway: 3, fx: 'arrow' },
      { ...H, body: { lean: 1 }, sway: 1 },
    ];
    case 'fan': return [
      { ...H, handR: [4, 72, 7], u: n([-0.25, 1, 0.3]), body: { lean: 4 }, sway: 1 },
      { ...H, handR: [13, 66, 7], u: n([0.9, 0.6, 0.25]), body: { lean: -4, dx: 1 }, legs: { n: [14, 0], f: [-10, -2] }, sway: 3, fx: 'wind' },
      { ...H, handR: [14, 60, 7], u: n([1, 0.1, 0.25]), body: { lean: -5, dx: 1 }, legs: { n: [14, 0], f: [-10, -2] }, sway: 3, fx: 'wind2' },
      { ...H, sway: 1 },
    ];
    case 'scroll': return [
      { ...H, handR: [9, 63, 4.6], handL: [9, 63, -3.6], sway: 1 },
      { ...H, handR: [11, 70, 4], handL: [11, 57, 2.6], open: true, body: { lean: -2 }, sway: 2, fx: 'glow' },
      { ...H, handR: [11, 70, 4], handL: [11, 57, 2.6], open: true, body: { lean: -3 }, sway: 3, fx: 'glow2' },
      { ...H, sway: 1 },
    ];
    case 'staff': case 'banner': return [
      { ...H, handR: [8, 65, 8.6], u: n([-0.1, 1, 0]), body: { lean: 3 }, sway: 1 },
      { ...H, handR: [13, 64, 8.6], u: n([0.55, 1, 0]), body: { lean: -4, dx: 1 }, legs: { n: [14, 0], f: [-10, -2] }, sway: 3, fx: 'glow' },
      { ...H, handR: [14, 62, 8.6], u: n([0.75, 1, 0]), body: { lean: -5, dx: 1 }, legs: { n: [14, 0], f: [-10, -2] }, sway: 4, fx: 'glow2' },
      { ...H, sway: 2 },
    ];
    case 'xbow': {
      // 겨눔 → 쏨(시위가 풀리고 몸이 튄다) → 풀린 채 → 쇠뇌를 내려 다시 건다.
      const aim = { ...H, ...XBOW_AIM };
      return [
        { ...aim, body: { lean: -3, dy: -0.7 }, legs: GUARD, sway: 1 },
        { ...aim, u: n([1, 0.2, 0]), loaded: false, body: { lean: 3, dx: -1 }, legs: GUARD, sway: 2, fx: 'arrow' },
        { ...aim, u: n([1, 0.12, 0]), loaded: false, body: { lean: 1, dx: -0.5 }, legs: GUARD, sway: 2 },
        { ...H, u: n([0.35, -1, 0]), handR: [9, 57, 7], handL: [10, 51, 3], loaded: false, body: { lean: -7, dy: -1 }, legs: { n: [14, -6], f: [-8, 2] }, sway: 1 },
      ];
    }
    case 'siege': {
      // 투석기: 방아끈을 당기면 팔이 튀어 올라 가로대에 부딪히고 돌이 날아간다. 대포: 뒤로 밀리며 불을 뿜는다.
      const pull = { ...H, handR: [2.5, 60, 8], body: { lean: 5, dx: -1 }, legs: { n: [8, 0], f: [-13, -2] }, sway: 1 };
      if (kind === 'cannon') return [
        pull,
        { ...pull, handR: [0, 58, 8], recoil: 2.6, body: { lean: 7, dx: -1.6 }, sway: 3, fx: 'boom' },
        { ...pull, handR: [1, 57, 8], recoil: 1.6, body: { lean: 4, dx: -1 }, sway: 2, fx: 'boom2' },
        { ...H, recoil: 0.5, body: { lean: -2 }, sway: 1 },
      ];
      return [
        pull,
        { ...pull, handR: [0.5, 58, 8], arm: 105, loaded: false, body: { lean: 6, dx: -1.4 }, sway: 3, fx: 'stone' },
        { ...pull, handR: [1.5, 57, 8], arm: 62, loaded: false, body: { lean: 2, dx: -0.6 }, sway: 2, fx: 'stone2' },
        { ...H, arm: 160, loaded: false, body: { lean: -3 }, sway: 1 },
      ];
    }
    default: return [H, H, H, H];
  }
}
/** 쇠뇌를 어깨에 대고 앞으로 겨눈 손(오른손 방아쇠, 왼손은 개머리 아래). */
const XBOW_AIM = { handR: [6, 65.5, 6], handL: [12.5, 64.5, 1.5], u: n([1, 0.05, 0]) };
/**
 * 대기는 전투 준비 자세: 발을 벌리고 몸을 조금 앞으로 숙여 무기를 겨눈다(갈래마다). 네 프레임 동안 숨에 맞춰 몸과 무기 끝이 오르내린다.
 * 창은 앞으로 낮춰 두 손으로, 극·언월도는 비스듬히 앞으로, 칼은 앞으로 세워 든다. 활·부채·두루마리·지팡이·깃발은 들던 대로.
 */
const GUARD = { n: [13, -3], f: [-13, 3] };
/** v2(looks.ts rig): 다리가 길어 무릎을 조금 굽힌 경계 자세(긴 다리가 막대처럼 곧게 서지 않게). */
const GUARD_V2 = { n: [17, -6], f: [-10, 6] };
const along = (p, u, k) => [p[0] + u[0] * k, p[1] + u[1] * k, p[2] + u[2] * k];
function guardFoot(cls, kind, H, legs = GUARD) {
  const base = { ...H, legs, body: { dy: -0.7, lean: -4 } };
  switch (cls) {
    case 'thrust': { const u = n([1, 0.5, 0.02]), handR = [6.5, 56, 6.6]; return { ...base, handR, handL: [...along(handR, u, 8).slice(0, 2), 2.4], u, up: 26, down: 22 }; }
    case 'swing': { const u = n([0.62, 1, 0.02]), handR = [9.5, 55, 6.6]; return { ...base, handR, handL: [...along(handR, u, 9).slice(0, 2), 2.4], u, up: 26, down: 22 }; }
    case 'slash': return kind === 'twin' ? { ...base, u: n([0.85, 0.8, 0.05]), uL: n([1, 0.35, -0.1]), handR: [10, 59, 7.6], handL: [8.5, 55, -5] } : { ...base, u: n([0.85, 1, 0.05]), handR: [10.5, 59, 7.6] };
    case 'chop': return kind === 'mallet' || kind === 'club' ? { ...base, body: { dy: -0.7, lean: -2 } } : { ...base, u: n([0.6, 1, 0.05]), handR: [10, 57, 8.6] };
    case 'xbow': return { ...base, ...XBOW_AIM, body: { dy: -0.7, lean: -3 } };
    case 'siege': return { ...base, handR: [8, 56, 8.6], body: { dy: -0.4, lean: -2 } };
    default: return { ...H, legs: { n: [8, -1], f: [-9, 1] } };
  }
}
function footAnims(look) {
  const kind = look.weapon, cls = CLASS[kind] ?? 'swing';
  const H = { ...holdFoot(cls, kind), legs: STAND };
  // v2 대기: 창은 길이가 보이게 경계 자세(앞으로 낮춰 겨눔) 그대로, 그 밖에는 고전 SRPG처럼 무기를 세워 든 정적인 선 자세.
  // 방패를 든 칼잡이는 방패를 먼 팔에 붙여 몸 앞 옆에 세우고, 칼은 가까운 손에 비스듬히 앞으로 낮춰 든다.
  const v2 = look.rig === 'v2';
  const shieldCalm = cls === 'slash' && look.gear?.includes('shield') ? { handL: [6.4, 55, -6], shieldAt: [8.6, 56.5, -5.2], handR: [8.6, 54, 8.4], u: n([0.85, 0.6, 0.05]) } : {};
  const G = v2 && cls !== 'thrust' ? { ...H, ...shieldCalm, legs: { n: [9, -3], f: [-7, 3] }, body: { dy: 0, lean: -1 } } : guardFoot(cls, kind, H, v2 ? GUARD_V2 : GUARD), tilt = u => (u ? i => n([u[0], u[1] + [0, 0.05, 0.09, 0.05][i], u[2]]) : () => undefined);
  const tu = tilt(G.u);
  const idle = [0, 1, 2, 3].map(i => ({ ...G, ...(G.u ? { u: tu(i) } : {}), body: { ...(G.body ?? {}), dy: (G.body?.dy ?? 0) + [0, 0.3, 0.5, 0.3][i] }, breathe: [0, 0.5, 0.8, 0.5][i], sway: [0, 0.8, 1.6, 0.8][i], skirt: [0, 0.4, 0.8, 0.4][i] }));
  const walk = STEP.map((legs, i) => ({ ...H, legs, body: { dy: i % 2 ? 0 : -0.9 }, handL: H.handL === REST_L ? [REST_L[0] + [2.6, 0, -2.6, 0][i], REST_L[1], REST_L[2]] : H.handL, sway: 1.5 + (i % 2), skirt: [1.2, 0, -1.2, 0][i] }));
  const attack = attackFoot(cls, kind, H);
  const hit = [
    { ...H, body: { lean: 10, dx: -1.6 }, legs: { n: [-4, 0], f: [-14, 4] }, eyes: 'shut', sway: 3 },
    { ...H, body: { lean: 4, dx: -0.6 }, sway: 1.5 },
  ];
  const drop = { u: n([0.95, -0.25, 0.1]), handR: [10, 52, 8.6] };
  const death = [
    { ...H, ...drop, body: { dy: -12.8, lean: -14 }, legs: { n: [88, 0], f: [8, -88] }, handL: [3, 50, -8], eyes: 'shut', sway: 2 },
    { ...H, ...drop, body: { dy: -6, lean: -4 }, legs: { n: [40, 20], f: [20, -30] }, handR: [12, 62, 9], handL: [5, 64, -8], eyes: 'shut', sway: 3, fall: { deg: 38, px: 4, dx: 4, dy: 1.6 } },
    { ...H, u: n([0.12, -1, 0.15]), body: { lean: 0 }, legs: { n: [4, 4], f: [8, 10] }, handR: [4, 50, 10.4], handL: [3, 52, -10], eyes: 'shut', sway: 0, fall: { deg: 86, px: 2, dx: 26, dy: 3.2 } },
  ];
  return { idle, walk, attack, hit, death };
}

// ── 기병 ──
const GAIT = [
  { fn: [18, 0], hf: [14, 0], ff: [-14, 0], hn: [-12, 0] }, { fn: [2, 0], hf: [0, 0], ff: [0, 55], hn: [2, 45] },
  { fn: [-14, 0], hf: [-12, 0], ff: [18, 0], hn: [14, 0] }, { fn: [0, 55], hf: [2, 45], ff: [2, 0], hn: [0, 0] },
];
const REINS = [8.6, 54, -3.6];
function holdMounted(cls) {
  switch (cls) {
    case 'swing': case 'thrust': return { handR: [13, 57, 9.4], handL: REINS, u: n([0.42, 1, 0.04]), up: 36, down: 28 };
    case 'bow': return { handR: [12, 56.6, 9.2], handL: [12, 58, -3], u: n([0.3, 1, 0]), aim: [1, 0, 0] };
    default: return { handR: [13, 58, 9.4], handL: REINS, u: n([0.5, 1, 0.05]) };
  }
}
function attackMounted(cls, kind, H) {
  switch (cls) {
    case 'swing': return [
      { ...H, u: n([-0.75, 0.62, 0.08]), up: 36, down: 26, sway: 1, horse: { neck: 2, pitch: 2 }, body: { lean: 8 }, handR: [3, 71, 9.5] },
      { ...H, u: n([0.62, 0.78, 0.06]), up: 34, down: 26, sway: 2, horse: { neck: -2, pitch: 3, legs: { fn: [30, 50] } }, body: { lean: -2 }, handR: [12, 68, 10], fx: 'slash' },
      { ...H, u: n([0.97, -0.2, 0.04]), up: 34, down: 26, sway: 3, horse: { neck: -5, pitch: -2, legs: { fn: [20, 10], hn: [-16, 0] } }, body: { lean: -10 }, handR: [17, 60, 9.5], fx: 'slash2' },
      { ...H, u: n([0.4, 0.92, 0.04]), up: 36, down: 30, sway: 1.5, horse: { neck: -2 }, body: { lean: -3 }, handR: [13, 58, 9] },
    ];
    case 'thrust': return [
      { ...H, u: n([1, 0.26, 0.04]), up: 30, down: 26, sway: 1, horse: { neck: 2, pitch: 2 }, body: { lean: 7 }, handR: [3, 63, 9.5] },
      { ...H, u: n([1, -0.08, 0.02]), up: 32, down: 24, sway: 2, horse: { neck: -3, pitch: 3, legs: { fn: [30, 50] } }, body: { lean: -9 }, handR: [21, 61, 9], fx: 'thrust' },
      { ...H, u: n([1, -0.06, 0.02]), up: 32, down: 24, sway: 3, horse: { neck: -4, pitch: -1, legs: { fn: [20, 10], hn: [-16, 0] } }, body: { lean: -7 }, handR: [19, 61, 9] },
      { ...H, sway: 1.5, horse: { neck: -2 }, body: { lean: -3 } },
    ];
    case 'bow': return [
      { ...H, handL: [20, 66, -1.4], u: n([0.06, 1, 0]), handR: [14, 66, 4], nockR: true, sway: 1, body: { lean: 2 } },
      { ...H, handL: [20.6, 66, -1.4], u: n([0.04, 1, 0]), handR: [6, 68.6, 5], nockR: true, arrow: true, sway: 2, body: { lean: 3 }, horse: { neck: 1 } },
      { ...H, handL: [20.6, 66, -1.4], u: n([0.04, 1, 0]), handR: [4.4, 69.6, 6.4], sway: 3, body: { lean: 4 }, horse: { neck: -1 }, fx: 'arrow' },
      { ...H, sway: 1.5 },
    ];
    default: return [
      { ...H, u: n([-0.7, 0.7, 0]), handR: [4, 74, 9], body: { lean: 7 }, sway: 1, horse: { neck: 2, pitch: 2 } },
      { ...H, u: n([1, 0.2, 0]), handR: [18, 65, 9.6], body: { lean: -4 }, sway: 2, horse: { neck: -2, pitch: 3, legs: { fn: [30, 50] } }, fx: 'slash' },
      { ...H, u: n([0.7, -0.7, 0]), handR: [18, 55, 9.6], body: { lean: -10 }, sway: 3, horse: { neck: -5, pitch: -2, legs: { fn: [20, 10], hn: [-16, 0] } }, fx: kind === 'axe' ? 'impact' : 'slash2' },
      { ...H, body: { lean: -3 }, sway: 1.5, horse: { neck: -2 } },
    ];
  }
}
/** 기병 대기: 창·극은 앞으로 낮춰 겨누고, 말은 고개를 흔들며 앞발을 한 번 구른다. */
function guardMounted(cls, H) {
  if (cls === 'thrust') return { ...H, u: n([1, 0.42, 0.03]), handR: [10, 58, 9.4], up: 30, down: 26, body: { lean: -4 } };
  if (cls === 'swing') return { ...H, u: n([0.75, 1, 0.04]), handR: [12, 58, 9.4], body: { lean: -3 } };
  return { ...H, body: { lean: -2 } };
}
function mountedAnims(look) {
  const kind = look.weapon, cls = CLASS[kind] ?? 'swing', H = holdMounted(cls);
  const G = guardMounted(cls, H);
  const idle = [0, 1, 2, 3].map(i => ({ ...G, sway: [0, 0.8, 1.6, 0.8][i], horse: { neck: [0, -3, -5, -1.5][i], tail: [0, 1, 2, 1][i], legs: i === 2 ? { fn: [14, 40] } : {} }, breathe: [0, 0.5, 0.8, 0.5][i] }));
  const walk = GAIT.map((legs, i) => ({ ...H, sway: 1.5 + (i % 2), horse: { legs, dy: i % 2 ? 0.8 : 0, neck: i % 2 ? -3 : 0, tail: 1.5 + (i % 2) }, breathe: i % 2 ? 0.6 : 0 }));
  const attack = attackMounted(cls, kind, H);
  const hit = [
    { ...H, u: n([H.u[0] - 0.5, H.u[1], H.u[2]]), sway: 3, horse: { pitch: 4, neck: 6, legs: { fn: [24, 40] } }, body: { lean: 12 }, eyes: 'shut', handR: [H.handR[0] - 4, H.handR[1] + 2, H.handR[2]] },
    { ...H, sway: 1.5, horse: { pitch: 1.5, neck: 2 }, body: { lean: 5 }, handR: [H.handR[0] - 2, H.handR[1] + 1, H.handR[2]] },
  ];
  const fold = { fn: [60, 140], ff: [56, 135], hn: [62, 150], hf: [58, 145] };
  const death = [
    { ...H, u: n([0.6, 0.8, 0.1]), sway: 2, horse: { pitch: -8, dy: -3, neck: -10, legs: { fn: [40, 90], ff: [36, 80] } }, body: { lean: -14 }, eyes: 'shut', handR: [12, 55, 9] },
    { ...H, u: n([0.95, 0.2, 0.2]), sway: 3, horse: { pitch: -4, dy: -10, neck: -24, legs: fold }, body: { lean: -26 }, eyes: 'shut', handR: [13, 52, 9] },
    { ...H, u: n([0.98, -0.1, 0.3]), up: (H.up ?? 30) - 2, sway: 3, horse: { pitch: -1, dy: -15, neck: -40, tail: -2, legs: fold }, body: { lean: -38 }, eyes: 'shut', handR: [12, 50, 9] },
  ];
  return { idle, walk, attack, hit, death };
}

export function anims(look) { return look.horse ? mountedAnims(look) : footAnims(look); }
