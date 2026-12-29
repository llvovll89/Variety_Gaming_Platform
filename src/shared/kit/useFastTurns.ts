import { useCallback, useState } from 'react';
import { gameStorageKey, safeGetItem, safeSetItem } from '../storage';

/** How much quicker the opponent's turn plays with 빠르게 on. */
export const FAST_RATE = 2;

/** 빠르게 for the opponent's turn, remembered per game. Returns [on, toggle]. */
export function useFastTurns(gameId: string): [boolean, () => void] {
  const storageKey = gameStorageKey(gameId, 'fast-turns');
  const [fast, setFast] = useState(() => safeGetItem(storageKey) === '1');
  const toggle = useCallback(() => {
    safeSetItem(storageKey, fast ? '0' : '1');
    setFast(!fast);
  }, [fast, storageKey]);
  return [fast, toggle];
}
