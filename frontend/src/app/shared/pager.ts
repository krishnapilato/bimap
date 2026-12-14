import { Component, input, model } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorCaretLeft, phosphorCaretRight } from '@ng-icons/phosphor-icons/regular';

/** The foot of a table: the current page, a summary put inside the element, and the page buttons. */
@Component({
  selector: 'app-pager',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorCaretLeft, phosphorCaretRight })],
  host: { class: 'flex items-center justify-between gap-4' },
  template: `
    <span class="text-xs text-base-content/60">Page {{ page() + 1 }} of {{ pages() }} · <ng-content /></span>
    <div class="join">
      <button type="button" class="btn join-item btn-xs" [disabled]="page() === 0" (click)="page.set(page() - 1)"><ng-icon name="phosphorCaretLeft" size="0.875rem" aria-hidden="true" />Previous</button>
      <button type="button" class="btn join-item btn-xs" [disabled]="page() + 1 >= pages()" (click)="page.set(page() + 1)">Next<ng-icon name="phosphorCaretRight" size="0.875rem" aria-hidden="true" /></button>
    </div>
  `,
})
export class Pager {
  readonly page = model.required<number>();
  readonly pages = input.required<number>();
}
