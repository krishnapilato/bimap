import { Dock, Edge } from './card-geometry';

/** Where a card was left, remembered between visits. */
export interface CardState { x: number; y: number; moved: boolean; dock: Dock }

const storageKey = (key: string) => `bimap-card:${key}`;
const isEdge = (value: unknown): value is Edge => value === 'start' || value === 'end' || value === null;

export function readCardState(key: string): CardState | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey(key)) ?? 'null');
    if (value && typeof value === 'object' && 'x' in value && 'y' in value) {
      const { x, y } = value;
      const moved = 'moved' in value ? value.moved === true : true;
      const stored = 'dock' in value && value.dock && typeof value.dock === 'object' ? (value.dock as Partial<Dock>) : {};
      const dock = { x: isEdge(stored.x) ? stored.x : null, y: isEdge(stored.y) ? stored.y : null };
      if (Number.isFinite(x) && Number.isFinite(y)) return { x: x as number, y: y as number, moved, dock };
    }
  } catch { /* Ignore unreadable or blocked storage. */ }
  return null;
}

export function saveCardState(key: string, state: CardState): void {
  try { localStorage.setItem(storageKey(key), JSON.stringify(state)); }
  catch { /* Blocked storage only means the position is not remembered. */ }
}

export function forgetCardState(key: string): void {
  try { localStorage.removeItem(storageKey(key)); }
  catch { /* Nothing was stored. */ }
}

/**
 * How long what is open or closed is remembered. A reload or a quick return finds the
 * screen as it was left; a new working day starts with every card out.
 */
const SESSION_MS = 12 * 60 * 60 * 1000;

const sessionKey = (name: string) => `bimap-session:${name}`;

/** A remembered yes or no, or null when there is none or it belongs to an earlier session. */
export function readSessionFlag(name: string, now = Date.now()): boolean | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(sessionKey(name)) ?? 'null');
    if (!value || typeof value !== 'object') return null;
    const { on, at } = value as Record<string, unknown>;
    return typeof on === 'boolean' && typeof at === 'number' && now - at >= 0 && now - at < SESSION_MS ? on : null;
  } catch {
    return null;
  }
}

export function saveSessionFlag(name: string, on: boolean, now = Date.now()): void {
  try { localStorage.setItem(sessionKey(name), JSON.stringify({ on, at: now })); }
  catch { /* Blocked storage only means it is not remembered. */ }
}
