import { createGameSound, type Recipe } from '../../shared/kit/sound';
import { ENEMIES, type Role } from './data';
import type { Fx, Phase, RunState } from './engine';

/**
 * 삼국 진형 디펜스 효과음. 아케이드 공용 소리(합성음)라 음소거·게임별 음량은 군막(일시정지) 설정을 그대로 따른다.
 * 전투 소리는 판(RunState)의 효과(fx)를 보고 낸다. 엔진은 소리를 모르고, 새로 생긴 효과마다 한 번씩만 울린다.
 * 많은 유닛이 한꺼번에 쳐도 시끄럽지 않게, 같은 소리는 짧은 간격 안에 한 번만 내고 음높이를 조금씩 흔든다.
 */
type SoundId =
  | Role | 'crit' | 'kill' | 'bossKill' | 'leak' | 'heal' | 'skill' | 'ult' | 'fire'
  | 'draw' | 'place' | 'merge' | 'upgrade' | 'deny' | 'wave' | 'boss' | 'win' | 'lose';

const recipes: Record<SoundId, Recipe> = {
  // 병과마다 다른 공격음: 칼은 쇳소리, 창은 찌르는 바람, 활은 시위, 기병은 묵직한 부딪힘, 책사는 맑은 기운.
  sword: [{ kind: 'noise', dur: 0.07, filter: 'bandpass', freq: 3200, sweepTo: 1400, gain: 0.12 }, { f: 1250, to: 900, dur: 0.05, type: 'triangle', gain: 0.04 }],
  spear: [{ kind: 'noise', dur: 0.06, filter: 'bandpass', freq: 1800, sweepTo: 2800, gain: 0.1 }, { f: 220, to: 140, dur: 0.06, type: 'triangle', gain: 0.07 }],
  archer: [{ f: 520, to: 300, dur: 0.08, type: 'triangle', gain: 0.07 }, { kind: 'noise', dur: 0.1, at: 0.02, filter: 'highpass', freq: 4200, sweepTo: 2000, gain: 0.04 }],
  cavalry: [{ f: 150, to: 70, dur: 0.12, gain: 0.15 }, { kind: 'noise', dur: 0.08, filter: 'lowpass', freq: 900, gain: 0.09 }],
  strategist: [{ f: 660, to: 990, dur: 0.12, gain: 0.06 }, { f: 990, to: 1320, dur: 0.1, at: 0.05, gain: 0.04 }],
  crit: [{ f: 1400, to: 700, dur: 0.08, type: 'square', gain: 0.04 }, { kind: 'noise', dur: 0.06, filter: 'bandpass', freq: 2500, gain: 0.1 }],
  kill: [{ f: 180, to: 90, dur: 0.1, type: 'triangle', gain: 0.08 }],
  bossKill: [{ f: 120, to: 50, dur: 0.4, type: 'sawtooth', gain: 0.1 }, { kind: 'noise', dur: 0.35, filter: 'lowpass', freq: 600, sweepTo: 150, gain: 0.13 }],
  leak: [{ f: 110, to: 70, dur: 0.18, type: 'square', gain: 0.07 }, { kind: 'noise', dur: 0.12, filter: 'lowpass', freq: 500, gain: 0.1 }],
  heal: [{ f: 784, dur: 0.1, gain: 0.07 }, { f: 1046.5, dur: 0.16, at: 0.08, gain: 0.07 }],
  skill: [{ f: 880, to: 1320, dur: 0.15, type: 'triangle', gain: 0.07 }],
  ult: [{ f: 440, to: 880, dur: 0.25, type: 'sawtooth', gain: 0.05 }, { f: 1320, dur: 0.3, at: 0.12, type: 'triangle', gain: 0.08 }],
  fire: [{ kind: 'noise', dur: 0.9, filter: 'lowpass', freq: 1600, sweepTo: 300, gain: 0.15, attack: 0.08 }],
  // 조작
  draw: [{ f: 523.25, dur: 0.07, type: 'triangle', gain: 0.1 }, { f: 783.99, dur: 0.1, at: 0.06, type: 'triangle', gain: 0.1 }],
  place: [{ f: 200, to: 160, dur: 0.05, type: 'triangle', gain: 0.11 }, { kind: 'noise', dur: 0.04, filter: 'lowpass', freq: 1200, gain: 0.05 }],
  merge: [523.25, 659.25, 783.99].map((f, i) => ({ f, dur: 0.09, at: i * 0.08, type: 'triangle' as const, gain: 0.11 })).concat([{ f: 1046.5, dur: 0.22, at: 0.24, type: 'triangle', gain: 0.12 }]),
  upgrade: [{ f: 392, dur: 0.08, type: 'square', gain: 0.05 }, { f: 587.33, dur: 0.16, at: 0.07, type: 'square', gain: 0.05 }],
  deny: [{ f: 180, dur: 0.08, type: 'square', gain: 0.05 }, { f: 140, dur: 0.1, at: 0.08, type: 'square', gain: 0.05 }],
  // 웨이브: 북 두 번과 뿔피리. 우두머리: 낮은 북과 어두운 울림.
  wave: [{ f: 98, dur: 0.12, gain: 0.2 }, { f: 98, dur: 0.12, at: 0.18, gain: 0.2 }, { f: 293.66, dur: 0.35, at: 0.3, type: 'sawtooth', gain: 0.04 }, { f: 440, dur: 0.3, at: 0.36, type: 'triangle', gain: 0.05 }],
  boss: [{ f: 65.4, dur: 0.25, gain: 0.22 }, { f: 65.4, dur: 0.25, at: 0.3, gain: 0.22 }, { f: 73.4, dur: 0.7, at: 0.05, type: 'sawtooth', gain: 0.07 }, { f: 110, to: 98, dur: 0.6, at: 0.1, type: 'square', gain: 0.03 }],
  win: [523.25, 659.25, 783.99].map((f, i) => ({ f, dur: 0.14, at: i * 0.13, type: 'triangle' as const, gain: 0.13 })).concat([{ f: 1046.5, dur: 0.5, at: 0.39, type: 'triangle', gain: 0.14 }]),
  lose: [{ f: 392, to: 196, dur: 0.6, type: 'sawtooth', gain: 0.07 }, { f: 98, dur: 0.6, at: 0.1, gain: 0.13 }],
};

export const GAME_SOUND_ID = 'three-kingdoms-defense';
const sound = createGameSound<SoundId>(GAME_SOUND_ID, recipes);
/** 이 게임의 소리 통로(배경음이 같은 음량·음소거를 따르게). 부르면 소리 장치가 만들어진다. */
export const soundBus = () => sound.bus('music');
/** 같은 소리 사이 최소 간격(ms)과 음높이 흔들림. 없으면 늘 낸다. */
const GAP: Partial<Record<SoundId, [number, number]>> = {
  sword: [70, 0.06], spear: [70, 0.06], archer: [70, 0.06], cavalry: [90, 0.05], strategist: [90, 0.05],
  crit: [120, 0.04], kill: [60, 0.08], leak: [150, 0], heal: [200, 0], skill: [120, 0], place: [60, 0],
};
const last = new Map<SoundId, number>();

/** 소리 하나(조작 결과 등). 간격 안의 같은 소리는 버린다. */
export function cue(id: SoundId) {
  const [gap, jitter] = GAP[id] ?? [0, 0];
  const now = performance.now();
  if (gap && now - (last.get(id) ?? -1e9) < gap) return;
  last.set(id, now);
  sound.play(id, jitter ? { rate: 1 + (Math.random() * 2 - 1) * jitter } : undefined);
}

/** 브라우저 자동 재생 규칙: 첫 누름·키에서 소리 장치를 깨운다. */
export const unlockSound = () => sound.unlock();

function fxSound(f: Fx): SoundId | null {
  switch (f.kind) {
    case 'shot': return f.crit ? 'crit' : f.role;
    case 'poof': return f.boss ? 'bossKill' : 'kill';
    case 'text': return f.tone === 'leak' ? 'leak' : f.tone === 'heal' ? 'heal' : null;
    case 'skill': return f.ult ? 'ult' : 'skill';
    case 'fire': return 'fire';
    default: return null;
  }
}

interface Ear { fx: WeakSet<Fx>; phase: Phase; wave: number; bosses: Set<number> }
const ears = new WeakMap<RunState, Ear>();

/**
 * 판을 한 번 그릴 때마다 부른다. 처음 보는 판(새 판·이어하기)은 지금 상태를 듣기만 하고 울리지 않는다.
 * 새 효과마다 소리, 웨이브 시작(정비 → 전투)·우두머리 등장·승패에 신호음.
 */
export function hear(s: RunState) {
  const ear = ears.get(s);
  const bossesNow = s.enemies.filter(e => ENEMIES[e.kind].boss).map(e => e.eid);
  if (!ear) {
    ears.set(s, { fx: new WeakSet(s.fx), phase: s.phase, wave: s.wave, bosses: new Set(bossesNow) });
    return;
  }
  for (const f of s.fx) {
    if (ear.fx.has(f)) continue;
    ear.fx.add(f);
    const id = fxSound(f);
    if (id) cue(id);
  }
  if (s.phase !== ear.phase || s.wave !== ear.wave) {
    if (s.phase === 'battle' && (ear.phase === 'plan' || s.wave !== ear.wave)) cue('wave');
    else if (s.phase === 'won' && ear.phase !== 'won') cue('win');
    else if (s.phase === 'lost' && ear.phase !== 'lost') cue('lose');
    ear.phase = s.phase; ear.wave = s.wave;
  }
  for (const eid of bossesNow) if (!ear.bosses.has(eid)) { ear.bosses.add(eid); cue('boss'); }
}
