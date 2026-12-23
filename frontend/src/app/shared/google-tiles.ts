import * as L from 'leaflet';

const SCALE = Math.min(2, Math.ceil(globalThis.devicePixelRatio));

export type GoogleLayer = 'roads' | 'street-view';

const LAYERS: Record<GoogleLayer, string> = {
  roads: 'lyrs=m',
  'street-view': 'lyrs=svv|cb_client:apiv3&style=50',
};

const url = (layer: string, scale: number) => `https://{s}.google.com/vt/${layer}&scale=${scale}&x={x}&y={y}&z={z}`;
const subdomains = ['mt0', 'mt1', 'mt2', 'mt3'];

export function googleTiles(layer: GoogleLayer): L.TileLayer {
  return L.tileLayer(url(LAYERS[layer], SCALE), {
    maxZoom: 20,
    // Tiles load when a zoom ends, not at each step of it, and a wider ring around the view makes panning seamless.
    updateWhenZooming: false,
    keepBuffer: 4,
    subdomains,
  });
}

/** The ground's one zoom level: a couple of dozen light tiles hold everything the map can show. */
const GROUND = 5;
/** The road map without its labels, roads and borders, which would show huge and blurred. */
const BARE = `${LAYERS.roads}&apistyle=${encodeURIComponent('s.e:l|p.v:off,s.t:3|p.v:off,s.t:1|p.v:off')}`;

/**
 * The same map from far away, stretched under the sharp one at every zoom: a place whose tiles
 * are still on their way shows soft land and sea instead of an empty square.
 */
export function groundTiles(centre: L.LatLng): L.TileLayer {
  const ground = L.tileLayer(url(BARE, 1), { minNativeZoom: GROUND, maxNativeZoom: GROUND, maxZoom: 20, zIndex: 0, updateWhenZooming: false, subdomains });
  // All of it from the start, not only what is in view: zooming out must find it there.
  return Object.assign(ground, {
    _getTiledPixelBounds(this: { _map: L.Map }) {
      const middle = this._map.project(centre, GROUND);
      const half = this._map.getSize().divideBy(2);
      return L.bounds(middle.subtract(half), middle.add(half));
    },
  });
}
