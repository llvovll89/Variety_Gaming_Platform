import { createGameSound, type Recipe } from '../../shared/kit/sound';
import { prefersReducedMotion } from '../../shared/kit/settings';
import { eventDuration, moveDuration } from './animation';
import type { Battle, BattleEvent, Phase } from './game';

/**
 * Starlight Expedition sound effects (synthesised, no audio files). They play on the arcade's shared
 * sound output, so the hub's mute and volume, global and per game, apply as they are.
 * The rules know nothing about sound: after every change the app hands the battle to hearBattle(),
 * which compares it with what it heard last time. Each new event sounds once, timed to its animation.
 */
export type TacticsSoundId = 'move' | 'hit' | 'heal' | 'ward' | 'chest' | 'turn' | 'win' | 'lose';

const recipes: Record<TacticsSoundId, Recipe> = {
  move: [{ kind: 'noise', dur: 0.05, filter: 'lowpass', freq: 650, gain: 0.07 }, { kind: 'noise', dur: 0.05, at: 0.13, filter: 'lowpass', freq: 520, gain: 0.06 }],
  hit: [{ kind: 'noise', dur: 0.08, filter: 'bandpass', freq: 2600, sweepTo: 1100, gain: 0.11 }, { f: 190, to: 95, dur: 0.12, type: 'triangle', gain: 0.11 }],
  heal: [{ f: 783.99, dur: 0.11, gain: 0.08 }, { f: 1046.5, dur: 0.11, at: 0.09, gain: 0.08 }, { f: 1318.5, dur: 0.22, at: 0.18, gain: 0.07 }],
  ward: [{ f: 440, to: 660, dur: 0.22, type: 'triangle', gain: 0.08 }, { f: 880, dur: 0.26, at: 0.12, gain: 0.05 }],
  chest: [{ f: 261.63, dur: 0.06, type: 'triangle', gain: 0.09 }, { f: 659.25, dur: 0.09, at: 0.08, type: 'triangle', gain: 0.1 }, { f: 987.77, dur: 0.24, at: 0.16, type: 'triangle', gain: 0.1 }],
  turn: [{ f: 587.33, dur: 0.09, type: 'triangle', gain: 0.07 }, { f: 880, dur: 0.16, at: 0.09, type: 'triangle', gain: 0.07 }],
  win: [523.25, 659.25, 783.99].map((f, i) => ({ f, dur: 0.14, at: i * 0.13, type: 'triangle' as const, gain: 0.12 })).concat([{ f: 1046.5, dur: 0.5, at: 0.39, type: 'triangle', gain: 0.13 }]),
  lose: [{ f: 392, to: 196, dur: 0.6, type: 'triangle', gain: 0.1 }, { f: 98, dur: 0.6, at: 0.1, gain: 0.1 }],
};

const sound = createGameSound<TacticsSoundId>('fantasy-tactics', recipes);

/** Browser autoplay rules: wake the sound output from a click or key press. */
export const unlockTacticsSound = () => sound.unlock();

/** The parts of a battle that have a sound. */
export interface TacticsHeard { event: BattleEvent | null; phase: Phase; opened: number }
type Hearable = Pick<Battle, 'lastEvent' | 'phase' | 'opened'> & Partial<Pick<Battle, 'trial'>>;
export const heardOf = (battle: Hearable): TacticsHeard => ({ event: battle.lastEvent, phase: battle.phase, opened: battle.trial ? battle.trial.found.length : battle.opened.length });

/** When in the strike animation the blow lands (the attack pose runs from 90 to 380 ms). */
const IMPACT_MS = 220;

/**
 * The sounds for going from `prev` to `now`, each with the delay (ms) that puts it on its animation:
 * walking first, the blow when it lands, and a result only after the last action has played out.
 */
export function tacticsCues(prev: TacticsHeard, now: TacticsHeard): { id: TacticsSoundId; delay: number }[] {
  const cues: { id: TacticsSoundId; delay: number }[] = [];
  const event = now.event !== prev.event ? now.event : null;
  if (event) {
    const walk = moveDuration(event);
    if (event.kind === 'move' || walk > 0) cues.push({ id: 'move', delay: 0 });
    if (event.kind !== 'move') cues.push({ id: event.kind === 'damage' ? 'hit' : event.kind, delay: walk + IMPACT_MS });
  }
  if (now.opened > prev.opened) cues.push({ id: 'chest', delay: 0 });
  if (now.phase !== prev.phase) {
    const after = eventDuration(event);
    if (now.phase === 'won') cues.push({ id: 'win', delay: after });
    else if (now.phase === 'lost') cues.push({ id: 'lose', delay: after });
    else if (now.phase === 'player' && prev.phase === 'enemy') cues.push({ id: 'turn', delay: 0 });
  }
  return cues;
}

const heard = new WeakMap<object, TacticsHeard>();

/** Call after every change; `rate` is how fast the board is playing. A battle seen for the first time (new, next chapter, loaded) is only listened to. */
export function hearBattle(battle: Hearable, rate = 1): void {
  const prev = heard.get(battle), now = heardOf(battle);
  heard.set(battle, now);
  if (!prev) return;
  // With reduced motion the board jumps to the result, so the sounds do not wait for an animation either.
  const still = prefersReducedMotion();
  for (const cue of tacticsCues(prev, now)) sound.play(cue.id, { delay: still ? 0 : cue.delay / 1000 / rate });
}
