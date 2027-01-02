import { Asset, Issue, Scope } from '../../core/api';

/** ICCD's categories in English; a new one shows as it is published. */
const CATEGORIES: Record<string, string> = {
  'case e palazzi': 'Houses and palaces',
  'luoghi di culto': 'Places of worship',
  altro: 'Other',
  monumenti: 'Monuments',
  'beni a uso funerario': 'Burial places',
  'ville e giardini': 'Villas and gardens',
  fortificazioni: 'Fortifications',
  'centri storici': 'Historic centres',
  'siti archeologici': 'Archaeological sites',
  'impianti produttivi': 'Industrial sites',
  infrastrutture: 'Infrastructure',
  'beni immateriali': 'Intangible heritage',
};

export const categoryLabel = (category: string) => CATEGORIES[category] ?? category;

/** Years before Christ are negative in the data, and never on the screen. */
export const yearLabel = (year: number) => (year < 0 ? `${(-year).toLocaleString('en', { useGrouping: 'min2' })} BC` : `${year}`);

/** A span of years that can miss an end; empty when it misses both. */
export function spanLabel(from: number | null, to: number | null): string {
  if (from !== null) return to === null ? `From ${yearLabel(from)}` : `${yearLabel(from)} – ${yearLabel(to)}`;
  return to === null ? '' : `To ${yearLabel(to)}`;
}

/** "1228/00/00 ca - " is how ICCD writes "1228 ca": years without a day, and a span that can miss an end. "(?) -701" is 701 BC. */
export const periodLabel = (period: string) => [...new Set(period.replace(/\(\?\) -(\d+)/g, '(?) $1 BC').replaceAll('/00', '').replace(/-(?=[IVX]+\b)/g, ' ').split(' - ').map((part) => part.replace(/^-|-$/, '').trim()))].filter(Boolean).join(' – ');

/** The same without days and months, to compare records at a glance. */
export const yearsLabel = (period: string) => periodLabel(period.replace(/(\d{3,4})\/\d\d\/\d\d/g, '$1'));

/** "palazzo-nobiliare" joins what a thing is and which sort of it. */
export const kindLabel = (kind: string) => kind.replace('-', ' ');

export const SCOPES: readonly [Scope, string][] = [['PLACES', 'Places'], ['OBJECTS', 'Objects'], ['ALL', 'All']];

export const ISSUES: Record<Issue, string> = {
  'outside-boundaries': "This point is outside Italy's land boundaries. It can be a mistake, or a wreck at sea.",
  'other-region': 'This point is in another region than the one declared. Some municipalities have changed region since.',
  'other-town': 'This point is away from the declared municipality.',
};

/** How far a position can be trusted, marked as it is drawn on the map; only ICCD's own outline is amber. */
export function positionLabel({ positionedBy, shape, osm }: Pick<Asset, 'positionedBy' | 'shape' | 'osm'>): { mark: string; what: string; how: string } {
  if (shape) return { mark: 'border border-lit bg-lit/20', what: 'Exact position', how: 'official ICCD outline' };
  if (osm) return { mark: 'border border-primary bg-primary/15', what: 'Building from OpenStreetMap', how: 'not the protected area' };
  if (positionedBy === 'georeferencing') return { mark: 'rounded-full bg-base-content/70', what: 'Exact position', how: 'point placed by the cataloguers' };
  const mark = 'rounded-full border border-dashed border-base-content/70';
  return positionedBy === 'geocoding' ? { mark, what: 'Approximate position', how: 'worked out from the address' } : { mark, what: 'Position not explained', how: 'the record does not say how it was found' };
}

/** Said where nothing is found: silence is the catalogue's, not the place's. */
export const SILENCE = { title: 'Here the catalogue does not know', text: 'It does not cover Italy evenly: no record does not mean no heritage.' };

export const count = (value: number) => value.toLocaleString('en');
