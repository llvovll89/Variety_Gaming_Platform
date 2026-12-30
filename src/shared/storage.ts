const NAMESPACE = "arcade";

/** Namespaced localStorage key convention every game should follow, e.g. "arcade:hachuping-jump:flight-guide-v1". */
export function gameStorageKey(gameId: string, suffix: string): string {
  return `${NAMESPACE}:${gameId}:${suffix}`;
}

export function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** False when the browser refused the write (private mode, storage full, disabled). */
export function safeSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    // persistence is a nice-to-have; callers that care check the result
    return false;
  }
}

export function safeRemoveItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // blocked storage has nothing to remove
  }
}
