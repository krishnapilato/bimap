import { periodLabel, positionLabel, spanLabel, yearLabel, yearsLabel } from './labels';

describe('Period', () => {
  it.each([
    ['1898/00/00 ca - 1898/00/00 ca', '1898 ca'],
    ['1208 -', '1208'],
    ['Fine XV - Fine-XV', 'Fine XV'],
    ['- 1913/00/00 ante', '1913 ante'],
    ['1177/01/01 - 1744/12/31', '1177/01/01 – 1744/12/31'],
    ['sec. XII - sec. XVII', 'sec. XII – sec. XVII'],
    ['(?) -701 - (?) -500', '(?) 701 BC – (?) 500 BC'],
  ])('reads %s', (published, label) => {
    expect(periodLabel(published)).toBe(label);
  });

  it('keeps only the years in the table', () => {
    expect(yearsLabel('1619/01/01 ca - 1898/12/31')).toBe('1619 ca – 1898');
    expect(yearsLabel('1921/01/28 post - 1921/10/04')).toBe('1921 post – 1921');
  });
});

describe('Years', () => {
  it.each([[1500, '1500'], [0, '0'], [-5, '5 BC'], [-1200, '1200 BC'], [-2000000, '2,000,000 BC']])('says %i as %s', (year, label) => {
    expect(yearLabel(year)).toBe(label);
  });

  it('says a span, or the end it has', () => {
    expect(spanLabel(-5, 1500)).toBe('5 BC – 1500');
    expect(spanLabel(-5, null)).toBe('From 5 BC');
    expect(spanLabel(null, -5)).toBe('To 5 BC');
    expect(spanLabel(null, null)).toBe('');
  });
});

describe('Position', () => {
  const shape: GeoJSON.Point = { type: 'Point', coordinates: [13, 45] };

  it.each([
    [{ positionedBy: 'outline', shape, osm: null }, 'Exact position', 'official ICCD outline', 'lit'],
    [{ positionedBy: 'geocoding', shape: null, osm: null }, 'Approximate position', 'worked out from the address', 'dashed'],
    [{ positionedBy: 'georeferencing', shape: null, osm: 'way/1' }, 'Building from OpenStreetMap', 'not the protected area', 'primary'],
    [{ positionedBy: 'georeferencing', shape: null, osm: null }, 'Exact position', 'point placed by the cataloguers', 'base-content'],
    [{ positionedBy: null, shape: null, osm: null }, 'Position not explained', 'the record does not say how it was found', 'dashed'],
  ])('of %o', (record, what, how, mark) => {
    expect(positionLabel(record)).toEqual({ what, how, mark: expect.stringContaining(mark) as string });
  });

  it('keeps amber for the outline ICCD drew', () => {
    expect(positionLabel({ positionedBy: 'georeferencing', shape: null, osm: 'way/1' }).mark).not.toContain('lit');
  });
});
