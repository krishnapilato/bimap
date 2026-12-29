import { formatDate } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowClockwise, phosphorArrowLeft, phosphorArrowSquareOut, phosphorInfo } from '@ng-icons/phosphor-icons/regular';
import { ExploreState } from './explore-state';
import { categoryLabel, count, ISSUES, kindLabel, periodLabel, positionLabel } from './labels';

/** A name longer than this, in letters, is written smaller; any other fact takes both columns, after the short ones. */
const LONG = 48;

interface Fact { label: string; value: string | null; aside?: string | null }

/** The facts that are given: the short ones side by side, then the long ones, each on its own row. */
function inColumns(facts: Fact[]) {
  const given = facts.flatMap(({ value, ...fact }) => (value ? [{ ...fact, value, wide: value.length > LONG }] : []));
  return [...given.filter(({ wide }) => !wide), ...given.filter(({ wide }) => wide)];
}

/** One record, as ICCD publishes it, with how far its position can be trusted. */
@Component({
  selector: 'app-record-view',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorArrowClockwise, phosphorArrowLeft, phosphorArrowSquareOut, phosphorInfo })],
  host: { class: 'flex min-w-0 flex-col gap-3', '[class.unfolds]': '!!record()', role: 'region', 'aria-label': 'Record' },
  template: `
      <button type="button" class="btn btn-ghost btn-xs -ml-2 self-start" (click)="state.close()"><ng-icon name="phosphorArrowLeft" size="0.875rem" aria-hidden="true" />Back to results</button>
    @if (state.record.error()) {
      <div role="alert" class="grid flex-1 place-content-center justify-items-center gap-3 text-sm text-base-content/70">
        <p>This record could not be loaded.</p>
        <button type="button" class="btn btn-sm" (click)="state.record.reload()"><ng-icon name="phosphorArrowClockwise" size="0.875rem" aria-hidden="true" />Try again</button>
      </div>
    } @else if (record(); as record) {
      <header class="pr-8" lang="it">
        <h3 class="flex items-baseline gap-2 font-semibold tracking-tight" [class]="record.name.length > LONG ? 'text-lg' : 'text-2xl'"><span class="size-2 shrink-0 -translate-y-0.5 rounded-full bg-lit motion-safe:animate-dot-in" aria-hidden="true"></span><span class="first-letter:uppercase inline-block">{{ record.name }}</span></h3>
      </header>

      @if (position(); as position) {
        <!-- Read right after the name: it comes second, and the rest follows. -->
        <section class="appears -mt-1 grid grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-1 text-sm" [style.--row]="5" aria-label="Position">
          <span class="size-3 self-center" [class]="position.mark" aria-hidden="true"></span>
          <p>
            @if (record.osm && !record.shape) {
              <a class="link font-medium" target="_blank" rel="noopener noreferrer" [href]="'https://www.openstreetmap.org/' + record.osm">{{ position.what }}</a>
            } @else {
              <strong class="font-medium">{{ position.what }}</strong>
            }
            <span class="text-base-content/70"> — {{ position.how }}</span>
          </p>
          <p class="col-start-2 text-xs text-base-content/70">
            <a class="link" target="_blank" rel="noopener noreferrer" [href]="record.url">Official record<ng-icon name="phosphorArrowSquareOut" size="0.75rem" class="ml-0.5 align-[-0.125rem]" aria-hidden="true" /></a>
            @if (edition(); as edition) { · Catalogue of {{ edition }} }
          </p>
        </section>
      }

      @for (note of notes(); track note) {
        <p class="flex gap-2 rounded-field bg-amber-50 px-3 py-2 text-xs text-amber-900"><ng-icon name="phosphorInfo" size="1rem" class="shrink-0" aria-hidden="true" />{{ note }}</p>
      }

      <div class="scroll-fade flex min-h-0 flex-1 flex-col gap-3.5 *:border-t *:border-black/5 *:pt-3.5">
        <!-- What is asked first, in two columns; the papers of the archive come last. -->
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3" lang="it">
          @for (fact of facts(); track fact.label; let row = $index) {
            <div class="appears min-w-0" [class.col-span-2]="fact.wide" [style.--row]="row + 10">
              <dt class="text-xs text-base-content/70" lang="en">{{ fact.label }}</dt>
              <dd class="text-sm break-words text-balance tabular-nums" [class.font-medium]="!fact.wide" [class.capital]="fact.label === 'Kind'">{{ fact.value }}@if (fact.aside) {<span class="font-normal text-base-content/70"> · {{ fact.aside }}</span>}</dd>
            </div>
          }
        </dl>

        @for (text of texts(); track text[0]) {
          <section>
            <h4 class="mb-1 text-sm font-semibold">{{ text[0] }}</h4>
            <p class="text-sm leading-relaxed text-pretty whitespace-pre-line select-text" lang="it">{{ text[1] }}</p>
          </section>
        }

        <dl class="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs" lang="it" aria-label="Archive">
          @for (paper of papers(); track paper.label) {
            <div class="min-w-0" [class.col-span-2]="paper.wide">
              <dt class="text-base-content/70" lang="en">{{ paper.label }}</dt>
              <dd class="break-words tabular-nums select-text">{{ paper.value }}</dd>
            </div>
          }
        </dl>
      </div>
    } @else {
      <div class="flex flex-col gap-3 pr-8" role="status" aria-label="Loading the record">
        <div class="skeleton h-5 w-3/4"></div><div class="skeleton h-4 w-1/2"></div><div class="skeleton mt-4 h-24 w-full"></div>
      </div>
    }
  `,
})
export class RecordView {
  protected readonly state = inject(ExploreState);
  protected readonly LONG = LONG;
  protected readonly record = computed(() => (this.state.record.hasValue() ? this.state.record.value() : undefined));

  protected readonly position = computed(() => { const record = this.record(); return record && positionLabel(record); });
  /** The day of the catalogue this copy was made from. */
  protected readonly edition = computed(() => this.state.catalogue.hasValue() && formatDate(this.state.catalogue.value().source.modified, 'd MMM y', 'en'));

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
    const town = [record.town, record.province && `(${record.province})`].filter(Boolean).join(' ');
    return inColumns([
      // The pairs that are nearly always there come first, so what is missing leaves no hole among them.
      { label: 'Kind', value: kindLabel(record.kind) },
      { label: 'Category', value: categoryLabel(record.category) },
      town ? { label: 'Municipality', value: town, aside: record.region } : { label: 'Region', value: record.region },
      { label: 'Address', value: record.address },
      { label: 'Period', value: record.period && periodLabel(record.period) },
      { label: 'Protection', value: record.protection },
      { label: 'Also called', value: record.otherNames },
    ]);
  });

  protected readonly papers = computed(() => {
    const record = this.record();
    if (!record) return [];
    return inColumns([
      { label: 'ICCD code', value: record.code },
      // Five decimals are about a metre.
      { label: 'Coordinates', value: `${record.lat.toFixed(5)}, ${record.lon.toFixed(5)}` },
      { label: 'Updated', value: record.updated && formatDate(record.updated, 'd MMM y', 'en') },
      { label: 'Catalogued by', value: record.agency },
    ]);
  });

  protected readonly texts = computed(() => {
    const record = this.record();
    const texts: [string, string | null | undefined][] = [['Description', record?.description], ['History', record?.history]];
    return texts.filter((text): text is [string, string] => !!text[1]);
  });
}
