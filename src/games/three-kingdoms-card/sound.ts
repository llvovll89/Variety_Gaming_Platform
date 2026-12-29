import { createGameSound, type Recipe } from '../../shared/kit/sound';
import type { DemoAction, DemoState } from './lib/demoGame';

/**
 * Sound effects for the domain game (synthesised, no audio files). They play on the arcade's shared
 * sound output, so the hub's mute and volume, global and per game, apply as they are.
 * Every change goes through one place (GameDemo's act), so that is where a sound is chosen:
 * one per action, by what the action did.
 */
export type CardSoundId = 'confirm' | 'summon' | 'clash' | 'win' | 'lose' | 'deny' | 'scheme' | 'schemeFail';

const recipes: Record<CardSoundId, Recipe> = {
  // A seal pressed on an order: a low wooden knock.
  confirm: [{ f: 210, to: 150, dur: 0.06, type: 'triangle', gain: 0.1 }, { kind: 'noise', dur: 0.04, filter: 'lowpass', freq: 1100, gain: 0.04 }],
  // A hero answers the call: a rising shimmer.
  summon: [{ f: 440, to: 880, dur: 0.3, type: 'triangle', gain: 0.07 }, { f: 1318.5, dur: 0.12, at: 0.24, gain: 0.08 }, { f: 1760, dur: 0.3, at: 0.34, gain: 0.07 }],
  clash: [{ kind: 'noise', dur: 0.08, filter: 'bandpass', freq: 3000, sweepTo: 1300, gain: 0.1 }, { f: 160, to: 80, dur: 0.14, gain: 0.12 }],
  win: [{ f: 98, dur: 0.12, gain: 0.15 }, { f: 392, dur: 0.13, at: 0.1, type: 'triangle', gain: 0.1 }, { f: 523.25, dur: 0.13, at: 0.22, type: 'triangle', gain: 0.1 }, { f: 783.99, dur: 0.4, at: 0.34, type: 'triangle', gain: 0.12 }],
  lose: [{ f: 293.66, to: 146.83, dur: 0.55, type: 'triangle', gain: 0.1 }, { f: 73.42, dur: 0.5, at: 0.1, gain: 0.11 }],
  // The scheme lands: a quick rush upward. Seen through: the same rush falling flat.
  scheme: [{ kind: 'noise', dur: 0.22, filter: 'bandpass', freq: 500, sweepTo: 3200, gain: 0.09 }, { f: 330, to: 660, dur: 0.2, type: 'triangle', gain: 0.08 }],
  schemeFail: [{ kind: 'noise', dur: 0.2, filter: 'bandpass', freq: 1800, sweepTo: 350, gain: 0.08 }, { f: 260, to: 130, dur: 0.22, type: 'triangle', gain: 0.09 }],
  deny: [{ f: 180, dur: 0.08, type: 'triangle', gain: 0.09 }, { f: 140, dur: 0.11, at: 0.08, type: 'triangle', gain: 0.09 }],
};

const sound = createGameSound<CardSoundId>('three-kingdoms-card', recipes);

/** Play one sound. Called from click handlers, which is also what browsers need to start audio. */
export const cue = (id: CardSoundId | null): void => { if (id) sound.play(id); };

type Outcome = { battles: Pick<DemoState['battles'][number], 'id' | 'winner' | 'defenderRemaining'>[]; warRoom: { lastReport: { winner: string } | null } };

type Planned = { battles: Pick<DemoState['battles'][number], 'scheme'>[]; warRoom: { lastReport: Pick<DemoState['battles'][number], 'scheme'> | null } };
/** The scheme opens the battle, so its sound comes just before the result. */
export function soundForScheme(action: DemoAction, next: Planned): CardSoundId | null {
  const used = action.type === 'battle' ? next.battles[0]?.scheme : action.type === 'challenge' ? next.warRoom.lastReport?.scheme : undefined;
  return used ? used.fit === 'bad' ? 'schemeFail' : 'scheme' : null;
}

/**
 * The sound for an action that went through. Battles sound like their result; small switches that
 * are flipped many times in a row (picking a troop, marking a hero) stay silent.
 */
export function soundForAction(action: DemoAction, before: Outcome, next: Outcome): CardSoundId | null {
  switch (action.type) {
    case 'draw': return 'summon';
    case 'battle': case 'battleAll': {
      const seen = new Set(before.battles.map(b => b.id));
      const fought = next.battles.filter(b => !seen.has(b.id));
      if (!fought.length) return 'confirm';
      // 전군 출정 wears one target down troop by troop: taking it is a victory however many were lost on the way.
      // Otherwise the fanfare needs more wins than losses, and the defeat sound no win at all.
      const wins = fought.filter(b => b.winner === 'ATTACKER'), won = wins.length;
      if (wins.some(b => b.defenderRemaining === 0)) return 'win';
      return won * 2 > fought.length ? 'win' : won ? 'clash' : 'lose';
    }
    case 'challenge': return next.warRoom.lastReport?.winner === 'ATTACKER' ? 'win' : 'lose';
    case 'selectTroop': case 'setHeroFlag': return null;
    default: return 'confirm';
  }
}
