import { Component, computed, effect, ElementRef, input, output, signal, untracked, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorX } from '@ng-icons/phosphor-icons/regular';
import { loadStreetView } from '../../shared/google-maps';
import { GoogleView, GoogleViewStatus } from './google-view';
import { readMemory, sameSpot, writeMemory } from './street-view-memory';
import { LatLng } from './workspace-map';

/** Never wait longer than this for a panorama to load. */
const LOAD_TIMEOUT = 8_000;
/** How the viewer looks the first time. */
const FIRST_LOOK = { heading: 165, pitch: 0, zoom: 1 };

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
  providers: [provideIcons({ phosphorX })],
  host: { class: 'relative block bg-base-200' },
  template: `
    <div #panorama class="absolute inset-0" role="region" aria-label="Street View"></div>
    <app-google-view-status name="Street View" icon="phosphorPersonSimpleWalk" [link]="googleMapsLink()" [loading]="loading()" [error]="error()" [unavailable]="unavailable()" (retry)="start()" />
    @if (missing()) {
      <p class="absolute inset-0 grid place-items-center bg-base-200 px-6 text-center text-base-content/70">No Street View here. Click a blue street on the map.</p>
    }
    <button type="button" class="glass btn btn-circle btn-sm absolute top-3 left-3 z-10" aria-label="Close Street View" title="Close Street View" (click)="closed.emit()">
      <ng-icon name="phosphorX" size="1rem" aria-hidden="true" />
    </button>
  `,
})
export class StreetViewPanel extends GoogleView {
  /** The place to look at; the nearest panorama within 50 metres is shown. */
  readonly location = input.required<LatLng>();
  /** Emits where the viewer stands as they walk through Street View. */
  readonly moved = output<LatLng>();
  readonly closed = output();

  protected readonly missing = signal(false);
  protected readonly googleMapsLink = computed(() => {
    const { lat, lng } = this.location();
    return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
  });
  private readonly panoramaElement = viewChild.required<ElementRef<HTMLElement>>('panorama');
  private panorama?: google.maps.StreetViewPanorama;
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
    this.panorama ??= this.create(StreetViewPanorama);
    this.service ??= new StreetViewService();
    await this.show(this.location());
  }

  private create(Panorama: typeof google.maps.StreetViewPanorama): google.maps.StreetViewPanorama {
    const { heading, pitch, zoom } = readMemory() ?? FIRST_LOOK;
    const panorama = new Panorama(this.panoramaElement().nativeElement, {
      pov: { heading, pitch },
      zoom,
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
