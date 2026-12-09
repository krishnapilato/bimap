import { afterNextRender, Component, DestroyRef, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideColumns2, lucideKeyboard, lucideMap, lucidePersonStanding, lucideSatellite } from '@ng-icons/lucide';
import * as L from 'leaflet';
import { FloatingCard } from '../../shared/floating-card';
import { googleTiles } from '../../shared/google-tiles';
import { Enter, fade, slide } from '../../shared/motion';
import { Navbar } from '../../shared/navbar';
import { shortcutKey } from '../../shared/shortcuts';
import { ToastService } from '../../shared/toast.service';
import { StreetViewPanel } from './street-view-panel';
import { LatLng, START, WorkspaceMap } from './workspace-map';

/** The map view is remembered between visits under this key. */
const VIEW_KEY = 'bimap-map-view';

interface MapView { lat: number; lng: number; zoom: number; satellite: boolean; panel: boolean }

function readView(): MapView | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null');
    if (!value || typeof value !== 'object') return null;
    const { lat, lng, zoom, satellite, panel } = value as Partial<MapView>;
    if (typeof lat !== 'number' || typeof lng !== 'number' || typeof zoom !== 'number' || !ITALY.contains([lat, lng])) return null;
    return { lat, lng, zoom: Math.min(18, Math.max(8, Math.round(zoom))), satellite: satellite === true, panel: panel === true };
  } catch {
    return null;
  }
}

/** Keyboard shortcuts, listed in the help panel. */
const SHORTCUTS: readonly [string, string][] = [
  ['N', 'New asset or user'],
  ['/', 'Search'],
  ['R', 'Show or hide the asset register'],
  ['S', 'Switch map and satellite'],
  ['P', 'Open or close the Street View panel'],
  ['V', 'Street View mode'],
  ['L', 'Put the cards back where they start'],
  ['Esc', 'Close this list, the panel, then the card in front'],
  ['?', 'Show this list'],
];

const link = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;

/**
 * Italy, from Lampedusa to the Alps and from the French border to Otranto. The map
 * cannot be dragged past these edges: every asset is in an Italian municipality.
 */
const ITALY = L.latLngBounds([35.2, 6.4], [47.3, 18.8]);

/**
 * A map whose pans stop at its edges. Leaflet's drag holds at maxBounds, but the glide
 * after a quick drag (inertia) does not: it overshoots and springs back, so repeated
 * flings throw the view about. Clamping every pan keeps the view inside, glide included.
 */
const BoundedMap = L.Map.extend({
  panBy(this: L.Map, offset: L.PointExpression, options?: L.PanOptions) {
    const limits = ITALY;
    const size = this.getSize();
    const topLeft = this.latLngToContainerPoint(limits.getNorthWest());
    const bottomRight = this.latLngToContainerPoint(limits.getSouthEast());
    const clamp = (value: number, min: number, max: number) => (min > max ? value : Math.min(Math.max(value, min), max));
    const { x, y } = L.point(offset);
    return L.Map.prototype.panBy.call(this, [clamp(x, topLeft.x, bottomRight.x - size.x), clamp(y, topLeft.y, bottomRight.y - size.y)], options);
  },
}) as unknown as new (element: HTMLElement, options?: L.MapOptions) => L.Map;

/**
 * Stops a drag at Italy's edges. Leaflet works out its own limit once, when a drag
 * starts, so a drag begun while the map is still gliding from the last one can slip
 * past the edge; this works it out again on every step instead.
 */
function holdEdges(map: L.Map): void {
  const draggable = (map.dragging as unknown as { _draggable?: L.Draggable & { _newPos?: L.Point } })._draggable;
  draggable?.on('predrag', () => {
    const position = draggable._newPos;
    if (!position) return;
    const size = map.getSize();
    const topLeft = map.latLngToLayerPoint(ITALY.getNorthWest());
    const bottomRight = map.latLngToLayerPoint(ITALY.getSouthEast());
    // The map pane sits at -position, so the view spans -position to -position + size.
    const clamp = (value: number, min: number, max: number) => (min > max ? value : Math.min(Math.max(value, min), max));
    draggable._newPos = L.point(clamp(position.x, size.x - bottomRight.x, -topLeft.x), clamp(position.y, size.y - bottomRight.y, -topLeft.y));
  });
}

/** The app, its author, the map data and the map library, in the map's bottom-right credits. */
const CREDITS = [
  `BiMap · ${link('https://www.linkedin.com/in/khovakrishnapilato/', 'Khova Krishna Pilato')}`,
  `Map data © ${new Date().getFullYear()} ${link('https://www.google.com/maps', 'Google')}`,
  link('https://leafletjs.com', `Leaflet ${L.version}`),
].join(' · ');

/**
 * Full-screen map with Street View coverage, an optional Street View panel and the page
 * cards (assets, users) floating on top. The map stays in place while the cards change.
 */
@Component({
  selector: 'app-workspace',
  imports: [Enter, Navbar, NgIcon, RouterOutlet, StreetViewPanel],
  providers: [WorkspaceMap, provideIcons({ lucideColumns2, lucideKeyboard, lucideMap, lucidePersonStanding, lucideSatellite })],
  host: { '(document:keydown)': 'shortcut($event)' },
  template: `
    <main class="relative flex h-dvh w-full overflow-hidden bg-base-200">
      <div class="relative min-h-0 min-w-0 flex-1">
        <div #map role="region" aria-label="Map" class="absolute inset-0"></div>
        <button type="button" data-card-obstacle class="btn btn-square btn-sm absolute top-[5.25rem] left-[10px] z-[1000]" [class.glass]="!streetView()" [class.btn-primary]="streetView()" [attr.aria-pressed]="streetView()" title="Street View mode (V): click a blue street to open it in Google Maps" aria-label="Street View mode" (click)="toggleStreetView()">
          <ng-icon name="lucidePersonStanding" size="1.125rem" aria-hidden="true" />
        </button>
      </div>

      @if (workspace.panelOpen()) {
        <app-street-view-panel #panel class="min-h-0 min-w-0 flex-1 border-l border-base-300" [location]="workspace.viewpoint()" (moved)="follow($event)" (closed)="togglePanel()" />
      }

      <div data-card-obstacle class="absolute top-3 right-3 z-[5000] flex items-center gap-2" appEnter="0.1">
        <div class="glass join rounded-field p-0.5">
          <button type="button" class="btn join-item btn-sm" [class.btn-ghost]="satellite()" [class.btn-primary]="!satellite()" [attr.aria-pressed]="!satellite()" (click)="setSatellite(false)"><ng-icon name="lucideMap" size="1rem" aria-hidden="true" />Map</button>
          <button type="button" class="btn join-item btn-sm" [class.btn-ghost]="!satellite()" [class.btn-primary]="satellite()" [attr.aria-pressed]="satellite()" (click)="setSatellite(true)"><ng-icon name="lucideSatellite" size="1rem" aria-hidden="true" />Satellite</button>
        </div>
        <button type="button" class="tooltip tooltip-bottom btn btn-square btn-sm" [class.glass]="!workspace.panelOpen()" [class.btn-primary]="workspace.panelOpen()" [attr.aria-pressed]="workspace.panelOpen()" [attr.data-tip]="workspace.panelOpen() ? 'Close Street View panel (P)' : 'Open Street View panel (P)'" aria-label="Street View panel" (click)="togglePanel()">
          <ng-icon name="lucideColumns2" size="1.125rem" aria-hidden="true" />
        </button>
        <button type="button" class="tooltip tooltip-bottom btn btn-square btn-sm" [class.glass]="!helpOpen()" [class.btn-primary]="helpOpen()" [attr.aria-expanded]="helpOpen()" aria-controls="shortcuts" data-tip="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts" (click)="helpOpen.set(!helpOpen())">
          <ng-icon name="lucideKeyboard" size="1.125rem" aria-hidden="true" />
        </button>
        <div class="glass rounded-field p-0.5">
          <app-navbar />
        </div>
      </div>

      @if (helpOpen()) {
        <section id="shortcuts" class="glass absolute top-16 right-3 z-[5000] w-72 rounded-box p-4" aria-label="Keyboard shortcuts" appEnter>
          <h2 class="mb-3 text-sm font-semibold">Keyboard shortcuts</h2>
          <dl class="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-sm">
            @for (shortcut of shortcuts; track shortcut[0]) {
              <dt><kbd class="kbd kbd-sm min-w-8">{{ shortcut[0] }}</kbd></dt>
              <dd class="text-base-content/75">{{ shortcut[1] }}</dd>
            }
          </dl>
        </section>
      }

      <router-outlet />
    </main>
  `,
})
export class Workspace {
  protected readonly workspace = inject(WorkspaceMap);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mapElement = viewChild.required<ElementRef<HTMLElement>>('map');
  private readonly panel = viewChild(StreetViewPanel);
  private stopFade?: () => void;
  private readonly injector = inject(Injector);
  private sliding = false;
  private readonly road = googleTiles('roads');
  private readonly aerial = googleTiles('satellite');
  private readonly coverage = googleTiles('street-view');
  /** Where the viewer stands in the Street View panel. */
  private readonly viewer = L.circleMarker([0, 0], { radius: 6, color: '#fff', weight: 2, fillColor: '#f59e0b', fillOpacity: 1 });

  protected readonly satellite = signal(false);
  protected readonly streetView = signal(false);
  protected readonly helpOpen = signal(false);
  protected readonly shortcuts = SHORTCUTS;

  constructor() {
    afterNextRender(() => {
      // The Street View coverage overlay is always on, above the road or satellite base map.
      // Slightly see-through, so the blue lines sit softly on the map and on satellite imagery.
      this.coverage.setZIndex(10).setOpacity(0.75);
      // Open where the user left off: same place, zoom, base map and panel.
      const view = readView();
      this.satellite.set(view?.satellite ?? false);
      const base = view?.satellite ? this.aerial : this.road;
      const map = new BoundedMap(this.mapElement().nativeElement, { attributionControl: false, maxZoom: 18, minZoom: 8, maxBounds: ITALY, maxBoundsViscosity: 1, layers: [base, this.coverage] })
        .setView(view ? [view.lat, view.lng] : START, view?.zoom ?? 15);
      map.on('moveend', () => this.saveView());
      holdEdges(map);
      L.control.scale({ imperial: false }).addTo(map);
      L.control.attribution({ prefix: false }).addAttribution(CREDITS).addTo(map);
      map.on('click', ({ latlng }) => {
        if (this.streetView()) window.open(`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${latlng.lat},${latlng.lng}`, '_blank', 'noopener');
        else this.workspace.pick(latlng);
      });
      // The map shares the screen with the Street View panel when it is open.
      const resize = new ResizeObserver(() => { map.invalidateSize(); FloatingCard.settleAll(); });
      resize.observe(this.mapElement().nativeElement);
      this.workspace.map.set(map);
      if (view?.panel) this.workspace.togglePanel();
      this.destroyRef.onDestroy(() => { resize.disconnect(); this.workspace.map.set(undefined); map.remove(); });
    });
  }

  protected shortcut(event: KeyboardEvent): void {
    const key = shortcutKey(event);
    if (key === 's') this.setSatellite(!this.satellite());
    else if (key === 'p') void this.togglePanel();
    else if (key === 'v') this.toggleStreetView();
    else if (key === '?') this.helpOpen.update((open) => !open);
    else if (key === 'Escape' && this.helpOpen()) this.helpOpen.set(false);
    else if (key === 'Escape' && this.workspace.panelOpen()) void this.togglePanel();
    else if (key === 'l') FloatingCard.resetAll();
    else if (key !== 'Escape' || !FloatingCard.minimizeFront()) return;
    event.preventDefault();
  }

  private saveView(): void {
    const map = this.workspace.map();
    if (!map) return;
    const { lat, lng } = map.getCenter();
    const view: MapView = { lat, lng, zoom: map.getZoom(), satellite: this.satellite(), panel: this.workspace.panelOpen() };
    try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); }
    catch { /* Blocked storage only means the view is not remembered. */ }
  }

  protected toggleStreetView(): void {
    const on = !this.streetView();
    this.streetView.set(on);
    this.toast.show(on ? 'Click a blue street to open it in Google Street View.' : 'Street View mode is off.');
  }

  protected async togglePanel(): Promise<void> {
    if (this.sliding) return;
    this.sliding = true;
    try {
      if (this.workspace.panelOpen()) {
        const panel = this.panel()?.element;
        if (panel) await slide(panel, false);
        this.viewer.remove();
        this.workspace.togglePanel();
      } else {
        this.workspace.togglePanel();
        await new Promise<void>((done) => afterNextRender(done, { injector: this.injector }));
        const panel = this.panel()?.element;
        if (panel) await slide(panel, true);
      }
    } finally {
      this.sliding = false;
      this.saveView();
    }
  }

  /** Cross-fades the base map; the Street View coverage stays on top. */
  protected setSatellite(satellite: boolean): void {
    const map = this.workspace.map();
    if (!map || satellite === this.satellite()) return;
    this.satellite.set(satellite);
    const [incoming, outgoing] = satellite ? [this.aerial, this.road] : [this.road, this.aerial];
    this.stopFade?.();
    const start = map.hasLayer(incoming) ? (incoming.options.opacity ?? 1) : 0;
    incoming.setOpacity(start);
    map.addLayer(incoming);
    incoming.bringToFront();
    this.coverage.bringToFront();
    this.stopFade = fade(start, 1, (opacity) => incoming.setOpacity(opacity), () => outgoing.remove());
    this.saveView();
  }

  /** Follows the viewer on the map as they walk through the Street View panel. */
  protected follow(position: LatLng): void {
    const map = this.workspace.map();
    if (!map) return;
    this.viewer.setLatLng(position).addTo(map);
    map.panTo(position);
  }
}
