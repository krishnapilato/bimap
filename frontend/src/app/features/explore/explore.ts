import { afterNextRender, afterRenderEffect, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, signal, untracked, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowClockwise, phosphorDownloadSimple, phosphorMagnifyingGlass, phosphorMapPinArea, phosphorSlidersHorizontal, phosphorX } from '@ng-icons/phosphor-icons/regular';
import { phosphorShieldCheckFill } from '@ng-icons/phosphor-icons/fill';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, switchMap } from 'rxjs';
import { Api, Box, FileType, Filter, Years } from '../../core/api';
import { apiError } from '../../shared/api-error';
import { saveFile } from '../../shared/files';
import { FloatingCard } from '../../shared/floating-card';
import { Pager } from '../../shared/pager';
import { still } from '../../shared/still';
import { ToastService } from '../../shared/toast.service';
import { contents } from './export-file';
import { ExploreState, HEAD, ROW } from './explore-state';
import { categoryLabel, count, kindLabel, SCOPES, SILENCE, spanLabel, yearsLabel } from './labels';
import { RecordView } from './record-view';
import { typewriter } from './typewriter';
import { YearField } from './year-field';

interface Format { type: FileType; description: string; name: string; extension: `.${string}`; about: string }

const CSV: Format = { type: 'text/csv', description: 'CSV', name: 'bimap.csv', extension: '.csv', about: 'A table, for Excel and other spreadsheets' };
const FORMATS = [CSV, { type: 'application/geo+json', description: 'GeoJSON', name: 'bimap.geojson', extension: '.geojson', about: 'A map layer, for QGIS and other GIS tools' }] satisfies Format[];

/** What the empty search offers in turn, all of it in the catalogue. */
const EXAMPLES = ['Duomo di Milano', 'Pavia', 'castello', 'Palazzo Ducale', 'anfiteatro'];
/** Where the arrows of the two years start from. */
const FIRST_FROM = 1500;
const THIS_YEAR = new Date().getFullYear();

/** Searches ICCD's catalogue of Italian heritage; a record opens beside its list. */
@Component({
  selector: 'app-explore',
  imports: [DatePipe, FloatingCard, NgIcon, Pager, RecordView, YearField],
  providers: [provideIcons({ phosphorArrowClockwise, phosphorDownloadSimple, phosphorMagnifyingGlass, phosphorMapPinArea, phosphorShieldCheckFill, phosphorSlidersHorizontal, phosphorX })],
  templateUrl: './explore.html',
})
export class Explore {
  private readonly api = inject(Api);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly state = inject(ExploreState);
  private readonly card = viewChild.required(FloatingCard);
  private readonly searchBox = viewChild.required<ElementRef<HTMLInputElement>>('searchBox');

  /** The record in the address, so it can be shared. */
  readonly record = input<string>();

  protected readonly listHeight = computed(() => this.state.rows() * ROW + HEAD);
  /** Why the API refused the search, when it says so: too many requests, or its limit for the day. */
  protected readonly refusal = computed(() => {
    const error = this.state.results.error();
    return error instanceof HttpErrorResponse && error.status === 429 ? apiError(error, '') : '';
  });
  protected readonly scopes = SCOPES;
  protected readonly silence = SILENCE;
  protected readonly categoryLabel = categoryLabel;
  protected readonly count = count;
  protected readonly kindLabel = kindLabel;
  protected readonly yearsLabel = yearsLabel;
  /** Where the open record is on the screen: its window comes from there and goes back there. */
  protected readonly anchor = () => this.state.anchor(this.state.selected());
  protected readonly formats = FORMATS;
  protected readonly apiError = apiError;
  protected readonly size = (bytes: number) => (bytes < 1e6 ? `${Math.ceil(bytes / 1000)} kB` : `${(bytes / 1e6).toFixed(1)} MB`);
  private readonly exportPanel = viewChild.required<ElementRef<HTMLElement>>('exportPanel');
  /** The file asked for, and the search as it was then: the map may move behind the preview. */
  protected readonly asked = signal<{ format: Format; filter: Filter; box: Box | null; total: number; search: string } | null>(null);
  protected readonly file = rxResource({
    params: () => this.asked() ?? undefined,
    stream: ({ params: { format, filter, box } }) => this.api.export(filter, box, format.type).pipe(switchMap(async (blob) => ({ blob, ...contents(await blob.text(), format.type) }))),
  });
  private readonly catalogue = computed(() => (this.state.catalogue.hasValue() ? this.state.catalogue.value() : undefined));
  protected readonly categories = computed(() => Object.keys(this.catalogue()?.categories ?? {}));
  protected readonly regions = computed(() => Object.keys(this.catalogue()?.regions ?? {}));
  protected readonly source = computed(() => this.catalogue()?.source);
  protected readonly years = computed((): Years => this.catalogue()?.years ?? { oldest: -9999, newest: THIS_YEAR });
  protected readonly starts = { from: FIRST_FROM, to: THIS_YEAR };
  /** A record has a width of its own; the list has the one the user gave it. */
  protected readonly width = computed(() => {
    if (this.state.selected()) return 'var(--window-narrow)';
    const size = this.state.size();
    return size ? `${size.width}px` : 'var(--window-list)';
  });
  /** The examples are written one after the other until the search is used. */
  private readonly examples = typewriter(EXAMPLES);
  private word = EXAMPLES[0] ?? '';
  private typing = 0;
  protected readonly example = signal(this.word);
  /** How many filters of the menu are on. */
  protected readonly menuFilters = computed(() => {
    const { scope, category, region, from, to, protectedOnly, preciseOnly } = this.state.filter();
    return [scope !== 'PLACES', category, region, from !== null || to !== null, protectedOnly, preciseOnly].filter(Boolean).length;
  });
  /** What narrows the list, from the menu or from the map, as chips that can be taken off. */
  protected readonly chips = computed(() => {
    const { scope, category, region, province, municipality, area, from, to, protectedOnly, preciseOnly } = this.state.filter();
    const chips: { text: string; remove: () => void }[] = [];
    if (scope !== 'PLACES') chips.push({ text: scope === 'ALL' ? 'Places and objects' : 'Objects', remove: () => this.set('scope', 'PLACES') });
    if (category) chips.push({ text: categoryLabel(category), remove: () => this.set('category', '') });
    if (region) chips.push({ text: region, remove: () => this.set('region', '') });
    if (province) chips.push({ text: `Province of ${province}`, remove: () => this.state.update({ province: '' }) });
    if (municipality) chips.push({ text: municipality, remove: () => this.state.update({ municipality: '' }) });
    if (area) chips.push({ text: 'Drawn area', remove: () => this.state.leaveArea() });
    const years = spanLabel(from, to);
    if (years) chips.push({ text: years, remove: () => this.state.update({ from: null, to: null }) });
    if (protectedOnly) chips.push({ text: 'Protected', remove: () => this.set('protectedOnly', false) });
    if (preciseOnly) chips.push({ text: 'Exact', remove: () => this.set('preciseOnly', false) });
    if (this.state.spot()) chips.push({ text: 'At one point of the map', remove: () => this.state.spot.set(null) });
    return chips;
  });

  constructor() {
    // A shared address opens its record; from then on, the address follows the record.
    effect(() => {
      const ref = this.record();
      if (ref) untracked(() => this.state.openShared(ref));
    });
    let shown: string | null | undefined;
    effect(() => {
      const ref = this.state.selected();
      const from = shown;
      shown = ref;
      if (from !== undefined && from !== ref) untracked(() => this.card().turn(this.state.anchor(from)));
      void this.router.navigate([], { queryParams: { record: ref }, replaceUrl: true });
      if (ref) untracked(() => void this.card().open());
    });
    effect(() => { if (this.state.spot()) untracked(() => void this.card().open()); });
    // The list and the record replace each other: the focus follows, unless it was somewhere else.
    let before: string | null = null;
    afterRenderEffect(() => {
      const ref = this.state.selected();
      const focused = document.activeElement;
      const lost = focused?.matches('.row-button') ? !focused.checkVisibility() : focused === document.body && !ref;
      const next = ref ? 'app-record-view button' : `[data-ref="${CSS.escape(before ?? '')}"]`;
      if (lost) this.host.querySelector<HTMLElement>(next)?.focus();
      before = ref;
    });
    // The search was asked for on another page, or on this one.
    // Coming from the landing page, the navigation is over before this window is made.
    if ((this.router.currentNavigation() ?? this.router.lastSuccessfulNavigation())?.extras.info === 'search') afterNextRender(() => void this.search());
    this.state.searching.pipe(takeUntilDestroyed()).subscribe(() => void this.search());
    if (!still()) this.type();
    // Another page opened: the record leaves the map with its window.
    inject(DestroyRef).onDestroy(() => { this.holdExample(); this.state.close(); });
  }

  protected set<K extends keyof Filter>(field: K, value: Filter[K]): void {
    this.state.update({ [field]: value });
  }

  private type(): void {
    const { word, text, rest } = this.examples.next().value;
    this.example.set(text);
    this.word = word;
    this.typing = window.setTimeout(() => { this.type(); }, rest);
  }

  /** The search is about to be used: the word is finished, and stays. */
  protected holdExample(): void {
    clearTimeout(this.typing);
    this.example.set(this.word);
  }

  /** Enter goes to the place typed, without waiting for it to be offered. */
  protected async goToPlace(q: string): Promise<void> {
    const [place] = q.trim() ? await firstValueFrom(this.api.places(q)).catch(() => []) : [];
    if (place && this.state.filter().q === q) this.state.goTo(place);
  }

  /** Makes a file of the listed records, as many as the API allows, and shows what it holds: a table, until another format is chosen. */
  protected prepare(): void {
    const { filter, spot, inView, list, selected } = this.state;
    const { q, scope, region, province, municipality, area } = filter();
    const everywhere = !spot() && !region && !province && !municipality && !area && 'All of Italy';
    // The list holds still while a record is open, and the map moves on.
    const view = selected() ? 'In map view before this record' : 'In map view';
    const search = [scope === 'PLACES' && 'Places', q && `“${q}”`, ...this.chips().map(({ text }) => text), inView() && !spot() ? view : everywhere];
    this.asked.set({ format: CSV, filter: filter(), box: this.state.listed(), total: list()?.total ?? 0, search: search.filter(Boolean).join(' · ') });
  }

  /** The same records in another format. */
  protected choose(format: Format): void {
    this.asked.update((asked) => asked && { ...asked, format });
  }

  /** Saves the file that was shown; when the save dialog is cancelled, it is still there. */
  protected async save(): Promise<void> {
    const asked = this.asked();
    if (!asked || !this.file.hasValue()) return;
    const { name, description, type, extension } = asked.format;
    try {
      if (await saveFile(this.file.value().blob, { name, description, mime: type, extension })) this.exportPanel().nativeElement.hidePopover();
    } catch (error) {
      this.toast.show(apiError(error, 'Could not save the file. Try again.'));
    }
  }

  /** Shows the list, whatever is in its place, ready to type. */
  private async search(): Promise<void> {
    this.state.close();
    await this.card().open();
    afterNextRender(() => this.searchBox().nativeElement.focus(), { injector: this.injector });
  }
}
