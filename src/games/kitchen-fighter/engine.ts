import { L } from '../../shared/lang';
export type Weapon = 'spatula' | 'swatter' | 'golf' | 'lid' | 'ladle' | 'leek';
export type Move = 'jab' | 'heavy' | 'low' | 'skill' | 'ultimate';
export type Input = { x: number; z: number; guard: boolean; crouch: boolean; jump?: boolean };
export const WEAPONS = {
  spatula: { name: L('밥심 주걱', 'Rice-Power Spatula'), short: L('주걱', 'Spatula'), skill: L('밥상 뒤집기', 'Table Flip'), ultimate: L('천하제일 볶음밥', 'World’s Best Fried Rice'), range: 150, speed: 1, damage: 1 },
  swatter: { name: L('전설의 파리채', 'Legendary Swatter'), short: L('파리채', 'Swatter'), skill: L('모기 사냥', 'Mosquito Hunt'), ultimate: L('여름밤 100연타', 'Summer Night 100 Hits'), range: 165, speed: .78, damage: .82 },
  golf: { name: L('분노의 골프채', 'Golf Club of Fury'), short: L('골프채', 'Golf club'), skill: L('벙커 탈출', 'Bunker Escape'), ultimate: L('인생 한 방, 홀인원', 'One Shot, Hole in One'), range: 205, speed: 1.24, damage: 1.22 },
  lid: { name: L('무쇠 냄비 뚜껑', 'Cast-Iron Pot Lid'), short: L('뚜껑', 'Lid'), skill: L('김 빼기', 'Let Off Steam'), ultimate: L('뚜껑 열린다!', 'Blow Your Lid'), range: 140, speed: .95, damage: 1.04 },
  ladle: { name: L('대왕 국자', 'Giant Ladle'), short: L('국자', 'Ladle'), skill: L('건더기 건지기', 'Scoop the Good Bits'), ultimate: L('국물도 없다', 'No Soup for You'), range: 174, speed: 1.02, damage: 1.04 },
  leek: { name: L('싱싱한 대파', 'Fresh Green Onion'), short: L('대파', 'Green onion'), skill: L('뿌리째 뽑기', 'Pulled by the Roots'), ultimate: L('파 송송 연타', 'Chop-Chop Flurry'), range: 162, speed: .85, damage: .74 },
} as const;
/** What makes the newer weapons play differently. The first three differ only by the numbers above. */
export const TRAITS: Partial<Record<Weapon, string>> = {
  lid: L('가드하면 피해가 0이고 상대를 밀어내요', 'Guarding takes no damage and shoves the attacker back'),
  ladle: L('강공격이 맞으면 상대를 앞으로 끌어와요', 'A heavy hit pulls the opponent toward you'),
  leek: L('맞힐 때 필살기 게이지가 더 빨리 차요', 'Hits fill the super gauge faster'),
};
/** Lid: how hard a guarded attacker is shoved. Ladle: how close a hooked opponent ends up. Leek: gauge per clean hit (12 for the rest). */
export const LID_SHOVE = 420, HOOK_DISTANCE = 96, LEEK_GAUGE = 20;
export const MOVES = {
  jab: { startup: .10, duration: .34, damage: 6, reach: 0, level: 'high', launch: 0 },
  heavy: { startup: .25, duration: .65, damage: 13, reach: 15, level: 'mid', launch: 0 },
  low: { startup: .18, duration: .50, damage: 9, reach: 8, level: 'low', launch: 0 },
  skill: { startup: .22, duration: .76, damage: 16, reach: 28, level: 'mid', launch: 155 },
  ultimate: { startup: .38, duration: 1.1, damage: 32, reach: 65, level: 'mid', launch: 210 },
} as const;
export type Fighter = {
  x: number; z: number; hp: number; gauge: number; weapon: Weapon; facing: number;
  input: Input; action: { move: Move; elapsed: number; hit: boolean } | null;
  stun: number; air: number; vy: number; combo: number; comboTime: number; wins: number;
  vx: number; push: number; gait: number; dashTime: number; dashDir: number; sideTime: number; sideDir: number; jumping: boolean; lastJump: boolean;
  tap: { direction: number; time: number }; buffer: { move: Move; expires: number } | null;
};
export type HitEvent = { x: number; z: number; y: number; text: string; kind: 'hit' | 'block' | 'super'; weapon: Weapon; life: number; by: number; move: Move; damage: number };
/**
 * The CPU ladder: five opponents from gentle to sharp. 'easy' and 'normal' (the setup screen's
 * choice) are steps 2 and 4, with the same values they always had.
 */
export type LadderStep = 1 | 2 | 3 | 4 | 5;
export interface CpuLevel { think: number; guard: number; attack: number }
export const LADDER: Record<LadderStep, CpuLevel & { name: string }> = {
  1: { name: L('동네 꼬마 요리사', 'Neighborhood Kid Cook'), think: .6, guard: .1, attack: .7 },
  2: { name: L('분식집 사장님', 'Snack Bar Owner'), think: .48, guard: .2, attack: .55 },
  3: { name: L('호텔 주방 막내', 'Hotel Kitchen Rookie'), think: .35, guard: .4, attack: .4 },
  4: { name: L('수석 셰프', 'Head Chef'), think: .23, guard: .6, attack: .25 },
  5: { name: L('전설의 철판왕', 'Legendary Griddle King'), think: .16, guard: .75, attack: .15 },
};
export function cpuLevel(difficulty: 'easy' | 'normal' | LadderStep): CpuLevel {
  return LADDER[difficulty === 'easy' ? 2 : difficulty === 'normal' ? 4 : difficulty];
}

export class Fight {
  fighters: [Fighter, Fighter];
  phase: 'ready' | 'fight' | 'roundover' | 'matchover' = 'ready';
  time = 60; phaseTime = 1.6; round = 1; winner: number | null = null;
  effects: HitEvent[] = []; sounds: HitEvent[] = []; elapsed = 0; hitstop = 0;
  aiTime = .3;
  /** How the CPU plays: think interval (s), chance to guard a threat, roll needed to attack. */
  private cpu: CpuLevel;
  constructor(public mode: 'cpu' | 'local', weapons: [Weapon, Weapon], public difficulty: 'easy' | 'normal' | LadderStep = 'normal', public random = Math.random) {
    this.cpu = cpuLevel(difficulty);
    this.fighters = weapons.map((weapon, i) => ({ x: i ? 735 : 345, z: 0, hp: 100, gauge: 0, weapon, facing: i ? -1 : 1,
      input: { x: 0, z: 0, guard: false, crouch: false }, action: null, stun: 0, air: 0, vy: 0, combo: 0, comboTime: 0, wins: 0,
      vx: 0, push: 0, gait: 0, dashTime: 0, dashDir: 0, sideTime: 0, sideDir: 0, jumping: false, lastJump: false, tap: { direction: 0, time: -1 }, buffer: null })) as [Fighter, Fighter];
  }
  attack(index: number, move: Move, allowBuffer = false) {
    const f = this.fighters[index];
    if (this.phase !== 'fight' || (move === 'ultimate' && f.gauge < 100)) return false;
    if (f.stun > 0 || f.action || (f.air > 0 && !f.jumping)) {
      if (allowBuffer && ((f.action && MOVES[f.action.move].duration * WEAPONS[f.weapon].speed - f.action.elapsed < .16) || (f.stun > 0 && f.stun < .14))) f.buffer = { move, expires: this.elapsed + .22 };
      return false;
    }
    if (move === 'ultimate') f.gauge = 0;
    f.action = { move, elapsed: 0, hit: false }; return true;
  }
  tapDirection(index: number, direction: number) {
    const f = this.fighters[index];
    if (this.phase !== 'fight') return;
    if (f.tap.direction === direction && this.elapsed - f.tap.time < .25 && !f.action && !f.stun && !f.air) { f.dashTime = .2; f.dashDir = direction; f.tap.time = -1; }
    else f.tap = { direction, time: this.elapsed };
  }
  /** A tapped sidestep is a quick burst into or out of the screen; holding keeps walking sideways. */
  sidestep(index: number, direction: number) {
    const f = this.fighters[index];
    if (this.phase !== 'fight' || f.action || f.stun || f.air || f.sideTime > 0) return false;
    f.sideTime = .2; f.sideDir = direction; return true;
  }
  resetRound() {
    this.round++; this.time = 60; this.phase = 'ready'; this.phaseTime = 1.6; this.winner = null; this.effects = []; this.hitstop = 0;
    this.fighters.forEach((f, i) => { Object.assign(f, { x: i ? 735 : 345, z: 0, hp: 100, gauge: 0, action: null, stun: 0, air: 0, vy: 0, combo: 0, comboTime: 0, vx: 0, push: 0, gait: 0, dashTime: 0, sideTime: 0, jumping: false, lastJump: false, buffer: null, tap: { direction: 0, time: -1 } }); });
  }
  endRound() {
    const [a, b] = this.fighters;
    this.winner = a.hp === b.hp ? null : a.hp > b.hp ? 0 : 1;
    if (this.winner !== null) this.fighters[this.winner].wins++;
    this.phase = this.fighters.some(f => f.wins >= 2) ? 'matchover' : 'roundover'; this.phaseTime = 2.6;
    this.fighters.forEach(f => { f.action = null; });
  }
  ai(dt: number) {
    const [p, f] = this.fighters; const dx = p.x - f.x;
    this.aiTime -= dt;
    if (this.aiTime > 0) return;
    this.aiTime = this.cpu.think;
    const r = this.random(); const danger = !!p.action && Math.abs(dx) < 230;
    f.input = { x: Math.abs(dx) > WEAPONS[f.weapon].range - 30 ? Math.sign(dx) : r < .15 ? -Math.sign(dx) : 0,
      z: Math.abs(p.z - f.z) > 14 ? Math.sign(p.z - f.z) : 0, guard: danger && r < this.cpu.guard, crouch: danger && p.action?.move === 'low' && r < .6 };
    if (Math.abs(dx) < WEAPONS[f.weapon].range + 20 && !f.input.guard && r > this.cpu.attack) {
      this.attack(1, f.gauge >= 100 && r > .45 ? 'ultimate' : r > .8 ? 'skill' : r > .6 ? 'heavy' : r > .4 ? 'low' : 'jab');
    }
  }
  step(dt: number) {
    dt = Math.min(Math.max(dt, 0), .05);
    this.effects.forEach(e => e.life -= dt); this.effects = this.effects.filter(e => e.life > 0);
    if (this.phase !== 'fight') {
      if (this.phase === 'matchover') return;
      this.phaseTime -= dt;
      if (this.phaseTime <= 0) { if (this.phase === 'ready') this.phase = 'fight'; else this.resetRound(); }
      return;
    }
    if (this.hitstop > 0) { this.hitstop -= dt; return; }
    this.elapsed += dt;
    this.time = Math.max(0, this.time - dt);
    if (this.mode === 'cpu') this.ai(dt);
    this.fighters.forEach((f, i) => {
      const other = this.fighters[1 - i]; if (!f.action && !f.stun) f.facing = other.x >= f.x ? 1 : -1;
      f.stun = Math.max(0, f.stun - dt); f.comboTime = Math.max(0, f.comboTime - dt); if (!f.comboTime) f.combo = 0;
      if (f.input.jump && !f.lastJump && !f.action && !f.stun && !f.air) { f.air = 1; f.vy = 330; f.jumping = true; }
      f.lastJump = !!f.input.jump;
      if (f.air > 0 || f.vy > 0) { f.vy -= 700 * dt; f.air = Math.max(0, f.air + f.vy * dt); if (!f.air) { f.vy = 0; f.jumping = false; } }
      f.dashTime = Math.max(0, f.dashTime - dt); f.sideTime = Math.max(0, f.sideTime - dt);
      if (!f.action && f.stun === 0 && !f.air) {
        const backwards = f.input.x * f.facing < 0;
        const speed = f.input.guard || f.input.crouch ? 70 : backwards ? 170 : 215;
        const target = f.dashTime > 0 && !f.input.guard && !f.input.crouch ? f.dashDir * 430 : f.input.x * speed;
        f.vx = target ? f.vx + (target - f.vx) * Math.min(1, dt * 32) : 0;
        const before = f.x; f.x = Math.max(90, Math.min(990, f.x + f.vx * dt));
        f.gait += Math.abs(f.x - before) / 62 * Math.PI;
        f.z = Math.max(-65, Math.min(65, f.z + (f.sideTime > 0 ? f.sideDir * 330 : f.input.z * 120) * dt));
      } else if (f.jumping && !f.stun) { f.x = Math.max(90, Math.min(990, f.x + f.input.x * 120 * dt)); f.vx = f.input.x * 120; }
      else f.vx = 0;
      // Knockback slides and decays instead of teleporting, so hits read as a shove.
      if (f.push) { f.x = Math.max(90, Math.min(990, f.x + f.push * dt)); f.push *= Math.exp(-dt * 12); if (Math.abs(f.push) < 6) f.push = 0; }
      if (f.buffer && f.buffer.expires < this.elapsed) f.buffer = null;
      if (f.buffer && !f.action && !f.stun && (!f.air || f.jumping)) { const move = f.buffer.move; f.buffer = null; this.attack(i, move); }
    });
    // Advance both actions first. Earlier startup wins; equal startup trades hits.
    // Never let the array index decide which same-time attack gets cancelled.
    const intents: { index: number; action: NonNullable<Fighter['action']>; at: number }[] = [];
    this.fighters.forEach((f, index) => {
      if (!f.action) return;
      const action = f.action, startup = MOVES[action.move].startup * WEAPONS[f.weapon].speed;
      const before = action.elapsed; action.elapsed += dt;
      if (!action.hit && action.elapsed >= startup) intents.push({ index, action, at: Math.max(0, startup - before) });
    });
    intents.sort((a, b) => a.at - b.at);
    for (let start = 0; start < intents.length;) {
      let end = start + 1;
      while (end < intents.length && Math.abs(intents[end].at - intents[start].at) < 1e-9) end++;
      const impacts: (() => void)[] = [];
      for (const { index, action } of intents.slice(start, end)) {
        const f = this.fighters[index], other = this.fighters[1 - index];
        if (f.action !== action || f.hp <= 0) continue;
        const spec = MOVES[action.move], weapon = WEAPONS[f.weapon];
        action.hit = true;
        const range = weapon.range + spec.reach;
        if (Math.abs(f.x - other.x) < range && Math.abs(f.z - other.z) < 32 && Math.abs(f.air - other.air) < 155 && !(spec.level === 'low' && other.air > 35 && !f.air) && !(spec.level === 'high' && other.input.crouch && !other.air)) {
          action.elapsed = spec.startup * weapon.speed;
          const retreatGuard = other.input.x * other.facing < 0;
          const block = (other.input.guard || retreatGuard) && !other.action && other.stun === 0 && !other.air && (spec.level === 'low' ? other.input.crouch : !other.input.crouch);
          const shield = block && other.weapon === 'lid', hook = !block && f.weapon === 'ladle' && action.move === 'heavy';
          const damage = shield ? 0 : Math.round(spec.damage * weapon.damage * (block ? .12 : Math.max(.45, 1 - f.combo * .12)));
          impacts.push(() => {
            other.hp = Math.max(0, other.hp - damage); other.gauge = Math.min(100, other.gauge + (block ? 4 : 11));
            f.gauge = Math.min(100, f.gauge + (block ? 4 : f.weapon === 'leek' ? LEEK_GAUGE : 12));
            other.push = f.facing * (block ? 130 : action.move === 'ultimate' ? 780 : action.move === 'heavy' ? 340 : 264);
            // A push travels push / 12 before it dies out, so this stops right in front of the ladle.
            // The side comes from the positions: facing is locked during a swing, and the hit may land behind.
            if (hook) other.push = Math.sign(f.x - other.x) * Math.max(0, Math.abs(f.x - other.x) - HOOK_DISTANCE) * 12;
            if (shield) f.push = -f.facing * LID_SHOVE;
            if (!block) { other.stun = spec.launch ? .7 : action.move === 'heavy' ? .32 : .21; other.action = null; other.dashTime = 0; if (spec.launch) { other.air = 1; other.vy = spec.launch * 2.2; other.jumping = false; } f.combo++; f.comboTime = 1.25; }
            const e: HitEvent = { x: other.x - f.facing * 24, z: other.z, y: other.air + (spec.level === 'low' ? 60 : 190), text: shield ? L('튕겨냈다!', 'Deflected!') : block ? L('가드!', 'Guard!') : action.move === 'ultimate' ? weapon.ultimate : f.combo > 1 ? L(`${f.combo}연타!`, `${f.combo} hits!`) : '', kind: block ? 'block' : action.move === 'ultimate' ? 'super' : 'hit', weapon: f.weapon, life: .4, by: index, move: action.move, damage };
            this.effects.push(e); this.sounds.push(e); this.hitstop = Math.max(this.hitstop, block ? .025 : action.move === 'ultimate' ? .16 : .065);
          });
        }
      }
      impacts.forEach(apply => apply());
      start = end;
    }
    this.fighters.forEach(f => {
      if (f.action && f.action.elapsed >= MOVES[f.action.move].duration * WEAPONS[f.weapon].speed) f.action = null;
    });
    const [a, b] = this.fighters;
    if (Math.abs(a.z - b.z) < 35 && Math.abs(a.x - b.x) < 76) {
      const sign = b.x >= a.x ? 1 : -1, correction = (76 - Math.abs(a.x - b.x)) / 2;
      a.x = Math.max(90, Math.min(990, a.x - sign * correction)); b.x = Math.max(90, Math.min(990, b.x + sign * correction));
    }
    if (!a.hp || !b.hp || !this.time) this.endRound();
  }
}
