import { contains, describeRing, Point } from '../workspace/measure';
import { GeoPolygon, SavedAsset } from './asset.models';

/** A drawn circle is kept as a polygon with this many sides: GeoJSON has no circles. */
const CIRCLE_SIDES = 64;

const EARTH = 6_371_000;

const round = (value: number) => Math.round(value * 1e6) / 1e6;

/** The polygon for a ring of points, closed and rounded to about ten centimetres. */
export function toPolygon(ring: readonly Point[]): GeoPolygon {
  const positions = ring.map(({ lat, lng }) => [round(lng), round(lat)]);
  const [first] = positions;
  const last = positions.at(-1);
  if (first && last && (first[0] !== last[0] || first[1] !== last[1])) positions.push([...first]);
  return { type: 'Polygon', coordinates: [positions] };
}

/** The points of an area's outline, without repeating the first at the end. */
export function ringOf(area: GeoPolygon): Point[] {
  return (area.coordinates[0] ?? []).slice(0, -1).map(([lng = 0, lat = 0]) => ({ lat, lng }));
}

/** The points of a circle on the Earth's surface, going round from north. */
export function circleRing(centre: Point, radius: number, sides = CIRCLE_SIDES): Point[] {
  const angle = radius / EARTH;
  const lat = (centre.lat * Math.PI) / 180;
  const lng = (centre.lng * Math.PI) / 180;
  return Array.from({ length: sides }, (_, i) => {
    const bearing = (2 * Math.PI * i) / sides;
    const toLat = Math.asin(Math.sin(lat) * Math.cos(angle) + Math.cos(lat) * Math.sin(angle) * Math.cos(bearing));
    const toLng = lng + Math.atan2(Math.sin(bearing) * Math.sin(angle) * Math.cos(lat), Math.cos(angle) - Math.sin(lat) * Math.sin(toLat));
    return { lat: (toLat * 180) / Math.PI, lng: (toLng * 180) / Math.PI };
  });
}

/** "1.24 ha · 480 m" for an area. */
export const describeArea = (area: GeoPolygon) => describeRing(ringOf(area));

/** Whether a stored value has the shape of an area (the server checks the rest). */
export function isArea(value: unknown): value is GeoPolygon {
  if (!value || typeof value !== 'object') return false;
  const { type, coordinates } = value as Partial<GeoPolygon>;
  return type === 'Polygon' && Array.isArray(coordinates) && coordinates.length === 1
    && Array.isArray(coordinates[0]) && coordinates[0].every((point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite));
}

/** The saved assets whose place lies inside an area. */
export function assetsIn(area: GeoPolygon, assets: readonly SavedAsset[]): SavedAsset[] {
  const ring = ringOf(area);
  return assets.filter((asset) => contains(ring, { lat: asset.latitude, lng: asset.longitude }));
}

/** An area and the assets inside it as GeoJSON (RFC 7946), ready for QGIS or any GIS tool. */
export function areaGeoJson(area: GeoPolygon, assets: readonly SavedAsset[]): string {
  const outline = { type: 'Feature', geometry: area, properties: { kind: 'area', area: describeArea(area) } };
  const points = assets.map(({ latitude, longitude, area: _, ...properties }) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [longitude, latitude] },
    properties: { kind: 'asset', ...properties },
  }));
  return JSON.stringify({ type: 'FeatureCollection', features: [outline, ...points] }, null, 2);
}
