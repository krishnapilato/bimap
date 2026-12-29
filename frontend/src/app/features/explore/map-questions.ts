import { effect, inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import * as L from 'leaflet';
import { firstValueFrom } from 'rxjs';
import { Api, Filter, Page, Summary } from '../../core/api';
import { apiError } from '../../shared/api-error';
import { CardRegistry } from '../../shared/card-registry';
import type { Level } from '../workspace/boundaries';
import { circleRing, describeRing, Point, round } from '../workspace/measure';
import { WorkspaceMap } from '../workspace/workspace-map';
import { ExploreState } from './explore-state';
import { count, SILENCE } from './labels';

/** A popup opens clear of the controls on the left and of the toolbar above. */
const POPUP: L.PopupOptions = { className: 'area-popup', minWidth: 220, maxWidth: 300, autoPanPaddingTopLeft: [64, 72], autoPanPaddingBottomRight: [16, 16] };
/** The popup lists this many records. */
const LISTED = 5;

const FIELDS: Record<Level, 'region' | 'province' | 'municipality'> = { regions: 'region', provinces: 'province', municipalities: 'municipality' };

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  return Object.assign(document.createElement(tag), { className, textContent: text });
}

function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const control = Object.assign(element('button', className, text), { type: 'button' });
  control.addEventListener('click', onClick);
  return control;
}

/** The outline of a drawn shape; a circle becomes a many-sided polygon. */
function ringOf(layer: L.Layer): Point[] {
  if (layer instanceof L.Circle) return circleRing(layer.getLatLng(), layer.getRadius());
  return layer instanceof L.Polygon ? (layer.getLatLngs() as L.LatLng[][]).flat() : [];
}

function polygonOf(ring: readonly Point[]): GeoJSON.Polygon {
  const positions = ring.map(({ lat, lng }) => [round(lng), round(lat)]);
  return { type: 'Polygon', coordinates: [positions.concat(positions.slice(0, 1))] };
}

/** Answers what the user asks on the map: what lies in a drawn area, in an ISTAT boundary, at a place of culture. */
@Injectable()
export class MapQuestions {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly cards = inject(CardRegistry);
  private readonly state = inject(ExploreState);
  private readonly workspace = inject(WorkspaceMap);
  /** The popup with an answer from the catalogue, which is true for the filters and the area it was asked with. */
  private answered: L.Popup | null = null;

  constructor() {
    effect(() => {
      this.state.filter();
      this.answered?.close();
    });
  }

  /** Listens to the map for as long as the workspace is open. */
  listen(): void {
    this.workspace.shapes.subscribe((layer) => this.area(layer));
    this.workspace.boundaries.subscribe(({ level, name, at }) => this.boundary(level, name, at));
    this.workspace.sites.subscribe(({ name, type, at }) => {
      const report = this.report(name, `${type} · Ministry of Culture`);
      this.open(L.popup(POPUP).setLatLng(at).setContent(report));
    });
  }

  /** A drawn area: its popup asks again each time it opens, as the area may have been edited. */
  private area(layer: L.Layer): void {
    const popup = L.popup(POPUP);
    layer.bindPopup(popup).on('popupopen', () => {
      const ring = ringOf(layer);
      const answer = firstValueFrom(this.api.within(polygonOf(ring), this.state.filter().scope));
      void this.fill(popup, describeRing(ring), answer);
    });
    layer.on('pm:edit pm:dragend', () => popup.close());
    layer.openPopup();
  }

  private boundary(level: Level, name: string, at: L.LatLng): void {
    const popup = L.popup(POPUP).setLatLng(at);
    this.open(popup);
    const blank: Filter = { ...this.state.filter(), region: '', province: '', municipality: '' };
    const filter: Filter = { ...blank, [FIELDS[level]]: name };
    const show = button('btn btn-sm mt-2 w-full', 'List them', () => {
      popup.close();
      this.state.spot.set(null);
      this.state.inView.set(false);
      this.state.update(filter);
      void this.router.navigate(['/explore']).then(() => this.cards.reopen('/explore'));
    });
    void this.fill(popup, name, firstValueFrom(this.api.search(filter, null, 0, LISTED)), show);
  }

  /** Writes the answer in the popup, or why there is none. */
  private async fill(popup: L.Popup, title: string, answer: Promise<Page>, action?: HTMLElement): Promise<void> {
    this.answered = popup;
    popup.setContent(this.report(title, 'Looking in the catalogue…'));
    try {
      const { total, items } = await answer;
      if (!total) {
        popup.setContent(this.silence(title));
        return;
      }
      const report = this.report(title, total === 1 ? '1 record' : `${count(total)} records`);
      if (items.length) report.append(this.list(items, total, popup));
      if (action) report.append(action);
      popup.setContent(report);
    } catch (error) {
      popup.setContent(this.report(title, apiError(error, 'The catalogue is not answering. Try again.')));
    }
  }

  private report(title: string, text: string): HTMLElement {
    const report = element('section', '');
    report.setAttribute('aria-label', 'Heritage in this area');
    report.append(element('p', 'm-0 font-semibold', title), element('p', 'm-0 mt-0.5 text-xs text-muted', text));
    return report;
  }

  private silence(title: string): HTMLElement {
    const report = this.report(title, '');
    report.lastElementChild?.remove();
    const said = element('div', 'comes mt-2');
    said.append(element('p', 'm-0 text-sm font-semibold', SILENCE.title), element('p', 'm-0 mt-0.5 text-xs text-muted', SILENCE.text));
    report.append(said);
    return report;
  }

  private list(items: readonly Summary[], total: number, popup: L.Popup): HTMLElement {
    const list = element('ul', '-mx-1.5 mt-1.5');
    for (const item of items.slice(0, LISTED)) {
      const entry = button('flex w-full justify-between gap-3 rounded-field px-1.5 py-1 text-start transition-colors hover:bg-white/60 focus-visible:bg-white/60', '', () => {
        popup.close();
        this.state.open(item);
        void this.router.navigate(['/explore'], { queryParams: { record: item.ref } });
      });
      entry.lang = 'it';
      entry.append(element('span', 'truncate first-letter:uppercase', item.name), element('span', 'shrink-0 text-xs text-muted', item.municipality ?? ''));
      const row = element('li', '');
      row.append(entry);
      list.append(row);
    }
    if (total > LISTED) list.append(element('li', 'px-1.5 py-1 text-xs text-muted', `and ${count(total - LISTED)} more`));
    return list;
  }

  private open(popup: L.Popup): void {
    const map = this.workspace.map();
    if (map) popup.openOn(map);
  }
}
