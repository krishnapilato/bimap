import { readStored, store } from '../../shared/storage';
import { distance } from './measure';
import { LatLng } from './workspace-map';

/** Where the viewer last stood in Street View and which way they looked. */
export interface StreetViewMemory {
  pano: string;
  at: LatLng;
  heading: number;
  pitch: number;
  zoom: number;
}

const KEY = 'bimap-street-view';

/** Places this close are the same spot: the map centre settles a few centimetres off the viewer. */
const SAME_SPOT = 5;

export const sameSpot = (a: LatLng, b: LatLng) => distance(a, b) < SAME_SPOT;

/** The remembered view, or null when there is none or it does not have the expected shape. */
export function readMemory(): StreetViewMemory | null {
  return readStored(KEY, ({ pano, at, heading, pitch, zoom }) => {
    const { lat, lng } = (at ?? {}) as Record<string, unknown>;
    const number = (field: unknown): field is number => Number.isFinite(field);
    if (typeof pano !== 'string' || !pano || !number(lat) || !number(lng) || !number(heading) || !number(pitch) || !number(zoom)) return null;
    return { pano, at: { lat, lng }, heading, pitch, zoom };
  });
}

export const writeMemory = (memory: StreetViewMemory) => store(KEY, memory);
