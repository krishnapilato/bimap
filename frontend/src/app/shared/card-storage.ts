import { Dock, Edge } from './card-geometry';

/** What is remembered about a card between visits. */
export interface CardState { x: number; y: number; minimized: boolean; moved: boolean; dock: Dock }

const storageKey = (key: string) => `bimap-card:${key}`;
const isEdge = (value: unknown): value is Edge => value === 'start' || value === 'end' || value === null;

export function readCardState(key: string): CardState | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey(key)) ?? 'null');
    if (value && typeof value === 'object' && 'x' in value && 'y' in value && 'minimized' in value) {
      const { x, y, minimized } = value;
      const moved = 'moved' in value ? value.moved === true : true;
      const stored = 'dock' in value && value.dock && typeof value.dock === 'object' ? (value.dock as Partial<Dock>) : {};
      const dock = { x: isEdge(stored.x) ? stored.x : null, y: isEdge(stored.y) ? stored.y : null };
      if (Number.isFinite(x) && Number.isFinite(y) && typeof minimized === 'boolean') return { x: x as number, y: y as number, minimized, moved, dock };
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
