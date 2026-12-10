import { area, contains, describeCircle, describeRing, distance, formatArea, formatLength, perimeter } from './measure';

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

describe('Contains', () => {
  const square = [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 1, lng: 1 }, { lat: 1, lng: 0 }];
  const notch = [{ lat: 0, lng: 0 }, { lat: 0, lng: 2 }, { lat: 2, lng: 2 }, { lat: 2, lng: 0 }, { lat: 1, lng: 1 }];

  it('finds points inside and outside a ring', () => {
    expect(contains(square, { lat: 0.5, lng: 0.5 })).toBe(true);
    expect(contains(square, { lat: 1.5, lng: 0.5 })).toBe(false);
    expect(contains(square, { lat: 0.5, lng: -0.1 })).toBe(false);
  });

  it('follows a concave outline', () => {
    expect(contains(notch, { lat: 0.5, lng: 1 })).toBe(true);
    expect(contains(notch, { lat: 1.2, lng: 0.5 })).toBe(false);
  });
});
