import { safeGetItem, safeSetItem } from '../../shared/storage';
import { SAVE } from './config';
import { L } from './lang';
import { RESUME_KEY } from './resume';
import { parseSave, summarize, type SaveData } from './save';

/**
 * 세이브 저장소(5단계). IndexedDB가 먼저이고, 못 쓰면 localStorage, 그것도 막혀 있으면 이 탭의 메모리에
 * 둔다(기획 2장: IndexedDB 우선, LocalStorage 보조).
 *
 * 망가지지 않게 하는 장치:
 * - 본 저장(main)을 쓸 때 직전 본 저장을 백업(backup)으로 옮긴다. IndexedDB는 두 칸을 한 트랜잭션으로
 *   쓰므로 쓰다가 탭이 닫히면 둘 다 예전 그대로 남는다(반만 쓰인 세이브가 없다).
 * - 쓰기 전에 검사한다. 검사를 통과하지 못한 것은 쓰지 않는다.
 * - 페이지를 닫거나 새로고침할 때는 비동기 저장이 끝나지 못할 수 있어, localStorage에 비상 사본을
 *   곧바로(동기로) 적는다. 읽을 때 본 저장·백업·비상 사본 중 검사를 통과한 가장 새것을 고른다.
 * - 한 번에 하나만 쓴다. 쓰는 동안 들어온 요청은 모아서 끝난 뒤 한 번만(그때의 최신 상태로) 쓴다.
 * - 이 게임보다 새 버전이 만든 세이브가 있으면 덮어쓰지 않는다(blocked).
 */

/** 허브 "이어하기"가 보는 열쇠(resume.ts). 세이브 요약(SaveSummary)을 적는다. */
export const MARKER_KEY = RESUME_KEY;
/** 페이지를 닫을 때 적는 비상 사본(localStorage). */
export const EMERGENCY_KEY = 'arcade:dead-zone:save-emergency';
/** localStorage를 저장소로 쓸 때의 열쇠 앞부분. */
const LOCAL_PREFIX = 'arcade:dead-zone:save-';

type Slot = 'main' | 'backup';

/** 동기 키-값 저장소(localStorage, 시험에서는 Map). */
export interface KeyValue {
  get(key: string): string | null;
  /** 막히면(가득 참·시크릿 모드) false. */
  set(key: string, value: string): boolean;
  remove(key: string): void;
}

export const browserLocal: KeyValue = {
  get: safeGetItem,
  set: safeSetItem,
  remove: key => { try { localStorage.removeItem(key); } catch { /* 막혀 있으면 지울 것도 없다 */ } },
};

export interface SaveBackend {
  /** indexeddb·localstorage는 브라우저를 닫아도 남고, memory는 탭을 닫으면 사라진다. */
  readonly kind: 'indexeddb' | 'localstorage' | 'memory';
  get(slot: Slot): Promise<unknown>;
  /** 여러 칸을 함께 쓴다. 하나라도 실패하면 거부한다. */
  put(entries: Partial<Record<Slot, unknown>>): Promise<void>;
  remove(slots: Slot[]): Promise<void>;
}

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(L(`${what}: 응답 없음`, `${what}: no response`))), ms);
    p.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });
}

const DB_NAME = 'arcade-dead-zone';
const DB_STORE = 'saves';

/** IndexedDB 저장소. 열지 못하면 거부한다(부른 쪽이 localStorage로 넘어간다). */
export async function openIdbBackend(timeoutMs: number = SAVE.timeoutMs): Promise<SaveBackend> {
  if (typeof indexedDB === 'undefined') throw new Error(L('IndexedDB 없음', 'IndexedDB unavailable'));
  let db: IDBDatabase | null = null;
  const open = () => withTimeout(new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(DB_STORE)) r.result.createObjectStore(DB_STORE); };
    r.onsuccess = () => {
      const d = r.result;
      // 다른 탭이 구조를 바꾸려 하거나 브라우저가 닫으면 놓고, 다음에 다시 연다.
      d.onversionchange = () => { d.close(); db = null; };
      d.onclose = () => { db = null; };
      resolve(d);
    };
    r.onerror = () => reject(r.error ?? new Error(L('IndexedDB 열기 실패', 'IndexedDB open failed')));
    r.onblocked = () => reject(new Error(L('IndexedDB 막힘', 'IndexedDB blocked')));
  }), timeoutMs, L('IndexedDB 열기', 'IndexedDB open'));
  const ensure = async () => (db ??= await open());
  await ensure();
  return {
    kind: 'indexeddb',
    async get(slot) {
      const d = await ensure();
      return withTimeout(new Promise<unknown>((resolve, reject) => {
        const r = d.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(slot);
        r.onsuccess = () => resolve(r.result ?? null);
        r.onerror = () => reject(r.error ?? new Error(L('읽기 실패', 'Read failed')));
      }), timeoutMs, L('IndexedDB 읽기', 'IndexedDB read'));
    },
    async put(entries) {
      const d = await ensure();
      return withTimeout(new Promise<void>((resolve, reject) => {
        // strict: 디스크에 닿은 뒤에 끝났다고 알린다(지원하지 않는 브라우저는 무시한다).
        const tx = d.transaction(DB_STORE, 'readwrite', { durability: 'strict' });
        const store = tx.objectStore(DB_STORE);
        for (const [k, v] of Object.entries(entries)) store.put(v, k);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error(L('쓰기 실패', 'Write failed')));
        tx.onabort = () => reject(tx.error ?? new Error(L('쓰기 중단', 'Write aborted')));
      }), timeoutMs, L('IndexedDB 쓰기', 'IndexedDB write'));
    },
    async remove(slots) {
      const d = await ensure();
      return withTimeout(new Promise<void>((resolve, reject) => {
        const tx = d.transaction(DB_STORE, 'readwrite');
        for (const s of slots) tx.objectStore(DB_STORE).delete(s);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error(L('지우기 실패', 'Delete failed')));
        tx.onabort = () => reject(tx.error ?? new Error(L('지우기 중단', 'Delete aborted')));
      }), timeoutMs, L('IndexedDB 지우기', 'IndexedDB delete'));
    },
  };
}

/** localStorage 저장소(IndexedDB를 못 쓸 때). 한 트랜잭션이 없으니 백업을 먼저 쓰고 본 저장을 쓴다. */
export function localBackend(kv: KeyValue): SaveBackend {
  const key = (s: Slot) => LOCAL_PREFIX + s;
  return {
    kind: 'localstorage',
    get: async slot => kv.get(key(slot)),
    async put(entries) {
      for (const s of ['backup', 'main'] as const) {
        if (!(s in entries)) continue;
        if (!kv.set(key(s), JSON.stringify(entries[s]))) throw new Error(L('저장 공간이 없거나 막혀 있다', 'Storage is full or blocked'));
      }
    },
    remove: async slots => { for (const s of slots) kv.remove(key(s)); },
  };
}

/** 메모리 저장소(저장이 모두 막힌 브라우저, 시험). fail을 켜면 쓰기가 실패한다. */
export function memoryBackend(): SaveBackend & { data: Map<string, unknown>; fail: boolean; delay: number; writes: number } {
  const data = new Map<string, unknown>();
  const wait = (ms: number) => (ms ? new Promise(r => setTimeout(r, ms)) : Promise.resolve());
  const b = {
    kind: 'memory' as const, data, fail: false, delay: 0, writes: 0,
    get: async (slot: Slot) => data.get(slot) ?? null,
    async put(entries: Partial<Record<Slot, unknown>>) {
      await wait(b.delay);
      if (b.fail) throw new Error(L('쓰기 실패', 'Write failed'));
      b.writes++;
      // 구조화 복제처럼 사본을 둔다(쓴 뒤 원본을 바꿔도 저장본은 그대로).
      for (const [k, v] of Object.entries(entries)) data.set(k, structuredClone(v));
    },
    remove: async (slots: Slot[]) => { for (const s of slots) data.delete(s); },
  };
  return b;
}

/** 저장 상태(화면 표시용). at: 마지막으로 저장에 성공한 때(ms). */
export type SaveState = 'idle' | 'saving' | 'saved' | 'failed' | 'blocked';
export interface SaveStatus { state: SaveState; at: number | null; error?: string }

/** 어디서 읽었는가: 본 저장, 백업, 비상 사본, (IndexedDB를 쓸 때) 지난번에 localStorage에 둔 저장·백업. */
export type SaveSource = 'main' | 'backup' | 'emergency' | 'local' | 'localBackup';

/**
 * 읽은 결과. recovered: 본 저장이 깨져 있어 다른 사본을 불렀다.
 * corrupt: 사본이 있지만 모두 읽을 수 없다. future: 더 새 버전의 게임이 만든 세이브(저장을 막는다).
 */
export type LoadResult =
  | { status: 'none' }
  | { status: 'ok'; data: SaveData; source: SaveSource; recovered: boolean; migrated: boolean }
  | { status: 'corrupt' }
  | { status: 'future' };

export class SaveStore {
  status: SaveStatus = { state: 'idle', at: null };
  /** 더 새 버전의 세이브가 있어 덮어쓰지 않는다. */
  blocked = false;
  private listeners = new Set<(s: SaveStatus) => void>();
  private running: Promise<boolean> | null = null;
  private pending: (() => SaveData | null) | null = null;

  constructor(readonly backend: SaveBackend, private readonly local: KeyValue | null) {}

  /** 브라우저를 닫아도 남는가(아니면 화면에 알린다). */
  get persistent() { return this.backend.kind !== 'memory'; }
  /** 지금 쓰고 있거나 쓸 것이 남았는가. */
  get busy() { return this.running !== null; }

  subscribe(fn: (s: SaveStatus) => void) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  private setStatus(s: SaveStatus) {
    this.status = s;
    for (const fn of [...this.listeners]) fn(s);
  }

  /** 비상 사본이 적힌 때(없거나 읽을 수 없으면 0). 검사 없이 시각만 본다. */
  private emergencyAt(): number {
    try {
      const at = (JSON.parse(this.local?.get(EMERGENCY_KEY) ?? 'null') as { savedAt?: unknown } | null)?.savedAt;
      return typeof at === 'number' ? at : 0;
    } catch {
      return 0;
    }
  }

  /**
   * IndexedDB를 쓰는데도 localStorage 저장소 칸을 함께 읽는다. 지난번에 IndexedDB가 늦거나 막혀 localStorage로
   * 저장했다면 그 진행이 거기에만 있기 때문이다(가장 새것을 고르므로 오래된 것은 고르지 않는다).
   */
  private localSlots(): { local: unknown; localBackup: unknown } {
    if (!this.local || this.backend.kind === 'localstorage') return { local: null, localBackup: null };
    return { local: this.local.get(LOCAL_PREFIX + 'main'), localBackup: this.local.get(LOCAL_PREFIX + 'backup') };
  }

  /** 본 저장·백업·비상 사본(과 localStorage 저장소 칸)을 읽어 검사를 통과한 가장 새것을 돌려준다. 예외를 던지지 않는다. */
  async load(): Promise<LoadResult> {
    const read = async (slot: Slot) => { try { return await this.backend.get(slot); } catch { return '{"broken":true}'; } };
    const other = this.localSlots();
    const found = {
      main: parseSave(await read('main')),
      backup: parseSave(await read('backup')),
      emergency: parseSave(this.local?.get(EMERGENCY_KEY) ?? null),
      local: parseSave(other.local),
      localBackup: parseSave(other.localBackup),
    };
    const all = Object.entries(found) as [SaveSource, (typeof found)['main']][];
    if (all.some(([, r]) => !r.ok && r.reason === 'future')) {
      this.blocked = true;
      this.setStatus({ state: 'blocked', at: null });
      return { status: 'future' };
    }
    let best: { source: SaveSource; data: SaveData; migrated: boolean } | null = null;
    for (const [source, r] of all) if (r.ok && (!best || r.data.savedAt > best.data.savedAt)) best = { source, data: r.data, migrated: r.migrated };
    if (!best) {
      const any = all.some(([, r]) => !r.ok && r.reason !== 'empty');
      if (!any) this.local?.remove(MARKER_KEY);
      return any ? { status: 'corrupt' } : { status: 'none' };
    }
    this.local?.set(MARKER_KEY, JSON.stringify(summarize(best.data)));
    this.setStatus({ state: 'saved', at: best.data.savedAt });
    const recovered = !found.main.ok && found.main.reason !== 'empty';
    return { status: 'ok', data: best.data, source: best.source, recovered, migrated: best.migrated };
  }

  /**
   * 저장한다. make는 실제로 쓰기 직전에 부른다(그때의 최신 상태). 쓰는 중이면 요청을 모아 끝난 뒤
   * 한 번만 더 쓴다. make가 null을 주면(쓰러졌다) 쓰지 않는다. 마지막 쓰기의 성공 여부를 돌려준다.
   */
  save(make: () => SaveData | null): Promise<boolean> {
    if (this.blocked) { this.setStatus({ ...this.status, state: 'blocked' }); return Promise.resolve(false); }
    this.pending = make;
    this.running ??= this.drain();
    return this.running;
  }

  private async drain(): Promise<boolean> {
    let ok = true;
    while (this.pending) {
      const make = this.pending;
      this.pending = null;
      ok = await this.writeOnce(make);
    }
    // 반복이 끝난 바로 그 순간에 비운다(그 사이에 들어온 요청이 새 drain을 시작하게).
    this.running = null;
    return ok;
  }

  private async writeOnce(make: () => SaveData | null): Promise<boolean> {
    let data: SaveData | null;
    try { data = make(); } catch { data = null; }
    if (!data) return false;
    // 검사를 통과하지 못한 것은 쓰지 않는다(기존 세이브를 지킨다).
    if (!parseSave(data).ok) { this.setStatus({ state: 'failed', at: this.status.at, error: L('저장할 내용이 올바르지 않다', 'The data to save is not valid') }); return false; }
    this.setStatus({ state: 'saving', at: this.status.at });
    try {
      let prev: unknown = null;
      try { prev = await this.backend.get('main'); } catch { prev = null; }
      const entries: Partial<Record<Slot, unknown>> = { main: data };
      // 직전 본 저장이 멀쩡하면 백업으로 옮긴다(깨진 것으로 좋은 백업을 덮지 않는다). 검사한 값을 적어
      // localStorage의 문자열을 다시 문자열로 감싸지 않게 한다.
      const before = parseSave(prev);
      if (before.ok) entries.backup = before.data;
      await this.backend.put(entries);
      // 비상 사본은 이 저장보다 오래되었을 때만 지운다. 쓰는 사이에 탭을 떠나 더 새 비상 사본이 적혔으면
      // 그대로 두고(다음에 읽을 때 그것을 고른다), 허브 요약도 그쪽을 따른다.
      if (this.emergencyAt() <= data.savedAt) {
        this.local?.set(MARKER_KEY, JSON.stringify(summarize(data)));
        this.local?.remove(EMERGENCY_KEY);
      }
      this.setStatus({ state: 'saved', at: data.savedAt });
      return true;
    } catch (e) {
      this.setStatus({ state: 'failed', at: this.status.at, error: e instanceof Error ? e.message : String(e) });
      return false;
    }
  }

  /**
   * 페이지를 닫을 때: localStorage에 곧바로 적는다(비동기 저장은 끝나지 못할 수 있다). 다음에 읽을 때
   * 본 저장보다 새것이면 이것을 고른다.
   */
  emergency(data: SaveData | null): boolean {
    if (this.blocked || !data || !this.local || !parseSave(data).ok) return false;
    const ok = this.local.set(EMERGENCY_KEY, JSON.stringify(data));
    if (ok) this.local.set(MARKER_KEY, JSON.stringify(summarize(data)));
    return ok;
  }

  /** 세이브를 모두 지운다(새 탐험·저장 지우기). 쓰는 중이면 끝난 뒤에 지운다. */
  async clear(): Promise<boolean> {
    this.pending = null;
    await this.running;
    try {
      await this.backend.remove(['main', 'backup']);
    } catch {
      return false;
    } finally {
      // localStorage 저장소 칸도 지운다(IndexedDB를 쓰는 지금도 load가 읽으므로, 남기면 지운 저장이 되살아난다).
      for (const k of [EMERGENCY_KEY, MARKER_KEY, LOCAL_PREFIX + 'main', LOCAL_PREFIX + 'backup']) this.local?.remove(k);
    }
    this.blocked = false;
    this.setStatus({ state: 'idle', at: null });
    return true;
  }
}

/** localStorage를 쓸 수 있는가(시크릿 모드·차단이면 false). */
function localWorks(): boolean {
  try {
    const k = `${LOCAL_PREFIX}probe`;
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

/** 이 브라우저에서 쓸 저장소를 연다: IndexedDB → localStorage → 메모리. */
export async function openSaveStore(): Promise<SaveStore> {
  const local = localWorks() ? browserLocal : null;
  try {
    return new SaveStore(await openIdbBackend(), local);
  } catch {
    return new SaveStore(local ? localBackend(local) : memoryBackend(), local);
  }
}
