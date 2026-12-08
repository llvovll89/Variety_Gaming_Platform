// 3세대 리그: 고밀도 3/4 시점 도트. 장수를 입체(타원체·상자·원기둥)로 세우고 화소 하나에 광선 하나를 쏘아 칠한다.
// 바탕은 r3core(시점·명암·칠하기), 말 r3horse, 사람 r3person, 무기 r3weapon, 동작 r3anims.
//
// 공통 규칙(모든 장수가 같은 밀도·같은 빛으로 보이게):
//  - 프레임 96×120(장수 칸 32×40의 3배). 땅은 117줄 언저리.
//  - 기병은 1단위 = 1.12화소에 사람만 안장 둘레로 1.15배(말에 묻히지 않게), 보병은 1.4화소(사람 키 약 81화소, 약 6등신)로 칸을 채운다.
//  - 먼 쪽(왼쪽) 팔다리는 한 단 어둡게. 흩뿌린 점 무늬는 쓰지 않는다(갑편·주름·띠처럼 구조가 있는 무늬만).
//  - ★ 표시 같은 UI는 그리지 않는다. 성급은 차림으로: ★2 망토(망토 차림은 금테), ★3 금 테·장식,
//    ★4 큰 금 견갑과 등 깃발(보병)·마갑(기병), ★5 금빛 갑주·붉은 망토.
import { mix } from './paint.mjs';
import { finish, FH, FW, IDT, lerp, move, newBuf, pivotZ, proj, ramp7, raycast, scaleAt, setView, setYaw, slash, stroke, then, toHsl } from './r3core.mjs';
import { horse, horseLines } from './r3horse.mjs';
import { GROUND, person } from './r3person.mjs';
import { weapon } from './r3weapon.mjs';
import { anims as animsOf, CLASS } from './r3anims.mjs';

export { FH, FW };
export const anims = animsOf;

// ── 재질 ──
const GOLD = '#d9a441', CRIMSON = '#b01e28';
const METAL_HATS = new Set(['helmet', 'plume', 'winged', 'horned', 'crested']);
const luma = hex => { const n = parseInt(hex.slice(1, 7), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; };
const metalKind = hex => (toHsl(hex)[1] > 0.35 ? 'gold' : 'metal');
function materials(look, star) {
  const m = {};
  const def = (name, hex, kind) => { m[name] = { hex, kind, ramp: ramp7(hex, kind) }; };
  const gold5 = star >= 5;
  const hair = look.hair ?? (look.face === 'old' && look.beardColor ? look.beardColor : '#2c1e1e');
  def('skin', look.skin ?? '#e6b48c', 'skin');
  def('hair', hair, 'hair');
  def('beard', look.beardColor ?? hair, 'hair');
  def('robe', look.robe, 'cloth');
  def('robeDark', mix(look.robe, '#1a1020', 0.35), 'cloth');
  def('trim', look.trim, 'cloth');
  def('sash', look.trim, 'cloth');
  const armor = look.armor ?? '#9aa4b0';
  def('armor', gold5 ? '#e7b84e' : armor, gold5 ? 'gold' : metalKind(armor));
  def('lame', gold5 ? '#c99a3a' : mix(armor, '#4a3a40', 0.36), gold5 ? 'gold' : metalKind(armor));
  def('gold', GOLD, 'gold');
  def('lace', gold5 ? CRIMSON : look.robe, 'cloth');
  def('steel', '#c9d2dc', 'metal');
  def('steelDark', '#7c8794', 'metal');
  def('iron', '#5a626c', 'metal');
  def('leather', '#6c4a30', 'leather');
  def('boot', '#3e302c', 'leather');
  def('wrap', '#cbbd98', 'cloth');
  def('red', CRIMSON, 'cloth');
  def('cape', gold5 ? CRIMSON : look.cape ?? mix(look.robe, '#1a1020', 0.2), 'cloth');
  const hk = METAL_HATS.has(look.hat) ? metalKind(look.hatColor) : look.hat === 'kingcrown' || look.hat === 'laurel' ? 'gold' : 'cloth';
  def('hat', look.hatColor, hk);
  def('hatDark', mix(look.hatColor, '#1a1020', 0.35), hk);
  def('plume', look.plume ?? (luma(look.hatColor) > 0.6 ? '#eeeae2' : '#c0302a'), 'hair');
  def('tassel', look.tassel ?? CRIMSON, 'cloth');
  def('horn', '#e8dcc0', 'cloth');
  def('fur', '#9a7a58', 'hair');
  def('gem', '#3a7ad0', 'metal');
  def('shaft', look.weapon === 'halberd' ? '#7a1c22' : look.weapon === 'glaive' ? '#4a3226' : '#7a5634', 'leather');
  def('wood', '#7a5634', 'leather');
  def('feather', '#c99640', 'hair');
  def('bar', '#3a2618', 'hair');
  const flag = luma(look.robe) > 0.25 ? look.robe : look.trim;
  def('flag', flag, 'cloth');
  def('flagDark', mix(flag, '#1a1020', 0.2), 'cloth');
  def('quiver', '#7a4e2e', 'leather');
  def('gourd', '#c8a050', 'cloth');
  def('shield', look.armor ?? '#8a6a44', metalKind(look.armor ?? '#8a6a44') === 'gold' ? 'gold' : 'leather');
  def('shawl', look.trim, 'cloth');
  def('fletchW', '#eeeae0', 'cloth');
  def('fletchR', '#b8402e', 'cloth');
  def('string', '#e6dcc4', 'cloth');
  def('bowwood', '#6e4426', 'leather');
  def('arrow', '#b89068', 'leather');
  def('banner', '#efeadc', 'cloth');
  def('fan', look.face === 'female' ? mix(look.robe, '#ffffff', 0.55) : '#eeeae0', 'cloth');
  def('paper', '#e8dcc0', 'cloth');
  def('ink', '#2a2224', 'cloth');
  // 공성 병기
  def('stone', '#8a8278', 'cloth');
  def('rope', '#b8a070', 'cloth');
  def('bronze', '#a8743a', 'gold');
  // 말
  def('horse', mix(look.horse ?? '#8a5a3a', '#5a3428', 0.22), 'coat');
  def('mane', mix(look.horse ?? '#8a5a3a', '#140808', 0.62), 'hair');
  def('hoof', '#3a2c26', 'leather');
  def('blanket', gold5 ? CRIMSON : look.robe, 'cloth');
  def('barding', mix(armor, '#3a2a2c', gold5 ? 0.42 : 0.5), metalKind(armor));
  def('caparison', look.caparison ?? (gold5 ? CRIMSON : look.robe), 'cloth');
  def('fx', '#ffffff', 'cloth');
  return m;
}

const RIDER = 1.15, RIDER_AT = [-1, 48, 0];

// ── 효과(바깥선 뒤에 얹는다) ──
function effects(cv, fx, P, W, mounted) {
  const c = proj(P.U.p([2, 60, 0])), t = proj(W.tip), g = proj(P.grip);
  const r = Math.max(14, Math.hypot(t[0] - c[0], t[1] - c[1]));
  const put = (x, y, col) => cv.set(Math.round(x), Math.round(y), col);
  if (fx === 'slash') slash(cv, c[0], c[1], r, mounted ? -150 : -95, mounted ? -25 : 5);
  else if (fx === 'slash2') slash(cv, c[0], c[1], r, mounted ? -60 : -35, mounted ? 40 : 65);
  else if (fx === 'thrust' || fx === 'arrow') {
    const d = [t[0] - g[0], t[1] - g[1]], l = Math.hypot(...d) || 1, ux = d[0] / l, uy = d[1] / l;
    const from = fx === 'arrow' ? [t[0] + ux * 6, t[1] + uy * 6] : t;
    for (const off of fx === 'arrow' ? [0] : [-3, 3]) for (let k = fx === 'arrow' ? -12 : -14; k <= -2; k++) if (fx === 'arrow' || k % 5) put(from[0] + ux * k - uy * off, from[1] + uy * k + ux * off, k > -6 ? '#ffffff' : '#c8d4e0');
    if (fx === 'arrow') {
      for (let k = 0; k < 10; k++) put(from[0] + ux * k, from[1] + uy * k, '#b89068');
      for (const [a, b] of [[10, 0], [9, -1], [9, 1], [11, 0]]) put(from[0] + ux * a - uy * b, from[1] + uy * a + ux * b, '#e8eef4');
    }
  } else if (fx === 'wind' || fx === 'wind2') {
    for (const [dy, rr] of fx === 'wind' ? [[-4, 6], [3, 8]] : [[-6, 8], [1, 10], [8, 7]]) for (let a = -60; a <= 60; a += 8) put(t[0] + 4 + Math.cos(a * Math.PI / 180) * rr, t[1] + dy + Math.sin(a * Math.PI / 180) * rr * 0.4, a > 20 ? '#d8eef0' : '#ffffff');
  } else if (fx === 'glow' || fx === 'glow2') {
    const R = fx === 'glow' ? 3 : 5;
    for (let k = -R; k <= R; k++) { put(t[0] + k, t[1], Math.abs(k) < 2 ? '#ffffff' : '#ffe9a0'); put(t[0], t[1] + k, Math.abs(k) < 2 ? '#ffffff' : '#ffe9a0'); }
    for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) put(t[0] + a * (R - 1), t[1] + b * (R - 1), '#fff4c8');
  } else if (fx === 'stone' || fx === 'stone2') {
    // 날아가는 돌: 바구니에서 앞 위로, 뒤에 흙먼지 꼬리.
    const k = fx === 'stone' ? 6 : 16, sx = t[0] + k, sy = t[1] - k * 0.9;
    for (let a = 1; a <= 7; a++) put(sx - a * 1.4, sy + a * 1.3, a < 3 ? '#e8dcc0' : '#b8a88a');
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) if (dx * dx + dy * dy <= 5) put(sx + dx, sy + dy, dx + dy < -1 ? '#c8c0b4' : dx + dy > 1 ? '#4a443e' : '#7a726a');
  } else if (fx === 'boom' || fx === 'boom2') {
    // 포구의 불꽃과 연기.
    const big = fx === 'boom2';
    if (!big) for (const [ax, ay] of [[1, 0], [0.8, -0.5], [0.8, 0.5]]) for (let k = 1; k <= 7; k++) put(t[0] + ax * k, t[1] + ay * k, k < 3 ? '#ffffff' : k < 5 ? '#ffe070' : '#ff8a2a');
    for (const [cx, cy, r] of big ? [[6, -2, 4], [11, -5, 3], [3, -6, 3]] : [[3, -3, 2.5], [6, 2, 2]]) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (dx * dx + dy * dy <= r * r) put(t[0] + cx + dx, t[1] + cy + dy, dx + dy < 0 ? '#e8e4dc' : '#b8b2a8');
  } else if (fx === 'impact') {
    for (const [ax, ay] of [[1, 0], [0.7, -0.7], [-0.7, -0.7], [-1, 0], [0, -1]]) for (let k = 2; k <= 6; k++) put(t[0] + ax * k, t[1] + ay * k, k < 4 ? '#ffffff' : '#e8d8b0');
  }
}

/** 한 프레임. pose는 anims()가 만든다. back이면 등을 보이는 뒷모습(오른쪽 위를 본다). */
export function frame(look, pose, star = 1, back = false) {
  const mounted = !!look.horse;
  // 기병: 말은 조금 줄이고(1.12) 사람은 안장 둘레로 1.15배 키워, 말에 묻히지 않고 탄 사람이 먼저 읽히게 한다.
  if (mounted) setView(1.12, 46, 112); else setView(1.4, 44, 114.5);
  setYaw(back ? -30 : 30);
  const M = materials(look, star);
  const buf = newBuf();
  let H = null, G;
  if (mounted) { H = horse(look, pose, star); G = then(scaleAt(RIDER_AT, RIDER), H.T); }
  else {
    const f = pose.fall;
    G = then(move([0, -GROUND, 0]), f ? pivotZ([f.px, 0, 0], f.deg, move([f.dx, f.dy, 0])) : IDT);
  }
  const P = person(look, pose, star, M, G, mounted);
  const kind = look.weapon, cls = CLASS[kind];
  const u = P.U.v(pose.u ?? [0.3, 1, 0]);
  const grip = cls === 'bow' ? P.gripL : kind === 'scroll' && !pose.open ? lerp(P.grip, P.gripL, 0.5) : P.grip;
  // 공성 병기는 땅에 놓인다: 사람이 쓰러져도(fall) 병기는 그대로.
  const ground = mounted ? H.T : move([0, -GROUND, 0]);
  const W = weapon(buf, kind, {
    grip, u, up: pose.up, down: pose.down, star, sway: pose.sway,
    gripL: kind === 'twin' || kind === 'scroll' ? P.gripL : undefined, uL: pose.uL ? P.U.v(pose.uL) : undefined,
    aim: P.U.v(pose.aim ?? [1, 0, 0]), nock: pose.nockR ? P.grip : undefined, arrow: pose.arrow, open: pose.open,
    ground, arm: pose.arm, loaded: pose.loaded, recoil: pose.recoil,
  });
  raycast(buf, [...(H ? H.prims : []), ...P.prims, ...W.prims], M);
  W.lines();
  if (H) horseLines(buf, look, pose, star, H);
  P.lines(buf);
  if (H && cls !== 'bow') {
    // 고삐: 재갈에서 왼손으로
    const bit = H.at([33.4, 52.4, 3.2]);
    stroke(buf, [bit, lerp(bit, P.gripL, 0.5), P.gripL], 1, () => ['leather', 3], 'rein', 0.4);
  }
  const cv = finish(buf, M);
  if (pose.fx) effects(cv, pose.fx, P, W, mounted);
  return cv;
}
