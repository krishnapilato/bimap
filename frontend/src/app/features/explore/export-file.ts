import { FileType } from '../../core/api';

/** What a file made by the API holds, read from the file itself. */
export function contents(text: string, type: FileType): { records: number; columns: string[] } {
  if (type === 'text/csv') {
    // A quoted cell may hold a line break, which is not the end of a record.
    const [head = '', ...rows] = text.replace(/"[^"]*"/g, '').trimEnd().split('\n');
    return { records: rows.length, columns: head.trim().split(',') };
  }
  const { features } = JSON.parse(text) as GeoJSON.FeatureCollection;
  return { records: features.length, columns: Object.keys(features[0]?.properties ?? {}) };
}
