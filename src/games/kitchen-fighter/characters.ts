import { L } from '../../shared/lang';
import { safeGetItem, safeSetItem } from '../../shared/storage';
import { WEAPONS, type Weapon } from './engine';

export type Character = { name: string; weapon: Weapon; photo: string; zoom: number; x: number; y: number };

/**
 * Names, weapons and crops live under one small key that is rewritten on every edit.
 * Each photo (a data URL of up to a few MB) has its own key and is written only when it changes,
 * so a photo too large for storage can never take the name and weapon edits down with it.
 */
export const CHARACTERS_KEY = 'arcade:kitchen-fighter:characters';
export const photoKey = (index: number) => `${CHARACTERS_KEY}:photo${index}`;

const validPhoto = (value: unknown) => typeof value === 'string' && value.startsWith('data:image/') ? value : '';

/**
 * Names the game or the profile filled in, as [Korean, English]. They get saved like any other name,
 * so a saved one is shown in the current language instead of the one it was first saved in.
 */
const DEFAULT_NAMES = [['주걱 고수', 'Spatula Ace'], ['동네 챔피언', 'Local Champ'], ['플레이어', 'Player']]; // ko-only
const localName = (name: string) => {
  const known = DEFAULT_NAMES.find(pair => pair.includes(name));
  return known ? L(known[0], known[1]) : name;
};

export function readCharacters(name: string): [Character, Character] {
  const defaults: [Character, Character] = [
    { name: name || L('주걱 고수', 'Spatula Ace'), weapon: 'spatula', photo: '', zoom: 1, x: 0, y: 0 },
    { name: L('동네 챔피언', 'Local Champ'), weapon: 'swatter', photo: '', zoom: 1, x: 0, y: 0 },
  ];
  try {
    const saved = JSON.parse(safeGetItem(CHARACTERS_KEY) || 'null');
    if (Array.isArray(saved) && saved.length === 2) return defaults.map((d, i) => {
      const s = saved[i]; if (!s || typeof s !== 'object') return d;
      const cropped = s.photoVersion === 2;
      return { name: typeof s.name === 'string' ? localName(s.name.slice(0, 14)) : d.name,
        weapon: Object.hasOwn(WEAPONS, s.weapon) ? s.weapon : d.weapon,
        // Older saves kept the photo inline; it moves to its own key on the next photo write.
        photo: validPhoto(safeGetItem(photoKey(i))) || validPhoto(s.photo),
        zoom: typeof s.zoom === 'number' && cropped ? Math.max(.5, Math.min(2, s.zoom)) : 1,
        x: typeof s.x === 'number' && cropped ? Math.max(-2, Math.min(2, s.x)) : 0, y: typeof s.y === 'number' && cropped ? Math.max(-2, Math.min(2, s.y)) : 0 };
    }) as [Character, Character];
  } catch { /* Invalid old saves fall back to the default fighters. */ }
  return defaults;
}

/** Everything but the photos: small, so it is safe to write on every slider tick. */
export function saveCharacterSettings(characters: readonly Character[]): void {
  let previous: unknown = null;
  try { previous = JSON.parse(safeGetItem(CHARACTERS_KEY) || 'null'); } catch { /* rewritten below */ }
  safeSetItem(CHARACTERS_KEY, JSON.stringify(characters.map(({ photo, ...rest }, i) => {
    // An older save's inline photo stays put until its own key holds it, so moving it can never lose it.
    const inline = Array.isArray(previous) ? (previous[i] as { photo?: unknown } | null)?.photo : undefined;
    const legacy = !!photo && inline === photo && !safeGetItem(photoKey(i));
    return legacy ? { ...rest, photo, photoVersion: 2 } : { ...rest, photoVersion: 2 };
  })));
}

/** False when the browser refused the photo (usually storage full), so the caller can say so. */
export function savePhoto(index: number, photo: string): boolean {
  try {
    if (photo) localStorage.setItem(photoKey(index), photo);
    else localStorage.removeItem(photoKey(index));
    return true;
  } catch {
    // Drop the older photo too, so a reload shows no photo rather than the one the player replaced.
    try { localStorage.removeItem(photoKey(index)); } catch { /* storage unavailable */ }
    return false;
  }
}
