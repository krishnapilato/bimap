import { describePolygons, inPolygon, Point, Rings, round } from '../workspace/measure';
import { GeoArea, GeoPolygon, Place, SavedAsset } from './asset.models';

/** The polygon for a ring of points, closed and rounded to about ten centimetres. */
export function toPolygon(ring: readonly Point[]): GeoPolygon {
  const positions = ring.map(({ lat, lng }) => [round(lng), round(lat)]);
  const [first] = positions;
  const last = positions.at(-1);
  if (first && last && (first[0] !== last[0] || first[1] !== last[1])) positions.push([...first]);
  return { type: 'Polygon', coordinates: [positions] };
}

/** A GeoJSON ring as points, without repeating the first at the end. */
const points = (ring: readonly number[][]): Point[] => ring.slice(0, -1).map(([lng = 0, lat = 0]) => ({ lat, lng }));

/** The points of an area's outline, without repeating the first at the end. */
export function ringOf(area: GeoPolygon): Point[] {
  return points(area.coordinates[0] ?? []);
}

/** Every polygon of an area, each as its outer ring and its holes. */
function polygonsOf(area: GeoArea): Rings[] {
  const polygons = area.type === 'Polygon' ? [area.coordinates] : area.coordinates;
  return polygons.map((rings) => rings.map(points));
}

/** "1.24 ha · 480 m" for an area. */
export const describeArea = (area: GeoArea) => describePolygons(polygonsOf(area));

/** Whether a stored value has the shape of an area (the server checks the rest). */
export function isArea(value: unknown): value is GeoPolygon {
  if (!value || typeof value !== 'object') return false;
  const { type, coordinates } = value as Partial<GeoPolygon>;
  return type === 'Polygon' && Array.isArray(coordinates) && coordinates.length === 1
    && Array.isArray(coordinates[0]) && coordinates[0].every((point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite));
}

/** The items whose point lies inside an area. A box around the area rules most out cheaply. */
function within<T>(area: GeoArea, items: readonly T[], at: (item: T) => Point): T[] {
  const polygons = polygonsOf(area);
  const outer = polygons.flatMap(([ring = []]) => ring);
  const lats = outer.map(({ lat }) => lat);
  const lngs = outer.map(({ lng }) => lng);
  const [south, north, west, east] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  return items.filter((item) => {
    const point = at(item);
    return point.lat >= south && point.lat <= north && point.lng >= west && point.lng <= east && polygons.some((rings) => inPolygon(rings, point));
  });
}

/** The saved assets whose place lies inside an area. */
export const assetsIn = (area: GeoArea, assets: readonly SavedAsset[]) => within(area, assets, ({ latitude, longitude }) => ({ lat: latitude, lng: longitude }));

/** The places of culture inside an area. */
export const placesIn = (area: GeoArea, places: readonly Place[]) => within(area, places, ({ lat, lng }) => ({ lat, lng }));

/** An area with the assets and places of culture inside it as GeoJSON (RFC 7946), ready for QGIS or any GIS tool. */
export function areaGeoJson(area: GeoArea, assets: readonly SavedAsset[], name?: string, places: readonly Place[] = []): string {
  const outline = { type: 'Feature', geometry: area, properties: { kind: 'area', ...(name && { name }), area: describeArea(area) } };
  const features = assets.map(({ latitude, longitude, area: _, ...properties }) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [longitude, latitude] },
    properties: { kind: 'asset', ...properties },
  }));
  const culture = places.map(({ lat, lng, name: place, type }) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lng, lat] },
    properties: { kind: 'place of culture', name: place, type, source: 'Ministry of Culture' },
  }));
  return JSON.stringify({ type: 'FeatureCollection', features: [outline, ...features, ...culture] }, null, 2);
}
