import { inject, Injectable, signal } from '@angular/core';
import type * as L from 'leaflet';
import { clearShift } from '../../shared/card-geometry';
import { CardRegistry } from '../../shared/card-registry';
import type { BoundaryPick } from './boundaries';
import type { SitePick } from './culture-sites';
import type { DrawingTools } from './drawing-tools';

export interface LatLng { lat: number; lng: number }

/** Where the map opens on a first visit: central Alessandria, among the demo assets. */
export const START: LatLng = { lat: 44.915, lng: 8.6175 };
export const START_ZOOM = 16;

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
  private pickHandler?: (position: L.LatLng) => void;
  private shapeHandler?: (layer: L.Layer) => void;
  private boundaryHandler?: BoundaryPick;
  private siteHandler?: SitePick;
  /** The drawing tools, once they have loaded. */
  drawingTools?: DrawingTools;

  /** Picks the polygon tool, ready to outline an area. */
  drawArea(): void {
    this.drawingTools?.drawArea();
  }

  /** Lets the current card take the shapes drawn on the map; returns a function that stops it. */
  onShape(handler: (layer: L.Layer) => void): () => void {
    this.shapeHandler = handler;
    return () => { if (this.shapeHandler === handler) this.shapeHandler = undefined; };
  }

  /** A shape was drawn: the current card may take it, otherwise it stays a sketch. */
  shape(layer: L.Layer): void {
    this.shapeHandler?.(layer);
  }

  /** Lets the current card answer clicks on the ISTAT boundaries; returns a function that stops it. */
  onBoundary(handler: BoundaryPick): () => void {
    this.boundaryHandler = handler;
    return () => { if (this.boundaryHandler === handler) this.boundaryHandler = undefined; };
  }

  /** An administrative boundary was clicked. */
  boundary(...pick: Parameters<BoundaryPick>): void {
    this.boundaryHandler?.(...pick);
  }

  /** Lets the current card answer clicks on the places of culture; returns a function that stops it. */
  onSite(handler: SitePick): () => void {
    this.siteHandler = handler;
    return () => { if (this.siteHandler === handler) this.siteHandler = undefined; };
  }

  /** A place of culture was clicked. */
  site(...pick: Parameters<SitePick>): void {
    this.siteHandler?.(...pick);
  }

  /** Flies to a place so that it lands beside the open card rather than under it. */
  flyTo(position: L.LatLngExpression, zoom: number): void {
    const map = this.map();
    if (!map) return;
    const shift = clearShift(map.getContainer().getBoundingClientRect(), this.cards.openBounds());
    if (!shift.x && !shift.y) {
      map.flyTo(position, zoom);
      return;
    }
    // The map's centre moves the other way, so the place shows that far from the middle.
    map.flyTo(map.unproject(map.project(position, zoom).subtract([shift.x, shift.y]), zoom), zoom);
  }

  /** Lets the current card handle map clicks; returns a function that stops it. */
  onPick(handler: (position: L.LatLng) => void): () => void {
    this.pickHandler = handler;
    return () => { if (this.pickHandler === handler) this.pickHandler = undefined; };
  }

  /** A map click: the current card picks the place, otherwise Street View looks at it. */
  pick(position: L.LatLng): void {
    if (this.pickHandler) this.pickHandler(position);
    else this.look(position);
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
