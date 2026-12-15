import { afterNextRender, Component, DestroyRef, Directive, ElementRef, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowClockwise, phosphorArrowSquareOut, phosphorPersonSimpleWalk, phosphorCube } from '@ng-icons/phosphor-icons/regular';
import { MissingKeyError } from '../../shared/google-maps';

/** What Street View and the 3D view share: they load from Google once on screen, and say how that goes. */
@Directive()
export abstract class GoogleView {
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  /** No Google Maps key: the view can never load in this build. */
  protected readonly unavailable = signal(false);
  protected readonly destroyRef = inject(DestroyRef);
  /** The view's own element, for the workspace to animate. */
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    afterNextRender(() => void this.start());
  }

  /** Loads the view and shows it; ends the loading state when there is something to see. */
  protected abstract load(): Promise<void>;

  protected async start(): Promise<void> {
    this.error.set('');
    this.loading.set(true);
    try {
      await this.load();
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      if (error instanceof MissingKeyError) this.unavailable.set(true);
      else this.error.set(error instanceof Error ? error.message : 'Google Maps could not load. Try again.');
      this.loading.set(false);
    }
  }
}

/** Covers a Google view while it loads, or when it cannot. */
@Component({
  selector: 'app-google-view-status',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorArrowClockwise, phosphorArrowSquareOut, phosphorPersonSimpleWalk, phosphorCube })],
  template: `
    @if (unavailable()) {
      <div class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-base-200 px-8 text-center">
        <ng-icon [name]="icon()" size="2rem" class="text-base-content/40" aria-hidden="true" />
        <h2 class="font-semibold">{{ name() }} isn't set up here</h2>
        <p class="max-w-sm text-sm text-base-content/65">This copy of BiMap has no Google Maps key. You can still look at this place in Google Maps.</p>
        <a class="btn btn-sm mt-1" target="_blank" rel="noopener noreferrer" [href]="link()"><ng-icon name="phosphorArrowSquareOut" size="1rem" aria-hidden="true" />Open in Google Maps</a>
      </div>
    } @else if (error()) {
      <div role="alert" class="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-base-200 px-6 text-center text-base-content/70">
        <p>{{ error() }}</p>
        <button type="button" class="btn btn-outline btn-sm" (click)="retry.emit()"><ng-icon name="phosphorArrowClockwise" size="1rem" aria-hidden="true" />Try again</button>
      </div>
    } @else {
      <!-- Fades away once there is something to see, instead of cutting to it. -->
      <div [attr.role]="loading() ? 'status' : null" class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-base-200 text-sm text-base-content/70 transition-opacity duration-500 ease-soft" [class]="loading() ? 'opacity-100' : 'pointer-events-none opacity-0'">
        <ng-icon [name]="icon()" size="1.75rem" class="text-base-content/40" aria-hidden="true" />
        <span class="loading loading-dots loading-sm text-base-content/40" aria-hidden="true"></span>
        <span class="sr-only">{{ name() }} is loading</span>
      </div>
    }
  `,
})
export class GoogleViewStatus {
  readonly name = input.required<string>();
  readonly icon = input.required<string>();
  /** The same place on Google Maps itself. */
  readonly link = input.required<string>();
  readonly loading = input.required<boolean>();
  readonly error = input.required<string>();
  readonly unavailable = input.required<boolean>();
  readonly retry = output();
}
