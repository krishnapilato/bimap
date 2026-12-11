import { describePolygons, inPolygon, Point, Rings, round } from '../workspace/measure';
import { GeoArea, GeoPolygon, SavedAsset } from './asset.models';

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

/** The saved assets whose place lies inside an area. */
export function assetsIn(area: GeoArea, assets: readonly SavedAsset[]): SavedAsset[] {
  const polygons = polygonsOf(area);
  return assets.filter((asset) => polygons.some((rings) => inPolygon(rings, { lat: asset.latitude, lng: asset.longitude })));
}

/** An area and the assets inside it as GeoJSON (RFC 7946), ready for QGIS or any GIS tool. */
export function areaGeoJson(area: GeoArea, assets: readonly SavedAsset[], name?: string): string {
  const outline = { type: 'Feature', geometry: area, properties: { kind: 'area', ...(name && { name }), area: describeArea(area) } };
  const features = assets.map(({ latitude, longitude, area: _, ...properties }) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [longitude, latitude] },
    properties: { kind: 'asset', ...properties },
  }));
  return JSON.stringify({ type: 'FeatureCollection', features: [outline, ...features] }, null, 2);
}
