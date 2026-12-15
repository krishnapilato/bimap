import { Component, input, model } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorCaretLeft, phosphorCaretRight } from '@ng-icons/phosphor-icons/regular';

/** The foot of a table: a note put inside the element, then the page and its buttons when there are several. */
@Component({
  selector: 'app-pager',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorCaretLeft, phosphorCaretRight })],
  host: { class: 'flex h-6 items-center justify-between gap-4' },
  template: `
    <ng-content />
    @if (pages() > 1) {
    <span class="ml-auto shrink-0 text-xs text-base-content/70 tabular-nums">Page {{ page() + 1 }} of {{ pages() }}</span>
    <div class="join shrink-0">
      <button type="button" class="btn join-item btn-xs" [disabled]="page() === 0" (click)="page.set(page() - 1)"><ng-icon name="phosphorCaretLeft" class="nudge-left" size="0.875rem" aria-hidden="true" />Previous</button>
      <button type="button" class="btn join-item btn-xs" [disabled]="page() + 1 >= pages()" (click)="page.set(page() + 1)">Next<ng-icon name="phosphorCaretRight" class="nudge-right" size="0.875rem" aria-hidden="true" /></button>
    </div>
    }
  `,
})
export class Pager {
  readonly page = model.required<number>();
  readonly pages = input.required<number>();
}
