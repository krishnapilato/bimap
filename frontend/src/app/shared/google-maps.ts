import { readStored, store } from './storage';

declare const GOOGLE_MAPS_KEY: string;

/** The most Street View and 3D views a browser makes in a day: Google gives 5,000 of each a month, then bills them. */
export const VIEWS_PER_DAY = 10;
const VIEWS = 'bimap-google-views';

const viewsToday = () => readStored(VIEWS, ({ day, made }) => (day === new Date().toDateString() && typeof made === 'number' ? made : null)) ?? 0;

/** Stops before a view is made when the day's share is used. */
export function allowView(): void {
  if (viewsToday() >= VIEWS_PER_DAY) throw new Error(`You have opened today's ${VIEWS_PER_DAY} Street View and 3D views. They start again tomorrow.`);
}

/** Google bills a view when it is made, not for moving in it. */
export function countView(): void {
  store(VIEWS, { day: new Date().toDateString(), made: viewsToday() + 1 });
}

/** This build has no Google Maps key, so Street View and the 3D view cannot load at all. */
export class MissingKeyError extends Error {
  constructor() {
    super('This view needs a configured Google Maps API key.');
  }
}

let script: Promise<void> | undefined;

/** Loads the Google Maps script once; a failed load can be tried again. */
function loadGoogleMaps(): Promise<void> {
  if (!GOOGLE_MAPS_KEY.trim()) return Promise.reject(new MissingKeyError());
  script ??= new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => fail(), 15_000);
    const cleanup = () => {
      clearTimeout(timer);
      Reflect.deleteProperty(window, 'onGoogleMapsLoaded');
    };
    const fail = () => {
      cleanup();
      element.remove();
      reject(new Error('Google Maps could not load. Check your connection or API key.'));
    };
    Object.assign(window, { onGoogleMapsLoaded: () => { cleanup(); resolve(); } });
    const params = new URLSearchParams({ key: GOOGLE_MAPS_KEY, loading: 'async', callback: 'onGoogleMapsLoaded' });
    const element = Object.assign(document.createElement('script'), {
      src: `https://maps.googleapis.com/maps/api/js?${params}`,
      onerror: fail,
    });
    document.head.append(element);
  }).catch((error: unknown) => {
    script = undefined;
    throw error;
  });
  return script;
}

/**
 * Fetches the Street View and 3D code while the browser is idle, so those views open
 * sooner. Downloading the libraries creates no map, so it uses no quota.
 */
export function preloadGoogleMaps(): void {
  if (!GOOGLE_MAPS_KEY.trim()) return;
  const preload = () => void loadStreetView().then(() => loadMaps3d()).catch(() => undefined);
  if ('requestIdleCallback' in globalThis) requestIdleCallback(preload, { timeout: 4000 });
  else setTimeout(preload, 2000);
}

export async function loadStreetView(): Promise<google.maps.StreetViewLibrary> {
  await loadGoogleMaps();
  return google.maps.importLibrary('streetView');
}

export async function loadMaps3d(): Promise<google.maps.Maps3DLibrary> {
  await loadGoogleMaps();
  return google.maps.importLibrary('maps3d');
}
