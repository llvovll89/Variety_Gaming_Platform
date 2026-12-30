import { useCallback, useRef, useState } from "react";
import { CHARACTERS, DEFAULT_CHARACTER_ID, getCharacterById } from "./characters";
import { isPhotoData, readPhoto } from "./photo";
import { gameStorageKey, safeGetItem, safeRemoveItem, safeSetItem } from "../storage";
import { L } from "../lang";

const NAME_KEY = gameStorageKey("profile", "name");
const CHARACTER_ID_KEY = gameStorageKey("profile", "characterId");
const PHOTO_KEY = gameStorageKey("profile", "photo");
/** Who the player is, as opposed to what they did: kept when the records are erased. */
export const PROFILE_KEYS: readonly string[] = [NAME_KEY, CHARACTER_ID_KEY, PHOTO_KEY];
export const CUSTOM_CHARACTER_ID = "custom";

/** "session": in use now, but the browser refused to store it. "unreadable": not a picture, nothing changed. */
export type PhotoResult = "saved" | "session" | "unreadable";

export interface Profile {
  name: string;
  /** False when the browser refused to store it (it still holds for this visit). */
  setName: (name: string) => boolean;
  /** A built-in CHARACTERS id, or CUSTOM_CHARACTER_ID when the uploaded photo is in use. */
  characterId: string;
  selectCharacter: (id: string) => void;
  /** The uploaded photo as a data URL, or null. */
  customImage: string | null;
  uploadPhoto: (file: File) => Promise<PhotoResult>;
  /** Deletes the photo from this browser and goes back to the default character. */
  removePhoto: () => void;
  /** Storage key → value for what the browser refused to store, so an exported file can still carry it. */
  unsaved: () => Readonly<Record<string, string>>;
  /** The image URL to actually render for the current selection. */
  characterImage: string;
  defaultCharacterImage: string;
}

/**
 * Cross-game player identity: name, character choice and uploaded photo persist in localStorage, so
 * they carry over between games and visits. The photo is shrunk first (photo.ts) and never leaves
 * this browser, except in the record file the player exports.
 */
export function useProfile(): Profile {
  const [name, setNameState] = useState(() => {
    const stored = safeGetItem(NAME_KEY);
    // Replace the retired default name while keeping user-entered names.
    return stored && stored !== '\uD558\uCE04\uD551' ? stored : L('플레이어', 'Player');
  });
  const [customImage, setCustomImage] = useState<string | null>(() => {
    const stored = safeGetItem(PHOTO_KEY);
    return isPhotoData(stored) ? stored : null;
  });
  const [characterId, setCharacterIdState] = useState(() => {
    const stored = safeGetItem(CHARACTER_ID_KEY);
    if (stored === CUSTOM_CHARACTER_ID && customImage) return stored;
    return stored && CHARACTERS.some(character => character.id === stored) ? stored : DEFAULT_CHARACTER_ID;
  });

  const unsavedRef = useRef<Record<string, string>>({});
  const store = useCallback((key: string, value: string): boolean => {
    const saved = safeSetItem(key, value);
    if (saved) delete unsavedRef.current[key];
    else unsavedRef.current[key] = value;
    return saved;
  }, []);
  const unsaved = useCallback(() => unsavedRef.current, []);

  const setName = useCallback((next: string) => {
    setNameState(next);
    return store(NAME_KEY, next);
  }, [store]);

  const selectCharacter = useCallback((id: string) => {
    setCharacterIdState(id);
    store(CHARACTER_ID_KEY, id);
  }, [store]);

  const uploadPhoto = useCallback(async (file: File): Promise<PhotoResult> => {
    let photo: string;
    try { photo = await readPhoto(file); } catch { return "unreadable"; }
    setCustomImage(photo);
    setCharacterIdState(CUSTOM_CHARACTER_ID);
    const photoSaved = store(PHOTO_KEY, photo);
    // The photo it replaced must not come back on the next visit.
    if (!photoSaved) safeRemoveItem(PHOTO_KEY);
    return store(CHARACTER_ID_KEY, CUSTOM_CHARACTER_ID) && photoSaved ? "saved" : "session";
  }, [store]);

  const removePhoto = useCallback(() => {
    safeRemoveItem(PHOTO_KEY);
    delete unsavedRef.current[PHOTO_KEY];
    setCustomImage(null);
    selectCharacter(DEFAULT_CHARACTER_ID);
  }, [selectCharacter]);

  const characterImage =
    characterId === CUSTOM_CHARACTER_ID && customImage
      ? customImage
      : getCharacterById(characterId).image;

  return { name, setName, characterId, selectCharacter, customImage, uploadPhoto, removePhoto, unsaved, characterImage, defaultCharacterImage: getCharacterById(DEFAULT_CHARACTER_ID).image };
}

export { CHARACTERS };
