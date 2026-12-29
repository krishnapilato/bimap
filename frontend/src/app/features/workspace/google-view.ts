import { afterNextRender, Component, computed, DestroyRef, Directive, ElementRef, inject, input, output, Signal, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowClockwise, phosphorPersonSimpleWalk, phosphorCube } from '@ng-icons/phosphor-icons/regular';
import { MissingKeyError } from '../../shared/google-maps';

/** What Street View and the 3D view share: they load from Google once on screen, and say how that goes. */
@Directive()
export abstract class GoogleView {
  protected readonly loading = signal(true);
  private readonly shown = signal(false);
  /** Loading again, after it has been on screen: the first time, the workspace waits for it. */
  protected readonly reloading = computed(() => this.shown() && this.loading());
  private settle: () => void = () => undefined;
  /** Resolves once there is something to see: the view, or why there is none. */
  readonly ready = new Promise<void>((resolve) => { this.settle = resolve; });
  protected readonly error = signal('');
  /** No Google Maps key: the view can never load in this build. */
  readonly unavailable = signal(false);
  /** The same place on Google Maps itself. */
  abstract readonly link: Signal<string>;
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
    } finally {
      this.shown.set(true);
      this.settle();
    }
  }
}

/** Covers a Google view while it loads, or when it cannot. */
@Component({
  selector: 'app-google-view-status',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorArrowClockwise, phosphorPersonSimpleWalk, phosphorCube })],
  template: `
    @if (error()) {
      <div class="absolute inset-0 grid place-items-center bg-base-200 p-6">
        <div role="alert" class="glass flex max-w-sm flex-col items-center gap-4 rounded-box p-6 text-center text-sm [--glass-shadow:var(--shadow-panel)]">
          <p>{{ error() }}</p>
          <button type="button" class="btn btn-sm" (click)="retry.emit()"><ng-icon name="phosphorArrowClockwise" size="1rem" aria-hidden="true" />Try again</button>
        </div>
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
  readonly loading = input.required<boolean>();
  readonly error = input.required<string>();
  readonly retry = output();
}
