import { inject, Injectable, signal } from '@angular/core';
import * as L from 'leaflet';
import { Subject } from 'rxjs';
import { CardRegistry } from '../../shared/card-registry';
import type { BoundaryPick } from './boundaries';
import type { SitePick } from './culture-sites';

export interface LatLng { lat: number; lng: number }

/** Where the map opens on a first visit: the historic centre of Florence. */
export const START: LatLng = { lat: 43.7696, lng: 11.2558 };
export const START_ZOOM = 14;

/** Close enough to tell one building from the next. */
export const CLOSE_ZOOM = 17;
/** Kept clear around an area shown whole, in pixels, both sides together. */
const MARGIN = 96;
/** A free side narrower than this, in pixels, is no better than the middle. */
const MIN_CLEAR = 120;

/** How far right of the middle of `view` the middle of the wider side beside the card is. */
function sideShift(view: DOMRectReadOnly, card: DOMRectReadOnly): number {
  const left = card.left - view.left;
  const right = view.right - card.right;
  if (Math.max(left, right) < MIN_CLEAR) return 0;
  return Math.round((left > right ? view.left + left / 2 : card.right + right / 2) - (view.left + view.right) / 2);
}

/** The same, for a place: it moves aside only when the card covers the middle. */
export function clearShift(view: DOMRectReadOnly, card: DOMRectReadOnly | null): number {
  const x = (view.left + view.right) / 2;
  const y = (view.top + view.bottom) / 2;
  return !card || card.left > x || card.right < x || card.top > y || card.bottom < y ? 0 : sideShift(view, card);
}

/**
 * The map shared by the workspace pages. The workspace owns the Leaflet map and the
 * Street View panel; the card shown on top borrows them through this service.
 */
@Injectable()
export class WorkspaceMap {
  private readonly cards = inject(CardRegistry);
  readonly map = signal<L.Map | undefined>(undefined);
  /** Whether the Street View panel shares the screen with the map. */
  readonly panelOpen = signal(false);
  /** The place the Street View panel looks at. */
  readonly viewpoint = signal<LatLng>(START);
  /** The location the current card is about, where Street View opens. */
  readonly focus = signal<LatLng | null>(null);
  /** A shape drawn with the drawing tools. */
  readonly shapes = new Subject<L.Layer>();
  /** A click on an ISTAT boundary. */
  readonly boundaries = new Subject<BoundaryPick>();
  /** A click on a place of culture. */
  readonly sites = new Subject<SitePick>();

  /** Flies to a place so that it lands beside the open card rather than under it; resolves when the map stops. */
  flyTo(position: L.LatLngExpression, zoom: number, shiftOf = clearShift): Promise<void> {
    const map = this.map();
    if (!map) return Promise.resolve();
    const shift = shiftOf(map.getContainer().getBoundingClientRect(), this.cards.bounds());
    // The map's centre moves the other way, so the place shows that far from the middle.
    // Far away, seconds of flight over grey tiles would only delay the answer: the map jumps.
    const animate = map.getBounds().pad(4).contains(position);
    return new Promise((arrived) => {
      // Listening first: a jump arrives before flyTo returns. A press on the map stops a flight without a moveend.
      map.once('moveend mousedown', () => { arrived(); });
      map.flyTo(shift ? map.unproject(map.project(position, zoom).subtract([shift, 0]), zoom) : position, zoom, { animate });
    });
  }

  /** Flies to the closest view of an area that the open card leaves clear. */
  fitTo(bounds: L.LatLngBounds): Promise<void> {
    const map = this.map();
    if (!map) return Promise.resolve();
    const card = this.cards.bounds();
    const view = map.getContainer().getBoundingClientRect();
    const shift = card ? sideShift(view, card) : 0;
    // The place is the wider side, not all that the card leaves: with the card in the middle there are two.
    const side = card && shift ? Math.max(card.left - view.left, view.right - card.right) : view.width;
    const taken = L.point(view.width - side + MARGIN, MARGIN);
    return this.flyTo(bounds.getCenter(), Math.min(map.getBoundsZoom(bounds, false, taken), CLOSE_ZOOM), () => shift);
  }

  /** Points the Street View panel at a place, if it is open. */
  look(position: LatLng): void {
    if (this.panelOpen()) this.viewpoint.set({ lat: position.lat, lng: position.lng });
  }

  togglePanel(): void {
    const open = !this.panelOpen();
    if (open) {
      const centre = this.map()?.getCenter() ?? START;
      this.viewpoint.set(this.focus() ?? { lat: centre.lat, lng: centre.lng });
    }
    this.panelOpen.set(open);
  }
}
