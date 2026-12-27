import { createGameSound } from '../../../shared/kit/sound';

/**
 * Jump sound effects (synthesised, no audio files): soft sine and triangle tones for young players.
 * They play on the arcade's shared sound output, so the hub's mute and volume apply as they are.
 */
export const jumpSound = createGameSound('hachuping-jump', {
  // One per tap, many times a second: the quietest sound in the game.
  flap: [{ f: 420, to: 620, dur: 0.07, gain: 0.05 }],
  star: [{ f: 1046.5, dur: 0.08, gain: 0.1 }, { f: 1568, dur: 0.16, at: 0.06, gain: 0.09 }],
  item: [{ f: 659.25, dur: 0.09, type: 'triangle', gain: 0.1 }, { f: 880, dur: 0.09, at: 0.08, type: 'triangle', gain: 0.1 }, { f: 1318.5, dur: 0.2, at: 0.16, type: 'triangle', gain: 0.1 }],
  // The heart cushion took a bump: a soft boing, not a crash.
  cushion: [{ f: 330, to: 520, dur: 0.16, gain: 0.12 }, { f: 520, to: 392, dur: 0.14, at: 0.14, gain: 0.08 }],
  stage: [523.25, 659.25, 783.99].map((f, i) => ({ f, dur: 0.13, at: i * 0.11, type: 'triangle' as const, gain: 0.12 })),
  crash: [{ f: 392, to: 196, dur: 0.32, gain: 0.13 }, { f: 196, to: 147, dur: 0.3, at: 0.24, gain: 0.09 }],
  win: [523.25, 659.25, 783.99, 1046.5].map((f, i) => ({ f, dur: i === 3 ? 0.5 : 0.14, at: i * 0.13, type: 'triangle' as const, gain: 0.13 })),
});

/** Browser autoplay rules: wake the sound output from a click or key press. */
export const unlockJumpSound = () => jumpSound.unlock();
