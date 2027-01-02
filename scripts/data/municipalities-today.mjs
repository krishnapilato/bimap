// Writes, for each municipality of ISTAT's boundaries, the code and the name it has today: the boundaries
// come out once a year, but municipalities merge and change name all year long. boundaries.sh runs it.
// Usage: node scripts/data/municipalities-today.mjs 2026-01-01 path/to/today.csv
import { writeFileSync } from 'node:fs';

const [edition, out] = process.argv.slice(2);

/** A report of SITUAS, ISTAT's register of the territorial units. */
async function report(id, day) {
  const response = await fetch(`https://situas-servizi.istat.it/publish/reportspooljson?pfun=${id}&pdata=${day.split('-').reverse().join('/')}`);
  if (!response.ok) throw new Error(`SITUAS: ${response.status}`);
  return (await response.json()).resultset;
}

const today = new Date().toISOString().slice(0, 10);
const [before, now, changes] = await Promise.all([report(61, edition), report(61, today), report(129, today)]);

const into = new Map();
for (const change of changes) {
  if (!change.DESC_COD_VARIAZIONE.startsWith('ES-') || change.DATA_INIZIO_AMMINISTRATIVA.slice(0, 10) <= edition) continue;
  if (into.has(change.PRO_COM_T)) throw new Error(`${change.COMUNE} was divided: its new boundaries are not known.`);
  into.set(change.PRO_COM_T, change.PRO_COM_T_REL);
}

const names = new Map(now.map((town) => [town.PRO_COM_T, town.COMUNE]));
const rows = before.map(({ PRO_COM_T: old }) => {
  let code = old;
  while (into.has(code)) code = into.get(code);
  if (!names.has(code)) throw new Error(`${old} is not in ISTAT's list of today.`);
  return [old, code, names.get(code)];
});
const missing = new Set(names.keys()).difference(new Set(rows.map(([, code]) => code)));
if (missing.size) throw new Error(`No boundaries for ${[...missing].map((code) => names.get(code)).join(', ')}.`);

writeFileSync(out, ['OLD,CODE,NAME', ...rows.map(([old, code, name]) => `${old},${code},"${name}"`)].join('\n'));
console.log(`${before.length} municipalities on ${edition}, ${names.size} on ${today}`);
