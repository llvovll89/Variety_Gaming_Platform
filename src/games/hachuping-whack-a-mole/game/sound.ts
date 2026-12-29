import { createGameSound } from '../../../shared/kit/sound';

/** Whack-a-mole sound effects. Muting and volume come from the arcade settings, not the engine. */
export const moleSound = createGameSound('hachuping-whack-a-mole', {
  hit: [{ f: 800, dur: 0.2, gain: 0.3 }],
  miss: [{ f: 260, to: 190, dur: 0.12, gain: 0.12 }],
  gameOver: [{ f: 600, to: 300, dur: 0.5, gain: 0.2 }],
  roundUp: [{ f: 600, dur: 0.1, gain: 0.2 }, { f: 800, dur: 0.1, gain: 0.2, at: 0.15 }],
});

export function playHit(): void { moleSound.play('hit'); }
export function playMiss(): void { moleSound.play('miss'); }
export function playGameOver(): void { moleSound.play('gameOver'); }
export function playRoundUp(): void { moleSound.play('roundUp'); }
