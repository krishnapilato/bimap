import { afterNextRender, afterRenderEffect, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, signal, untracked, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowClockwise, phosphorDownloadSimple, phosphorMapPinArea, phosphorSlidersHorizontal, phosphorX } from '@ng-icons/phosphor-icons/regular';
import { phosphorShieldCheckFill } from '@ng-icons/phosphor-icons/fill';
import { firstValueFrom } from 'rxjs';
import { Api, FileType, Filter } from '../../core/api';
import { apiError } from '../../shared/api-error';
import { CountUp } from '../../shared/count-up';
import { saveFile } from '../../shared/files';
import { FloatingCard } from '../../shared/floating-card';
import { Enter } from '../../shared/motion';
import { Pager } from '../../shared/pager';
import { shortcutKey } from '../../shared/shortcuts';
import { ToastService } from '../../shared/toast.service';
import { ExploreState, HEAD, ROW } from './explore-state';
import { categoryLabel, count, kindLabel, SCOPES, yearsLabel } from './labels';
import { RecordView } from './record-view';

/** Searches ICCD's catalogue of Italian heritage; a record opens beside its list. */
@Component({
  selector: 'app-explore',
  imports: [CountUp, DatePipe, Enter, FloatingCard, NgIcon, Pager, RecordView],
  providers: [provideIcons({ phosphorArrowClockwise, phosphorDownloadSimple, phosphorMapPinArea, phosphorShieldCheckFill, phosphorSlidersHorizontal, phosphorX })],
  host: { '(document:keydown)': 'shortcut($event)' },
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
  protected readonly categoryLabel = categoryLabel;
  protected readonly count = count;
  protected readonly kindLabel = kindLabel;
  protected readonly yearsLabel = yearsLabel;
  protected readonly exporting = signal(false);
  private readonly catalogue = computed(() => (this.state.catalogue.hasValue() ? this.state.catalogue.value() : undefined));
  protected readonly categories = computed(() => Object.keys(this.catalogue()?.categories ?? {}));
  protected readonly regions = computed(() => Object.keys(this.catalogue()?.regions ?? {}));
  protected readonly source = computed(() => this.catalogue()?.source);
  /** How many filters of the menu are on. */
  protected readonly menuFilters = computed(() => {
    const { category, region, from, to, protectedOnly, preciseOnly } = this.state.filter();
    return [category, region, from !== null || to !== null, protectedOnly, preciseOnly].filter(Boolean).length;
  });
  /** What narrows the list, from the menu or from the map, as chips that can be taken off. */
  protected readonly chips = computed(() => {
    const { category, region, province, municipality, from, to, protectedOnly, preciseOnly } = this.state.filter();
    const chips: { text: string; remove: () => void }[] = [];
    if (category) chips.push({ text: categoryLabel(category), remove: () => this.set('category', '') });
    if (region) chips.push({ text: region, remove: () => this.set('region', '') });
    if (province) chips.push({ text: `Province of ${province}`, remove: () => this.state.update({ province: '' }) });
    if (municipality) chips.push({ text: municipality, remove: () => this.state.update({ municipality: '' }) });
    const oneYear = from === null ? `To ${to}` : `From ${from}`;
    if (from !== null || to !== null) chips.push({ text: from !== null && to !== null ? `${from} – ${to}` : oneYear, remove: () => this.state.update({ from: null, to: null }) });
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
    effect(() => {
      const ref = this.state.selected();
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
    // The shortcut was pressed on another page.
    if (this.router.currentNavigation()?.extras.info === 'search') afterNextRender(() => void this.search());
    // Another page opened: the record leaves the map with its window.
    inject(DestroyRef).onDestroy(() => this.state.close());
  }

  protected set<K extends keyof Filter>(field: K, value: Filter[K]): void {
    this.state.update({ [field]: value });
  }

  protected year(text: string): number | null {
    const value = Number.parseInt(text, 10);
    return Number.isNaN(value) ? null : Math.max(-9999, Math.min(9999, value));
  }

  protected searchEverywhere(): void {
    this.state.spot.set(null);
    this.state.inView.set(false);
  }

  /** Saves the listed records, as many as the API allows. */
  protected async export(type: FileType): Promise<void> {
    this.exporting.set(true);
    try {
      const file = await firstValueFrom(this.api.export(this.state.filter(), this.state.listed(), type));
      const csv = type === 'text/csv';
      await saveFile(file, { name: csv ? 'bimap.csv' : 'bimap.geojson', description: csv ? 'CSV' : 'GeoJSON', mime: type, extension: csv ? '.csv' : '.geojson' });
    } catch (error) {
      this.toast.show(apiError(error, 'Could not save the file. Try again.'));
    } finally {
      this.exporting.set(false);
    }
  }

  protected shortcut(event: KeyboardEvent): void {
    if (shortcutKey(event) !== '/') return;
    event.preventDefault();
    void this.search();
  }

  /** Shows the list, whatever is in its place, ready to type. */
  private async search(): Promise<void> {
    this.state.close();
    await this.card().open();
    afterNextRender(() => this.searchBox().nativeElement.focus(), { injector: this.injector });
  }
}
