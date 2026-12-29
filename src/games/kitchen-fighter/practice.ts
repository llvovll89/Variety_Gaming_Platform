import { L } from '../../shared/lang';
import { settingsStore } from '../../shared/kit/settings';
import { Fight, MOVES, WEAPONS, type LadderStep, type Move, type Weapon } from './engine';

/** What the practice opponent does when no task is picked. */
export type Dummy = 'idle' | 'guard' | 'lowguard' | 'attack' | 'cpu';
export const DUMMIES: Record<Dummy, string> = {
  idle: L('가만히 있기', 'Stand still'), guard: L('서서 가드', 'Guard standing'), lowguard: L('앉아서 가드', 'Guard crouching'),
  attack: L('계속 공격', 'Keep attacking'), cpu: L('CPU처럼 싸우기', 'Fight like the CPU'),
};
export const DUMMY_IDS = Object.keys(DUMMIES) as Dummy[];

export type TaskId = 'dash' | 'sidestep' | 'crouch' | 'jump' | 'lowbreak' | 'combo' | 'airhit' | 'super';
/** keys are the 1P key codes to show beside the text; dummy is what the opponent does while the task is on. */
export const TASKS: Record<TaskId, { name: string; how: string; keys: string[]; dummy: 'idle' | 'guard' | Move }> = {
  dash: { name: L('대시하기', 'Dash'), how: L('같은 방향을 빠르게 두 번 누르세요', 'Tap the same direction twice, quickly'), keys: ['KeyD', 'KeyD'], dummy: 'idle' },
  sidestep: { name: L('옆으로 비켜 피하기', 'Sidestep an attack'), how: L("'곧 공격!'이 뜨면 안쪽이나 바깥쪽을 톡 누르세요", 'When “Incoming!” shows, tap In or Out'), keys: ['KeyQ', 'KeyE'], dummy: 'heavy' },
  crouch: { name: L('앉아서 상단 피하기', 'Duck a high attack'), how: L("'곧 공격!'이 뜨면 앉기를 꾹 누르세요", 'When “Incoming!” shows, hold Crouch'), keys: ['KeyS'], dummy: 'jab' },
  jump: { name: L('점프로 하단 피하기', 'Jump a low attack'), how: L("'곧 공격!'이 뜨면 점프하세요", 'When “Incoming!” shows, jump'), keys: ['KeyW'], dummy: 'low' },
  lowbreak: { name: L('하단으로 가드 뚫기', 'Break a guard low'), how: L('서서 막는 상대의 다리를 하단으로 치세요', 'Hit the standing guard with a low attack'), keys: ['KeyL'], dummy: 'guard' },
  combo: { name: L('3연타 잇기', 'Land a 3-hit combo'), how: L('가까이 붙어서 찰싹을 이어 세 번 맞히세요', 'Get close and land three slaps in a row'), keys: ['KeyJ', 'KeyJ', 'KeyJ'], dummy: 'idle' },
  airhit: { name: L('띄우고 공중에서 맞히기', 'Launch, then hit in the air'), how: L('띄우기로 맞힌 뒤 떨어지기 전에 찰싹!', 'Land a launcher, then slap before they come down'), keys: ['KeyU', 'KeyJ'], dummy: 'idle' },
  super: { name: L('필살기 맞히기', 'Land your super'), how: L('게이지는 가득 채워 뒀어요. 가까이서 필살기!', 'Your gauge is full. Get close and use your super!'), keys: ['KeyI'], dummy: 'idle' },
};
export const TASK_IDS = Object.keys(TASKS) as TaskId[];

/** The next task still to do, in list order and starting after `from`; null when every one is done. */
export function nextTask(done: readonly TaskId[], from: TaskId | null): TaskId | null {
  const at = from ? TASK_IDS.indexOf(from) + 1 : 0;
  return [...TASK_IDS.slice(at), ...TASK_IDS.slice(0, at)].find(id => !done.includes(id)) ?? null;
}

const GAME_ID = 'kitchen-fighter';
export function readTasks(): TaskId[] {
  const saved = settingsStore.get().games[GAME_ID]?.extra?.practice;
  const parts = typeof saved === 'string' ? saved.split(',') : [];
  return TASK_IDS.filter(id => parts.includes(id));
}
export const saveTasks = (done: readonly TaskId[]) => settingsStore.setGame(GAME_ID, { extra: { practice: done.join(',') } });

/** How long the "incoming" cue shows before the swing starts, and the rest between swings (s). */
export const CUE = .6, REST = .7;
/** Below this health the bar refills at once. The hardest single hit does 39, so nobody is ever knocked out. */
const FLOOR = 45, REFILL = 80, PRAISE = 1.5;
const MIX: Move[] = ['jab', 'heavy', 'low'];

/**
 * The practice room: the same fight, rules and numbers, against an opponent that does what it is told.
 * No clock and no knockouts, so a match never ends here and nothing is reported as a run.
 */
export class PracticeFight extends Fight {
  dummy: Dummy = 'idle';
  task: TaskId | null = null;
  /** Keep 1P's super gauge full. */
  fullGauge = false;
  /** 1P's last hit, and the combo it belongs to. */
  last = { damage: 0, hits: 0, total: 0, blocked: false };
  /** Seconds until the announced attack; 0 when none is coming. */
  cue = 0;
  /** Seconds left of the "done!" message; then `after` becomes the task. */
  praise = 0;
  after: TaskId | null = null;
  private rest = REST;
  private beat = 0;
  private dashing = false;
  /** Clean damage of the running combo. A guarded hit in between does not end it. */
  private sum = 0;
  private finished: TaskId | null = null;

  constructor(weapons: [Weapon, Weapon], difficulty: 'easy' | 'normal' | LadderStep = 'normal', random = Math.random) {
    super('cpu', weapons, difficulty, random);
    this.phase = 'fight';
  }
  pick(task: TaskId | null) { this.task = task; this.praise = 0; this.finished = null; this.settle(); }
  setDummy(dummy: Dummy) { this.dummy = dummy; this.pick(null); }
  /** Both fighters back to their starting places. */
  home() {
    this.fighters.forEach((f, i) => Object.assign(f, { x: i ? 735 : 345, z: 0, action: null, stun: 0, air: 0, vy: 0, vx: 0, push: 0, dashTime: 0, sideTime: 0, jumping: false, buffer: null, combo: 0, comboTime: 0 }));
    this.settle();
  }
  /** The task finished since the last call, once. */
  takeFinished() { const id = this.finished; this.finished = null; return id; }
  private settle() {
    this.cue = 0; this.rest = REST; this.beat = 0; this.aiTime = 0;
    this.fighters[1].input = { x: 0, z: 0, guard: false, crouch: false };
  }
  override ai(dt: number) {
    const act = this.task ? TASKS[this.task].dummy : this.dummy;
    if (act === 'cpu') { super.ai(dt); return; }
    const [p, f] = this.fighters;
    f.input = { x: 0, z: 0, guard: act === 'guard' || act === 'lowguard', crouch: act === 'lowguard' };
    if (act === 'idle' || act === 'guard' || act === 'lowguard') return;
    // Attacks on a beat: line up with 1P, announce it, then swing without following a dodge.
    if (f.action || f.stun > 0 || f.air > 0) { this.cue = 0; this.rest = REST; return; }
    if (this.cue > 0) {
      this.cue = Math.max(0, this.cue - dt);
      if (!this.cue) this.attack(1, act === 'attack' ? MIX[this.beat++ % MIX.length] : act);
      return;
    }
    const dx = p.x - f.x, dz = p.z - f.z, far = Math.abs(dx) > WEAPONS[f.weapon].range - 40, off = Math.abs(dz) > 8;
    if (far) f.input.x = Math.sign(dx);
    if (off) f.input.z = Math.sign(dz);
    if (far || off) return;
    this.rest -= dt;
    if (this.rest <= 0) { this.rest = REST; this.cue = CUE; }
  }
  override step(dt: number) {
    const [p, f] = this.fighters;
    this.time = 60;
    if (this.fullGauge || this.task === 'super') p.gauge = 100;
    if (this.praise > 0) { this.praise -= dt; if (this.praise <= 0) this.pick(this.after); }
    const heard = this.sounds.length, dashed = p.dashTime > 0 && !this.dashing;
    const swing = f.action && !f.action.hit ? f.action : null;
    const before = { guarding: f.input.guard && !f.input.crouch && !f.stun && !f.air, launched: f.air > 0 && !f.jumping };
    super.step(dt);
    this.dashing = p.dashTime > 0;
    const events = this.sounds.slice(heard), mine = events.find(e => e.by === 0);
    if (mine) {
      const blocked = mine.kind === 'block';
      if (!blocked) this.sum = (p.combo > 1 ? this.sum : 0) + mine.damage;
      this.last = { damage: mine.damage, hits: p.combo, total: p.combo ? this.sum : 0, blocked };
    }
    const clean = mine && mine.kind !== 'block' ? mine : null;
    // The swing came out and touched nobody: was it the dodge being practised, and not just distance?
    const missed = swing?.hit && !events.some(e => e.by === 1) && Math.abs(p.x - f.x) < WEAPONS[f.weapon].range + MOVES[swing.move].reach ? swing.move : null;
    const inLine = Math.abs(p.z - f.z) < 32;
    const did: Record<TaskId, boolean> = {
      dash: dashed,
      sidestep: !!missed && !inLine,
      crouch: missed === 'jab' && inLine && p.input.crouch && !p.air,
      jump: missed === 'low' && inLine && p.air > 35,
      lowbreak: clean?.move === 'low' && before.guarding,
      combo: !!clean && p.combo >= 3,
      airhit: !!clean && before.launched,
      super: clean?.move === 'ultimate',
    };
    if (this.task && this.praise <= 0 && did[this.task]) { this.finished = this.task; this.after = this.task; this.praise = PRAISE; }
    // Health comes back once the combo is over.
    this.fighters.forEach((one, i) => {
      if (one.hp <= FLOOR) one.hp = 100;
      else if (!this.fighters[1 - i].comboTime && !one.stun) one.hp = Math.min(100, one.hp + REFILL * dt);
    });
  }
}
