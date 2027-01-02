import { afterNextRender, computed, effect, inject, Injectable, Injector, linkedSignal, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import * as L from 'leaflet';
import { catchError, EMPTY, map as mapped, Observable, of, Subject, switchMap, timer } from 'rxjs';
import { Api, Asset, Box, Cluster, Filter, NamedPlace, Summary } from '../../core/api';
import { fittingRows } from '../../shared/fitting-rows';
import type { Size } from '../../shared/floating-card';
import type { Anchor } from '../../shared/genie';
import { latest } from '../../shared/resource';
import { readStored, store } from '../../shared/storage';
import { ToastService } from '../../shared/toast.service';
import { CLOSE_ZOOM, WorkspaceMap } from '../workspace/workspace-map';
import { HeritagePins } from './heritage-pins';

const BLANK: Filter = { q: '', scope: 'PLACES', category: '', region: '', province: '', municipality: '', area: '', from: null, to: null, protectedOnly: false, preciseOnly: false };

/** The heights of a result, of the head of the table, and of all that is above and below the results, in pixels. */
export const ROW = 44;
export const HEAD = 32;
const REST = 215;
/** The line of the chips, which is there only with a filter: its place is kept. */
const CHIPS = 36;
/** As many results as leave the map in sight, until the user gives the window another size. */
const COMPACT = 8;
/** The size the user gave the window is remembered between visits under this key. */
const SIZE_KEY = 'bimap-card-size:/explore';
/** How long the search waits for the next key, or for the map's next move, in milliseconds. */
const TYPING = 250;
/** How long the map waits before it asks a silent catalogue again, in milliseconds. */
const AGAIN = 5000;

interface View { box: Box; zoom: number }

/** A span of years goes from the first to the last, whichever was typed first. */
export const inOrder = (filter: Filter): Filter => (filter.from !== null && filter.to !== null && filter.from > filter.to ? { ...filter, from: filter.to, to: filter.from } : filter);

const boxOf = (bounds: L.LatLngBounds): Box => [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
/** Rounded outwards, so small moves of the map ask for the same data again. */
const rounded = ([west, south, east, north]: Box, zoom: number): Box => {
  const step = 360 / 2 ** zoom / 2;
  return [Math.floor(west / step) * step, Math.floor(south / step) * step, Math.ceil(east / step) * step, Math.ceil(north / step) * step];
};

/** Waits when one of the values that change in bursts did; the first question, or one about anything else, is asked at once. */
export function settling(): (...bursts: unknown[]) => Observable<number> {
  let last: unknown[] | undefined;
  return (...bursts) => {
    const moving = last?.some((value, index) => value !== bursts[index]);
    last = bursts;
    return timer(moving ? TYPING : 0);
  };
}

/** What is searched and shown on the map; it outlives the card, so the map keeps its results. */
@Injectable()
export class ExploreState {
  private readonly api = inject(Api);
  private readonly workspace = inject(WorkspaceMap);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);

  readonly filter = signal<Filter>(BLANK);
  /** Only what the map shows is listed. */
  readonly inView = signal(true);
  /** Records at one point of the map, when a pin stands for several. */
  readonly spot = signal<Box | null>(null);
  readonly selected = signal<string | null>(null);
  /** Where the records opened so far are. */
  private readonly places = new Map<string, L.LatLngTuple>();
  /** The record a shared address asked for, until the map has flown there. */
  private shared: string | null = null;
  /** The result under the pointer, lit on the map. */
  readonly pointed = signal<Summary | null>(null);
  /** The record whose pin is under the pointer, or has the focus: its row answers in the list. */
  readonly touched = signal<string | null>(null);
  private readonly view = signal<View | null>(null);
  private readonly pins = signal<HeritagePins | null>(null);

  /** The view the list is about. It holds still while a record is open: the map moves to it, the list keeps its place. */
  private readonly listedView = linkedSignal<{ view: View | null; held: boolean }, View | null>({
    source: () => ({ view: this.view(), held: this.selected() !== null }),
    computation: ({ view, held }, previous) => (held && previous?.value ? previous.value : view),
  });
  private readonly box = computed(() => this.spot() ?? (this.inView() ? (this.listedView()?.box ?? null) : null));
  /** Results in a page: as many as the window shows without scrolling. */
  private readonly fitting = fittingRows(ROW, REST + CHIPS);
  /** The size the user gave the list; null until then. */
  readonly size = signal(readStored(SIZE_KEY, ({ width, height }): Size | null => (typeof width === 'number' && typeof height === 'number' ? { width, height } : null)));
  readonly rows = computed(() => {
    const size = this.size();
    return Math.min(this.fitting(), size ? Math.max(3, Math.round((size.height - REST) / ROW)) : COMPACT);
  });
  readonly page = linkedSignal({ source: () => [this.filter(), this.box(), this.rows()], computation: () => 0 });
  /** The search was asked for, from anywhere in the workspace. */
  readonly searching = new Subject<void>();
  readonly narrowed = computed(() => JSON.stringify(this.filter()) !== JSON.stringify(BLANK));

  readonly catalogue = rxResource({ stream: () => this.api.catalogue() });
  private readonly listSettling = settling();
  readonly results = rxResource({
    params: () => (this.inView() && !this.listedView() ? undefined : { filter: this.filter(), box: this.box(), page: this.page(), size: this.rows() }),
    stream: ({ params }) => this.listSettling(params.filter.q, params.filter.from, params.filter.to, params.box, params.size).pipe(switchMap(() => this.api.search(params.filter, params.box, params.page, params.size)),
      // Said with the answer, so what the list says never runs ahead of what it holds.
      mapped((page) => ({ ...page, everywhere: !params.box && !params.filter.area }))),
  });
  readonly list = latest(this.results);
  readonly pages = computed(() => Math.max(1, Math.ceil((this.list()?.total ?? 0) / this.rows())));
  private readonly placeSettling = settling();
  /** The place that has the searched words for a name. */
  private readonly named = rxResource({
    params: () => this.filter().q.trim() || undefined,
    stream: ({ params }) => this.placeSettling(params).pipe(switchMap(() => this.api.places(params)), catchError(() => EMPTY)),
    defaultValue: [],
  });
  readonly place = computed(() => (this.named.hasValue() ? this.named.value()[0] : undefined));
  private readonly mapSettling = settling();
  private readonly clusters = rxResource({
    params: () => { const view = this.view(); return view ? { filter: this.filter(), view } : undefined; },
    stream: ({ params: { filter, view: { box, zoom } } }) =>
      this.mapSettling(filter.q, filter.from, filter.to, box).pipe(switchMap(() => this.api.map(filter, rounded(box, zoom), zoom)), mapped((clusters) => ({ clusters, zoom, silent: false })), catchError(() => of({ clusters: [], zoom, silent: true }))),
  });
  private readonly latestClusters = latest(this.clusters);
  private readonly silent = computed(() => this.latestClusters()?.silent ?? false);
  /** A group is true only at the zoom it was made for; a single record is true at any. */
  readonly shown = computed((): readonly Cluster[] => {
    const last = this.latestClusters();
    if (!last) return [];
    return last.zoom === this.view()?.zoom ? last.clusters : last.clusters.filter(({ count }) => count === 1);
  });
  readonly record = rxResource({ params: () => this.selected() ?? undefined, stream: ({ params }) => this.api.find(params) });

  constructor() {
    effect(() => store(SIZE_KEY, this.size()));
    effect((onCleanup) => {
      const map = this.workspace.map();
      if (!map) return;
      const pins = new HeritagePins(map, { select: ({ ref, lat, lon }) => { this.places.set(ref, [lat, lon]); this.selected.set(ref); }, point: (ref) => this.touched.set(ref), list: (box) => this.listSpot(box), zoom: (bounds) => void this.workspace.fitTo(bounds) });
      // A flight stopped halfway leaves the map between two zooms; the API groups records by whole ones.
      const look = () => this.view.set({ box: boxOf(map.getBounds()), zoom: Math.round(map.getZoom()) });
      look();
      map.on('moveend', look);
      this.pins.set(pins);
      onCleanup(() => {
        map.off('moveend', look);
        pins.remove();
      });
    });
    effect(() => this.pins()?.draw(this.shown()));
    // An empty map must not pass for an empty place: it says so once, and asks until the catalogue answers.
    effect((onCleanup) => {
      if (!this.silent()) return;
      untracked(() => this.toast.show('The catalogue is not answering. Trying again…'));
      const asking = setInterval(() => this.clusters.reload(), AGAIN);
      onCleanup(() => clearInterval(asking));
    });
    effect(() => {
      const record = this.record.hasValue() ? this.record.value() : null;
      this.pins()?.light(this.pointed() ?? record);
    });
    effect(() => {
      const ref = this.selected();
      untracked(() => this.pins()?.outline(null));
      const record = this.record.hasValue() ? this.record.value() : undefined;
      const outline = record?.shape ?? record?.building;
      if (!record || !outline || record.ref !== ref) return;
      // The outline is drawn once the map has stopped, and only if the record is still the one being looked at.
      void untracked(() => this.frame(record)).then(() => { if (this.selected() === ref) this.pins()?.outline(outline, record.shape !== null); });
    });
    // A record found on the map or in the list is where Street View opens.
    effect(() => {
      const record = this.record.hasValue() ? this.record.value() : undefined;
      if (!record) return;
      // ICCD's outline, else the building's: they tell Street View how much to take in, and the height how far to look up.
      const place = { lat: record.lat, lng: record.lon, outline: record.shape ?? record.building, height: record.height };
      this.workspace.focus.set(place);
      this.workspace.look(place);
      this.places.set(record.ref, [record.lat, record.lon]);
      const shared = record.ref === this.shared;
      this.shared = null;
      if (shared && !record.shape && !record.building) untracked(() => void this.frame(record));
    });
  }

  update(change: Partial<Filter>): void {
    this.spot.set(null);
    this.filter.update((filter) => inOrder({ ...filter, ...change }));
  }

  clear(): void {
    this.update(BLANK);
  }

  /** Lists all that is in one place, wherever the map is: a region, a province, a municipality or a drawn area. */
  within(place: Partial<Pick<Filter, 'region' | 'province' | 'municipality' | 'area'>>, q = this.filter().q): void {
    this.inView.set(false);
    this.update({ region: '', province: '', municipality: '', area: '', ...place, q });
  }

  /** Gives up the drawn area, and lists what the map shows again. */
  leaveArea(): void {
    this.inView.set(true);
    this.update({ area: '' });
  }

  /** Lists a place found by its name, and takes the map there. */
  goTo({ level, name, west, south, east, north }: NamedPlace): void {
    this.within({ [level]: name }, '');
    void this.workspace.fitTo(L.latLngBounds([south, west], [north, east]));
  }

  /** The records of all Italy, whatever the map shows. */
  everywhere(): void {
    this.within({});
  }

  /** Shows a record and flies to it. */
  open(record: Pick<Summary, 'ref' | 'lat' | 'lon'>): void {
    this.places.set(record.ref, [record.lat, record.lon]);
    this.selected.set(record.ref);
    // Once the window is as narrow as a record: the place lands beside that, not beside the list.
    afterNextRender(() => void this.workspace.flyTo([record.lat, record.lon], Math.max(this.workspace.map()?.getZoom() ?? CLOSE_ZOOM, CLOSE_ZOOM)), { injector: this.injector });
  }

  /** Brings a record into view beside the window: its whole outline, when it has one. */
  private frame({ lat, lon, shape, building }: Asset): Promise<void> {
    const outline = shape ?? building;
    return outline ? this.workspace.fitTo(L.geoJSON(outline).getBounds()) : this.workspace.flyTo([lat, lon], CLOSE_ZOOM);
  }

  /** Shows the record in the address, wherever it is. */
  openShared(ref: string): void {
    if (ref === this.selected()) return;
    this.shared = ref;
    this.selected.set(ref);
  }

  /** Where on the screen a record is; null for none, or for one whose place is not known yet. */
  anchor(ref: string | null): Anchor | null {
    const place = this.places.get(ref ?? '');
    return place ? this.workspace.anchor(place) : null;
  }

  close(): void {
    this.selected.set(null);
    this.pointed.set(null);
    this.workspace.focus.set(null);
  }

  /** The box the current list is limited to, for an export of the same records. */
  listed(): Box | null {
    return this.box();
  }

  /** Lights the pins inside an area; null puts them out. */
  lightIn(bounds: L.LatLngBounds | null): void {
    this.pins()?.lightIn(bounds);
  }

  private listSpot(box: Box): void {
    this.selected.set(null);
    this.spot.set(box);
  }
}
