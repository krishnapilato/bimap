import { Component, computed, ElementRef, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowSquareOut } from '@ng-icons/phosphor-icons/regular';
import type { GoogleView } from './google-view';

type Waited = Pick<GoogleView, 'ready' | 'unavailable' | 'link'>;

/** Says over the blurred map that a view is loading, until it is ready or given up, or that it can never load. */
@Component({
  selector: 'app-waiting',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorArrowSquareOut })],
  template: `
    <dialog #dialog class="waiting" [class.is-final]="unavailable()" aria-labelledby="waiting-for" (cancel)="$event.preventDefault(); cancel()">
      @if (unavailable()) {
        <h2 id="waiting-for" class="text-lg font-semibold first-letter:uppercase">{{ name() }} isn't set up here</h2>
        <p class="max-w-xs text-sm text-base-content/70">This copy of BiMap has no Google Maps key. You can still look at this place in Google Maps.</p>
      } @else {
        <span class="loading loading-dots loading-sm text-primary motion-reduce:hidden" aria-hidden="true"></span>
        <p id="waiting-for" class="text-sm font-medium">Loading {{ name() }}…</p>
      }
      <div class="flex gap-gap">
        <!-- One button for both, so it keeps the focus. -->
        <button type="button" class="btn btn-sm" (click)="cancel()">{{ unavailable() ? 'Close' : 'Cancel' }}</button>
        @if (unavailable()) {
          <a class="btn btn-primary btn-sm" target="_blank" rel="noopener noreferrer" [href]="view()?.link()">Open in Google Maps<ng-icon name="phosphorArrowSquareOut" size="1rem" aria-hidden="true" /></a>
        }
      </div>
    </dialog>
  `,
})
export class Waiting {
  protected readonly name = signal('');
  protected readonly view = signal<Waited | null>(null);
  protected readonly unavailable = computed(() => this.view()?.unavailable() ?? false);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected cancel: () => void = () => { /* Nothing is loading. */ };

  /** Resolves to true when what is loading is ready, to false when the user gives it up. */
  async until(name: string, view: Waited): Promise<boolean> {
    const dialog = this.dialog().nativeElement;
    this.name.set(name);
    this.view.set(view);
    // It puts the focus on Cancel, keeps it there, and gives it back when it closes.
    dialog.showModal();
    try {
      return await new Promise<boolean>((resolve) => {
        this.cancel = () => resolve(false);
        void view.ready.then(() => { if (!view.unavailable()) resolve(true); });
      });
    } finally {
      dialog.close();
    }
  }
}
