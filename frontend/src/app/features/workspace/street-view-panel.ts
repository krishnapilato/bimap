import { Component, computed, effect, ElementRef, input, output, signal, untracked, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorPersonSimpleWalk, phosphorX } from '@ng-icons/phosphor-icons/regular';
import { allowView, countView, loadStreetView } from '../../shared/google-maps';
import { GoogleView, GoogleViewStatus } from './google-view';
import { readMemory, sameSpot, writeMemory } from './street-view-memory';
import { sight } from './measure';
import { LatLng, Place } from './workspace-map';

/** How far from the place a photograph can be, in metres. */
const REACH = 50;
/** Never wait longer than this for a panorama to load. */
const LOAD_TIMEOUT = 8_000;
/** Google's own first zoom, a view 90 degrees wide, for a place of unknown size. */
const GOOGLE_ZOOM = 1;

/**
 * Resolves once the browser has received a first piece of a panorama's photograph, or after LOAD_TIMEOUT.
 * Google says a panorama is ready before its images arrive, and shows black until then.
 */
function photographed(pano: string): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      observer.disconnect();
      // Drawn on the next frame after the image is in.
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    };
    const observer = new PerformanceObserver((list) => { if (list.getEntries().some(({ name }) => name.includes(`panoid=${pano}`))) done(); });
    const timer = setTimeout(done, LOAD_TIMEOUT);
    // Earlier entries count too: a photograph seen before comes from the cache.
    observer.observe({ type: 'resource', buffered: true });
  });
}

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
  imports: [GoogleViewStatus, NgIcon],
  providers: [provideIcons({ phosphorPersonSimpleWalk, phosphorX })],
  host: { class: 'relative block bg-base-200' },
  template: `
    <div #panorama class="absolute inset-0" role="region" aria-label="Street View"></div>
    <app-google-view-status name="Street View" icon="phosphorPersonSimpleWalk" [loading]="reloading()" [error]="error()" (retry)="start()" />
    @if (missing()) {
      <div class="absolute inset-0 grid place-items-center bg-base-200 p-6">
        <div role="status" class="glass flex max-w-sm flex-col items-center gap-2 rounded-box p-6 text-center [--glass-shadow:var(--shadow-panel)] motion-safe:animate-pop-in">
          <ng-icon name="phosphorPersonSimpleWalk" size="1.75rem" class="mb-1 text-primary" aria-hidden="true" />
          <h2 class="font-semibold">No Street View for this place</h2>
          <p class="text-sm text-base-content/70">Google has no photograph within {{ reach }} metres. Click a blue street on the map to look from there.</p>
        </div>
      </div>
    }
    <button type="button" class="glass btn btn-square absolute top-edge left-edge z-10 h-toolbar w-toolbar rounded-field [--glass-tint:84%]" aria-label="Close Street View" title="Close Street View" (click)="closed.emit()">
      <ng-icon name="phosphorX" size="1rem" aria-hidden="true" />
    </button>
  `,
})
export class StreetViewPanel extends GoogleView {
  /** The place to look at; the nearest panorama within REACH metres is shown. */
  readonly location = input.required<Place>();
  /** Emits where the viewer stands as they walk through Street View. */
  readonly moved = output<LatLng>();
  readonly closed = output();

  protected readonly missing = signal(false);
  protected readonly reach = REACH;
  readonly link = computed(() => {
    const { lat, lng } = this.location();
    return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
  });
  private readonly panoramaElement = viewChild.required<ElementRef<HTMLElement>>('panorama');
  private panorama?: google.maps.StreetViewPanorama;
  private Panorama?: typeof google.maps.StreetViewPanorama;
  private service?: google.maps.StreetViewService;
  private requestVersion = 0;

  constructor() {
    super();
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

  protected async load(): Promise<void> {
    this.missing.set(false);
    const { StreetViewPanorama, StreetViewService } = await loadStreetView();
    if (this.destroyRef.destroyed) return;
    if (!this.panorama) allowView();
    this.Panorama = StreetViewPanorama;
    this.service ??= new StreetViewService();
    await this.show(this.location());
  }

  private create(Panorama: typeof google.maps.StreetViewPanorama): google.maps.StreetViewPanorama {
    countView();
    const panorama = new Panorama(this.panoramaElement().nativeElement, {
      zoom: GOOGLE_ZOOM,
      addressControl: false,
      fullscreenControl: false,
      motionTracking: false,
      motionTrackingControl: false,
      panControl: false,
      zoomControl: false,
    });
    panorama.addListener('position_changed', () => {
      const position = panorama.getPosition();
      if (position) this.moved.emit(position.toJSON());
      this.remember();
    });
    panorama.addListener('pov_changed', () => this.remember());
    panorama.addListener('zoom_changed', () => this.remember());
    return panorama;
  }

  /** Keeps where the viewer stands and looks, so the panel opens there again. */
  private remember(): void {
    const panorama = this.panorama;
    const pano = panorama?.getPano();
    const position = panorama?.getPosition();
    if (!panorama || !pano || !position) return;
    const { heading, pitch } = panorama.getPov();
    writeMemory({ pano, at: position.toJSON(), heading, pitch, zoom: panorama.getZoom() });
  }

  /** Shows a panorama; the loading screen stays until Google has it, rather than showing black. */
  private async open(panorama: google.maps.StreetViewPanorama, pano: string): Promise<boolean> {
    const loaded = panoramaLoaded(panorama);
    const painted = photographed(pano);
    panorama.setVisible(true);
    panorama.setPano(pano);
    await loaded;
    if (panorama.getStatus() !== 'OK') return false;
    await painted;
    return true;
  }

  /** From where the photograph was taken, the camera turns to the place and takes in all of its outline. */
  private aim(panorama: google.maps.StreetViewPanorama, taken: google.maps.LatLng | null | undefined, place: Place): void {
    if (!taken) return;
    const { heading, angle, pitch } = sight(taken.toJSON(), place, place.outline, place.height);
    panorama.setPov({ heading, pitch });
    // Google halves the width of the view at each zoom level, from 180 degrees at zoom 0.
    panorama.setZoom(angle ? Math.max(0, Math.log2(180 / angle)) : GOOGLE_ZOOM);
  }

  private async show(location: Place): Promise<void> {
    const { service, Panorama } = this;
    if (!service || !Panorama) return;
    // Made only once there is a photograph to show: where there is none, nothing of Street View loads.
    const panorama = () => (this.panorama ??= this.create(Panorama));
    const version = ++this.requestVersion;
    this.loading.set(true);
    try {
      // Back where the viewer left off: the same panorama, looking the same way. Searching
      // again would often pick a neighbouring one and drift a little further each time.
      const memory = readMemory();
      if (memory && sameSpot(location, memory.at) && await this.open(panorama(), memory.pano)) {
        if (version === this.requestVersion) panorama().setPov({ heading: memory.heading, pitch: memory.pitch });
        this.missing.set(false);
        return;
      }
      if (version !== this.requestVersion) return;
      // Google's own photographs from the street: a visitor's photo sphere or an indoor tour seldom shows the place.
      const { data } = await service.getPanorama({ location, radius: REACH, sources: [google.maps.StreetViewSource.GOOGLE, google.maps.StreetViewSource.OUTDOOR], preference: google.maps.StreetViewPreference.NEAREST });
      if (this.destroyRef.destroyed || version !== this.requestVersion) return;
      if (!data.location?.pano) throw new Error('No panorama');
      await this.open(panorama(), data.location.pano);
      if (version === this.requestVersion) this.aim(panorama(), data.location.latLng, location);
      this.missing.set(false);
    } catch {
      if (!this.destroyRef.destroyed && version === this.requestVersion) {
        this.missing.set(true);
        this.panorama?.setVisible(false);
      }
    } finally {
      if (!this.destroyRef.destroyed && version === this.requestVersion) this.loading.set(false);
    }
  }
}
