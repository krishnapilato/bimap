import { afterNextRender, afterRenderEffect, Component, DestroyRef, ElementRef, inject, input, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorDotsSixVertical, phosphorX } from '@ng-icons/phosphor-icons/regular';
import { Box, Dock, edgesNear, Frame, home, LOOSE, MARGIN, place, Point } from './card-geometry';
import { CardRegistry, ManagedCard } from './card-registry';
import { forgetCardState, readCardState, readSessionFlag, saveCardState, saveSessionFlag } from './card-storage';
import { enter, genie, stretch } from './motion';

const STEP = 16;
/** How far, in pixels, the pointer travels before a press on the header becomes a drag. */
const DRAG_THRESHOLD = 4;
/** The map's own controls, and anything marked `data-card-obstacle`, stay uncovered. */
const OBSTACLES = '.leaflet-control, [data-card-obstacle]';
/** The space kept around each obstacle. */
const GAP = 8;

/**
 * A card that floats over a positioned container. It is either open, where it can be
 * dragged by its header, or closed into its menu item, which leaves the map clear; its
 * content stays alive while closed, so whatever was typed is there when it opens again.
 * It stays centered until the user moves it; then its place is remembered per `key`, and
 * a double click on the header (or L for every card) puts it back in the middle. It sticks
 * to an edge it is dropped near and never covers the map controls (see card-geometry).
 */
@Component({
  selector: 'app-floating-card',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorDotsSixVertical, phosphorX })],
  host: {
    class: 'glass absolute flex flex-col overflow-hidden rounded-box',
    '[style.left.px]': 'x()',
    '[style.top.px]': 'y()',
    '[style.width]': 'width()',
    '[style.max-height]': '"calc(100% - " + 2 * margin + "px)"',
    '[style.z-index]': 'z()',
    '[style.visibility]': 'placed() && !closed() ? null : "hidden"',
    '[attr.aria-hidden]': 'closed() || null',
    '(pointerdown)': 'raise()',
    '(focusin)': 'raise()',
  },
  template: `
    <header class="flex shrink-0 cursor-grab touch-none items-center gap-2 border-b border-black/5 py-1.5 pr-1.5 pl-4 select-none active:cursor-grabbing"
      title="Drag to move, double-click to center" (pointerdown)="startDrag($event)" (dblclick)="center($event)">
      <h2 class="min-w-0 flex-1 truncate text-sm font-semibold">{{ heading() }}</h2>
      <ng-content select="[cardActions]" />
      <button type="button" data-grip class="btn btn-ghost btn-square btn-xs cursor-grab text-base-content/60 active:cursor-grabbing"
        [attr.aria-label]="'Move ' + heading() + ' card'" [title]="'Drag, or use the arrow keys, to move'"
        (keydown)="nudge($event)">
        <ng-icon name="phosphorDotsSixVertical" size="1rem" aria-hidden="true" />
      </button>
      @if (menu()) {
        <button type="button" class="btn btn-ghost btn-square btn-xs text-base-content/60" [attr.aria-label]="'Close ' + heading()"
          title="Close (Esc); open it again from the menu" (click)="close()">
          <ng-icon name="phosphorX" size="1rem" aria-hidden="true" />
        </button>
      }
    </header>
    <div class="min-h-0 overflow-y-auto overscroll-contain p-4">
      <ng-content />
    </div>
  `,
})
export class FloatingCard implements ManagedCard {
  /** Unique name used to remember the card's position. */
  readonly key = input.required<string>();
  readonly heading = input.required<string>();
  readonly width = input('24rem');
  /** The highest a centered card goes, to stay below the floating toolbar. */
  readonly top = input(72);
  /** The menu route the card belongs to: it closes into that menu item and opens from it. */
  readonly menu = input<string>();

  private readonly registry = inject(CardRegistry);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);

  protected readonly margin = MARGIN;
  protected readonly x = signal(0);
  protected readonly y = signal(0);
  protected readonly z = signal(this.registry.frontZ);
  protected readonly placed = signal(false);
  protected readonly closed = signal(false);
  /** Until the user moves the card, it stays centered as its size or the window changes. */
  private moved = false;
  /** Where the user put the card; obstacles may hold it a little away from there. */
  private wanted: Point = { x: 0, y: 0 };
  private dock: Dock = LOOSE;
  private closing = false;
  private renderedWidth = 0;

  constructor() {
    this.registry.add(this);
    this.destroyRef.onDestroy(() => this.registry.remove(this));
    afterNextRender(() => {
      const saved = readCardState(this.key());
      // Measure once the content has been laid out.
      requestAnimationFrame(() => {
        if (this.destroyRef.destroyed) return;
        this.moved = saved?.moved ?? false;
        this.dock = saved?.dock ?? LOOSE;
        if (this.moved && saved) this.move({ x: saved.x, y: saved.y });
        else this.goHome();
        // A card closed earlier in this session stays in its menu item, without animating.
        const closed = readSessionFlag(this.closedKey()) === true;
        if (closed) {
          this.closed.set(true);
          this.setMenuClosed(true);
        }
        this.placed.set(true);
        if (!closed) enter(this.host);
      });
      const observer = new ResizeObserver(() => this.settle());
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
    return this.placed() && !this.closed();
  }

  bounds(): DOMRect | null {
    return this.isOpen() ? this.host.getBoundingClientRect() : null;
  }

  isClosed(): boolean {
    return this.closed();
  }

  /** Opens the card if it is closed and brings it to the front. */
  open(): void {
    if (this.closed()) this.reveal();
    this.raise();
  }

  /** Keeps the card centered, or where the user put it once they have moved it. */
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
    saveSessionFlag(this.closedKey(), false);
    this.raise();
    const target = this.menuItem();
    if (target) void this.moving(genie(this.host, target, true));
  }

  /** Draws the card softly into its menu item, which then has the focus. */
  async close(): Promise<void> {
    if (this.closing || this.closed()) return;
    this.closing = true;
    this.setMenuClosed(true);
    // Remembered at once, so a reload during the animation still finds the card closed.
    saveSessionFlag(this.closedKey(), true);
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

  /** The whole header drags the card, like a window's title bar; its buttons stay buttons. */
  protected startDrag(event: PointerEvent): void {
    if (event.button !== 0 || (event.target as Element).closest('button:not([data-grip]), input, select, textarea, a')) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    const start = { pointerX: event.clientX, pointerY: event.clientY, x: this.x(), y: this.y() };
    let dragging = false;
    const moveTo = (move: PointerEvent) => {
      const dx = move.clientX - start.pointerX;
      const dy = move.clientY - start.pointerY;
      // A click is not a move: the card only leaves its place once the pointer travels.
      if (!dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      dragging = true;
      this.dock = LOOSE;
      this.move({ x: start.x + dx, y: start.y + dy });
    };
    const end = () => {
      handle.removeEventListener('pointermove', moveTo);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      if (dragging) this.commit(true);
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

  /** A double click on the header puts the card back in the middle, where it then stays. */
  protected center(event: MouseEvent): void {
    if ((event.target as Element).closest('button:not([data-grip]), input, select, textarea, a')) return;
    this.reset();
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
    this.move(home(this.frame(), this.top()));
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

  private closedKey(): string {
    return `closed:${this.key()}`;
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
    saveCardState(this.key(), { x: this.wanted.x, y: this.wanted.y, moved: this.moved, dock: this.dock });
  }
}
