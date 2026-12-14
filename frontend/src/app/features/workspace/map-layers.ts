import { Component, effect, inject, Injectable, signal } from '@angular/core';
import * as L from 'leaflet';
import { readSessionFlag, saveSessionFlag } from '../../shared/storage';
import type { Place } from '../assets/asset.models';
import { ToastService } from '../../shared/toast.service';
import type { Boundaries, Level } from './boundaries';
import type { CultureSites } from './culture-sites';
import counts from './layer-counts.json';
import { WorkspaceMap } from './workspace-map';

/** A map layer: an ISTAT boundary level, or the Ministry of Culture's places of culture. */
type MapLayer = Level | 'sites';

interface LayerOption {
  level: MapLayer;
  label: string;
  /** The line or dot the map draws it with (see boundaries.ts and culture-sites.ts). */
  key: string;
  note?: string;
}

/** The layers by who publishes them; the boundaries go from the largest to the smallest. */
const GROUPS: readonly { title: string; layers: readonly LayerOption[] }[] = [
  {
    title: 'ISTAT boundaries',
    layers: [
      { level: 'regions', label: 'Regions', key: 'w-6 border-t-2 border-primary/60' },
      { level: 'provinces', label: 'Provinces', key: 'w-6 border-t border-dashed border-primary/45' },
      { level: 'municipalities', label: 'Municipalities', key: 'w-6 border-t border-primary/35', note: 'when zoomed in' },
    ],
  },
  {
    title: 'Culture places',
    layers: [{ level: 'sites', label: 'Museums and sites', key: 'mx-2 size-2 rounded-full border-[1.5px] border-zinc-600 bg-white' }],
  },
];
const LAYERS = GROUPS.flatMap(({ layers }) => layers);

/** The layers left on, remembered like the cards. */
const readLayers = () => new Set(LAYERS.filter(({ level }) => readSessionFlag(`layer-${level}`)).map(({ level }) => level));

const link = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;

/** Google's own grey logo for map attribution, served by Google as its Maps library does. */
const GOOGLE_LOGO = '<img class="google-logo" src="https://maps.gstatic.com/mapfiles/api-3/images/google_gray.svg" alt="Google" width="40" height="13" />';

/** The app, then the map data's owner, in the map's bottom-right credits. */
const CREDITS = `BiMap · ${link('https://www.google.com/maps', GOOGLE_LOGO)}`;

/** The credits, with the owners of the layers on the map added after Google's. */
function credits(layers: ReadonlySet<MapLayer>): string {
  const istat = [...layers].some((layer) => layer !== 'sites') ? ` · ${link('https://www.istat.it/', 'ISTAT')}` : '';
  const culture = layers.has('sites') ? ` · ${link('https://dati.cultura.gov.it/', 'MiC')}` : '';
  return CREDITS + istat + culture;
}

/**
 * The open-data layers over the map and the credits that name their owners. Each layer
 * loads the first time it is turned on, and follows its switch after that.
 */
@Injectable()
export class MapLayers {
  private readonly workspace = inject(WorkspaceMap);
  private readonly toast = inject(ToastService);
  /** The layers shown on the map. */
  readonly shown = signal<ReadonlySet<MapLayer>>(readLayers());
  /** The places of culture on the map, for the area reports; none while the layer is off. */
  readonly places = signal<readonly Place[]>([]);
  /** The map's credits; the workspace adds them to the map. */
  readonly credits = L.control.attribution({ prefix: false });
  private shownCredits = CREDITS;
  private boundaries?: Promise<Boundaries>;
  private sites?: Promise<CultureSites>;

  constructor() {
    effect(() => {
      const layers = this.shown();
      for (const { level } of LAYERS) saveSessionFlag(`layer-${level}`, layers.has(level));
      this.credits.removeAttribution(this.shownCredits);
      this.shownCredits = credits(layers);
      this.credits.addAttribution(this.shownCredits);
      const map = this.workspace.map();
      if (map) this.draw(map, layers);
    });
  }

  toggle(level: MapLayer): void {
    this.shown.update((layers) => {
      const next = new Set(layers);
      if (!next.delete(level)) next.add(level);
      return next;
    });
  }

  private draw(map: L.Map, layers: ReadonlySet<MapLayer>): void {
    const levels = new Set([...layers].filter((layer) => layer !== 'sites'));
    if (levels.size || this.boundaries) {
      this.boundaries ??= import('./boundaries').then(({ Boundaries }) => new Boundaries(map, (...pick) => this.workspace.boundaries.emit(...pick)));
      this.boundaries.then((boundaries) => boundaries.show(levels)).catch(() => this.failed([...levels], 'the boundaries'));
    }
    if (layers.has('sites') || this.sites) {
      this.sites ??= import('./culture-sites').then(({ CultureSites }) => new CultureSites(map, (...pick) => this.workspace.sites.emit(...pick)));
      this.sites.then((sites) => sites.show(layers.has('sites'))).then((places) => this.places.set(places)).catch(() => this.failed(['sites'], 'the places of culture'));
    }
  }

  /** Turns off layers that could not load, and says so. */
  private failed(layers: readonly MapLayer[], what: string): void {
    this.shown.update((shown) => new Set([...shown].filter((layer) => !layers.includes(layer))));
    this.toast.show(`Could not load ${what}. Try again.`);
  }
}

/** The switches of the map layers, with a legend line for each. */
@Component({
  selector: 'app-layers-panel',
  template: `
    @for (group of groups; track group.title) {
      <fieldset class="not-first:mt-3 not-first:border-t not-first:border-black/5 not-first:pt-3">
        <legend class="float-left mb-1 w-full text-sm font-semibold">{{ group.title }}</legend>
        @for (layer of group.layers; track layer.level) {
          <label class="clear-both -mx-2 flex cursor-pointer items-center gap-3 rounded-field px-2 py-1.5 text-sm transition-colors hover:bg-white/50">
            <span [class]="layer.key" aria-hidden="true"></span>
            <span class="flex-1">
              {{ layer.label }} <span class="text-base-content/50">{{ count(layer.level) }}</span>
              @if (layer.note) {
                <span class="block text-xs text-base-content/60">{{ layer.note }}</span>
              }
            </span>
            <input type="checkbox" class="toggle toggle-sm" [checked]="layers.shown().has(layer.level)" (change)="layers.toggle(layer.level)" />
          </label>
        }
      </fieldset>
    }
  `,
})
export class LayersPanel {
  protected readonly layers = inject(MapLayers);
  protected readonly groups = GROUPS;
  /** How many shapes or places a layer has, as counted by scripts/data/layer-counts.mjs. */
  protected readonly count = (layer: MapLayer) => counts[layer].toLocaleString('en');
}
