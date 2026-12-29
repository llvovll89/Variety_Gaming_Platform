import type { DifficultyLevel } from './constants';
export interface Mole {
  id: number;
  gridX: number;
  gridY: number;
  isActive: boolean;
  activeSince: number;
  duration: number;
}
export interface GameState {
  status: 'idle' | 'ready' | 'playing' | 'paused' | 'game-over';
  score: number;
  timeRemaining: number;
  countdown: number;
  round: number;
  moles: Mole[];
  totalMolesHit: number;
  attempts: number;
  combo: number;
  bestCombo: number;
  /** The combo that just ended, while the screen says so; otherwise 0. */
  endedCombo: number;
  /** Points the last hit scored (combo multiplier included), for the "+15" label. */
  lastPoints: number;
  gameOver: boolean;
  finalScore: number | null;
  difficulty: DifficultyLevel;
}
export interface UISnapshot extends Omit<GameState, 'moles' | 'gameOver'> {
  bestScore: number;
  activeMoles: number[];
}
