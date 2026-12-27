import { createGameSound } from '../../../shared/kit/sound';
import type { UISnapshot } from './types';

/**
 * Slither sound effects (synthesised, no audio files): soft sine and triangle tones for young players.
 * They play on the arcade's shared sound output, so the hub's mute and volume apply as they are.
 * The engine knows nothing about sound: the app hands each published snapshot to hearSlither(),
 * which plays what changed since the one before. Snapshots come a few times a second, so a
 * repeating sound (eating) can never fire every frame.
 */
export type SlitherSoundId = 'eat' | 'kill' | 'level' | 'upgrade' | 'boost' | 'crash' | 'finish';

const sound = createGameSound<SlitherSoundId>('hachuping-slither', {
  eat: [{ f: 740, to: 988, dur: 0.07, gain: 0.06 }],
  kill: [{ f: 523.25, dur: 0.09, type: 'triangle', gain: 0.1 }, { f: 783.99, dur: 0.09, at: 0.08, type: 'triangle', gain: 0.1 }, { f: 1046.5, dur: 0.2, at: 0.16, type: 'triangle', gain: 0.1 }],
  level: [{ f: 659.25, dur: 0.1, gain: 0.1 }, { f: 880, dur: 0.1, at: 0.09, gain: 0.1 }, { f: 1318.5, dur: 0.24, at: 0.18, gain: 0.1 }],
  upgrade: [{ f: 587.33, dur: 0.08, type: 'triangle', gain: 0.09 }, { f: 880, dur: 0.16, at: 0.07, type: 'triangle', gain: 0.09 }],
  boost: [{ kind: 'noise', dur: 0.22, filter: 'bandpass', freq: 700, sweepTo: 1900, gain: 0.05, attack: 0.05 }],
  crash: [{ f: 392, to: 196, dur: 0.32, gain: 0.13 }, { f: 196, to: 147, dur: 0.3, at: 0.24, gain: 0.09 }],
  finish: [523.25, 659.25, 783.99, 1046.5].map((f, i) => ({ f, dur: i === 3 ? 0.5 : 0.14, at: i * 0.13, type: 'triangle' as const, gain: 0.13 })),
});

/** Browser autoplay rules: wake the sound output from a click or key press. */
export const unlockSlitherSound = () => sound.unlock();

type Hearable = Pick<UISnapshot, 'status' | 'score' | 'kills' | 'level' | 'pendingUpgrades' | 'boosting' | 'death'>;

/** The sounds for going from one snapshot to the next. Pure, so the rules can be tested without audio. */
export function slitherCues(prev: Hearable, next: Hearable): SlitherSoundId[] {
  // The first snapshot of a run (after the menu placeholder) is only listened to.
  if (prev.status === 'menu' || next.status === 'menu') return [];
  if (next.status === 'dead') return prev.status === 'dead' ? [] : [next.death ? 'crash' : 'finish'];
  if (next.status !== 'playing' || prev.status === 'dead') return [];
  const cues: SlitherSoundId[] = [];
  if (next.kills > prev.kills) cues.push('kill');
  if (next.level > prev.level) cues.push('level');
  else if (next.pendingUpgrades < prev.pendingUpgrades) cues.push('upgrade');
  if (next.boosting && !prev.boosting) cues.push('boost');
  // Boosting burns length, so only a net gain counts as a bite. Bigger sounds cover it.
  if (!cues.length && next.score > prev.score) cues.push('eat');
  return cues;
}

let last: Hearable | null = null;

/** Call with every snapshot the engine publishes (the same one twice plays nothing). */
export function hearSlither(snapshot: Hearable): void {
  const prev = last;
  last = snapshot;
  if (!prev || prev === snapshot) return;
  for (const cue of slitherCues(prev, snapshot)) {
    // Bites wander a little in pitch so a long meal does not sound like a metronome.
    sound.play(cue, cue === 'eat' ? { rate: 0.94 + Math.random() * 0.14 } : undefined);
  }
}
