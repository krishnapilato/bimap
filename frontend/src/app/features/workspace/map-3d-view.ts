import { afterNextRender, Component, computed, DestroyRef, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowClockwise, phosphorArrowSquareOut, phosphorCube } from '@ng-icons/phosphor-icons/regular';
import { loadMaps3d, MissingKeyError } from '../../shared/google-maps';

export interface Camera { lat: number; lng: number; zoom: number }

/** How far the 3D camera stands back for a given map zoom, in metres. */
const range = (zoom: number) => 35_000_000 / 2 ** zoom;
const zoomFor = (metres: number) => Math.log2(35_000_000 / metres);
/** The longest the loading screen waits; after that the scene shows while it sharpens, like Google Maps. */
const DRAW_TIMEOUT = 2_500;

/** Resolves once the 3D scene has finished drawing, or after DRAW_TIMEOUT, whichever is first. */
function steady(scene: google.maps.maps3d.Map3DElement): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      scene.removeEventListener('gmp-steadychange', check);
      resolve();
    };
    const check = (event: google.maps.maps3d.SteadyChangeEvent) => { if (event.isSteady) done(); };
    const timer = setTimeout(done, DRAW_TIMEOUT);
    scene.addEventListener('gmp-steadychange', check);
  });
}

/**
 * Google's photorealistic 3D view of the place the map shows, laid over the map.
 * Buildings, trees and terrain can be tilted and turned with the mouse.
 */
@Component({
  selector: 'app-map-3d-view',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorArrowClockwise, phosphorArrowSquareOut, phosphorCube })],
  host: { class: 'block bg-base-200' },
  template: `
    <div #scene class="absolute inset-0" role="region" aria-label="3D view"></div>
    @if (loading()) {
      <p role="status" class="absolute inset-0 grid place-items-center bg-base-200 px-6 text-center text-base-content/70">Loading the 3D view…</p>
    }
    @if (unavailable()) {
      <div class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-base-200 px-8 text-center">
        <ng-icon name="phosphorCube" size="2rem" class="text-base-content/40" aria-hidden="true" />
        <h2 class="font-semibold">The 3D view isn't set up here</h2>
        <p class="max-w-sm text-sm text-base-content/65">This copy of BiMap has no Google Maps key. You can still look at this place in 3D in Google Maps.</p>
        <a class="btn btn-sm mt-1" target="_blank" rel="noopener noreferrer" [href]="googleMapsLink()"><ng-icon name="phosphorArrowSquareOut" size="1rem" aria-hidden="true" />Open in Google Maps</a>
      </div>
    } @else if (error()) {
      <div role="alert" class="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-base-200 px-6 text-center text-base-content/70">
        <p>{{ error() }}</p>
        <button type="button" class="btn btn-outline btn-sm" (click)="start()"><ng-icon name="phosphorArrowClockwise" size="1rem" aria-hidden="true" />Try again</button>
      </div>
    }
  `,
})
export class Map3dView {
  /** Where the 3D camera starts: the centre and zoom of the map. */
  readonly camera = input.required<Camera>();

  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly unavailable = signal(false);
  protected readonly googleMapsLink = computed(() => {
    const { lat, lng, zoom } = this.camera();
    return `https://www.google.com/maps/@${lat},${lng},${Math.round(range(zoom))}m/data=!3m1!1e3`;
  });
  private readonly sceneElement = viewChild.required<ElementRef<HTMLElement>>('scene');
  private readonly destroyRef = inject(DestroyRef);
  /** The view's own element, for the workspace to animate. */
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private scene?: google.maps.maps3d.Map3DElement;

  constructor() {
    afterNextRender(() => void this.start());
  }

  /** Where the 3D camera looks now, so the flat map can follow when the view closes. */
  view(): Camera | null {
    const center = this.scene?.center;
    const metres = this.scene?.range;
    if (!center || !metres) return null;
    const { lat, lng } = 'lat' in center && typeof center.lat === 'function' ? center.toJSON() : center as google.maps.LatLngAltitudeLiteral;
    return { lat, lng, zoom: zoomFor(metres) };
  }

  protected async start(): Promise<void> {
    this.error.set('');
    this.loading.set(true);
    try {
      const { Map3DElement } = await loadMaps3d();
      if (this.destroyRef.destroyed) return;
      const { lat, lng, zoom } = this.camera();
      this.scene ??= new Map3DElement({ center: { lat, lng, altitude: 0 }, range: range(zoom), tilt: 60, heading: 0, mode: 'HYBRID' });
      const drawn = steady(this.scene);
      this.sceneElement().nativeElement.replaceChildren(this.scene);
      // The loading screen covers the first black frames, then the scene sharpens in view.
      await drawn;
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      if (error instanceof MissingKeyError) this.unavailable.set(true);
      else this.error.set(error instanceof Error ? error.message : 'The 3D view could not load. Try again.');
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }
}
