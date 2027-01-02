import { afterNextRender, Component, DestroyRef, effect, ElementRef, inject, Injector, signal, viewChild, ViewEncapsulation } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorFingerprint, phosphorKeyboard, phosphorListMagnifyingGlass, phosphorMagnifyingGlass, phosphorPersonSimpleWalk, phosphorSignOut, phosphorStack } from '@ng-icons/phosphor-icons/regular';
import * as L from 'leaflet';
import { OwnerService } from '../../core/owner.service';
import { apiError } from '../../shared/api-error';
import { CardRegistry } from '../../shared/card-registry';
import { exclusive } from '../../shared/exclusive';
import { genie } from '../../shared/genie';
import { preloadGoogleMaps } from '../../shared/google-maps';
import { googleTiles, groundTiles } from '../../shared/google-tiles';
import { Lens } from '../../shared/lens';
import { Enter, slide, slipIn, slipOut, stretch, tilt } from '../../shared/motion';
import { Navbar } from '../../shared/navbar';
import { shortcutKey } from '../../shared/shortcuts';
import { readStored, store } from '../../shared/storage';
import { still } from '../../shared/still';
import { Tips } from '../../shared/tips';
import { ToastService } from '../../shared/toast.service';
import { Demo } from '../explore/demo';
import { ExploreState } from '../explore/explore-state';
import { MapQuestions } from '../explore/map-questions';
import { ListState } from '../list/list-state';
import { createMap, ITALY, mapZoom } from './bounded-map';
import type { GoogleView } from './google-view';
import { Camera, Map3dView } from './map-3d-view';
import { CREDITS, LayersPanel, MapLayers } from './map-layers';
import { StreetViewPanel } from './street-view-panel';
import { Waiting } from './waiting';
import { LatLng, START, START_ZOOM, WorkspaceMap } from './workspace-map';

/** The map view is remembered between visits under this key. */
const VIEW_KEY = 'bimap-map-view';

/** The map was opened before: the demonstration is for who has never seen it. */
const SEEN_KEY = 'bimap-seen';

/** The map view, or null when none is remembered or it is not in Italy. */
const readView = () => readStored(VIEW_KEY, ({ lat, lng, zoom, panel }) =>
  typeof lat === 'number' && typeof lng === 'number' && typeof zoom === 'number' && ITALY.contains([lat, lng])
    ? { lat, lng, zoom: mapZoom(zoom), panel: panel === true } : null);

/** Keyboard shortcuts, listed in the help panel. */
const SHORTCUTS: readonly [string, string][] = [
  ['D', '3D buildings on or off'],
  ['P', 'Street View on or off'],
  ['B', 'Map layers'],
  ['L', 'Put the window back'],
  ['Esc', 'Close what is on top'],
  ['?', 'This list'],
];

type Menu = 'help' | 'layers';

/**
 * Full-screen map, an optional Street View panel and the page
 * cards floating on top. The map stays in place while the cards change.
 */
@Component({
  selector: 'app-workspace',
  imports: [Demo, Enter, LayersPanel, Lens, Map3dView, Navbar, NgIcon, RouterOutlet, StreetViewPanel, Tips, Waiting],
  providers: [WorkspaceMap, MapLayers, ExploreState, ListState, MapQuestions, provideIcons({ phosphorFingerprint, phosphorKeyboard, phosphorListMagnifyingGlass, phosphorMagnifyingGlass, phosphorPersonSimpleWalk, phosphorSignOut, phosphorStack })],
  host: { '(document:keydown)': 'shortcut($event)', '(document:pointerdown)': 'closeMenuOutside($event)' },
  // Leaflet draws what these styles dress.
  encapsulation: ViewEncapsulation.None,
  styleUrls: ['../../shared/lens.css', './workspace.css', './hints.css'],
  template: `
    <main class="relative flex h-dvh w-full overflow-hidden bg-base-200" [class.beside-panel]="workspace.panelOpen() && !loadingView()">
      <div class="relative min-h-0 min-w-0 flex-1">
        <!-- Placed here and not by a class: the stylesheet may come after the map, and Leaflet would then leave it without a height. -->
        <div #map role="region" aria-label="Map" style="position: absolute; inset: 0"></div>
        <div class="map-light" aria-hidden="true"></div>
        @if (camera(); as camera) {
          <app-map-3d-view class="absolute inset-0 z-(--z-scene)" [class.opacity-0]="loadingView()" [camera]="camera" />
        }
        @if (showing()) {
          <app-demo (done)="showing.set(false)" />
        }
        <!-- Each role has its pane: what the user does stands above, finding and then drawing; how the map looks, and its zoom, below. -->
        <div class="map-tools" [class.invisible]="!toolsReady()" [class.arrives]="toolsReady()" role="group" aria-label="Map tools">
          <section appLens>
            <button type="button" class="btn btn-ghost btn-square" title="Search the catalogue" aria-label="Search the catalogue" (click)="search()"><ng-icon name="phosphorMagnifyingGlass" size="1rem" aria-hidden="true" /></button>
            <button type="button" class="btn btn-ghost btn-square" title="Check a list of places" aria-label="Check a list of places" (click)="list()"><ng-icon name="phosphorListMagnifyingGlass" size="1rem" aria-hidden="true" /></button>
          </section>
          <section #drawingTools [class.hidden]="camera() || !canDraw()"></section>
          <section appLens class="mt-auto">
            @if (!camera()) {
              <button #layersButton type="button" class="btn btn-ghost btn-square anchor-layers-button" [class.btn-active]="menu() === 'layers'" [attr.aria-expanded]="menu() === 'layers'" aria-controls="layers" title="Map layers" aria-keyshortcuts="B" aria-label="Layers" (click)="toggleMenu('layers')"><ng-icon name="phosphorStack" size="1rem" aria-hidden="true" /></button>
            }
            <button type="button" class="btn btn-ghost btn-square text-xs font-semibold" [attr.aria-pressed]="camera() !== null" [title]="camera() ? 'Flat map' : '3D buildings'" aria-keyshortcuts="D" [attr.aria-label]="camera() ? 'Switch to 2D' : 'Switch to 3D'" (click)="toggle3d()"><span class="gesture gesture-solid">{{ camera() ? '2D' : '3D' }}</span></button>
            <button type="button" class="btn btn-ghost btn-square" [class.btn-active]="workspace.panelOpen()" [attr.aria-pressed]="workspace.panelOpen()" title="Street View" aria-keyshortcuts="P" aria-label="Street View" (click)="togglePanel()"><ng-icon name="phosphorPersonSimpleWalk" size="1rem" aria-hidden="true" /></button>
          </section>
          <section #zoomTools appLens [class.hidden]="camera()"></section>
        </div>
        @if (menu() === 'layers') {
          <section #menuPanel id="layers" class="glass [--glass-blur:48px] [--glass-shadow:var(--shadow-panel)] [--glass-tint:66%] absolute z-(--z-menu) w-72 rounded-box p-4 beside-layers-button" aria-label="Map layers">
            <app-layers-panel />
          </section>
        }
      </div>

      @if (workspace.panelOpen()) {
        <!-- While it loads it has its size, which Google needs, but no place on the screen yet. -->
        <app-street-view-panel #panel class="street-view" [class]="loadingView() ? 'absolute! inset-y-0 right-0 w-1/2 opacity-0' : 'min-h-0 min-w-0 flex-1'" [location]="workspace.viewpoint()" (moved)="follow($event)" (closed)="togglePanel()" />
      }

      <div #bar class="absolute top-edge right-edge z-(--z-menu) flex gap-gap" appEnter="0.1">
        @if (!confirmingSignOut()) {
          <button #helpButton type="button" appLens class="btn btn-square h-toolbar w-toolbar rounded-field anchor-help-button" [class.is-on]="menu() === 'help'" [attr.aria-expanded]="menu() === 'help'" aria-controls="shortcuts" title="Keyboard shortcuts" aria-keyshortcuts="?" aria-label="Shortcuts" (click)="toggleMenu('help')">
            <ng-icon name="phosphorKeyboard" size="1.125rem" aria-hidden="true" />
          </button>
        }
        @if (!owner.signedIn()) {
          <button type="button" appLens class="btn btn-square h-toolbar w-toolbar rounded-field" title="Owner's sign-in" aria-label="Owner's sign-in" [disabled]="signingIn()" (click)="signIn()">
            <ng-icon name="phosphorFingerprint" size="1.125rem" aria-hidden="true" />
          </button>
        }
        <div #toolbar appLens class="h-toolbar overflow-hidden whitespace-nowrap rounded-field p-0.5">
          @if (confirmingSignOut()) {
            <div class="flex items-center gap-1" role="alertdialog" aria-labelledby="sign-out-question">
              <span id="sign-out-question" data-slip class="px-3 text-sm font-medium">Sign out as the owner?</span>
              <button #cancelSignOut type="button" class="btn btn-ghost btn-sm" (click)="askSignOut(false)"><span class="gesture">Cancel</span></button>
              <button type="button" class="btn btn-primary btn-sm" (click)="signOut()">
                <ng-icon name="phosphorSignOut" size="1rem" aria-hidden="true" />Sign out
              </button>
            </div>
          } @else {
            <app-navbar (signOut)="askSignOut(true)" />
          }
        </div>
      </div>

      @if (menu() === 'help') {
        <section #menuPanel id="shortcuts" class="glass [--glass-blur:48px] [--glass-shadow:var(--shadow-panel)] [--glass-tint:66%] absolute top-[calc(var(--spacing-toolbar)+2*var(--spacing-edge))] right-edge z-(--z-menu) rounded-box p-4 under-help-button" aria-label="Keyboard shortcuts">
          <h2 class="mb-3 text-sm font-semibold">Keyboard shortcuts</h2>
          <dl class="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-sm">
            @for (shortcut of shortcuts; track shortcut[0]) {
              <dt><kbd class="kbd kbd-sm w-9">{{ shortcut[0] }}</kbd></dt>
              <dd class="text-base-content/75">{{ shortcut[1] }}</dd>
            }
          </dl>
        </section>
      }

      <router-outlet />
    </main>
    <app-tips />
    <app-waiting />
  `,
})
export class Workspace {
  protected readonly workspace = inject(WorkspaceMap);
  private readonly cards = inject(CardRegistry);
  private readonly destroyRef = inject(DestroyRef);
  private readonly explore = inject(ExploreState);
  private readonly mapElement = viewChild.required<ElementRef<HTMLElement>>('map');
  private readonly panel = viewChild(StreetViewPanel);
  private readonly scene = viewChild(Map3dView);
  private readonly waiting = viewChild.required(Waiting);
  /** Street View or the 3D view is on its way: the map keeps the screen until it is ready. */
  protected readonly loadingView = signal(false);
  private readonly injector = inject(Injector);
  private readonly road = googleTiles('roads');
  private readonly coverage = googleTiles('street-view');
  /** Where the viewer stands in the Street View panel. */
  private readonly viewer = L.circleMarker([0, 0], { radius: 6, color: '#fff', weight: 2, fillColor: '#f59e0b', fillOpacity: 1 });

  /** Where the 3D view opened, while it is shown over the map. */
  protected readonly camera = signal<Camera | null>(null);
  /** The menu panel open under the toolbar, if any. */
  protected readonly menu = signal<Menu | null>(null);
  /** The toolbar asks whether to sign out instead of showing the menu. */
  protected readonly confirmingSignOut = signal(false);
  private readonly bar = viewChild.required<ElementRef<HTMLElement>>('bar');
  private readonly toolbar = viewChild.required<ElementRef<HTMLElement>>('toolbar');
  private readonly cancelSignOut = viewChild<ElementRef<HTMLButtonElement>>('cancelSignOut');
  private readonly helpButton = viewChild<ElementRef<HTMLElement>>('helpButton');
  private readonly layersButton = viewChild<ElementRef<HTMLElement>>('layersButton');
  private readonly zoomTools = viewChild.required<ElementRef<HTMLElement>>('zoomTools');
  private readonly drawingTools = viewChild.required<ElementRef<HTMLElement>>('drawingTools');
  private readonly menuPanel = viewChild<ElementRef<HTMLElement>>('menuPanel');
  private readonly router = inject(Router);
  protected readonly owner = inject(OwnerService);
  private readonly toast = inject(ToastService);
  protected readonly signingIn = signal(false);
  /** The drawing tools are in, or never will be: what stands under them can take its place. */
  protected readonly toolsReady = signal(false);
  protected readonly canDraw = signal(false);
  /** The demonstration is on, or waits for the map. */
  protected readonly showing = signal(false);
  protected readonly shortcuts = SHORTCUTS;

  constructor() {
    inject(MapQuestions).listen();
    // What the landing page was asked for: who knows what to do needs no demonstration.
    const asked = this.router.currentNavigation()?.extras.info;
    // Made with the map, or the layers left on would wait for their panel.
    inject(MapLayers);
    const first = !readStored(SEEN_KEY, () => true) && !readView();
    store(SEEN_KEY, {});
    this.showing.set(first && !asked && !still());
    // The streets Google has photographed matter only while Street View is open.
    effect(() => {
      const map = this.workspace.map();
      if (map && this.workspace.panelOpen()) this.coverage.addTo(map);
      else this.coverage.remove();
    });
    afterNextRender(() => {
      // Half see-through, so the blue stays quiet.
      this.coverage.setZIndex(10).setOpacity(0.5);
      // Open where the user left off: same place, zoom and panel.
      const view = readView();
      const element = this.mapElement().nativeElement;
      // The map unveils once there is something to see (see tailwind.css).
      const ground = groundTiles(ITALY.getCenter()).once('load', () => element.classList.add('is-here'));
      const map = createMap(element, [ground, this.road])
        .setView(view ? [view.lat, view.lng] : START, view?.zoom ?? START_ZOOM);
      map.on('moveend', () => this.saveView());
      L.control.scale({ imperial: false }).addTo(map);
      this.zoomTools().nativeElement.append(map.zoomControl.getContainer() ?? '');
      L.control.attribution({ prefix: false }).addAttribution(CREDITS).addTo(map);
      map.on('click', ({ latlng }) => { if (!(map.pm as L.PM.PMMap | undefined)?.globalDrawModeEnabled()) this.workspace.look(latlng); });
      void import('./drawing-tools').then(({ addDrawingTools }) => addDrawingTools(map, this.drawingTools().nativeElement, (layer) => this.workspace.shapes.next(layer))).then(() => {
        this.canDraw.set(true);
        // The quickest area to draw.
        if (asked === 'draw') map.pm.enableDraw('Rectangle');
      }).finally(() => this.toolsReady.set(true));
      // The map shares the screen with the Street View panel when it is open.
      // While the size changes frame by frame, what follows the map waits for the last one.
      const resize = new ResizeObserver(() => map.invalidateSize({ debounceMoveend: true }));
      resize.observe(element);
      this.workspace.map.set(map);
      preloadGoogleMaps();
      if (view?.panel) void this.togglePanel();
      this.destroyRef.onDestroy(() => { resize.disconnect(); this.workspace.map.set(undefined); map.remove(); });
    });
  }

  protected shortcut(event: KeyboardEvent): void {
    const command = this.commands[shortcutKey(event) ?? ''];
    if (command && command() !== false) event.preventDefault();
  }

  /** Opens the list, ready to type. */
  protected search(): void {
    if (this.router.url.startsWith('/explore')) this.explore.searching.next();
    else void this.router.navigate(['/explore'], { info: 'search' });
  }

  protected list(): void {
    this.cards.reopen('/list');
    void this.router.navigate(['/list']);
  }

  /** Escape puts away one thing at a time, the topmost first; false when nothing is left. */
  private back(): unknown {
    if (this.confirmingSignOut()) return this.askSignOut(false);
    const menu = this.menu();
    if (menu) return this.toggleMenu(menu);
    if (this.camera()) return this.toggle3d();
    if (this.workspace.panelOpen()) return this.togglePanel();
    return this.cards.close();
  }

  /** Resolves once what was just changed is on screen. */
  private rendered(): Promise<void> {
    return new Promise((done) => afterNextRender(done, { injector: this.injector }));
  }

  /** Keeps the map on screen until a view is ready; false when the user gives it up. */
  private async loaded(name: string, view: GoogleView | undefined): Promise<boolean> {
    const ready = !!view && await this.waiting().until(name, view);
    this.loadingView.set(false);
    return ready;
  }

  private saveView(): void {
    const map = this.workspace.map();
    if (!map) return;
    const { lat, lng } = map.getCenter();
    store(VIEW_KEY, { lat, lng, zoom: map.getZoom(), panel: this.workspace.panelOpen() });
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
  protected readonly toggleMenu = exclusive(async (which: Menu) => {
    const open = this.menu();
    if (open) {
      await this.menuGenie(open, false);
      this.menu.set(null);
    }
    if (open === which) return;
    this.menu.set(which);
    await this.rendered();
    await this.menuGenie(which, true);
  });

  private async menuGenie(which: Menu, open: boolean): Promise<void> {
    const panel = this.menuPanel()?.nativeElement;
    const button = (which === 'help' ? this.helpButton() : this.layersButton())?.nativeElement;
    if (panel && button) await genie(panel, button, open);
  }

  protected readonly togglePanel = exclusive(async () => {
    if (this.workspace.panelOpen()) {
      const panel = this.panel()?.element;
      if (panel) await slide(panel, false);
      this.viewer.remove();
      this.workspace.togglePanel();
    } else {
      this.loadingView.set(true);
      this.workspace.togglePanel();
      await this.rendered();
      if (await this.loaded('Street View', this.panel())) {
        await this.rendered();
        const panel = this.panel()?.element;
        if (panel) await slide(panel, true);
      } else {
        this.viewer.remove();
        this.workspace.togglePanel();
      }
    }
    this.saveView();
  });

  /**
   * Turns the toolbar into a sign-out question, or back into the menu. The toolbar glides to
   * its new width; the question puts the focus on Cancel, the safe choice.
   */
  protected readonly askSignOut = exclusive(async (ask: boolean) => {
    // The shortcuts go away with their button.
    if (ask && this.menu() === 'help') await this.toggleMenu('help');
    const toolbar = this.toolbar().nativeElement;
    const items = () => this.bar().nativeElement.querySelectorAll('button, a, [data-slip]');
    // What is shown is drawn into Sign out, at the right end; what replaces it comes out of it.
    await slipOut(items());
    const before = toolbar.offsetWidth;
    this.confirmingSignOut.set(ask);
    await this.rendered();
    stretch(toolbar, before, '');
    slipIn(items());
    if (ask) this.cancelSignOut()?.nativeElement.focus();
  });

  protected async signOut(): Promise<void> {
    this.owner.signOut();
    if (this.router.url.startsWith('/owner')) await this.router.navigate(['/explore']);
    await this.askSignOut(false);
  }

  protected async signIn(): Promise<void> {
    this.signingIn.set(true);
    try {
      await this.owner.signIn();
      await this.router.navigate(['/owner']);
    } catch (error) {
      // Closing the browser's own window is an answer, not a failure.
      if (!(error instanceof DOMException)) this.toast.show(apiError(error, 'The passkey was not accepted.'));
    } finally {
      this.signingIn.set(false);
    }
  }

  /** Opens the 3D view on the record in view, else where the map is; on closing, the map follows where the 3D camera went. */
  protected readonly toggle3d = exclusive(async () => {
    const map = this.workspace.map();
    if (!map) return;
    const flat = this.mapElement().nativeElement;
    if (this.camera()) {
      const view = this.scene()?.view();
      if (view && ITALY.contains([view.lat, view.lng])) map.setView([view.lat, view.lng], mapZoom(view.zoom), { animate: false });
      const scene = this.scene()?.element;
      if (scene) await tilt(flat, scene, false);
      this.camera.set(null);
    } else {
      // The record being looked at, when it is on screen: the flat map keeps it beside the window, off its centre.
      const focus = this.workspace.focus();
      const { lat, lng } = focus && map.getBounds().contains(focus) ? focus : map.getCenter();
      this.loadingView.set(true);
      this.camera.set({ lat, lng, zoom: map.getZoom() });
      await this.rendered();
      if (!await this.loaded('the 3D view', this.scene())) {
        this.camera.set(null);
        return;
      }
      const scene = this.scene()?.element;
      if (scene) await tilt(flat, scene, true);
    }
  });

  /** What each shortcut does; Escape works out what to put away. */
  private readonly commands: Partial<Record<string, () => unknown>> = {
    d: () => this.toggle3d(),
    p: () => this.togglePanel(),
    b: () => this.toggleMenu('layers'),
    '?': () => !this.confirmingSignOut() && this.toggleMenu('help'),
    l: () => this.cards.reset(),
    Escape: () => this.back(),
  };

  /** Follows the viewer on the map as they walk through the Street View panel. */
  protected follow(position: LatLng): void {
    const map = this.workspace.map();
    if (!map) return;
    this.viewer.setLatLng(position).addTo(map);
    map.panTo(position);
  }
}
