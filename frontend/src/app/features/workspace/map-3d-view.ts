import { Component, computed, ElementRef, input, viewChild } from '@angular/core';
import { allowView, countView, loadMaps3d } from '../../shared/google-maps';
import { ITALY, ZOOM } from './bounded-map';
import { GoogleView, GoogleViewStatus } from './google-view';

export interface Camera { lat: number; lng: number; zoom: number }

/** How far the 3D camera stands back for a given map zoom, in metres. */
const range = (zoom: number) => 35_000_000 / 2 ** zoom;
const zoomFor = (metres: number) => Math.log2(35_000_000 / metres);
/** The longest the first drawing is waited for; after that the scene shows while it sharpens, like Google Maps. */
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
  imports: [GoogleViewStatus],
  host: { class: 'block bg-base-200' },
  template: `
    <div #scene class="absolute inset-0" role="region" aria-label="3D view"></div>
    <app-google-view-status name="The 3D view" icon="phosphorCube" [loading]="reloading()" [error]="error()" (retry)="start()" />
  `,
})
export class Map3dView extends GoogleView {
  /** Where the 3D camera starts: the centre and zoom of the map. */
  readonly camera = input.required<Camera>();

  readonly link = computed(() => {
    const { lat, lng, zoom } = this.camera();
    return `https://www.google.com/maps/@${lat},${lng},${Math.round(range(zoom))}m/data=!3m1!1e3`;
  });
  private readonly sceneElement = viewChild.required<ElementRef<HTMLElement>>('scene');
  private scene?: google.maps.maps3d.Map3DElement;

  /** Where the 3D camera looks now, so the flat map can follow when the view closes. */
  view(): Camera | null {
    const center = this.scene?.center;
    const metres = this.scene?.range;
    if (!center || !metres) return null;
    const { lat, lng } = 'lat' in center && typeof center.lat === 'function' ? center.toJSON() : center as google.maps.LatLngAltitudeLiteral;
    return { lat, lng, zoom: zoomFor(metres) };
  }

  protected async load(): Promise<void> {
    const { Map3DElement } = await loadMaps3d();
    if (this.destroyRef.destroyed) return;
    const { lat, lng, zoom } = this.camera();
    // The same edges as the flat map: Italy, seen from no higher than its farthest zoom.
    const italy = { north: ITALY.getNorth(), south: ITALY.getSouth(), east: ITALY.getEast(), west: ITALY.getWest() };
    if (!this.scene) {
      allowView();
      countView();
      const camera = { center: { lat, lng, altitude: 0 }, range: range(zoom), tilt: 60, heading: 0 };
      this.scene = new Map3DElement({ ...camera, mode: 'HYBRID', bounds: italy, maxAltitude: range(ZOOM.min) });
      // The element counts from the sea, which in a town on high ground is under the houses: only a flight can count from the ground.
      this.scene.flyCameraTo({ endCamera: { ...camera, altitudeMode: 'RELATIVE_TO_GROUND' }, durationMillis: 0 });
    }
    const drawn = steady(this.scene);
    this.sceneElement().nativeElement.replaceChildren(this.scene);
    // Out of sight for the first black frames, then the scene sharpens in view.
    await drawn;
    this.loading.set(false);
  }
}
