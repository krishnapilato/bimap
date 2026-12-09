import { afterNextRender, afterRenderEffect, Component, DestroyRef, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronUp, lucideGripVertical, lucideMinus } from '@ng-icons/lucide';
import { collapse, enter, expand, stretch } from './motion';

interface CardState { x: number; y: number; minimized: boolean; moved: boolean }
interface Point { x: number; y: number }
interface Box { left: number; top: number; right: number; bottom: number }

const MARGIN = 12;
const STEP = 16;
/** The map's own controls, and anything marked `data-card-obstacle`, stay uncovered. */
const OBSTACLES = '.leaflet-control, [data-card-obstacle]';
const GAP = 8;
let front = 1010;

/**
 * A card that floats over a positioned container: it can be dragged by its header and
 * minimized, but not resized. Position and minimized state are remembered per `key`.
 * A double click on the header centers it, and it never covers the map controls.
 */
@Component({
  selector: 'app-floating-card',
  imports: [NgIcon],
  providers: [provideIcons({ lucideChevronUp, lucideGripVertical, lucideMinus })],
  host: {
    class: 'glass absolute flex flex-col overflow-hidden rounded-box',
    '[style.left.px]': 'x()',
    '[style.top.px]': 'y()',
    '[style.width]': 'width()',
    '[style.max-height]': '"calc(100% - " + 2 * margin + "px)"',
    '[style.z-index]': 'z()',
    '[style.visibility]': 'placed() ? null : "hidden"',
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

  protected readonly margin = MARGIN;
  protected readonly bodyId = `card-${Math.random().toString(36).slice(2, 9)}`;
  protected readonly x = signal(0);
  protected readonly y = signal(0);
  protected readonly z = signal(front);
  protected readonly minimized = signal(false);
  protected readonly placed = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);
  /** Until the user moves the card, it keeps to its anchor as its size changes. */
  private moved = false;
  /** While folding, the card is not re-placed on every frame. */
  private folding = false;
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');
  private renderedWidth = 0;

  constructor() {
    afterNextRender(() => {
      const saved = this.read();
      this.minimized.set(saved?.minimized ?? this.startMinimized());
      // Measure after the minimized state has been applied.
      requestAnimationFrame(() => {
        if (this.destroyRef.destroyed) return;
        this.moved = saved?.moved ?? false;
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

  /** Expands the card if it is minimized and brings it to the front. */
  open(): void {
    if (this.minimized()) void this.toggle();
    this.raise();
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
      if (minimize) await collapse(body);
      else {
        this.minimized.set(false);
        await expand(body);
      }
    } finally {
      this.folding = false;
    }
    if (this.destroyRef.destroyed) return;
    if (minimize) this.minimized.set(true);
    this.settle();
    this.save();
  }

  /** Keeps the card at its anchor, or inside the container once the user has moved it. */
  private settle(): void {
    if (!this.placed()) return;
    if (this.moved) this.move(this.x(), this.y(), false);
    else this.home();
  }

  protected startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    const start = { pointerX: event.clientX, pointerY: event.clientY, x: this.x(), y: this.y() };
    const moveTo = (move: PointerEvent) => this.move(start.x + move.clientX - start.pointerX, start.y + move.clientY - start.pointerY, false);
    const end = () => {
      this.moved = true;
      handle.removeEventListener('pointermove', moveTo);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      this.save();
    };
    handle.addEventListener('pointermove', moveTo);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  protected nudge(event: KeyboardEvent): void {
    const step = event.shiftKey ? STEP * 4 : STEP;
    const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const [dx, dy] = delta[event.key] ?? [0, 0];
    if (event.key === 'Home') {
      this.moved = false;
      this.forget();
      this.home();
    } else if (!dx && !dy) return;
    else {
      this.moved = true;
      this.move(this.x() + dx, this.y() + dy, true);
    }
    event.preventDefault();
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

  protected center(event: MouseEvent): void {
    if ((event.target as Element).closest('button:not([data-grip]), input, select, textarea, a')) return;
    const { width, height } = this.bounds();
    this.moved = true;
    this.move((width - this.host.offsetWidth) / 2, (height - this.host.offsetHeight) / 2, true);
  }

  private move(x: number, y: number, persist: boolean): void {
    const { x: left, y: top } = this.free(this.clamp({ x, y }));
    this.x.set(Math.round(left));
    this.y.set(Math.round(top));
    if (persist) this.save();
  }

  private clamp({ x, y }: Point): Point {
    const { width, height } = this.bounds();
    const maxX = Math.max(MARGIN, width - this.host.offsetWidth - MARGIN);
    const maxY = Math.max(MARGIN, height - this.host.offsetHeight - MARGIN);
    return { x: Math.min(Math.max(x, MARGIN), maxX), y: Math.min(Math.max(y, MARGIN), maxY) };
  }

  /** The nearest spot to `wanted` that covers no obstacle, or `wanted` itself if there is none. */
  private free(wanted: Point): Point {
    const obstacles = this.obstacles();
    const { offsetWidth: w, offsetHeight: h } = this.host;
    const hits = ({ x, y }: Point) => obstacles.filter(o => x < o.right && x + w > o.left && y < o.bottom && y + h > o.top);
    const distance = ({ x, y }: Point) => Math.hypot(x - wanted.x, y - wanted.y);
    let candidates = [wanted];
    for (let round = 0; round < 3; round++) {
      const [best] = candidates.filter(p => !hits(p).length).sort((a, b) => distance(a) - distance(b));
      if (best) return best;
      candidates = candidates.flatMap(p => hits(p).flatMap(o => [
        { x: o.left - w, y: p.y }, { x: o.right, y: p.y }, { x: p.x, y: o.top - h }, { x: p.x, y: o.bottom },
      ])).map(p => this.clamp(p));
    }
    return wanted;
  }

  private obstacles(): Box[] {
    const container = this.host.offsetParent;
    if (!container) return [];
    const origin = container.getBoundingClientRect();
    return [...container.querySelectorAll(OBSTACLES)]
      .filter(element => !this.host.contains(element))
      .map(element => element.getBoundingClientRect())
      .filter(rect => rect.width && rect.height)
      .map(rect => ({ left: rect.left - origin.left - GAP, top: rect.top - origin.top - GAP, right: rect.right - origin.left + GAP, bottom: rect.bottom - origin.top + GAP }));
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
        if (Number.isFinite(x) && Number.isFinite(y) && typeof minimized === 'boolean') return { x: x as number, y: y as number, minimized, moved };
      }
    } catch { /* Ignore unreadable or blocked storage. */ }
    return null;
  }

  private forget(): void {
    try { localStorage.removeItem(this.storageKey()); }
    catch { /* Nothing was stored. */ }
  }

  private save(): void {
    try { localStorage.setItem(this.storageKey(), JSON.stringify({ x: this.x(), y: this.y(), minimized: this.minimized(), moved: this.moved } satisfies CardState)); }
    catch { /* Blocked storage only means the position is not remembered. */ }
  }
}
