import { L, LANG_KEY } from '../shared/lang';
import { SETTINGS_KEY } from '../shared/kit/settings';
import { PROFILE_KEYS } from '../shared/profile/useProfile';
import { HUB_FAVORITES_KEY, HUB_SORT_KEY, HUB_THEME_KEY } from './hubCatalog';
import { RESUME_KEY as DEAD_ZONE_MARKER } from '../games/dead-zone/resume';

/**
 * 기록 내보내기·가져오기. 기록이 이 브라우저에만 있어, 브라우저 데이터를 지우거나 기기를 바꾸면 사라진다.
 * 서버 없이 옮길 수 있게 모든 게임의 저장을 파일 하나로 묶는다.
 *
 * - 저장은 두 곳이다: localStorage(대부분)와 IndexedDB(펜스라인의 본 저장·백업).
 * - 가져오기는 합치지 않고 통째로 바꾼다. 게임마다 규칙이 달라 섞으면 앞뒤가 안 맞는 기록이 생긴다.
 * - 파일은 믿지 않는다: 아케이드의 키만, 글자 값만 받는다. 값의 내용은 각 게임이 읽을 때 검사한다.
 */
export const BACKUP_VERSION = 1;
const APP = 'gh-arcade';
/** 파일 하나의 한도. localStorage(보통 5MB)와 펜스라인 저장 두 벌이 넉넉히 들어간다. */
export const MAX_BACKUP_BYTES = 30_000_000;

/** 아케이드가 쓰는 키의 앞부분. 새 게임은 `arcade:`(gameStorageKey)를 쓴다. 나머지는 옛 게임의 키다. */
const PREFIXES = ['arcade:', 'gh-arcade:', 'gh-ghost-movers', 'gh-hub-', 'rune-ranger-', 'ten-seconds-', 'three-kingdoms-local', 'hachuping-memory-highscore'];
export const isBackupKey = (key: string): boolean => PREFIXES.some(prefix => key.startsWith(prefix)) && !key.endsWith(':corrupt');

export interface DeadZoneSaves { main: unknown; backup: unknown }
export interface Backup {
  app: typeof APP;
  v: number;
  createdAt: string;
  local: Record<string, string>;
  /** 펜스라인의 IndexedDB 저장. 없거나 IndexedDB를 못 쓰면 null(그때는 local에 들어 있다). */
  deadZone: DeadZoneSaves | null;
}

/** localStorage에서 쓰는 부분만. */
export type LocalStore = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;
/** 펜스라인 저장 칸. 못 쓰는 브라우저면 null을 넘긴다. */
export interface DeadZoneSlots { read(): Promise<DeadZoneSaves>; replace(saves: DeadZoneSaves): Promise<void> }

function readLocal(store: LocalStore): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    const value = key !== null && isBackupKey(key) ? store.getItem(key) : null;
    if (key !== null && value !== null) out[key] = value;
  }
  return out;
}

/** 지금 기록을 모은다. 펜스라인 저장을 읽지 못하면 던진다: 빠진 채로 내보내면 다 담긴 줄 안다. */
export async function collectBackup(store: LocalStore, slots: DeadZoneSlots | null, now = new Date()): Promise<Backup> {
  const deadZone = slots ? await slots.read() : null;
  return { app: APP, v: BACKUP_VERSION, createdAt: now.toISOString(), local: readLocal(store), deadZone: deadZone?.main || deadZone?.backup ? deadZone : null };
}

export const backupFileName = (now = new Date()): string =>
  `gh-arcade-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.json`;

/** 사용자에게 그대로 보여 줄 이유. rescue가 있으면 원래 기록을 되돌리지 못한 것이니 파일로 건네야 한다. */
export class BackupError extends Error {
  readonly rescue?: Backup;
  constructor(message: string, options?: ErrorOptions & { rescue?: Backup }) { super(message, options); this.rescue = options?.rescue; }
}
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** 파일의 글을 검사해 읽는다. 쓸 수 없는 파일이면 사람이 읽을 이유와 함께 BackupError를 던진다. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try { data = JSON.parse(text); } catch { data = null; }
  if (!isObject(data) || data.app !== APP || typeof data.v !== 'number' || !isObject(data.local)) {
    throw new BackupError(L('GH ARCADE에서 내보낸 기록 파일이 아니에요.', 'This is not a record file exported from GH ARCADE.'));
  }
  if (data.v > BACKUP_VERSION) throw new BackupError(L('더 새로운 버전에서 내보낸 파일이에요. 페이지를 새로고침한 뒤 다시 해 보세요.', 'This file is from a newer version. Refresh the page and try again.'));
  const local = Object.fromEntries(Object.entries(data.local).filter((entry): entry is [string, string] => isBackupKey(entry[0]) && typeof entry[1] === 'string'));
  const deadZone = isObject(data.deadZone) ? { main: data.deadZone.main ?? null, backup: data.deadZone.backup ?? null } : null;
  if (!Object.keys(local).length && !deadZone) throw new BackupError(L('파일에 기록이 들어 있지 않아요.', 'There are no records in this file.'));
  const createdAt = typeof data.createdAt === 'string' && !Number.isNaN(Date.parse(data.createdAt)) ? data.createdAt : '';
  return { app: APP, v: data.v, createdAt, local, deadZone };
}

function replaceLocal(store: LocalStore, next: Record<string, string>) {
  for (const key of Object.keys(readLocal(store))) store.removeItem(key);
  for (const [key, value] of Object.entries(next)) store.setItem(key, value);
}

/** 바꾸다가 실패했을 때 할 말. undone: 원래 기록으로 되돌렸다. broken: 되돌리지 못한 것이 있어 파일로 건넨다. */
interface ReplaceMessages { undone: string; broken: string }
const IMPORTING: ReplaceMessages = {
  undone: L('저장 공간이 모자라거나 막혀 있어 가져오지 못했어요. 지금 기록은 그대로예요.', 'Storage is full or blocked, so nothing was imported. Your current records are unchanged.'),
  broken: L('가져오다가 실패했고, 원래 기록도 일부 되돌리지 못했어요. 원래 기록을 파일로 내려받았으니 저장 공간을 비운 뒤 그 파일을 가져와 주세요.', 'The import failed and some of your original records could not be put back. They were downloaded as a file: free up some storage, then import that file.'),
};
const ERASING: ReplaceMessages = {
  undone: L('저장 공간이 막혀 있어 지우지 못했어요. 지금 기록은 그대로예요.', 'Storage is blocked, so nothing was erased. Your current records are unchanged.'),
  broken: L('지우다가 실패했고, 원래 기록도 일부 되돌리지 못했어요. 원래 기록을 파일로 내려받았으니, 남겨 두려면 그 파일을 가져와 주세요.', 'Erasing failed and some of your original records could not be put back. They were downloaded as a file: import it if you want to keep them.'),
};

/**
 * 지금 기록을 파일의 기록으로 통째로 바꾼다. 어디서든 실패하면 원래 기록으로 되돌리고 던진다.
 * 끝나면 페이지를 새로고침해야 한다(열려 있는 화면은 예전 기록을 들고 있다).
 */
export async function restoreBackup(backup: Backup, store: LocalStore, slots: DeadZoneSlots | null, say: ReplaceMessages = IMPORTING): Promise<void> {
  if (backup.deadZone && !slots) throw new BackupError(L('이 브라우저에서는 펜스라인 저장을 넣을 수 없어 가져오지 않았어요. 시크릿 창이 아닌지 확인해 주세요.', 'This browser cannot store the Fenceline save, so nothing was imported. Check that this is not a private window.'));
  const before = readLocal(store);
  const slotsBefore = slots ? await slots.read() : null;
  try {
    await slots?.replace(backup.deadZone ?? { main: null, backup: null });
    replaceLocal(store, backup.local);
  } catch (error) {
    // 두 저장소를 따로 되돌린다: 한쪽이 실패해도 다른 쪽은 살린다.
    let undone = true;
    try { replaceLocal(store, before); } catch { undone = false; }
    try { if (slots && slotsBefore) await slots.replace(slotsBefore); } catch { undone = false; }
    if (!undone) {
      const rescue: Backup = { app: APP, v: BACKUP_VERSION, createdAt: new Date().toISOString(), local: before, deadZone: slotsBefore };
      throw new BackupError(say.broken, { cause: error, rescue });
    }
    throw new BackupError(say.undone, { cause: error });
  }
}

/** 이 브라우저의 localStorage. 사이트 데이터를 막아 두면 읽으려는 것만으로 던지므로, 그때는 빈 저장소로 본다. */
export function readableStorage(): LocalStore {
  try { return localStorage; } catch { return { length: 0, key: () => null, getItem: () => null, setItem() {}, removeItem() {} }; }
}

/** 초기화해도 남기는 것: 누구인지(이름·캐릭터)와 화면·소리·언어·즐겨찾기. 한 일이 아니라 고른 것이라서다. */
const KEPT_KEYS: readonly string[] = [SETTINGS_KEY, LANG_KEY, HUB_THEME_KEY, HUB_FAVORITES_KEY, HUB_SORT_KEY, ...PROFILE_KEYS];

/**
 * 모든 게임의 기록과 저장된 진행을 지운다. 가져오기와 같은 길로 바꾸므로, 도중에 실패하면 원래 기록으로 되돌리고 던진다.
 * 끝나면 페이지를 새로고침해야 한다.
 */
export async function eraseRecords(store: LocalStore, slots: DeadZoneSlots | null): Promise<void> {
  const local = Object.fromEntries(Object.entries(readLocal(store)).filter(([key]) => KEPT_KEYS.includes(key)));
  await restoreBackup({ app: APP, v: BACKUP_VERSION, createdAt: '', local, deadZone: null }, store, slots, ERASING);
  // 읽지 못해 따로 둔 사본(…:corrupt)은 내보내지 않으니 위에서 빠진다. 지웠다고 말하려면 함께 지워야 한다.
  const copies = Array.from({ length: store.length }, (_, i) => store.key(i)).filter(key => key !== null && key.endsWith(':corrupt') && isBackupKey(key.slice(0, -':corrupt'.length)));
  for (const key of copies) store.removeItem(key!);
}

/**
 * 이 브라우저의 펜스라인 저장 칸. IndexedDB가 아예 없으면 null(그때 펜스라인은 localStorage에 저장한다).
 * 있는데 열지 못하면 던진다: 저장이 있는지 모르는 채로 "다 내보냈다", "다 바꿨다"고 하지 않는다.
 */
export async function openDeadZoneSlots(): Promise<DeadZoneSlots | null> {
  if (typeof indexedDB === 'undefined') return null;
  const { openIdbBackend } = await import('../games/dead-zone/saveStore');
  const backend = await openIdbBackend().catch(cause => {
    throw new BackupError(L('펜스라인 저장을 열지 못해 멈췄어요. 다른 탭의 게임을 닫고 다시 해 보세요.', 'Stopped because the Fenceline save could not be opened. Close the game in other tabs and try again.'), { cause });
  });
  return {
    read: async () => ({ main: await backend.get('main'), backup: await backend.get('backup') }),
    async replace(saves) {
      const filled = Object.fromEntries(Object.entries(saves).filter(([, value]) => value != null)) as Partial<DeadZoneSaves>;
      const empty = (['main', 'backup'] as const).filter(slot => saves[slot] == null);
      if (Object.keys(filled).length) await backend.put(filled);
      if (empty.length) await backend.remove(empty);
    },
  };
}

/** 내보내거나 지울 때: 열지 못해도 펜스라인을 한 적이 없으면(요약이 없으면) 빠질 것이 없으니 그대로 내보낸다. */
export async function openSlotsIfPlayed(store: LocalStore, open = openDeadZoneSlots): Promise<DeadZoneSlots | null> {
  try { return await open(); } catch (error) {
    if (store.getItem(DEAD_ZONE_MARKER) !== null) throw error;
    return null;
  }
}
