import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowClockwise, phosphorArrowSquareOut, phosphorBinoculars, phosphorX } from '@ng-icons/phosphor-icons/regular';
import { loadStreetView, MissingKeyError } from '../../shared/google-maps';
import { readMemory, sameSpot, writeMemory } from './street-view-memory';
import { LatLng } from './workspace-map';

/** Never wait longer than this for a panorama to load. */
const LOAD_TIMEOUT = 8_000;

/** Resolves once the panorama reports its new status, or after LOAD_TIMEOUT. */
function panoramaLoaded(panorama: google.maps.StreetViewPanorama): Promise<void> {
  return new Promise((resolve) => {
    const listener = panorama.addListener('status_changed', () => done());
    const timer = setTimeout(() => done(), LOAD_TIMEOUT);
    const done = () => {
      clearTimeout(timer);
      listener.remove();
      resolve();
    };
  });
}

/** A Google Street View panorama that follows the location chosen on the map. */
@Component({
  selector: 'app-street-view-panel',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorArrowClockwise, phosphorArrowSquareOut, phosphorBinoculars, phosphorX })],
  host: { class: 'relative block bg-base-200' },
  template: `
    <div #panorama class="absolute inset-0" role="region" aria-label="Street View"></div>
    @if (loading()) {
      <p role="status" class="absolute inset-0 grid place-items-center bg-base-200 px-6 text-center text-base-content/70">Loading Street View…</p>
    }
    @if (unavailable()) {
      <div class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-base-200 px-8 text-center">
        <ng-icon name="phosphorBinoculars" size="2rem" class="text-base-content/40" aria-hidden="true" />
        <h2 class="font-semibold">Street View isn't set up here</h2>
        <p class="max-w-sm text-sm text-base-content/65">This copy of BiMap has no Google Maps key. You can still look at this place in Google Maps.</p>
        <a class="btn btn-sm mt-1" target="_blank" rel="noopener noreferrer" [href]="googleMapsLink()"><ng-icon name="phosphorArrowSquareOut" size="1rem" aria-hidden="true" />Open in Google Maps</a>
      </div>
    } @else if (error()) {
      <div role="alert" class="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-base-200 px-6 text-center text-base-content/70">
        <p>{{ error() }}</p>
        <button type="button" class="btn btn-outline btn-sm" (click)="start()"><ng-icon name="phosphorArrowClockwise" size="1rem" aria-hidden="true" />Try again</button>
      </div>
    } @else if (missing()) {
      <p class="absolute inset-0 grid place-items-center bg-base-200 px-6 text-center text-base-content/70">No Street View here. Click a blue street on the map.</p>
    }
    <button type="button" class="glass btn btn-circle btn-sm absolute top-3 left-3 z-10" aria-label="Close Street View" title="Close Street View" (click)="closed.emit()">
      <ng-icon name="phosphorX" size="1rem" aria-hidden="true" />
    </button>
  `,
})
export class StreetViewPanel {
  /** The place to look at; the nearest panorama within 50 metres is shown. */
  readonly location = input.required<LatLng>();
  /** Emits where the viewer stands as they walk through Street View. */
  readonly moved = output<LatLng>();
  readonly closed = output();

  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly missing = signal(false);
  /** No Google Maps key: Street View can never load in this build. */
  protected readonly unavailable = signal(false);
  protected readonly googleMapsLink = computed(() => {
    const { lat, lng } = this.location();
    return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
  });
  private readonly panoramaElement = viewChild.required<ElementRef<HTMLElement>>('panorama');
  private readonly destroyRef = inject(DestroyRef);
  /** The panel's own element, for the workspace to animate. */
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private panorama?: google.maps.StreetViewPanorama;
  private service?: google.maps.StreetViewService;
  private requestVersion = 0;

  constructor() {
    afterNextRender(() => void this.start());
    effect(() => {
      const location = this.location();
      untracked(() => { if (this.panorama) void this.show(location); });
    });
    this.destroyRef.onDestroy(() => {
      if (this.panorama) {
        this.panorama.setVisible(false);
        google.maps.event.clearInstanceListeners(this.panorama);
      }
    });
  }

  protected async start(): Promise<void> {
    this.error.set('');
    this.missing.set(false);
    this.loading.set(true);
    try {
      const { StreetViewPanorama, StreetViewService } = await loadStreetView();
      if (this.destroyRef.destroyed) return;
      if (!this.panorama) {
        const memory = readMemory();
        const panorama = new StreetViewPanorama(this.panoramaElement().nativeElement, {
          pov: memory ? { heading: memory.heading, pitch: memory.pitch } : { heading: 165, pitch: 0 },
          zoom: memory?.zoom ?? 1,
          addressControl: false,
          fullscreenControl: false,
          motionTracking: false,
          motionTrackingControl: false,
          panControl: false,
          zoomControl: false,
        });
        panorama.addListener('position_changed', () => {
          const position = panorama.getPosition();
          if (position) this.moved.emit({ lat: position.lat(), lng: position.lng() });
          this.remember();
        });
        panorama.addListener('pov_changed', () => this.remember());
        panorama.addListener('zoom_changed', () => this.remember());
        this.panorama = panorama;
      }
      this.service ??= new StreetViewService();
      await this.show(this.location());
    } catch (error) {
      if (!this.destroyRef.destroyed && error instanceof MissingKeyError) {
        this.unavailable.set(true);
        this.loading.set(false);
      } else if (!this.destroyRef.destroyed) {
        this.error.set(error instanceof Error ? error.message : 'Street View could not load. Try again.');
        this.loading.set(false);
      }
    }
  }

  /** Keeps where the viewer stands and looks, so the panel opens there again. */
  private remember(): void {
    const panorama = this.panorama;
    const pano = panorama?.getPano();
    const position = panorama?.getPosition();
    if (!panorama || !pano || !position) return;
    const { heading, pitch } = panorama.getPov();
    writeMemory({ pano, at: { lat: position.lat(), lng: position.lng() }, heading, pitch, zoom: panorama.getZoom() });
  }

  /** Shows a panorama; the loading screen stays until Google has it, rather than showing black. */
  private async open(panorama: google.maps.StreetViewPanorama, pano: string): Promise<boolean> {
    const loaded = panoramaLoaded(panorama);
    panorama.setPano(pano);
    await loaded;
    return panorama.getStatus() === 'OK';
  }

  private async show(location: LatLng): Promise<void> {
    const { panorama, service } = this;
    if (!panorama || !service) return;
    const version = ++this.requestVersion;
    this.loading.set(true);
    try {
      // Back where the viewer left off: the same panorama, looking the same way. Searching
      // again would often pick a neighbouring one and drift a little further each time.
      const memory = readMemory();
      if (memory && sameSpot(location, memory.at) && await this.open(panorama, memory.pano)) {
        if (version === this.requestVersion) panorama.setPov({ heading: memory.heading, pitch: memory.pitch });
        this.missing.set(false);
        return;
      }
      if (version !== this.requestVersion) return;
      const { data } = await service.getPanorama({ location, radius: 50, sources: ['google'], preference: google.maps.StreetViewPreference.NEAREST });
      if (this.destroyRef.destroyed || version !== this.requestVersion) return;
      if (!data.location?.pano) throw new Error('No panorama');
      await this.open(panorama, data.location.pano);
      this.missing.set(false);
    } catch {
      if (!this.destroyRef.destroyed && version === this.requestVersion) this.missing.set(true);
    } finally {
      if (!this.destroyRef.destroyed && version === this.requestVersion) this.loading.set(false);
    }
  }
}
