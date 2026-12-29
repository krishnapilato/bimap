import * as L from 'leaflet';
import { still } from '../../shared/still';

/**
 * Italy, from Lampedusa to the Alps and from the French border to Otranto. The map
 * cannot be dragged past these edges: nearly every record of the catalogue is in Italy.
 */
export const ITALY = L.latLngBounds([35.2, 6.4], [47.3, 18.8]);

/** The farthest zoom shows a province whole: from farther away there is little to tell apart. */
export const ZOOM = { min: 9, max: 18 };

/** Keeps a value between two limits, or leaves it alone when they cross: the view is wider than Italy. */
const clamp = (value: number, min: number, max: number) => (min > max ? value : Math.min(Math.max(value, min), max));

/** The closest zoom the map can show. */
export const mapZoom = (zoom: number) => clamp(Math.round(zoom), ZOOM.min, ZOOM.max);

/** How fast a zoom closes in on its goal, per second; and how near counts as there. */
const PACE = 9;
const THERE = 0.004;
/** How near, in levels, the arrival is certain enough to ask for its tiles: the wheel turns no further. */
const NEAR = 0.2;
/** The longest step in time of one frame, in milliseconds. */
const FRAME = 32;
/** The wheel's own unit, in pixels, for one zoom level; lines, as Firefox counts, are a third of it. */
const NOTCH = 100;
/** How long the wheel rests before the zoom settles on a whole level, where the tiles are sharp. */
const REST = 120;

/** The parts of Leaflet that its own flights are made of. */
interface Moving extends L.Map {
  _flyToFrame?: number;
  _stop(): this;
  _moveStart(zoomChanged: boolean): this;
  _move(center: L.LatLng, zoom: number, data?: object, silent?: boolean): this;
  _moveEnd(zoomChanged: boolean): this;
  _limitCenter(center: L.LatLng, zoom: number, bounds: L.LatLngBounds): L.LatLng;
}

/**
 * Zooms the way smooth scrolling scrolls: the map runs after a goal that each turn of the wheel
 * or press of a button moves on, instead of playing one step after another. The point under the
 * pointer stays under it.
 */
class Glide {
  private goal: number | null = null;
  private loaded = 0;
  private last = 0;
  private point = L.point(0, 0);
  private place = L.latLng(0, 0);
  private rest = 0;

  constructor(private readonly map: Moving) {
    const element = map.getContainer();
    element.addEventListener('wheel', (event) => this.wheel(event), { passive: false });
    // A press takes the map where the zoom was going, so that a drag starts from a still map.
    element.addEventListener('pointerdown', () => this.land(), { capture: true });
    map.on('unload', () => clearTimeout(this.rest));
  }

  /** Where the zoom is going, or where it is. */
  get zoom(): number {
    return this.goal ?? this.map.getZoom();
  }

  to(zoom: number, point: L.Point): void {
    const { map } = this;
    const goal = clamp(zoom, ZOOM.min, ZOOM.max);
    if (goal === this.zoom) return;
    const starting = this.goal === null;
    if (starting) {
      map._stop();
      map._moveStart(true);
      this.last = performance.now();
      this.loaded = map.getZoom();
    }
    this.goal = goal;
    this.point = point;
    this.place = map.containerPointToLatLng(point);
    if (still()) {
      this.land();
      return;
    }
    this.load();
    if (starting) this.next();
  }

  /** Another movement has taken over. */
  forget(): void {
    this.goal = null;
    clearTimeout(this.rest);
  }

  private wheel(event: WheelEvent): void {
    event.preventDefault();
    if (!event.deltaY) return;
    const turn = clamp(-event.deltaY / (event.deltaMode ? 3 : NOTCH), -1, 1);
    this.to(this.zoom + turn, this.map.mouseEventToContainerPoint(event));
    clearTimeout(this.rest);
    this.rest = window.setTimeout(() => { this.to(turn > 0 ? Math.ceil(this.zoom - 0.1) : Math.floor(this.zoom + 0.1), this.point); }, REST);
  }

  private centre(zoom: number): L.LatLng {
    const { map } = this;
    const centre = map.unproject(map.project(this.place, zoom).subtract(this.point).add(map.getSize().divideBy(2)), zoom);
    return map._limitCenter(centre, zoom, ITALY);
  }

  /**
   * Asks for the tiles of the arrival shortly before getting there, by going there and back before
   * anything is painted. The levels passed on the way are never asked for.
   */
  private load(): void {
    const level = Math.round(this.zoom);
    if (level === this.loaded || Math.abs(level - this.map.getZoom()) > NEAR) return;
    this.loaded = level;
    const { map } = this;
    const [centre, zoom] = [map.getCenter(), map.getZoom()];
    map._move(this.centre(level), level)._move(centre, zoom, { flyTo: true });
  }

  // Kept where Leaflet keeps its own flights, so whatever stops those stops this.
  private next(): void {
    this.map._flyToFrame = L.Util.requestAnimFrame(() => this.step());
  }

  private step(): void {
    const { map, goal } = this;
    if (goal === null) return;
    const now = performance.now();
    // A late frame moves the map as one frame would, instead of jumping ahead.
    const left = (goal - map.getZoom()) * Math.exp((-PACE * Math.min(now - this.last, FRAME)) / 1000);
    this.last = now;
    if (Math.abs(left) > THERE) {
      // Without 'move', on which Leaflet would ask for tiles every other level on the way.
      map._move(this.centre(goal - left), goal - left, undefined, true).fire('zoom', { flyTo: true });
      this.load();
    } else if (Number.isInteger(goal)) {
      this.land();
      return;
    }
    this.next();
  }

  private land(): void {
    if (this.goal === null) return;
    const zoom = Math.round(this.goal);
    const centre = this.centre(zoom);
    this.map._stop();
    this.map._move(centre, zoom)._moveEnd(true);
  }
}

const glides = new WeakMap<L.Map, Glide>();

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
  // The buttons, the keyboard and a double click zoom through these.
  zoomIn(this: L.Map, levels = 1) {
    return this.setZoom((glides.get(this)?.zoom ?? this.getZoom()) + levels);
  },
  zoomOut(this: L.Map, levels = 1) {
    return this.setZoom((glides.get(this)?.zoom ?? this.getZoom()) - levels);
  },
  setZoom(this: L.Map, zoom: number) {
    return this.setZoomAround(this.getSize().divideBy(2), zoom);
  },
  setZoomAround(this: L.Map, around: L.Point | L.LatLng, zoom: number) {
    glides.get(this)?.to(Math.round(zoom), around instanceof L.Point ? around : this.latLngToContainerPoint(around));
    return this;
  },
  _stop(this: L.Map) {
    glides.get(this)?.forget();
    return (L.Map.prototype as Moving)._stop.call(this as Moving);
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
  const map = new BoundedMap(element, { attributionControl: false, minZoom: ZOOM.min, maxZoom: ZOOM.max, maxBounds: ITALY, maxBoundsViscosity: 1, scrollWheelZoom: false, layers });
  glides.set(map, new Glide(map as Moving));
  holdEdges(map);
  return map;
}
