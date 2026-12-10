import { describeArea } from './asset-area';
import { GeoPolygon, SavedAsset } from './asset.models';

/** The popup lists this many assets; the download has them all. */
const LISTED = 8;

export interface AreaReportActions {
  select(asset: SavedAsset): void;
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

/** What a sketched area holds: its size, the saved assets inside it and a GeoJSON download. */
export function areaReport(area: GeoPolygon, inside: readonly SavedAsset[], actions: AreaReportActions): HTMLElement {
  const report = element('section', 'area-report');
  report.setAttribute('aria-label', 'Assets in this area');
  const count = inside.length === 1 ? '1 saved asset inside' : `${inside.length || 'No'} saved assets inside`;
  report.append(element('p', 'area-report-title', count), element('p', 'area-report-size', describeArea(area)));
  if (inside.length) {
    const list = element('ul', 'area-report-list');
    for (const asset of inside.slice(0, LISTED)) {
      const entry = button('area-report-asset', '', () => actions.select(asset));
      entry.title = asset.name;
      entry.append(element('span', 'area-report-name', asset.name), element('span', 'area-report-place', asset.municipality));
      list.append(element('li', ''));
      list.lastElementChild?.append(entry);
    }
    if (inside.length > LISTED) list.append(element('li', 'area-report-more', `and ${inside.length - LISTED} more in the download`));
    report.append(list);
  }
  report.append(button('btn btn-ghost btn-xs area-report-download', 'Download GeoJSON', () => actions.download()));
  return report;
}
