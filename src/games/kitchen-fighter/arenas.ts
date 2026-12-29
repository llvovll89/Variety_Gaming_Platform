import { L } from '../../shared/lang';
import { settingsStore } from '../../shared/kit/settings';
import type { LadderStep } from './engine';

/** Where a match is fought. Looks only: size, rules and the ladder's difficulty are the same everywhere. */
export type ArenaId = 'kitchen' | 'pocha' | 'rooftop' | 'sauna';
export const ARENAS: Record<ArenaId, { name: string; hint: string }> = {
  kitchen: { name: L('밤의 주방', 'Night Kitchen'), hint: L('늘 싸우던 식당 주방', 'The restaurant kitchen where it all began') },
  pocha: { name: L('포장마차 골목', 'Street Food Alley'), hint: L('주황 천막과 전구가 켜진 밤거리', 'Orange awnings and bulbs on a night street') },
  rooftop: { name: L('옥상 장독대', 'Rooftop Jars'), hint: L('노을 지는 옥상, 장독과 빨랫줄', 'Clay jars and laundry at sunset') },
  sauna: { name: L('찜질방', 'Korean Sauna'), hint: L('따끈한 황토방, 수건과 달걀', 'Warm clay walls, towels and eggs') },
};
export const ARENA_IDS = Object.keys(ARENAS) as ArenaId[];
export const isArena = (value: unknown): value is ArenaId => typeof value === 'string' && Object.hasOwn(ARENAS, value);

/** Each ladder opponent fights on home ground. */
export const LADDER_ARENAS: Record<LadderStep, ArenaId> = { 1: 'rooftop', 2: 'pocha', 3: 'kitchen', 4: 'sauna', 5: 'kitchen' };

const GAME_ID = 'kitchen-fighter';
export function readArena(): ArenaId {
  const saved = settingsStore.get().games[GAME_ID]?.extra?.arena;
  return isArena(saved) ? saved : 'kitchen';
}
export const saveArena = (arena: ArenaId) => settingsStore.setGame(GAME_ID, { extra: { arena } });
