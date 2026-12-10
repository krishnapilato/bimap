/** Earth's radius used by Leaflet's own distances, in metres. */
const RADIUS = 6_371_000;

export interface Point { lat: number; lng: number }

const rad = (degrees: number) => (degrees * Math.PI) / 180;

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

/** "480 m" or "1.25 km". */
export function formatLength(metres: number): string {
  return metres < 1_000 ? `${number(metres, 0)} m` : `${number(metres / 1_000, 2)} km`;
}

/** What a drawn area measures, for the label beside it. */
export function describeRing(ring: readonly Point[]): string {
  return `${formatArea(area(ring))} · ${formatLength(perimeter(ring))}`;
}

export function describeCircle(radius: number): string {
  return `${formatArea(Math.PI * radius * radius)} · r ${formatLength(radius)}`;
}

/** Whether a point lies inside a ring (ray casting; fine for areas a few kilometres across). */
export function contains(ring: readonly Point[], point: Point): boolean {
  let inside = false;
  for (const [a, b] of sides(ring)) {
    const crosses = a.lat > point.lat !== b.lat > point.lat;
    if (crosses && point.lng < ((b.lng - a.lng) * (point.lat - a.lat)) / (b.lat - a.lat) + a.lng) inside = !inside;
  }
  return inside;
}
