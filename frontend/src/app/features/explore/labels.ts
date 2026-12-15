import { Issue, Scope } from '../../core/api';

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

/** "1228/00/00 ca - " is how ICCD writes "1228 ca": years without a day, and a span that can miss an end. */
export const periodLabel = (period: string) => [...new Set(period.replaceAll('/00', '').replace(/-(?=[IVX]+\b)/g, ' ').split(' - ').map((part) => part.replace(/^-|-$/, '').trim()))].filter(Boolean).join(' – ');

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

export const count = (value: number) => value.toLocaleString('en');
