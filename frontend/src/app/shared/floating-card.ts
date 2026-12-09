import { afterNextRender, afterRenderEffect, Component, DestroyRef, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronUp, lucideGripVertical, lucideMinus, lucideX } from '@ng-icons/lucide';
import { collapse, enter, expand, genie, stretch } from './motion';

type Edge = 'start' | 'end' | null;
interface Dock { x: Edge; y: Edge }
interface CardState { x: number; y: number; minimized: boolean; moved: boolean; dock?: Dock }
interface Point { x: number; y: number }
interface Box { left: number; top: number; right: number; bottom: number }

const MARGIN = 12;
const STEP = 16;
/** A card let go this close to an edge sticks to it, even as the window changes size. */
const SNAP = 24;
const LOOSE: Dock = { x: null, y: null };
/** The map's own controls, and anything marked `data-card-obstacle`, stay uncovered. */
const OBSTACLES = '.leaflet-control, [data-card-obstacle]';
const GAP = 8;
let front = 1010;
const cards = new Set<FloatingCard>();
/** Menu routes whose card is closed: the menu shows none of them as current. */
export const closedMenus = signal<ReadonlySet<string>>(new Set());

const isEdge = (value: unknown): value is Edge => value === 'start' || value === 'end' || value === null;

/**
 * A card that floats over a positioned container: it can be dragged by its header and
 * minimized, but not resized. Position and minimized state are remembered per `key`.
 * A double click on the header centers it, it sticks to an edge it is dropped near,
 * and it never covers the map controls.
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
      <button type="button" class="btn btn-ghost btn-square btn-xs text-base-content/60" [attr.aria-expanded]="!minimized()"
        [attr.aria-controls]="bodyId" [attr.aria-label]="(minimized() ? 'Expand ' : 'Minimize ') + heading()"
        [title]="minimized() ? 'Expand' : 'Minimize'" (click)="toggle()">
        <ng-icon [name]="minimized() ? 'lucideChevronUp' : 'lucideMinus'" size="1rem" aria-hidden="true" />
      </button>
      @if (menu()) {
        <button type="button" class="btn btn-ghost btn-square btn-xs text-base-content/60" [attr.aria-label]="'Close ' + heading()"
          title="Close; open it again from the menu" (click)="close()">
          <ng-icon name="lucideX" size="1rem" aria-hidden="true" />
        </button>
      }
    </header>
    <div #body class="min-h-0 overflow-y-auto overscroll-contain p-4" [id]="bodyId" [hidden]="minimized()">
      <ng-content />
    </div>
  `,
})
export class FloatingCard {
  /** Unique name used to remember the card's position. */
  readonly key = input.required<string>();
  readonly heading = input.required<string>();
  readonly width = input('24rem');
  /** Where the card starts before the user moves it. */
  readonly anchor = input<'top-start' | 'top-end' | 'bottom-end' | 'center'>('top-start');
  /** Distance from the top of the container for top anchors, below any floating toolbar. */
  readonly offset = input(72);
  /** Distance from the left edge for the top-start anchor, beside any map controls. */
  readonly inset = input(MARGIN);
  readonly startMinimized = input(false);
  /** The menu route the card belongs to: it closes into that menu item and opens from it. */
  readonly menu = input<string>();

  protected readonly margin = MARGIN;
  protected readonly bodyId = `card-${Math.random().toString(36).slice(2, 9)}`;
  protected readonly x = signal(0);
  protected readonly y = signal(0);
  protected readonly z = signal(front);
  protected readonly minimized = signal(false);
  protected readonly placed = signal(false);
  protected readonly closed = signal(false);
  private closing = false;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);
  /** Until the user moves the card, it keeps to its anchor as its size changes. */
  private moved = false;
  /** Where the user put the card; obstacles may hold it a little away from there. */
  private wanted: Point = { x: 0, y: 0 };
  private dock: Dock = LOOSE;
  /** While folding, the card is not re-placed on every frame. */
  private folding = false;
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');
  private renderedWidth = 0;

  /** Re-places every card, such as when the map beside them changes size. */
  static settleAll(): void {
    for (const card of cards) card.settle();
  }

  /** Puts every card back where it starts. */
  static resetAll(): void {
    for (const card of cards) card.reset();
  }

  /** Minimizes the open card in front; false when every card is already minimized. */
  static minimizeFront(): boolean {
    const open = [...cards].filter((card) => card.placed() && !card.closed() && !card.minimized());
    const [top] = open.toSorted((a, b) => b.z() - a.z());
    if (top) void top.toggle();
    return top !== undefined;
  }

  constructor() {
    cards.add(this);
    this.destroyRef.onDestroy(() => {
      cards.delete(this);
      this.setMenuClosed(false);
    });
    afterNextRender(() => {
      const saved = this.read();
      this.minimized.set(saved?.minimized ?? this.startMinimized());
      // Measure after the minimized state has been applied.
      requestAnimationFrame(() => {
        if (this.destroyRef.destroyed) return;
        this.moved = saved?.moved ?? false;
        this.dock = saved?.dock ?? LOOSE;
        if (this.moved && saved) this.move(saved.x, saved.y, false);
        else this.home();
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

  /** Opens the closed card of a menu route, growing out of its menu item. */
  static reopen(route: string): void {
    for (const card of cards) if (card.menu() === route && card.closed()) void card.reveal();
  }

  /** Opens the card if it is closed, expands it if it is minimized and brings it to the front. */
  open(): void {
    if (this.closed()) void this.reveal();
    if (this.minimized()) void this.toggle();
    this.raise();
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

  private async reveal(): Promise<void> {
    this.closing = false;
    this.closed.set(false);
    this.setMenuClosed(false);
    this.raise();
    const target = this.menuItem();
    if (target) await this.moving(genie(this.host, target, true));
  }

  /** The menu shows no item as current while that item's card is closed. */
  private setMenuClosed(closed: boolean): void {
    const route = this.menu();
    if (!route) return;
    closedMenus.update((routes) => {
      const next = new Set(routes);
      if (closed) next.add(route);
      else next.delete(route);
      return next;
    });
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

  private menuItem(): HTMLElement | null {
    const route = this.menu();
    return route ? document.querySelector<HTMLElement>(`nav[aria-label="Main"] a[href$="#${route}"]`) : null;
  }

  protected raise(): void {
    if (this.z() !== front) this.z.set(++front);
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

  /** Keeps the card at its anchor, or where the user put it once they have moved it. */
  private settle(): void {
    if (!this.placed()) return;
    if (this.moved) this.render();
    else this.home();
  }

  private reset(): void {
    this.moved = false;
    this.dock = LOOSE;
    this.forget();
    this.home();
  }

  protected startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    this.dock = LOOSE;
    const start = { pointerX: event.clientX, pointerY: event.clientY, x: this.x(), y: this.y() };
    const moveTo = (move: PointerEvent) => this.move(start.x + move.clientX - start.pointerX, start.y + move.clientY - start.pointerY, false);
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
      this.move(this.x() + dx, this.y() + dy, false);
      this.commit(false);
    }
    event.preventDefault();
  }

  protected center(event: MouseEvent): void {
    if ((event.target as Element).closest('button:not([data-grip]), input, select, textarea, a')) return;
    const { width, height } = this.bounds();
    this.dock = LOOSE;
    this.move((width - this.host.offsetWidth) / 2, (height - this.host.offsetHeight) / 2, false);
    this.commit(false);
  }

  /** The card stays where it now shows; a dragged card also sticks to any edge it is close to. */
  private commit(snap: boolean): void {
    this.moved = true;
    this.wanted = { x: this.x(), y: this.y() };
    const { maxX, maxY } = this.limits();
    const edge = (value: number, max: number): Edge => {
      if (!snap) return null;
      if (value <= MARGIN + SNAP) return 'start';
      return value >= max - SNAP ? 'end' : null;
    };
    this.dock = { x: edge(this.x(), maxX), y: edge(this.y(), maxY) };
    this.render();
    this.save();
  }

  private home(): void {
    const { width, height } = this.bounds();
    const anchor = this.anchor();
    const right = width - this.host.offsetWidth - MARGIN;
    const bottom = height - this.host.offsetHeight - MARGIN;
    let x = right;
    let y = this.offset();
    if (anchor === 'center') {
      x = (width - this.host.offsetWidth) / 2;
      y = Math.max(this.offset(), (height - this.host.offsetHeight) / 2);
    } else if (anchor === 'top-start') x = this.inset();
    else if (anchor === 'bottom-end') y = bottom;
    this.move(x, y, false);
  }

  private move(x: number, y: number, persist: boolean): void {
    this.wanted = { x, y };
    this.render();
    if (persist) this.save();
  }

  private render(): void {
    const { maxX, maxY } = this.limits();
    const at = (edge: Edge, value: number, max: number) => {
      if (edge === 'start') return MARGIN;
      return edge === 'end' ? max : value;
    };
    const docked = { x: at(this.dock.x, this.wanted.x, maxX), y: at(this.dock.y, this.wanted.y, maxY) };
    const { x, y } = this.free(this.clamp(docked));
    this.x.set(Math.round(x));
    this.y.set(Math.round(y));
  }

  private limits(): { maxX: number; maxY: number } {
    const { width, height } = this.bounds();
    return {
      maxX: Math.max(MARGIN, width - this.host.offsetWidth - MARGIN),
      maxY: Math.max(MARGIN, height - this.host.offsetHeight - MARGIN),
    };
  }

  private clamp({ x, y }: Point): Point {
    const { maxX, maxY } = this.limits();
    return { x: Math.min(Math.max(x, MARGIN), maxX), y: Math.min(Math.max(y, MARGIN), maxY) };
  }

  /** The nearest spot to `wanted` that covers no obstacle, or `wanted` itself if there is none. */
  private free(wanted: Point): Point {
    const obstacles = this.obstacles();
    const { offsetWidth: width, offsetHeight: height } = this.host;
    const covered = ({ x, y }: Point) => obstacles.filter((box) => x < box.right && x + width > box.left && y < box.bottom && y + height > box.top);
    const distance = ({ x, y }: Point) => Math.hypot(x - wanted.x, y - wanted.y);
    // Try the spot itself, then just beside each obstacle it covers, a few times over.
    let spots = [wanted];
    for (let round = 0; round < 3; round++) {
      const [best] = spots.filter((spot) => covered(spot).length === 0).sort((a, b) => distance(a) - distance(b));
      if (best) return best;
      spots = spots.flatMap((spot) => covered(spot).flatMap((box) => [
        { x: box.left - width, y: spot.y },
        { x: box.right, y: spot.y },
        { x: spot.x, y: box.top - height },
        { x: spot.x, y: box.bottom },
      ])).map((spot) => this.clamp(spot));
    }
    return wanted;
  }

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

  private bounds(): { width: number; height: number } {
    const container = this.host.offsetParent as HTMLElement | null;
    return { width: container?.clientWidth ?? innerWidth, height: container?.clientHeight ?? innerHeight };
  }

  private storageKey(): string {
    return `bimap-card:${this.key()}`;
  }

  private read(): CardState | null {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(this.storageKey()) ?? 'null');
      if (value && typeof value === 'object' && 'x' in value && 'y' in value && 'minimized' in value) {
        const { x, y, minimized } = value;
        const moved = 'moved' in value ? value.moved === true : true;
        const stored = 'dock' in value && value.dock && typeof value.dock === 'object' ? (value.dock as Partial<Dock>) : {};
        const dock = { x: isEdge(stored.x) ? stored.x : null, y: isEdge(stored.y) ? stored.y : null };
        if (Number.isFinite(x) && Number.isFinite(y) && typeof minimized === 'boolean') return { x: x as number, y: y as number, minimized, moved, dock };
      }
    } catch { /* Ignore unreadable or blocked storage. */ }
    return null;
  }

  private forget(): void {
    try { localStorage.removeItem(this.storageKey()); }
    catch { /* Nothing was stored. */ }
  }

  private save(): void {
    const state: CardState = { x: this.wanted.x, y: this.wanted.y, minimized: this.minimized(), moved: this.moved, dock: this.dock };
    try { localStorage.setItem(this.storageKey(), JSON.stringify(state)); }
    catch { /* Blocked storage only means the position is not remembered. */ }
  }
}
