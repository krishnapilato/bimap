/** A value kept as JSON in localStorage, or null when it is missing, unreadable or not what `parse` accepts. */
export function readStored<T>(key: string, parse: (value: Record<string, unknown>) => T | null): T | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return value && typeof value === 'object' ? parse(value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Keeps a value, or forgets it when given null. Blocked storage only means it is not remembered. */
export function store(key: string, value: object | null): void {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch { /* Nothing is remembered. */ }
}

/**
 * How long what is open or closed is remembered. A reload or a quick return finds the
 * screen as it was left; a new working day starts with every card out.
 */
const SESSION_MS = 12 * 60 * 60 * 1000;

const sessionKey = (name: string) => `bimap-session:${name}`;

/** A remembered yes or no, or null when there is none or it belongs to an earlier session. */
export function readSessionFlag(name: string, now = Date.now()): boolean | null {
  return readStored(sessionKey(name), ({ on, at }) =>
    typeof on === 'boolean' && typeof at === 'number' && now - at >= 0 && now - at < SESSION_MS ? on : null);
}

export function saveSessionFlag(name: string, on: boolean, now = Date.now()): void {
  store(sessionKey(name), { on, at: now });
}
