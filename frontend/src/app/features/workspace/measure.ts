/** Earth's radius used by Leaflet's own distances, in metres. */
const RADIUS = 6_371_000;

export interface Point { lat: number; lng: number }

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** A drawn circle is kept as a polygon with this many sides: GeoJSON has no circles. */
const CIRCLE_SIDES = 64;

/** Coordinates are kept to six decimals, about ten centimetres. */
export const round = (value: number) => Math.round(value * 1e6) / 1e6;

/** A ring as it is saved, so what is shown and what is stored measure the same. */
export const rounded = (ring: readonly Point[]) => ring.map(({ lat, lng }) => ({ lat: round(lat), lng: round(lng) }));

/** Great-circle distance between two points, in metres. */
export function distance(a: Point, b: Point): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Each side of a ring, the last one closing it. */
function sides(ring: readonly Point[]): [Point, Point][] {
  return ring.map((point, i) => [point, ring[(i + 1) % ring.length] ?? point]);
}

/** Length of a ring, back to its first point, in metres. */
export function perimeter(ring: readonly Point[]): number {
  if (ring.length < 2) return 0;
  return sides(ring).reduce((total, [a, b]) => total + distance(a, b), 0);
}

/** Area enclosed by a ring on the sphere, in square metres. */
export function area(ring: readonly Point[]): number {
  if (ring.length < 3) return 0;
  const sum = sides(ring).reduce((total, [a, b]) => total + rad(b.lng - a.lng) * (2 + Math.sin(rad(a.lat)) + Math.sin(rad(b.lat))), 0);
  return Math.abs((sum * RADIUS * RADIUS) / 2);
}

const number = (value: number, digits: number) => value.toLocaleString('en', { maximumFractionDigits: digits });

/** "850 m²", "1.24 ha" or "3.2 km²". */
export function formatArea(squareMetres: number): string {
  if (squareMetres < 10_000) return `${number(squareMetres, 0)} m²`;
  if (squareMetres < 1_000_000) return `${number(squareMetres / 10_000, 2)} ha`;
  return `${number(squareMetres / 1_000_000, 2)} km²`;
}

/** The points of a circle on the Earth's surface, going round from north. */
export function circleRing(centre: Point, radius: number, sides = CIRCLE_SIDES): Point[] {
  const angle = radius / RADIUS;
  const lat = (centre.lat * Math.PI) / 180;
  const lng = (centre.lng * Math.PI) / 180;
  return Array.from({ length: sides }, (_, i) => {
    const bearing = (2 * Math.PI * i) / sides;
    const toLat = Math.asin(Math.sin(lat) * Math.cos(angle) + Math.cos(lat) * Math.sin(angle) * Math.cos(bearing));
    const toLng = lng + Math.atan2(Math.sin(bearing) * Math.sin(angle) * Math.cos(lat), Math.cos(angle) - Math.sin(lat) * Math.sin(toLat));
    return { lat: (toLat * 180) / Math.PI, lng: (toLng * 180) / Math.PI };
  });
}

/** "480 m" or "1.25 km". */
export function formatLength(metres: number): string {
  return metres < 1_000 ? `${number(metres, 0)} m` : `${number(metres / 1_000, 2)} km`;
}

/** What a drawn area measures, for the label beside it. */
export function describeRing(ring: readonly Point[]): string {
  return `${formatArea(area(ring))} · ${formatLength(perimeter(ring))}`;
}

/** A circle measured as the polygon it is saved as, with its radius. */
export function describeCircle(centre: Point, radius: number): string {
  return `${formatArea(area(rounded(circleRing(centre, radius))))} · r ${formatLength(radius)}`;
}

/** The compass direction from one point to another, in degrees from north. */
export function bearing(from: Point, to: Point): number {
  const [a, b, along] = [rad(from.lat), rad(to.lat), rad(to.lng - from.lng)];
  const y = Math.sin(along) * Math.cos(b);
  const x = Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(along);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** How much wider than an outline the view is, so its edges are not cut. */
const FRAME = 1.25;

/** Every corner of a GeoJSON geometry, as points. */
function corners(geometry: GeoJSON.Geometry): Point[] {
  if (geometry.type === 'GeometryCollection') return geometry.geometries.flatMap(corners);
  const flat = [geometry.coordinates].flat(Infinity) as number[];
  return Array.from({ length: flat.length / 2 }, (_, i) => ({ lng: flat[2 * i] ?? 0, lat: flat[2 * i + 1] ?? 0 }));
}

/** Looking up at the middle of a façade of this height, from this far away. */
function upTo(height: number | null | undefined, away: number): number {
  return height ? (Math.atan2(height / 2, away) * 180) / Math.PI : 0;
}

/**
 * Where to look from a point to see a place: its direction, with an outline the angle it fills, so the whole
 * of it is in view, and with a height how far up its façade is. Nothing missing from the data is guessed.
 */
export function sight(from: Point, place: Point, outline?: GeoJSON.Geometry | null, height?: number | null): { heading: number; angle?: number; pitch: number } {
  const toward = bearing(from, place);
  if (!outline) return { heading: toward, pitch: upTo(height, distance(from, place)) };
  const points = corners(outline);
  const turns = points.map((corner) => ((bearing(from, corner) - toward + 540) % 360) - 180);
  const [left, right] = [Math.min(...turns), Math.max(...turns)];
  const angle = (right - left) * FRAME;
  if (!Number.isFinite(angle)) return { heading: toward, pitch: 0 };
  // Corners all round mean the viewer stands inside: there is no façade to look up at.
  const pitch = right - left < 180 ? upTo(height, Math.min(...points.map((corner) => distance(from, corner)))) : 0;
  return { heading: (toward + (left + right) / 2 + 360) % 360, angle: Math.min(360, angle), pitch };
}
