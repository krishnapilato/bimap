
import { area, circleRing, distance } from '../workspace/measure';
import { areaGeoJson, assetsIn, describeArea, isArea, placesIn, ringOf, toPolygon } from './asset-area';
import { GeoMultiPolygon } from './asset.models';

describe('Asset area', () => {
  const ring = [
    { lat: 44.637, lng: 8.585 },
    { lat: 44.637, lng: 8.586 },
    { lat: 44.638, lng: 8.586 },
    { lat: 44.638, lng: 8.585 },
  ];

  it('closes the ring and writes longitude first, as GeoJSON does', () => {
    const polygon = toPolygon(ring);
    expect(polygon.type).toBe('Polygon');
    expect(polygon.coordinates[0]).toHaveLength(5);
    expect(polygon.coordinates[0]?.[0]).toEqual([8.585, 44.637]);
    expect(polygon.coordinates[0]?.at(-1)).toEqual([8.585, 44.637]);
    expect(toPolygon([...ring, { lat: 44.637, lng: 8.585 }]).coordinates[0]).toHaveLength(5);
    expect(ringOf(polygon)).toEqual(ring);
  });

  it('rounds to six decimals', () => {
    expect(toPolygon([{ lat: 44.1234567891, lng: 8.9876543219 }]).coordinates[0]?.[0]).toEqual([8.987654, 44.123457]);
  });

  it('turns a circle into a 64-sided polygon of the same size', () => {
    const centre = { lat: 45.58, lng: 9.27 };
    const points = circleRing(centre, 100);
    expect(points).toHaveLength(64);
    for (const point of points) expect(distance(centre, point)).toBeCloseTo(100, 3);
    expect(area(points) / (Math.PI * 100 * 100)).toBeGreaterThan(0.99);
  });

  it('describes an area and recognises a stored one', () => {
    const polygon = toPolygon(ring);
    expect(describeArea(polygon)).toMatch(/^[\d,.]+ (m²|ha) · \d+ m$/);
    expect(isArea(polygon)).toBe(true);
    expect(isArea({ type: 'Point', coordinates: [8, 44] })).toBe(false);
    expect(isArea({ type: 'Polygon', coordinates: [[[8, 'x']]] })).toBe(false);
    expect(isArea(null)).toBe(false);
  });
});

describe('Assets in an area', () => {
  const square = toPolygon([{ lat: 44.91, lng: 8.61 }, { lat: 44.91, lng: 8.62 }, { lat: 44.92, lng: 8.62 }, { lat: 44.92, lng: 8.61 }]);
  const asset = (id: number, latitude: number, longitude: number) =>
    ({ id, region: 'Piemonte', province: 'Alessandria', municipality: 'Alessandria', address: 'via Roma', name: `Asset ${id}`, istatCode: '006003', latitude, longitude, number: 1, goodID: id, area: null });
  const assets = [asset(1, 44.915, 8.615), asset(2, 44.95, 8.615)];

  it('keeps only the assets inside', () => {
    expect(assetsIn(square, assets).map(({ id }) => id)).toEqual([1]);
  });

  it('writes the area and its assets as a GeoJSON feature collection', () => {
    const collection = JSON.parse(areaGeoJson(square, assetsIn(square, assets))) as { type: string; features: { geometry: { type: string; coordinates: unknown }; properties: Record<string, unknown> }[] };
    expect(collection.type).toBe('FeatureCollection');
    expect(collection.features.map(({ geometry }) => geometry.type)).toEqual(['Polygon', 'Point']);
    expect(collection.features[1]?.geometry.coordinates).toEqual([8.615, 44.915]);
    expect(collection.features[1]?.properties).toMatchObject({ kind: 'asset', name: 'Asset 1', goodID: 1 });
    expect(collection.features[1]?.properties).not.toHaveProperty('area');
  });

  it('looks inside every polygon of a boundary, but not in its holes', () => {
    const box = (south: number, west: number, size: number) => [[west, south], [west + size, south], [west + size, south + size], [west, south + size], [west, south]];
    const boundary: GeoMultiPolygon = { type: 'MultiPolygon', coordinates: [[box(44.9, 8.6, 0.03), box(44.914, 8.614, 0.002)], [box(44.94, 8.61, 0.02)]] };
    expect(assetsIn(boundary, [asset(1, 44.915, 8.615), asset(2, 44.95, 8.615), asset(3, 44.905, 8.605), asset(4, 45.5, 9)]).map(({ id }) => id)).toEqual([2, 3]);
    expect(describeArea(boundary)).toMatch(/km² · /);
  });

  it('names a boundary in its GeoJSON', () => {
    const collection = JSON.parse(areaGeoJson(square, [], 'Alessandria')) as { features: { properties: Record<string, unknown> }[] };
    expect(collection.features[0]?.properties).toMatchObject({ kind: 'area', name: 'Alessandria' });
  });

  it('finds the places of culture inside and adds them to the GeoJSON', () => {
    const museum = { name: 'Museo civico', type: 'Museo, Galleria e/o raccolta', kind: 'museum', lat: 44.915, lng: 8.615 };
    const far = { ...museum, name: 'Far away', lat: 45.5 };
    const inside = placesIn(square, [museum, far]);
    expect(inside.map(({ name }) => name)).toEqual(['Museo civico']);
    const collection = JSON.parse(areaGeoJson(square, [], undefined, inside)) as { features: { geometry: { coordinates: unknown }; properties: Record<string, unknown> }[] };
    expect(collection.features[1]?.geometry.coordinates).toEqual([8.615, 44.915]);
    expect(collection.features[1]?.properties).toMatchObject({ kind: 'place of culture', name: 'Museo civico', source: 'Ministry of Culture' });
  });
});
