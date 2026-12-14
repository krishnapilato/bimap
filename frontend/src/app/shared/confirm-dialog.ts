import { Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorX } from '@ng-icons/phosphor-icons/regular';
import { Modal } from './modal';

let nextId = 0;

/** Asks before something that cannot be taken back. Cancel comes first, so it has the focus: the safe choice. */
@Component({
  selector: 'app-confirm-dialog',
  imports: [Modal, NgIcon],
  providers: [provideIcons({ phosphorX })],
  host: { class: 'contents' },
  template: `
    <dialog class="modal" role="alertdialog" [appModal]="open()" [attr.aria-labelledby]="id + '-title'" [attr.aria-describedby]="id + '-text'" (cancel)="$event.preventDefault(); cancel()">
      <div class="modal-box flex max-w-md flex-col gap-4">
        <h2 [id]="id + '-title'" class="text-2xl font-semibold tracking-tight">{{ heading() }}</h2>
        <p [id]="id + '-text'" class="text-base-content/70"><ng-content /></p>
        @if (error()) {
          <div role="alert" class="alert alert-error alert-soft">{{ error() }}</div>
        }
        <div class="modal-action">
          <button type="button" class="btn btn-ghost" [disabled]="busy()" (click)="cancel()"><ng-icon name="phosphorX" size="1rem" aria-hidden="true" />Cancel</button>
          <button type="button" class="btn" [class]="danger() ? 'btn-error' : 'btn-primary'" [disabled]="busy()" (click)="confirmed.emit()">
            @if (busy()) {
              <span class="loading loading-spinner loading-xs"></span>
            } @else {
              <ng-icon [svg]="icon()" size="1rem" aria-hidden="true" />
            }
            {{ action() }}
          </button>
        </div>
      </div>
      <button type="button" class="modal-backdrop" aria-label="Close dialog" tabindex="-1" (click)="cancel()">Close</button>
    </dialog>
  `,
})
export class ConfirmDialog {
  readonly open = input.required<boolean>();
  readonly heading = input.required<string>();
  /** What the confirming button says, and its icon as SVG. */
  readonly action = input.required<string>();
  readonly icon = input.required<string>();
  readonly danger = input(false);
  /** The answer is being carried out: nothing can be pressed meanwhile. */
  readonly busy = input(false);
  readonly error = input('');
  readonly confirmed = output();
  readonly cancelled = output();
  protected readonly id = `confirm-${++nextId}`;

  protected cancel(): void {
    if (!this.busy()) this.cancelled.emit();
  }
}
