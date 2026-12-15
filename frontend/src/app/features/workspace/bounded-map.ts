import * as L from 'leaflet';

/**
 * Italy, from Lampedusa to the Alps and from the French border to Otranto. The map
 * cannot be dragged past these edges: nearly every record of the catalogue is in Italy.
 */
export const ITALY = L.latLngBounds([35.2, 6.4], [47.3, 18.8]);

export const ZOOM = { min: 6, max: 18 };

/** Keeps a value between two limits, or leaves it alone when they cross: the view is wider than Italy. */
const clamp = (value: number, min: number, max: number) => (min > max ? value : Math.min(Math.max(value, min), max));

/** The closest zoom the map can show. */
export const mapZoom = (zoom: number) => clamp(Math.round(zoom), ZOOM.min, ZOOM.max);

/**
 * A map whose pans stop at its edges. Leaflet's drag holds at maxBounds, but the glide
 * after a quick drag (inertia) does not: it overshoots and springs back, so repeated
 * flings throw the view about. Clamping every pan keeps the view inside, glide included.
 */
const BoundedMap = L.Map.extend({
  panBy(this: L.Map, offset: L.PointExpression, options?: L.PanOptions) {
    const size = this.getSize();
    const topLeft = this.latLngToContainerPoint(ITALY.getNorthWest());
    const bottomRight = this.latLngToContainerPoint(ITALY.getSouthEast());
    const { x, y } = L.point(offset);
    return L.Map.prototype.panBy.call(this, [clamp(x, topLeft.x, bottomRight.x - size.x), clamp(y, topLeft.y, bottomRight.y - size.y)], options);
  },
}) as unknown as new (element: HTMLElement, options?: L.MapOptions) => L.Map;

/**
 * Stops a drag at Italy's edges. Leaflet works out its own limit once, when a drag
 * starts, so a drag begun while the map is still gliding from the last one can slip
 * past the edge; this works it out again on every step instead.
 */
function holdEdges(map: L.Map): void {
  const draggable = (map.dragging as unknown as { _draggable?: L.Draggable & { _newPos?: L.Point } })._draggable;
  draggable?.on('predrag', () => {
    const position = draggable._newPos;
    if (!position) return;
    const size = map.getSize();
    const topLeft = map.latLngToLayerPoint(ITALY.getNorthWest());
    const bottomRight = map.latLngToLayerPoint(ITALY.getSouthEast());
    // The map pane sits at -position, so the view spans -position to -position + size.
    draggable._newPos = L.point(clamp(position.x, size.x - bottomRight.x, -topLeft.x), clamp(position.y, size.y - bottomRight.y, -topLeft.y));
  });
}

/** Creates a map of Italy that cannot be moved away from it. */
export function createMap(element: HTMLElement, layers: L.Layer[]): L.Map {
  const map = new BoundedMap(element, { attributionControl: false, minZoom: ZOOM.min, maxZoom: ZOOM.max, maxBounds: ITALY, maxBoundsViscosity: 1, layers });
  holdEdges(map);
  return map;
}
