import { area, bearing, sight, describeCircle, describeRing, distance, formatArea, formatLength, perimeter } from './measure';

describe('Measure', () => {
  // About 100 m a side at Monza's latitude.
  const square = [
    { lat: 45.5800, lng: 9.2700 },
    { lat: 45.5800, lng: 9.271283 },
    { lat: 45.580899, lng: 9.271283 },
    { lat: 45.580899, lng: 9.2700 },
  ];

  it('measures distances like Leaflet does', () => {
    expect(distance({ lat: 45, lng: 9 }, { lat: 46, lng: 9 })).toBeCloseTo(111_195, -1);
  });

  it('measures a ring around and across', () => {
    expect(perimeter(square)).toBeCloseTo(400, -1);
    expect(area(square)).toBeGreaterThan(9_900);
    expect(area(square)).toBeLessThan(10_100);
    expect(area([...square].reverse())).toBeCloseTo(area(square), 3);
  });

  it('gives nothing for too few points', () => {
    expect(area(square.slice(0, 2))).toBe(0);
    expect(perimeter(square.slice(0, 1))).toBe(0);
  });

  it('picks a readable unit', () => {
    expect(formatArea(850)).toBe('850 m²');
    expect(formatArea(12_400)).toBe('1.24 ha');
    expect(formatArea(3_200_000)).toBe('3.2 km²');
    expect(formatLength(480.4)).toBe('480 m');
    expect(formatLength(1_250)).toBe('1.25 km');
  });

  it('describes rings and circles', () => {
    expect(describeRing(square)).toMatch(/^[\d,.]+ (m²|ha) · \d+ m$/);
    // Measured as the 64-sided polygon it is saved as, a hair under πr².
    expect(describeCircle({ lat: 45.58, lng: 9.27 }, 100)).toBe('3.14 ha · r 100 m');
  });
});

describe('Bearing', () => {
  it('points to the place from where the photograph was taken', () => {
    const square = { lat: 43.7696, lng: 11.2558 };
    expect(bearing({ lat: 43.7686, lng: 11.2558 }, square)).toBeCloseTo(0, 0);
    expect(bearing({ lat: 43.7696, lng: 11.2568 }, square)).toBeCloseTo(270, 0);
    expect(bearing({ lat: 43.7706, lng: 11.2558 }, square)).toBeCloseTo(180, 0);
  });
});

describe('Sight', () => {
  const street = { lat: 43.7686, lng: 11.2558 };
  const palace = { lat: 43.7696, lng: 11.2558 };

  it('looks at a point without guessing its size', () => {
    expect(sight(street, palace)).toEqual({ heading: expect.closeTo(0, 0) as number, pitch: 0 });
  });

  it('takes in a whole outline, centred on it', () => {
    const block: GeoJSON.Polygon = { type: 'Polygon', coordinates: [[[11.2556, 43.7695], [11.2562, 43.7695], [11.2562, 43.7697], [11.2556, 43.7697], [11.2556, 43.7695]]] };
    const { heading, angle } = sight(street, palace, block);
    expect(heading).toBeGreaterThan(0);
    expect(heading).toBeLessThan(15);
    expect(angle).toBeGreaterThan(20);
    expect(angle).toBeLessThan(45);
  });

  it('reads outlines in several pieces', () => {
    const pieces: GeoJSON.MultiPolygon = { type: 'MultiPolygon', coordinates: [[[[11.2556, 43.7695], [11.2558, 43.7695], [11.2558, 43.7697], [11.2556, 43.7695]]], [[[11.256, 43.7695], [11.2562, 43.7695], [11.2562, 43.7697], [11.256, 43.7695]]]] };
    expect(sight(street, palace, pieces).angle).toBeGreaterThan(20);
  });

  it('opens fully when the viewer stands inside the place', () => {
    const park: GeoJSON.Polygon = { type: 'Polygon', coordinates: [[[11.25, 43.76], [11.26, 43.76], [11.26, 43.77], [11.25, 43.77], [11.25, 43.76]]] };
    expect(sight({ lat: 43.765, lng: 11.255 }, palace, park).angle).toBeGreaterThan(300);
  });

  it('looks up at the middle of the nearest façade, and not from inside', () => {
    const block: GeoJSON.Polygon = { type: 'Polygon', coordinates: [[[11.2556, 43.7695], [11.2562, 43.7695], [11.2562, 43.7697], [11.2556, 43.7697], [11.2556, 43.7695]]] };
    const { pitch } = sight(street, palace, block, 20);
    expect(pitch).toBeGreaterThan(5);
    expect(pitch).toBeLessThan(15);
    expect(sight(street, palace, block).pitch).toBe(0);
    expect(sight({ lat: 43.7696, lng: 11.2559 }, palace, block, 20).pitch).toBe(0);
  });
});
