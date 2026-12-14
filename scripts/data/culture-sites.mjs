// Rebuilds frontend/public/culture/sites.geojson from the Ministry of Culture's places of
// culture (DBUnico), read from its public SPARQL endpoint.
// Usage: node scripts/data/culture-sites.mjs
import { writeFileSync } from 'node:fs';

const ENDPOINT = 'https://dati.cultura.gov.it/sparql';
const QUERY = `PREFIX geo: <http://www.w3.org/2003/01/geo/wgs84_pos#>
SELECT ?s ?name ?type ?lat ?long WHERE { GRAPH <http://dati.beniculturali.it/mibact/luoghi> {
  ?s a <http://dati.beniculturali.it/cis/CulturalInstituteOrSite> ;
     <http://dati.beniculturali.it/cis/institutionalCISName> ?name ;
     <http://purl.org/dc/elements/1.1/type> ?type ;
     geo:lat ?lat ; geo:long ?long } }`;

const kindOf = (type) => {
  if (type.startsWith('Museo')) return 'museum';
  if (type.includes('Archeolog') && !type.includes('Industriale')) return 'archaeology';
  if (/Archivio|Biblioteca/.test(type)) return 'library';
  if (/Chiesa|Villa|Architettura|Monumento|Parco o Giardino/.test(type)) return 'monument';
  return 'other';
};

const response = await fetch(`${ENDPOINT}?query=${encodeURIComponent(QUERY)}`, { headers: { Accept: 'application/sparql-results+json' } });
if (!response.ok) throw new Error(`SPARQL: ${response.status}`);
const { results } = await response.json();

const seen = new Set();
const features = [];
for (const { s, name, type, lat, long } of results.bindings) {
  const id = s.value.split('/').pop();
  const y = Number(lat.value);
  const x = Number(long.value);
  // Only once each, and only inside Italy's box, like every place on the map.
  if (seen.has(id) || !(y >= 35.2 && y <= 47.3 && x >= 6.4 && x <= 18.8)) continue;
  seen.add(id);
  features.push({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5] },
    properties: { id, name: name.value.trim(), type: type.value, kind: kindOf(type.value) },
  });
}

const out = new URL('../../frontend/public/culture/sites.geojson', import.meta.url);
writeFileSync(out, JSON.stringify({ type: 'FeatureCollection', features }));
console.log(`${features.length} places of culture written to ${out.pathname}`);
await import('./layer-counts.mjs');
