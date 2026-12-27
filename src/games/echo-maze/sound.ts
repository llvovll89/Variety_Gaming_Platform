import { createGameSound, type Recipe } from '../../shared/kit/sound';
import type { MazeRun } from './engine';

/**
 * Echo Maze sound effects (synthesised, no audio files). They play on the arcade's shared sound
 * output, so the hub's mute and volume, global and per game, apply as they are.
 * The engine knows nothing about sound: once a frame the app hands the run to hearMaze(), which
 * compares it with what it heard last time and plays one cue for what changed.
 */
export type MazeSoundId = 'step' | 'shard' | 'seal' | 'trap' | 'warp' | 'pulse' | 'win' | 'lose';

/** A note that comes back twice, quieter each time: the maze answering. */
const echo = (f: number, gain: number, gap = 0.19): Recipe => [0, 1, 2].map(i => ({ f, dur: 0.22, at: i * gap, gain: gain / (1 + i * 1.6) }));

const recipes: Record<MazeSoundId, Recipe> = {
  step: [{ kind: 'noise', dur: 0.045, filter: 'lowpass', freq: 520, gain: 0.07 }, { f: 130, to: 95, dur: 0.05, gain: 0.05 }],
  shard: [{ f: 1318.5, dur: 0.09, gain: 0.09 }, { f: 1760, dur: 0.2, at: 0.07, gain: 0.09 }],
  seal: [{ f: 392, dur: 0.16, type: 'triangle', gain: 0.1 }, ...echo(587.33, 0.11).map(t => ({ ...t, at: (t.at ?? 0) + 0.1 }))],
  trap: [{ f: 196, to: 104, dur: 0.24, type: 'triangle', gain: 0.13 }, { kind: 'noise', dur: 0.14, filter: 'lowpass', freq: 700, sweepTo: 200, gain: 0.07 }],
  warp: [{ f: 880, to: 330, dur: 0.26, gain: 0.09 }, { f: 330, to: 660, dur: 0.2, at: 0.2, gain: 0.07 }],
  pulse: echo(987.77, 0.14),
  win: [523.25, 659.25, 783.99].map((f, i) => ({ f, dur: 0.14, at: i * 0.12, type: 'triangle' as const, gain: 0.12 })).concat([{ f: 1046.5, dur: 0.5, at: 0.36, type: 'triangle', gain: 0.13 }]),
  lose: [{ f: 293.66, to: 146.83, dur: 0.6, type: 'triangle', gain: 0.11 }, { f: 98, dur: 0.5, at: 0.12, gain: 0.09 }],
};

const sound = createGameSound<MazeSoundId>('echo-maze', recipes);

/** Browser autoplay rules: wake the sound output from a click or key press. */
export const unlockMazeSound = () => sound.unlock();

/** The parts of a run that have a sound. */
export interface MazeHeard { steps: number; collected: number; seals: number; trapHits: number; returns: number; pulses: number; status: MazeRun['status'] }
type Hearable = Pick<MazeRun, 'steps' | 'collected' | 'sealsCollected' | 'trapHits' | 'returns' | 'pulses' | 'status'>;

export const heardOf = (run: Hearable): MazeHeard =>
  ({ steps: run.steps, collected: run.collected, seals: run.sealsCollected, trapHits: run.trapHits, returns: run.returns, pulses: run.pulses, status: run.status });

/** What changed since `prev`, as at most one cue: the most important thing that happened wins. */
export function mazeCue(prev: MazeHeard, now: MazeHeard): MazeSoundId | null {
  if (now.status !== prev.status) return now.status === 'won' ? 'win' : now.status === 'lost' ? 'lose' : null;
  if (now.trapHits > prev.trapHits) return 'trap';
  if (now.seals > prev.seals) return 'seal';
  if (now.collected > prev.collected) return 'shard';
  if (now.returns < prev.returns) return 'warp';
  if (now.pulses < prev.pulses) return 'pulse';
  if (now.steps > prev.steps) return 'step';
  return null;
}

const heard = new WeakMap<object, MazeHeard>();
const STEP_GAP_MS = 90;
let lastStep = -1e9;

/** Call once a frame. A run seen for the first time is only listened to, so nothing plays on entry. */
export function hearMaze(run: Hearable): void {
  const prev = heard.get(run), now = heardOf(run);
  heard.set(run, now);
  if (!prev) return;
  const cue = mazeCue(prev, now);
  if (!cue) return;
  if (cue === 'step') {
    const t = performance.now();
    if (t - lastStep < STEP_GAP_MS) return;
    lastStep = t;
    // Footsteps alternate a little in pitch so a held key does not drone.
    sound.play('step', { rate: now.steps % 2 ? 1 : 0.88 });
    return;
  }
  sound.play(cue);
}
