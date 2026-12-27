import { createGameSound, type Recipe } from '../../../shared/kit/sound';
import type { GameEvent } from './events';

/**
 * Sound effects for the campaign (synthesised, no audio files). They play on the arcade's shared
 * sound output, so the hub's mute and volume, global and per game, apply as they are.
 * The rules know nothing about sound: the engine cues the events it puts on screen, so a month
 * that is skipped or settled past the animation budget stays silent, like its animation.
 */
export type CampaignSoundId = 'order' | 'turn' | 'march' | 'clash' | 'tactic' | 'capture' | 'win' | 'lose';

const recipes: Record<CampaignSoundId, Recipe> = {
  // A seal pressed on an order: a low wooden knock.
  order: [{ f: 210, to: 150, dur: 0.06, type: 'triangle', gain: 0.11 }, { kind: 'noise', dur: 0.04, filter: 'lowpass', freq: 1100, gain: 0.05 }],
  // Ending the turn: two drum beats.
  turn: [{ f: 98, dur: 0.13, gain: 0.17 }, { f: 98, dur: 0.16, at: 0.2, gain: 0.17 }],
  march: [{ kind: 'noise', dur: 0.05, filter: 'lowpass', freq: 600, gain: 0.07 }, { kind: 'noise', dur: 0.05, at: 0.12, filter: 'lowpass', freq: 500, gain: 0.06 }],
  clash: [{ kind: 'noise', dur: 0.08, filter: 'bandpass', freq: 3000, sweepTo: 1300, gain: 0.11 }, { f: 160, to: 80, dur: 0.14, gain: 0.13 }, { f: 1200, to: 850, dur: 0.05, type: 'triangle', gain: 0.04 }],
  tactic: [{ f: 660, to: 990, dur: 0.14, type: 'triangle', gain: 0.07 }, { f: 990, to: 1320, dur: 0.12, at: 0.07, gain: 0.05 }],
  // A city changes hands: drum and a rising horn call.
  capture: [{ f: 98, dur: 0.14, gain: 0.17 }, { f: 293.66, dur: 0.16, at: 0.12, type: 'triangle', gain: 0.09 }, { f: 440, dur: 0.34, at: 0.27, type: 'triangle', gain: 0.1 }],
  win: [392, 523.25, 659.25].map((f, i) => ({ f, dur: 0.16, at: i * 0.15, type: 'triangle' as const, gain: 0.12 })).concat([{ f: 783.99, dur: 0.6, at: 0.45, type: 'triangle', gain: 0.13 }]),
  lose: [{ f: 293.66, to: 146.83, dur: 0.7, type: 'triangle', gain: 0.1 }, { f: 73.42, dur: 0.7, at: 0.12, gain: 0.12 }],
};

const sound = createGameSound<CampaignSoundId>('three-kingdoms', recipes);

/** Shortest time (ms) between two of the same sound, so a month of AI moves does not rattle. */
const GAP: Partial<Record<CampaignSoundId, number>> = { march: 220, clash: 260, tactic: 200, order: 60 };
const last = new Map<CampaignSoundId, number>();

/** Play one sound. The same sound again inside its gap is dropped. */
export function cue(id: CampaignSoundId): void {
  const gap = GAP[id] ?? 0, now = performance.now();
  if (gap && now - (last.get(id) ?? -1e9) < gap) return;
  last.set(id, now);
  sound.play(id);
}

/** The sound of an event shown on the map, or null for the ones that only go to the log. */
export function soundForEvent(event: GameEvent): CampaignSoundId | null {
  switch (event.kind) {
    case 'move': return 'march';
    case 'battle': case 'siege': case 'battle-scene': return 'clash';
    case 'tactic': return 'tactic';
    case 'capture': return 'capture';
    default: return null;
  }
}

export function cueEvent(event: GameEvent): void {
  const id = soundForEvent(event);
  if (id) cue(id);
}
