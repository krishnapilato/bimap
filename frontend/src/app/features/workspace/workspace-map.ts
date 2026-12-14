import { inject, Injectable, signal } from '@angular/core';
import type * as L from 'leaflet';
import { CardRegistry } from '../../shared/card-registry';
import type { BoundaryPick } from './boundaries';
import type { SitePick } from './culture-sites';
import type { DrawingTools } from './drawing-tools';

export interface LatLng { lat: number; lng: number }

/** Where the map opens on a first visit: central Alessandria, among the demo assets. */
export const START: LatLng = { lat: 44.915, lng: 8.6175 };
export const START_ZOOM = 16;

/** A free side narrower than this, in pixels, is no better than the middle. */
const MIN_CLEAR = 120;

/** How far right of the middle of `view` a place should land to show beside the card that covers the middle. */
export function clearShift(view: DOMRectReadOnly, card: DOMRectReadOnly | null): number {
  const x = (view.left + view.right) / 2;
  const y = (view.top + view.bottom) / 2;
  if (!card || card.left > x || card.right < x || card.top > y || card.bottom < y) return 0;
  const left = card.left - view.left;
  const right = view.right - card.right;
  if (Math.max(left, right) < MIN_CLEAR) return 0;
  return Math.round((left > right ? view.left + left / 2 : card.right + right / 2) - x);
}

/** One kind of map event, handed to the card on top: the latest card to listen answers it. */
class MapEvent<A extends unknown[]> {
  private handler?: (...args: A) => void;

  /** Lets the current card answer this event; returns a function that stops it. */
  listen(handler: (...args: A) => void): () => void {
    this.handler = handler;
    return () => { if (this.handler === handler) this.handler = undefined; };
  }

  /** Hands the event to the card listening, if any; says whether one was. */
  emit(...args: A): boolean {
    this.handler?.(...args);
    return this.handler !== undefined;
  }
}

/**
 * The map shared by the workspace pages. The workspace owns the Leaflet map and the
 * Street View panel; the card shown on top (assets, users) borrows them through this service.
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
  /** A click on the map, where nothing else took it. Unanswered, it points Street View there. */
  readonly clicks = new MapEvent<[position: L.LatLng]>();
  /** A shape drawn with the drawing tools. Unanswered, it stays a sketch. */
  readonly shapes = new MapEvent<[layer: L.Layer]>();
  /** A click on an ISTAT boundary. */
  readonly boundaries = new MapEvent<Parameters<BoundaryPick>>();
  /** A click on a place of culture. */
  readonly sites = new MapEvent<Parameters<SitePick>>();
  /** The drawing tools, once they have loaded. */
  drawingTools?: DrawingTools;

  /** Picks the polygon tool, ready to outline an area. */
  drawArea(): void {
    this.drawingTools?.drawArea();
  }

  /** Flies to a place so that it lands beside the open card rather than under it. */
  flyTo(position: L.LatLngExpression, zoom: number): void {
    const map = this.map();
    if (!map) return;
    const shift = clearShift(map.getContainer().getBoundingClientRect(), this.cards.bounds());
    // The map's centre moves the other way, so the place shows that far from the middle.
    map.flyTo(shift ? map.unproject(map.project(position, zoom).subtract([shift, 0]), zoom) : position, zoom);
  }

  /** A map click: the current card picks the place, otherwise Street View looks at it. */
  pick(position: L.LatLng): void {
    if (!this.clicks.emit(position)) this.look(position);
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
