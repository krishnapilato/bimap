import { afterNextRender, Component, DestroyRef, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorBinoculars, phosphorKeyboard, phosphorSignOut, phosphorStack } from '@ng-icons/phosphor-icons/regular';
import * as L from 'leaflet';
import { CardRegistry } from '../../shared/card-registry';
import { preloadGoogleMaps } from '../../shared/google-maps';
import { googleTiles } from '../../shared/google-tiles';
import { Enter, genie, slide, slipIn, slipOut, stretch, tilt } from '../../shared/motion';
import { Navbar } from '../../shared/navbar';
import { shortcutKey } from '../../shared/shortcuts';
import { Camera, Map3dView } from './map-3d-view';
import { LayersPanel, MapLayers } from './map-layers';
import { StreetViewPanel } from './street-view-panel';
import { LatLng, START, START_ZOOM, WorkspaceMap } from './workspace-map';

/** The map view is remembered between visits under this key. */
const VIEW_KEY = 'bimap-map-view';

interface MapView { lat: number; lng: number; zoom: number; panel: boolean }

function readView(): MapView | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null');
    if (!value || typeof value !== 'object') return null;
    const { lat, lng, zoom, panel } = value as Partial<MapView>;
    if (typeof lat !== 'number' || typeof lng !== 'number' || typeof zoom !== 'number' || !ITALY.contains([lat, lng])) return null;
    return { lat, lng, zoom: Math.min(18, Math.max(8, Math.round(zoom))), panel: panel === true };
  } catch {
    return null;
  }
}

/** Keyboard shortcuts, listed in the help panel. */
const SHORTCUTS: readonly [string, string][] = [
  ['N', 'New asset or user'],
  ['/', 'Search'],
  ['R', 'Show or hide the asset register'],
  ['D', 'Switch between the flat map and the 3D view'],
  ['P', 'Open or close the Street View panel'],
  ['B', 'Show or hide the map layers'],
  ['L', 'Put the cards back where they start'],
  ['Esc', 'Close this list, the 3D view, the panel, then the card in front into the menu'],
  ['?', 'Show this list'],
];

type Menu = 'help' | 'layers';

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

/**
 * Full-screen map with Street View coverage, an optional Street View panel and the page
 * cards (assets, users) floating on top. The map stays in place while the cards change.
 */
@Component({
  selector: 'app-workspace',
  imports: [Enter, LayersPanel, Map3dView, Navbar, NgIcon, RouterOutlet, StreetViewPanel],
  providers: [WorkspaceMap, MapLayers, provideIcons({ phosphorBinoculars, phosphorKeyboard, phosphorSignOut, phosphorStack })],
  host: { '(document:keydown)': 'shortcut($event)', '(document:pointerdown)': 'closeMenuOutside($event)' },
  template: `
    <main class="relative flex h-dvh w-full overflow-hidden bg-base-200">
      <div class="relative min-h-0 min-w-0 flex-1">
        <div #map role="region" aria-label="Map" class="absolute inset-0"></div>
        @if (camera(); as camera) {
          <app-map-3d-view class="absolute inset-0 z-[1001]" [camera]="camera" />
        }
        <button type="button" data-card-obstacle class="glass btn btn-square btn-sm absolute left-[10px] z-[1002] text-xs font-semibold" [style.top]="camera() ? '10px' : toggleTop()" [attr.aria-pressed]="camera() !== null" [title]="camera() ? 'Back to the flat map (D)' : '3D view of the buildings (D)'" [attr.aria-label]="camera() ? 'Switch to 2D' : 'Switch to 3D'" (click)="toggle3d()">
          {{ camera() ? '2D' : '3D' }}
        </button>
        @if (!camera()) {
          <button #layersButton type="button" data-card-obstacle class="glass btn btn-square btn-sm absolute left-[10px] z-[1002]" [class.btn-active]="menu() === 'layers'" [style.top]="'calc(' + toggleTop() + ' + 2.5rem)'" [attr.aria-expanded]="menu() === 'layers'" aria-controls="layers" title="Layers: boundaries and places of culture (B)" aria-label="Layers" (click)="toggleMenu('layers')">
            <ng-icon name="phosphorStack" size="1rem" aria-hidden="true" />
          </button>
        }
        @if (menu() === 'layers') {
          <section #menuPanel id="layers" class="glass absolute left-[52px] z-[5000] w-72 rounded-box p-4" [style.top]="'calc(' + toggleTop() + ' + 2.5rem)'" aria-label="Map layers">
            <app-layers-panel />
          </section>
        }
      </div>

      @if (workspace.panelOpen()) {
        <app-street-view-panel #panel class="min-h-0 min-w-0 flex-1 border-l border-base-300" [location]="workspace.viewpoint()" (moved)="follow($event)" (closed)="togglePanel()" />
      }

      <div #toolbar data-card-obstacle class="glass absolute top-3 right-3 z-[5000] overflow-hidden whitespace-nowrap rounded-field p-0.5" appEnter="0.1">
        @if (confirmingSignOut()) {
          <div class="flex items-center gap-1" role="alertdialog" aria-labelledby="sign-out-question">
            <span id="sign-out-question" data-slip class="px-3 text-sm font-medium">Sign out of BiMap?</span>
            <button #cancelSignOut type="button" class="btn btn-ghost btn-sm" (click)="askSignOut(false)">Cancel</button>
            <button type="button" class="btn btn-primary btn-sm" (click)="signOut()">
              <ng-icon name="phosphorSignOut" size="1rem" aria-hidden="true" />Sign out
            </button>
          </div>
        } @else {
          <div class="flex items-center gap-1">
            <button type="button" class="btn btn-ghost btn-sm" [class.btn-active]="workspace.panelOpen()" [attr.aria-pressed]="workspace.panelOpen()" title="Open or close the Street View panel (P)" (click)="togglePanel()">
              <ng-icon name="phosphorBinoculars" size="1rem" aria-hidden="true" />Street View
            </button>
            <button type="button" class="btn btn-ghost btn-sm" [class.btn-active]="menu() === 'help'" [attr.aria-expanded]="menu() === 'help'" aria-controls="shortcuts" title="Keyboard shortcuts (?)" (click)="toggleMenu('help')" #helpButton>
              <ng-icon name="phosphorKeyboard" size="1rem" aria-hidden="true" />Shortcuts
            </button>
            <span class="mx-0.5 h-5 w-px bg-black/10" aria-hidden="true"></span>
            <app-navbar (signOut)="askSignOut(true)" />
          </div>
        }
      </div>

      @if (menu() === 'help') {
        <section #menuPanel id="shortcuts" class="glass absolute top-16 right-3 z-[5000] w-72 rounded-box p-4" aria-label="Keyboard shortcuts">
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
  private readonly cards = inject(CardRegistry);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mapElement = viewChild.required<ElementRef<HTMLElement>>('map');
  private readonly panel = viewChild(StreetViewPanel);
  private readonly scene = viewChild(Map3dView);
  private readonly injector = inject(Injector);
  private sliding = false;
  private readonly road = googleTiles('roads');
  private readonly coverage = googleTiles('street-view');
  /** Where the viewer stands in the Street View panel. */
  private readonly viewer = L.circleMarker([0, 0], { radius: 6, color: '#fff', weight: 2, fillColor: '#f59e0b', fillOpacity: 1 });

  /** Where the 3D view opened, while it is shown over the map. */
  protected readonly camera = signal<Camera | null>(null);
  /** The menu panel open under the toolbar, if any. */
  protected readonly menu = signal<Menu | null>(null);
  private readonly layers = inject(MapLayers);
  /** The toolbar asks whether to sign out instead of showing the menu. */
  protected readonly confirmingSignOut = signal(false);
  private readonly toolbar = viewChild.required<ElementRef<HTMLElement>>('toolbar');
  private readonly cancelSignOut = viewChild<ElementRef<HTMLButtonElement>>('cancelSignOut');
  private readonly helpButton = viewChild<ElementRef<HTMLElement>>('helpButton');
  private readonly layersButton = viewChild<ElementRef<HTMLElement>>('layersButton');
  private readonly menuPanel = viewChild<ElementRef<HTMLElement>>('menuPanel');
  private menuMoving = false;
  private signOutMoving = false;
  private switching = false;
  private readonly router = inject(Router);
  /** Where the 2D/3D switch sits over the map: under the zoom, then under the drawing tools. */
  protected readonly toggleTop = signal('5.25rem');
  protected readonly shortcuts = SHORTCUTS;

  constructor() {
    afterNextRender(() => {
      // The Street View coverage overlay is always on, half see-through so the blue stays quiet.
      this.coverage.setZIndex(10).setOpacity(0.5);
      // Open where the user left off: same place, zoom and panel.
      const view = readView();
      const map = new BoundedMap(this.mapElement().nativeElement, { attributionControl: false, maxZoom: 18, minZoom: 8, maxBounds: ITALY, maxBoundsViscosity: 1, layers: [this.road, this.coverage] })
        .setView(view ? [view.lat, view.lng] : START, view?.zoom ?? START_ZOOM);
      map.on('moveend', () => this.saveView());
      holdEdges(map);
      L.control.scale({ imperial: false }).addTo(map);
      this.layers.credits.addTo(map);
      map.on('click', ({ latlng }) => { if (!(map.pm as L.PM.PMMap | undefined)?.globalDrawModeEnabled()) this.workspace.pick(latlng); });
      void import('./drawing-tools')
        .then(({ addDrawingTools }) => addDrawingTools(map, (layer) => this.workspace.shapes.emit(layer)))
        .then((tools) => {
          this.workspace.drawingTools = tools;
          // The 2D/3D switch moves below the last of the controls on the left.
          const last = map.getContainer().querySelector<HTMLElement>('.leaflet-top.leaflet-left > .leaflet-control:last-child');
          if (last) this.toggleTop.set(`${last.offsetTop + last.offsetHeight + 10}px`);
        });
      // The map shares the screen with the Street View panel when it is open.
      const resize = new ResizeObserver(() => { map.invalidateSize(); this.cards.settleAll(); });
      resize.observe(this.mapElement().nativeElement);
      this.workspace.map.set(map);
      preloadGoogleMaps();
      if (view?.panel) this.workspace.togglePanel();
      this.destroyRef.onDestroy(() => { resize.disconnect(); this.workspace.map.set(undefined); map.remove(); });
    });
  }

  protected shortcut(event: KeyboardEvent): void {
    const key = shortcutKey(event);
    if (key === 'Escape' && this.confirmingSignOut()) void this.askSignOut(false);
    else if (key === 'd') void this.toggle3d();
    else if (key === 'p') void this.togglePanel();
    else if (key === 'b') void this.toggleMenu('layers');
    else if (key === '?') void this.toggleMenu('help');
    else if (key === 'Escape' && this.menu()) void this.toggleMenu(this.menu() ?? 'help');
    else if (key === 'Escape' && this.camera()) void this.toggle3d();
    else if (key === 'Escape' && this.workspace.panelOpen()) void this.togglePanel();
    else if (key === 'l') this.cards.resetAll();
    else if (key !== 'Escape' || !this.cards.closeFront()) return;
    event.preventDefault();
  }

  private saveView(): void {
    const map = this.workspace.map();
    if (!map) return;
    const { lat, lng } = map.getCenter();
    const view: MapView = { lat, lng, zoom: map.getZoom(), panel: this.workspace.panelOpen() };
    try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); }
    catch { /* Blocked storage only means the view is not remembered. */ }
  }

  /** A press outside the open menu panel closes it; the menu buttons switch panels themselves. */
  protected closeMenuOutside(event: PointerEvent): void {
    const open = this.menu();
    const target = event.target as Node | null;
    const inside = [this.menuPanel(), this.helpButton(), this.layersButton()].some((element) => target && element?.nativeElement.contains(target));
    if (!open || !target || inside) return;
    void this.toggleMenu(open);
  }

  /**
   * Opens a menu panel (shortcuts, layers) out of its toolbar button, like the cards, or draws
   * it back in. Opening one closes the other first: they share the place under the toolbar.
   */
  protected async toggleMenu(which: Menu): Promise<void> {
    if (this.menuMoving) return;
    this.menuMoving = true;
    try {
      const open = this.menu();
      if (open) {
        await this.menuGenie(open, false);
        this.menu.set(null);
      }
      if (open !== which) {
        this.menu.set(which);
        await new Promise<void>((done) => afterNextRender(done, { injector: this.injector }));
        await this.menuGenie(which, true);
      }
    } finally {
      this.menuMoving = false;
    }
  }

  private async menuGenie(which: Menu, open: boolean): Promise<void> {
    const panel = this.menuPanel()?.nativeElement;
    const button = (which === 'help' ? this.helpButton() : this.layersButton())?.nativeElement;
    if (!panel || !button) return;
    panel.classList.add('is-moving');
    try {
      await genie(panel, button, open);
    } finally {
      panel.classList.remove('is-moving');
    }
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

  /**
   * Turns the toolbar into a sign-out question, or back into the menu. The toolbar glides to
   * its new width; the question puts the focus on Cancel, the safe choice.
   */
  protected async askSignOut(ask: boolean): Promise<void> {
    if (this.signOutMoving) return;
    this.signOutMoving = true;
    const toolbar = this.toolbar().nativeElement;
    const items = () => toolbar.querySelectorAll('button, a, [data-slip]');
    try {
      // What is shown is drawn into Sign out, at the right end; what replaces it comes out of it.
      await slipOut(items());
      const before = toolbar.offsetWidth;
      this.confirmingSignOut.set(ask);
      await new Promise<void>((done) => afterNextRender(done, { injector: this.injector }));
      stretch(toolbar, before, '');
      slipIn(items());
      if (ask) this.cancelSignOut()?.nativeElement.focus();
    } finally {
      this.signOutMoving = false;
    }
  }

  protected signOut(): void {
    void this.router.navigate(['/logout']);
  }

  /** Opens the 3D view where the map is; on closing, the map follows where the 3D camera went. */
  protected async toggle3d(): Promise<void> {
    const map = this.workspace.map();
    if (!map || this.switching) return;
    this.switching = true;
    try {
      if (this.camera()) {
        const view = this.scene()?.view();
        if (view && ITALY.contains([view.lat, view.lng])) map.setView([view.lat, view.lng], Math.min(18, Math.max(8, Math.round(view.zoom))), { animate: false });
        const scene = this.scene()?.element;
        if (scene) await tilt(this.mapElement().nativeElement, scene, false);
        this.camera.set(null);
      } else {
        const { lat, lng } = map.getCenter();
        this.camera.set({ lat, lng, zoom: map.getZoom() });
        await new Promise<void>((done) => afterNextRender(done, { injector: this.injector }));
        const scene = this.scene()?.element;
        if (scene) await tilt(this.mapElement().nativeElement, scene, true);
      }
    } finally {
      this.switching = false;
    }
  }

  /** Follows the viewer on the map as they walk through the Street View panel. */
  protected follow(position: LatLng): void {
    const map = this.workspace.map();
    if (!map) return;
    this.viewer.setLatLng(position).addTo(map);
    map.panTo(position);
  }
}
