import { formatDate } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowClockwise, phosphorArrowLeft, phosphorArrowSquareOut, phosphorInfo } from '@ng-icons/phosphor-icons/regular';
import { ExploreState } from './explore-state';
import { categoryLabel, count, ISSUES, kindLabel, periodLabel } from './labels';

const POSITIONS: Record<string, string> = {
  outline: 'Exact, outlined by the cataloguers',
  georeferencing: 'Exact, placed by the cataloguers',
  geocoding: 'Approximate, worked out from the address',
};

/** One record, as ICCD publishes it, with how far its position can be trusted. */
@Component({
  selector: 'app-record-view',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorArrowClockwise, phosphorArrowLeft, phosphorArrowSquareOut, phosphorInfo })],
  host: { class: 'block min-w-0', role: 'region', 'aria-label': 'Record' },
  template: `
    <!-- Out of the flow, so a long text never makes the window taller. -->
    <div class="relative h-full">
    <div class="absolute inset-0 flex flex-col gap-3">
      <button type="button" class="btn btn-ghost btn-xs -ml-2 self-start" (click)="state.close()"><ng-icon name="phosphorArrowLeft" class="nudge-left" size="0.875rem" aria-hidden="true" />Back to results</button>
    @if (state.record.error()) {
      <div role="alert" class="grid flex-1 place-content-center justify-items-center gap-3 text-sm text-base-content/70">
        <p>This record could not be loaded.</p>
        <button type="button" class="btn btn-sm" (click)="state.record.reload()"><ng-icon name="phosphorArrowClockwise" size="0.875rem" aria-hidden="true" />Try again</button>
      </div>
    } @else if (record(); as record) {
      <header class="pr-8" lang="it">
        <h3 class="flex items-baseline gap-2 text-lg font-semibold"><span class="size-2 shrink-0 -translate-y-0.5 rounded-full bg-lit motion-safe:animate-dot-in" aria-hidden="true"></span><span class="first-letter:uppercase inline-block">{{ record.name }}</span></h3>
        <p class="mt-1 text-sm text-base-content/70 first-letter:uppercase">{{ kindLabel(record.kind) }}@if (record.period) { · {{ periodLabel(record.period) }} }</p>
        @if (record.otherNames) { <p class="mt-1 text-xs text-base-content/70">{{ record.otherNames }}</p> }
      </header>

      @for (note of notes(); track note) {
        <p class="flex gap-2 rounded-field bg-amber-50 px-3 py-2 text-xs text-amber-900"><ng-icon name="phosphorInfo" size="1rem" class="shrink-0" aria-hidden="true" />{{ note }}</p>
      }

      <div class="scroll-fade flex min-h-0 flex-1 flex-col gap-4">
      <dl class="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm" lang="it">
        @for (fact of facts(); track fact[0]; let row = $index) {
          <dt class="appears text-base-content/70" lang="en" [style.--row]="row">{{ fact[0] }}</dt>
          <dd class="appears min-w-0 break-words" [style.--row]="row">{{ fact[1] }}</dd>
        }
      </dl>

      @if (record.osm && !record.shape) {
        <p class="text-xs text-base-content/70">
          <span class="mr-1.5 inline-block h-2 w-3 border border-primary bg-primary/15" aria-hidden="true"></span>The line on the map is
          <a class="link" target="_blank" rel="noopener noreferrer" [href]="'https://www.openstreetmap.org/' + record.osm">the building at this point, from OpenStreetMap</a>. It is not the area under protection.
        </p>
      }

      @for (text of texts(); track text[0]) {
        <section>
          <h4 class="mb-1 text-xs font-medium text-base-content/70">{{ text[0] }}</h4>
          <p class="text-sm leading-relaxed whitespace-pre-line select-text" lang="it">{{ text[1] }}</p>
        </section>
      }

      </div>

      <footer class="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
        <a class="btn btn-sm" target="_blank" rel="noopener noreferrer" [href]="record.url">Official record<ng-icon name="phosphorArrowSquareOut" class="nudge-out" size="1rem" aria-hidden="true" /></a>
        <span class="text-xs text-base-content/70">{{ record.code }}</span>
      </footer>
    } @else {
      <div class="flex flex-col gap-3 pr-8" role="status" aria-label="Loading the record">
        <div class="skeleton h-5 w-3/4"></div><div class="skeleton h-4 w-1/2"></div><div class="skeleton mt-4 h-24 w-full"></div>
      </div>
    }
    </div>
    </div>
  `,
})
export class RecordView {
  protected readonly state = inject(ExploreState);
  protected readonly kindLabel = kindLabel;
  protected readonly periodLabel = periodLabel;
  protected readonly record = computed(() => (this.state.record.hasValue() ? this.state.record.value() : undefined));

  protected readonly notes = computed(() => {
    const record = this.record();
    const notes: string[] = [];
    if (record?.issue) notes.push(ISSUES[record.issue]);
    if (record && record.sharing > 1) notes.push(`${count(record.sharing)} records have exactly this point: often the parts of one building, or an address shared by several.`);
    return notes;
  });

  protected readonly facts = computed(() => {
    const record = this.record();
    if (!record) return [];
    const facts: [string, string | null][] = [
      ['Protection', record.protection],
      ['Address', record.address],
      ['Municipality', [record.town, record.province && `(${record.province})`].filter(Boolean).join(' ')],
      ['Region', record.region],
      ['Position', POSITIONS[record.positionedBy ?? ''] ?? 'Not stated'],
      ['Category', categoryLabel(record.category)],
      ['Catalogued by', record.agency],
      ['Updated', record.updated && formatDate(record.updated, 'd MMM y', 'en')],
    ];
    return facts.filter((fact): fact is [string, string] => !!fact[1]);
  });

  protected readonly texts = computed(() => {
    const record = this.record();
    const texts: [string, string | null | undefined][] = [['Description', record?.description], ['History', record?.history]];
    return texts.filter((text): text is [string, string] => !!text[1]);
  });
}
