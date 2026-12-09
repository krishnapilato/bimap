import { afterNextRender, afterRenderEffect, Component, DestroyRef, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronUp, lucideGripVertical, lucideMinus, lucideX } from '@ng-icons/lucide';
import { Anchor, Box, centered, Dock, edgesNear, Frame, home, LOOSE, MARGIN, place, Point } from './card-geometry';
import { CardRegistry, ManagedCard } from './card-registry';
import { forgetCardState, readCardState, saveCardState } from './card-storage';
import { collapse, enter, expand, genie, stretch } from './motion';

const STEP = 16;
/** The map's own controls, and anything marked `data-card-obstacle`, stay uncovered. */
const OBSTACLES = '.leaflet-control, [data-card-obstacle]';
/** The space kept around each obstacle. */
const GAP = 8;

/**
 * A card that floats over a positioned container: it can be dragged by its header and
 * minimized, but not resized. Position and minimized state are remembered per `key`.
 * A double click on the header centers it, it sticks to an edge it is dropped near,
 * and it never covers the map controls. Where it may go is worked out in card-geometry.
 */
@Component({
  selector: 'app-floating-card',
  imports: [NgIcon],
  providers: [provideIcons({ lucideChevronUp, lucideGripVertical, lucideMinus, lucideX })],
  host: {
    class: 'glass absolute flex flex-col overflow-hidden rounded-box',
    '[style.left.px]': 'x()',
    '[style.top.px]': 'y()',
    '[style.width]': 'width()',
    '[style.max-height]': '"calc(100% - " + 2 * margin + "px)"',
    '[style.z-index]': 'z()',
    '[style.visibility]': 'placed() && !closed() ? null : "hidden"',
    '[attr.aria-hidden]': 'closed() || null',
    '[attr.data-minimized]': 'minimized() || null',
    '(pointerdown)': 'raise()',
    '(focusin)': 'raise()',
  },
  template: `
    <header class="flex shrink-0 items-center gap-2 border-b border-black/5 py-1.5 pr-1.5 pl-4 select-none" [class.border-b-0]="minimized()"
      title="Double-click to center" (dblclick)="center($event)">
      <h2 class="min-w-0 flex-1 truncate text-sm font-semibold">{{ heading() }}</h2>
      <ng-content select="[cardActions]" />
      <button type="button" data-grip class="btn btn-ghost btn-square btn-xs cursor-grab touch-none text-base-content/60 active:cursor-grabbing"
        [attr.aria-label]="'Move ' + heading() + ' card'" [title]="'Drag, or use the arrow keys, to move'"
        (pointerdown)="startDrag($event)" (keydown)="nudge($event)">
        <ng-icon name="lucideGripVertical" size="1rem" aria-hidden="true" />
      </button>
      <div class="traffic-lights flex items-center">
        <button type="button" class="traffic-light is-minimize" [attr.aria-expanded]="!minimized()"
          [attr.aria-controls]="bodyId" [attr.aria-label]="(minimized() ? 'Expand ' : 'Minimize ') + heading()"
          [title]="minimized() ? 'Expand' : 'Minimize'" (click)="toggle()">
          <span><ng-icon [name]="minimized() ? 'lucideChevronUp' : 'lucideMinus'" size="0.625rem" strokeWidth="3" aria-hidden="true" /></span>
        </button>
        @if (menu()) {
          <button type="button" class="traffic-light is-close" [attr.aria-label]="'Close ' + heading()"
            title="Close; open it again from the menu" (click)="close()">
            <span><ng-icon name="lucideX" size="0.625rem" strokeWidth="3" aria-hidden="true" /></span>
          </button>
        }
      </div>
    </header>
    <div #body class="min-h-0 overflow-y-auto overscroll-contain p-4" [id]="bodyId" [hidden]="minimized()">
      <ng-content />
    </div>
  `,
})
export class FloatingCard implements ManagedCard {
  /** Unique name used to remember the card's position. */
  readonly key = input.required<string>();
  readonly heading = input.required<string>();
  readonly width = input('24rem');
  /** Where the card starts before the user moves it. */
  readonly anchor = input<Anchor>('top-start');
  /** Distance from the top of the container for top anchors, below any floating toolbar. */
  readonly offset = input(72);
  /** Distance from the left edge for the top-start anchor, beside any map controls. */
  readonly inset = input(MARGIN);
  readonly startMinimized = input(false);
  /** The menu route the card belongs to: it closes into that menu item and opens from it. */
  readonly menu = input<string>();

  private readonly registry = inject(CardRegistry);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');

  protected readonly margin = MARGIN;
  protected readonly bodyId = `card-${Math.random().toString(36).slice(2, 9)}`;
  protected readonly x = signal(0);
  protected readonly y = signal(0);
  protected readonly z = signal(this.registry.frontZ);
  protected readonly minimized = signal(false);
  protected readonly placed = signal(false);
  protected readonly closed = signal(false);
  /** Until the user moves the card, it keeps to its anchor as its size changes. */
  private moved = false;
  /** Where the user put the card; obstacles may hold it a little away from there. */
  private wanted: Point = { x: 0, y: 0 };
  private dock: Dock = LOOSE;
  /** While folding, the card is not re-placed on every frame. */
  private folding = false;
  private closing = false;
  private renderedWidth = 0;

  constructor() {
    this.registry.add(this);
    this.destroyRef.onDestroy(() => this.registry.remove(this));
    afterNextRender(() => {
      const saved = readCardState(this.key());
      this.minimized.set(saved?.minimized ?? this.startMinimized());
      // Measure after the minimized state has been applied.
      requestAnimationFrame(() => {
        if (this.destroyRef.destroyed) return;
        this.moved = saved?.moved ?? false;
        this.dock = saved?.dock ?? LOOSE;
        if (this.moved && saved) this.move({ x: saved.x, y: saved.y });
        else this.goHome();
        this.placed.set(true);
        enter(this.host);
      });
      const observer = new ResizeObserver(() => { if (!this.folding) this.settle(); });
      const container = this.host.offsetParent;
      if (container) observer.observe(container);
      observer.observe(this.host);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
    // Glide to a new width (such as when the asset register opens) instead of jumping.
    afterRenderEffect(() => {
      const value = this.width();
      const before = this.renderedWidth;
      this.renderedWidth = this.host.offsetWidth;
      if (this.placed()) stretch(this.host, before, value);
    });
  }

  zIndex(): number {
    return this.z();
  }

  isOpen(): boolean {
    return this.placed() && !this.closed() && !this.minimized();
  }

  isClosed(): boolean {
    return this.closed();
  }

  /** Opens the card if it is closed, expands it if it is minimized and brings it to the front. */
  open(): void {
    if (this.closed()) this.reveal();
    if (this.minimized()) void this.toggle();
    this.raise();
  }

  minimize(): void {
    if (!this.minimized()) void this.toggle();
  }

  /** Keeps the card at its anchor, or where the user put it once they have moved it. */
  settle(): void {
    if (!this.placed()) return;
    if (this.moved) this.render();
    else this.goHome();
  }

  reset(): void {
    this.moved = false;
    this.dock = LOOSE;
    forgetCardState(this.key());
    this.goHome();
  }

  /** Grows the card back out of its menu item. */
  reveal(): void {
    this.closing = false;
    this.closed.set(false);
    this.setMenuClosed(false);
    this.raise();
    const target = this.menuItem();
    if (target) void this.moving(genie(this.host, target, true));
  }

  /** Draws the card softly into its menu item, which then has the focus. */
  protected async close(): Promise<void> {
    if (this.closing || this.closed()) return;
    this.closing = true;
    this.setMenuClosed(true);
    const target = this.menuItem();
    try {
      if (target) await this.moving(genie(this.host, target, false));
    } finally {
      this.closing = false;
    }
    if (this.destroyRef.destroyed) return;
    this.closed.set(true);
    target?.focus();
  }

  protected raise(): void {
    this.z.set(this.registry.raise(this.z()));
  }

  protected async toggle(): Promise<void> {
    if (this.folding) return;
    const body = this.body().nativeElement;
    const minimize = !this.minimized();
    this.folding = true;
    try {
      if (minimize) await this.moving(collapse(body));
      else {
        this.minimized.set(false);
        await this.moving(expand(body));
      }
    } finally {
      this.folding = false;
    }
    if (this.destroyRef.destroyed) return;
    if (minimize) this.minimized.set(true);
    this.settle();
    this.save();
  }

  protected startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    this.dock = LOOSE;
    const start = { pointerX: event.clientX, pointerY: event.clientY, x: this.x(), y: this.y() };
    const moveTo = (move: PointerEvent) => this.move({ x: start.x + move.clientX - start.pointerX, y: start.y + move.clientY - start.pointerY });
    const end = () => {
      handle.removeEventListener('pointermove', moveTo);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      this.commit(true);
    };
    handle.addEventListener('pointermove', moveTo);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  protected nudge(event: KeyboardEvent): void {
    const step = event.shiftKey ? STEP * 4 : STEP;
    const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const [dx, dy] = delta[event.key] ?? [0, 0];
    if (event.key === 'Home') this.reset();
    else if (!dx && !dy) return;
    else {
      this.dock = LOOSE;
      this.move({ x: this.x() + dx, y: this.y() + dy });
      this.commit(false);
    }
    event.preventDefault();
  }

  protected center(event: MouseEvent): void {
    if ((event.target as Element).closest('button:not([data-grip]), input, select, textarea, a')) return;
    this.dock = LOOSE;
    this.move(centered(this.frame()));
    this.commit(false);
  }

  /** The card stays where it now shows; a dragged card also sticks to any edge it is close to. */
  private commit(snap: boolean): void {
    this.moved = true;
    this.wanted = { x: this.x(), y: this.y() };
    this.dock = snap ? edgesNear(this.wanted, this.frame()) : LOOSE;
    this.render();
    this.save();
  }

  private goHome(): void {
    this.move(home(this.anchor(), this.frame(), this.offset(), this.inset()));
  }

  private move(point: Point): void {
    this.wanted = point;
    this.render();
  }

  private render(): void {
    const { x, y } = place(this.wanted, this.dock, this.frame(), this.obstacles());
    this.x.set(x);
    this.y.set(y);
  }

  private frame(): Frame {
    const container = this.host.offsetParent as HTMLElement | null;
    return {
      container: { width: container?.clientWidth ?? innerWidth, height: container?.clientHeight ?? innerHeight },
      card: { width: this.host.offsetWidth, height: this.host.offsetHeight },
    };
  }

  /** The obstacles in the container, in its coordinates and with a gap around each. */
  private obstacles(): Box[] {
    const container = this.host.offsetParent;
    if (!container) return [];
    const origin = container.getBoundingClientRect();
    return [...container.querySelectorAll(OBSTACLES)]
      .filter((element) => !this.host.contains(element))
      .map((element) => element.getBoundingClientRect())
      .filter((rect) => rect.width && rect.height)
      .map((rect) => ({ left: rect.left - origin.left - GAP, top: rect.top - origin.top - GAP, right: rect.right - origin.left + GAP, bottom: rect.bottom - origin.top + GAP }));
  }

  private setMenuClosed(closed: boolean): void {
    const route = this.menu();
    if (route) this.registry.setMenuClosed(route, closed);
  }

  private menuItem(): HTMLElement | null {
    const route = this.menu();
    return route ? document.querySelector<HTMLElement>(`nav[aria-label="Main"] a[href$="#${route}"]`) : null;
  }

  /** Swaps the blur for a plain surface while the card animates, which keeps it smooth. */
  private async moving(animation: Promise<void>): Promise<void> {
    this.host.classList.add('is-moving');
    try {
      await animation;
    } finally {
      this.host.classList.remove('is-moving');
    }
  }

  private save(): void {
    saveCardState(this.key(), { x: this.wanted.x, y: this.wanted.y, minimized: this.minimized(), moved: this.moved, dock: this.dock });
  }
}
