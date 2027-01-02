import { Component, computed, DestroyRef, effect, inject, output, signal, untracked, ViewEncapsulation } from '@angular/core';
import { Router } from '@angular/router';
import * as L from 'leaflet';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../core/api';
import { WorkspaceMap } from '../workspace/workspace-map';
import { ExploreState } from './explore-state';
import { count } from './labels';
import { areaOf } from './map-questions';

interface Spot { x: number; y: number; count: number }
interface Room { left: number; top: number; right: number; bottom: number }

/** The area drawn, and how long the user's hand must have been still before it starts. */
const AREA = { width: 300, height: 210 };
const REST = 600;
/** What the tools, the scale and the edges of the map take. */
const TOOLS = 80;
const EDGE = 48;
/** What the user does to take over. */
const ACTIONS = ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const;

/** The corner of the area, inside the room, that takes in the most records; null when there is no room, or no record. */
export function densest(spots: readonly Spot[], { left, top, right, bottom }: Room, { width, height } = AREA): L.Point | null {
  if (right - left < width || bottom - top < height) return null;
  let most = 0;
  let best: L.Point | null = null;
  for (const { x, y } of spots) {
    const corner = L.point(Math.max(left, Math.min(x - width / 2, right - width)), Math.max(top, Math.min(y - height / 2, bottom - height)));
    const inside = spots.reduce((sum, spot) => sum + (spot.x >= corner.x && spot.x <= corner.x + width && spot.y >= corner.y && spot.y <= corner.y + height ? spot.count : 0), 0);
    if (inside > most) [most, best] = [inside, corner];
  }
  return best;
}

/**
 * Shows once, without a word, what the map is for: a hand draws an area where records are many,
 * they light up, and their number appears. The first thing the user does ends it.
 */
@Component({
  selector: 'app-demo',
  // Plain styles: their animations keep the names `ended` listens to.
  encapsulation: ViewEncapsulation.None,
  host: { 'aria-hidden': 'true' },
  template: `
    @if (scene(); as scene) {
      <div class="demo-scene" [style.left.px]="scene.corner.x" [style.top.px]="scene.corner.y" [style.width.px]="area.width" [style.height.px]="area.height" (animationend)="ended($event.animationName)">
        <div class="demo-area"></div>
        <p class="demo-count glass">{{ said() }}</p>
        <svg class="demo-hand" viewBox="0 0 24 24" width="28" height="28"><path d="M5 3l14 8-6 1.5L10 19z" fill="#fff" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" /></svg>
      </div>
    }
  `,
  styles: `
    app-demo {
      position: absolute;
      inset: 0;
      z-index: var(--z-scene);
      overflow: hidden;
      pointer-events: none;
    }
    .demo-scene {
      position: absolute;
      animation: demo-leave 0.3s 2.9s ease-in forwards;
    }
    .demo-area {
      position: absolute;
      inset: 0;
      border: 2px solid var(--color-lit);
      border-radius: 2px;
      background: color-mix(in oklab, var(--color-lit) 14%, transparent);
      animation: demo-draw 0.9s 0.6s cubic-bezier(0.45, 0, 0.3, 1) backwards;
    }
    .demo-hand {
      position: absolute;
      left: 100%;
      top: 100%;
      color: var(--color-base-content);
      filter: drop-shadow(0 2px 4px rgb(0 0 0 / 0.35));
      animation: demo-come 0.6s ease-out backwards, demo-hand 0.9s 0.6s cubic-bezier(0.45, 0, 0.3, 1) backwards;
    }
    .demo-count {
      --glass-tint: 88%;
      --glass-shadow: var(--shadow-panel);
      position: absolute;
      left: 50%;
      bottom: calc(100% + 12px);
      translate: -50% 0;
      border-radius: 999px;
      padding: 6px 16px;
      font-size: 1rem;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      animation: demo-count 0.35s 1.5s var(--ease-soft) backwards;
    }
    @keyframes demo-come {
      from { opacity: 0; left: 30%; top: -30%; }
      to { left: 0; top: 0; }
    }
    @keyframes demo-hand {
      from { left: 0; top: 0; }
    }
    @keyframes demo-draw {
      from { right: 100%; bottom: 100%; opacity: 0; }
      10% { opacity: 1; }
    }
    @keyframes demo-count {
      from { opacity: 0; translate: -50% 10px; }
    }
    @keyframes demo-leave {
      to { opacity: 0; }
    }
  `,
})
export class Demo {
  readonly done = output();

  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly state = inject(ExploreState);
  private readonly workspace = inject(WorkspaceMap);
  protected readonly area = AREA;
  protected readonly scene = signal<{ corner: L.Point; bounds: L.LatLngBounds; records: number } | null>(null);
  protected readonly said = computed(() => `${count(this.scene()?.records ?? 0)} records here`);
  private timer = 0;
  /** Where the pointer was last: the browser can say it moved when only the page did. */
  private pointer = '';

  constructor() {
    const stop = new AbortController();
    for (const action of ACTIONS) addEventListener(action, (event) => this.taken(event), { signal: stop.signal, capture: true, passive: true });
    effect(() => { if (this.state.shown().length) untracked(() => this.wait()); });
    inject(DestroyRef).onDestroy(() => {
      stop.abort();
      clearTimeout(this.timer);
      this.state.lightIn(null);
    });
  }

  /** The stylesheet keeps the time: the area is drawn, and later the whole scene has gone. */
  protected ended(animation: string): void {
    if (animation === 'demo-draw') this.state.lightIn(this.scene()?.bounds ?? null);
    if (animation === 'demo-leave') this.done.emit();
  }

  /** The hand that opened the map is often still moving: only that waits, and starts the wait again. */
  private taken(event: Event): void {
    const moved = event instanceof PointerEvent && event.type === 'pointermove';
    if (moved) {
      const pointer = `${event.clientX}:${event.clientY}`;
      if (pointer === this.pointer) return;
      this.pointer = pointer;
    }
    if (this.scene() || !moved) this.done.emit();
    else if (this.timer) this.wait();
  }

  private wait(): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.play(), REST);
  }

  private async play(): Promise<void> {
    if (this.scene()) return;
    const waited = this.timer;
    const map = this.workspace.map();
    if (!map || !this.router.url.startsWith('/explore') || this.state.selected()) {
      this.done.emit();
      return;
    }
    const size = map.getSize();
    const spots = this.state.shown().map(({ lat, lon, count: records }) => {
      const { x, y } = map.latLngToContainerPoint([lat, lon]);
      return { x, y, count: records };
    });
    const corner = densest(spots, { left: TOOLS, top: EDGE, right: size.x - this.workspace.covered() - EDGE, bottom: size.y - EDGE });
    if (!corner) {
      this.done.emit();
      return;
    }
    const bounds = L.latLngBounds(map.containerPointToLatLng(corner), map.containerPointToLatLng(corner.add([AREA.width, AREA.height])));
    const ring = [bounds.getSouthWest(), bounds.getNorthWest(), bounds.getNorthEast(), bounds.getSouthEast()];
    try {
      const { total } = await firstValueFrom(this.api.search({ ...this.state.filter(), area: areaOf(ring) }, null, 0, 1));
      // Unless the hand has moved meanwhile, and the wait has started again.
      if (waited === this.timer) this.scene.set({ corner, bounds, records: total });
    } catch {
      this.done.emit();
    }
  }
}
