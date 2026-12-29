import { contents } from './export-file';

describe('contents', () => {
  it('counts the records of a CSV, whatever its cells hold', () => {
    const file = 'ref,name,kind\n1,"Torre, detta ""la\nGrossa""",torre\n2,Pieve,\n';
    expect(contents(file, 'text/csv')).toEqual({ records: 2, columns: ['ref', 'name', 'kind'] });
    expect(contents('ref,name\n', 'text/csv').records).toBe(0);
  });

  it('counts the features of a GeoJSON', () => {
    const feature = { type: 'Feature', geometry: { type: 'Point', coordinates: [9, 45] }, properties: { ref: '1', name: 'Torre' } };
    expect(contents(JSON.stringify({ type: 'FeatureCollection', features: [feature, feature] }), 'application/geo+json')).toEqual({ records: 2, columns: ['ref', 'name'] });
    expect(contents('{"type":"FeatureCollection","features":[]}', 'application/geo+json')).toEqual({ records: 0, columns: [] });
  });
});
