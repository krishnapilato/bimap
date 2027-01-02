import { afterNextRender, Component, ElementRef, inject, Injector, input, output, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorCaretDown, phosphorCaretUp } from '@ng-icons/phosphor-icons/regular';
import type { Years } from '../../core/api';
import { yearLabel } from './labels';

/** How many years an arrow goes. */
const STEP = 50;

const within = (year: number, { oldest, newest }: Years) => Math.max(oldest, Math.min(newest, year));

/** The year typed, kept within the catalogue's own; "5 BC" and "-5" are the same. Null when there is none to read. */
export function readYear(text: string, limits: Years): number | null {
  const [, minus, digits, era] = /^(-?)(\d+)\s*(bc)?$/i.exec(text.replaceAll(',', '').trim()) ?? [];
  if (!digits) return null;
  return within(minus || era ? -Number(digits) : Number(digits), limits);
}

/** The year an arrow goes to: from an empty field, a year worth starting from. */
export const stepYear = (year: number | null, direction: 1 | -1, start: number, limits: Years) => within(year === null ? start : year + direction * STEP, limits);

/** A year of the filter. A number field would show "-5" for 5 BC, and its first arrow would go to the year 1. */
@Component({
  selector: 'app-year-field',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorCaretDown, phosphorCaretUp })],
  template: `
    <label class="input input-sm w-24 gap-0 pr-0.5">
      <input #field type="text" inputmode="numeric" role="spinbutton" autocomplete="off" maxlength="12" class="tabular-nums" [attr.aria-label]="label()" [placeholder]="placeholder()" [value]="text()"
        [attr.aria-valuenow]="year()" [attr.aria-valuetext]="text() || null" [attr.aria-valuemin]="limits().oldest" [attr.aria-valuemax]="limits().newest" (change)="set(read())" (keydown)="key($event)" />
      <span class="grid shrink-0 text-base-content/60" aria-hidden="true">
        <button type="button" tabindex="-1" class="grid h-3.5 w-5 cursor-pointer place-items-center rounded-sm hover:bg-black/5 hover:text-base-content" (click)="step(1)"><ng-icon name="phosphorCaretUp" size="0.625rem" /></button>
        <button type="button" tabindex="-1" class="grid h-3.5 w-5 cursor-pointer place-items-center rounded-sm hover:bg-black/5 hover:text-base-content" (click)="step(-1)"><ng-icon name="phosphorCaretDown" size="0.625rem" /></button>
      </span>
    </label>
  `,
})
export class YearField {
  readonly label = input.required<string>();
  readonly placeholder = input.required<string>();
  readonly year = input.required<number | null>();
  /** Where the arrows start from while the field is empty. */
  readonly start = input.required<number>();
  readonly limits = input.required<Years>();
  readonly yearChange = output<number | null>();

  private readonly injector = inject(Injector);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  protected text(): string {
    const year = this.year();
    return year === null ? '' : yearLabel(year);
  }

  protected read(): number | null {
    return readYear(this.field().nativeElement.value, this.limits());
  }

  protected step(direction: 1 | -1): void {
    this.set(stepYear(this.read(), direction, this.start(), this.limits()));
  }

  protected key(event: KeyboardEvent): void {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    this.step(event.key === 'ArrowUp' ? 1 : -1);
  }

  protected set(year: number | null): void {
    const field = this.field().nativeElement;
    // Written at once, so an arrow held down goes on from here.
    field.value = year === null ? '' : yearLabel(year);
    if (year !== this.year()) this.yearChange.emit(year);
    // The filter may have put the two years in order: the field shows the one it was given back.
    afterNextRender(() => { field.value = this.text(); }, { injector: this.injector });
  }
}
