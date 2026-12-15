// Counts what each map layer holds, for the Layers panel. The other scripts run it after a rebuild.
// Usage: node scripts/data/layer-counts.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const data = new URL('../../frontend/public/', import.meta.url);
const count = (path) => JSON.parse(readFileSync(new URL(path, data), 'utf8')).features.length;
const regions = readdirSync(new URL('boundaries/municipalities/', data));

const counts = {
  regions: count('boundaries/regions.geojson'),
  provinces: count('boundaries/provinces.geojson'),
  municipalities: regions.reduce((total, file) => total + count(`boundaries/municipalities/${file}`), 0),
  sites: count('culture/sites.geojson'),
};
writeFileSync(new URL('../../frontend/src/app/features/workspace/layer-counts.json', import.meta.url), `${JSON.stringify(counts, null, 2)}\n`);
console.log(counts);
