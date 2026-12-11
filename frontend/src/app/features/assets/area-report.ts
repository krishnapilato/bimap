import { describeArea } from './asset-area';
import { GeoArea, Place, SavedAsset } from './asset.models';

/** The popup lists this many assets, and as many places; the download has them all. */
const LISTED = 8;

/** A short word for each kind of place of culture, beside its name. */
const KINDS: Record<string, string> = { museum: 'Museum', archaeology: 'Archaeology', monument: 'Monument', library: 'Archive' };

export interface AreaReportActions {
  select(asset: SavedAsset): void;
  register(place: Place): void;
  download(): void;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  return Object.assign(document.createElement(tag), { className, textContent: text });
}

function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const control = element('button', className, text);
  control.type = 'button';
  control.addEventListener('click', onClick);
  return control;
}

/** A list of up to LISTED entries, each a button with a name and a note on the right. */
function entries<T>(items: readonly T[], label: (item: T) => [name: string, note: string], pick: (item: T) => void): HTMLUListElement {
  const list = element('ul', 'area-report-list');
  for (const item of items.slice(0, LISTED)) {
    const [name, note] = label(item);
    const entry = button('area-report-asset', '', () => pick(item));
    entry.title = name;
    entry.append(element('span', 'area-report-name', name), element('span', 'area-report-place', note));
    list.append(element('li', ''));
    list.lastElementChild?.append(entry);
  }
  if (items.length > LISTED) list.append(element('li', 'area-report-more', `and ${items.length - LISTED} more in the download`));
  return list;
}

/**
 * What an area holds: its name if it has one, its size, the saved assets inside it, the places
 * of culture inside it while their layer is on (a click starts an asset), and a GeoJSON download.
 */
export function areaReport(area: GeoArea, inside: readonly SavedAsset[], actions: AreaReportActions, name?: string, places: readonly Place[] = []): HTMLElement {
  const report = element('section', 'area-report');
  report.setAttribute('aria-label', 'Assets in this area');
  const count = inside.length === 1 ? '1 saved asset inside' : `${inside.length || 'No'} saved assets inside`;
  const size = describeArea(area);
  report.append(element('p', 'area-report-title', name ?? count), element('p', 'area-report-size', name ? `${count} · ${size}` : size));
  if (inside.length) report.append(entries(inside, (asset) => [asset.name, asset.municipality], (asset) => actions.select(asset)));
  if (places.length) {
    report.append(element('p', 'area-report-heading', places.length === 1 ? '1 place of culture' : `${places.length} places of culture`));
    report.append(entries(places, (place) => [place.name, KINDS[place.kind] ?? ''], (place) => actions.register(place)));
  }
  report.append(button('btn btn-ghost btn-xs area-report-download', 'Download GeoJSON', () => actions.download()));
  return report;
}

/** A place of culture: its name, what kind of place it is, and a button that makes it an asset. */
export function siteReport(name: string, type: string, register: () => void): HTMLElement {
  const report = element('section', 'area-report');
  report.setAttribute('aria-label', name);
  report.append(element('p', 'area-report-title', name), element('p', 'area-report-size', `${type} · Ministry of Culture`));
  report.append(button('btn btn-ghost btn-xs area-report-download', 'Register as asset', register));
  return report;
}
