import * as L from 'leaflet';
import { still } from '../../shared/still';
import { describeCircle, describeRing, Point, rounded } from './measure';

/** The tools a heritage survey needs: outline an area, edit it, move it, remove it. */
const TOOLS: L.PM.TOOLBAR_CONTROL_ORDER[] = ['drawPolygon', 'drawRectangle', 'drawCircle', 'editMode', 'dragMode', 'removalMode'];

const TIP: L.TooltipOptions = { direction: 'center', permanent: true };

/** What a drawn shape measures; nothing while it is still a point or a line. */
function describe(layer: L.Layer, cursor?: L.LatLng): string | null {
  if (layer instanceof L.Circle) return layer.getRadius() > 0 ? describeCircle(layer.getLatLng(), layer.getRadius()) : null;
  if (!(layer instanceof L.Polyline)) return null;
  const ring = (layer.getLatLngs().flat(2) as Point[]).concat(cursor ? [cursor] : []);
  return ring.length > 2 ? describeRing(rounded(ring)) : null;
}

/** Labels a finished shape with its area, and keeps the label right while it is edited. */
function label(layer: L.Layer): void {
  const update = () => {
    const text = describe(layer);
    if (text) layer.unbindTooltip().bindTooltip(text, TIP).openTooltip();
  };
  update();
  layer.on('pm:change pm:edit pm:dragend', update);
}

/** Lets a shape down on the map from `height`: its line thins, its shadow closes under it. */
function land(layer: L.Layer, height: number): void {
  if (still() || !(layer instanceof L.Path)) return;
  layer.getElement()?.animate([
    { strokeWidth: 2 + height, fillOpacity: 0.12 + height * 0.05, filter: `drop-shadow(${height}px ${height * 4}px ${height * 3}px rgb(0 0 0 / 0.45))` },
    { filter: 'drop-shadow(0 0 0 rgb(0 0 0 / 0))' },
  ], { duration: 250, easing: 'ease-out' });
}

/** A removed shape is already off the map: a copy fades in its place. */
function fade(map: L.Map, layer: L.Layer): void {
  const copy = layer instanceof L.Path ? layer.getElement()?.cloneNode() : null;
  if (still() || !(copy instanceof SVGElement)) return;
  copy.style.pointerEvents = 'none';
  map.getPane('overlayPane')?.querySelector('svg > g')?.append(copy);
  copy.animate({ opacity: 0 }, { duration: 200, easing: 'ease-out' }).onfinish = () => copy.remove();
}

/** Shows the area as it grows, just under the pointer. */
function measureWhileDrawing(map: L.Map): void {
  const tip = L.tooltip({ ...TIP, direction: 'bottom', offset: [0, 18] });
  let working: L.Layer | null = null;
  const follow = ({ latlng }: L.LeafletMouseEvent) => {
    if (!working) return;
    const text = describe(working, working instanceof L.Polygon ? undefined : latlng);
    if (text) tip.setContent(text).setLatLng(latlng).openOn(map);
    else tip.close();
  };
  map.on('pm:drawstart', ({ workingLayer }) => { working = workingLayer; map.on('mousemove', follow); });
  map.on('pm:drawend', () => { working = null; map.off('mousemove', follow); tip.close(); });
}

/** Drawing and editing tools (Leaflet-Geoman), loaded after the map so they stay out of the first download. */
export async function addDrawingTools(map: L.Map, drawn: (layer: L.Layer) => void): Promise<void> {
  if (!document.querySelector('link[href="leaflet-geoman.css"]')) {
    // The toolbar's stylesheet is built apart (angular.json) and only fetched here.
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'leaflet-geoman.css' }));
  }
  // Geoman hangs its tools on Leaflet's default export, not on the `L` namespace imported above.
  const [{ default: leaflet }] = await Promise.all([import('leaflet'), import('@geoman-io/leaflet-geoman-free')]);
  // A map made before Geoman hooked into Leaflet has no tools yet. L.PM.Map exists at
  // runtime but is missing from Geoman's types.
  if (!(map as { pm?: L.PM.PMMap }).pm) map.pm = new (leaflet.PM as unknown as { Map: new (map: L.Map) => L.PM.PMMap }).Map(map);
  // The tools touch only what was drawn with them (pmIgnore: false), never the pins.
  leaflet.PM.setOptIn(true);
  map.pm.addControls({
    position: 'topleft',
    drawMarker: false, drawCircleMarker: false, drawPolyline: false, drawText: false,
    cutPolygon: false, rotateMode: false,
  });
  map.pm.Toolbar.changeControlOrder(TOOLS);
  // Geoman names only the box around a button: screen readers need it on the button.
  for (const box of map.getContainer().querySelectorAll('.button-container[title]')) box.querySelector('a')?.setAttribute('aria-label', box.getAttribute('title') ?? '');
  // Shapes take their colours from the stylesheet (.drawn-shape, .drawn-line), like the saved areas.
  const line = { className: 'drawn-line', weight: 2, pmIgnore: false };
  map.pm.setGlobalOptions({ allowSelfIntersection: false, pathOptions: { ...line, className: 'drawn-shape' }, templineStyle: line, hintlineStyle: { ...line, dashArray: '4 6' } });
  measureWhileDrawing(map);
  map.on('pm:create', ({ layer }) => {
    label(layer);
    land(layer, 2);
    layer.on('pm:edit pm:dragend', () => land(layer, 1));
    drawn(layer);
  });
  map.on('pm:remove', ({ layer }) => fade(map, layer));
}
