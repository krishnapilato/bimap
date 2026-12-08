import { Injectable, signal } from '@angular/core';
import type * as L from 'leaflet';

export interface LatLng { lat: number; lng: number }

export const START: LatLng = { lat: 45.481, lng: 9.173 };

/**
 * The map shared by the workspace pages. The workspace owns the Leaflet map and the
 * Street View panel; the card shown on top (assets, users) borrows them through this service.
 */
@Injectable()
export class WorkspaceMap {
  readonly map = signal<L.Map | undefined>(undefined);
  /** Whether the Street View panel shares the screen with the map. */
  readonly panelOpen = signal(false);
  /** The place the Street View panel looks at. */
  readonly viewpoint = signal<LatLng>(START);
  /** The location the current card is about, where Street View opens. */
  readonly focus = signal<LatLng | null>(null);
  private pickHandler?: (position: L.LatLng) => void;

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
