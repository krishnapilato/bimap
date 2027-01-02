import { CdkDrag, CdkDragHandle } from '@angular/cdk/drag-drop';
import { afterNextRender, Component, computed, DestroyRef, ElementRef, inject, Injector, input, output, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorDotsSixVertical, phosphorNotches, phosphorX } from '@ng-icons/phosphor-icons/regular';
import { CardRegistry, closedKey, ManagedCard } from './card-registry';
import { Anchor, arrive, genie, leave } from './genie';
import { enter } from './motion';
import { readSessionFlag, readStored, saveSessionFlag, store } from './storage';
import { Swing } from './swing';

interface Point { x: number; y: number }
export interface Size { width: number; height: number }

/** How far an arrow key moves the card, in pixels; Shift goes four times as far. */
const STEP = 16;
/** How far an arrow key moves the corner of a card, and how narrow and wide the card can be, in pixels. */
const SIZE_STEP = 48;
const NARROWEST = 352;
const WIDEST = 960;
/** The closest a card comes to each side of the tab, in pixels. */
const EDGE = 15;
/** The closest place to `start` where something `length` long fits in `size`, clear of both edges. */
const fit = (start: number, length: number, size: number) => Math.max(EDGE, Math.min(start, size - length - EDGE));
/** How near its limit, in pixels, a dragged card starts to resist, and how far past it the pointer then goes: no more than it can before it leaves the tab. */
const STIFF = EDGE;

/** Where a card pulled to `pull` goes, between 0 and `free`: the nearer a limit, the less it gives, until it stands still on it. */
export function resist(pull: number, free: number): number {
  if (free <= 0) return 0;
  const zone = Math.min(STIFF, free / 2);
  const near = (at: number) => (at >= zone ? at : Math.max(at + zone, 0) ** 2 / (4 * zone));
  return pull < free / 2 ? near(pull) : free - near(free - pull);
}

/** The pull that holds a card at `place`: a drag that starts near an edge goes on from there. */
export function pullOf(place: number, free: number): number {
  if (free <= 0) return 0;
  const zone = Math.min(STIFF, free / 2);
  const near = (at: number) => (at >= zone ? at : 2 * Math.sqrt(zone * Math.max(at, 0)) - zone);
  return place < free / 2 ? near(place) : free - near(free - place);
}

const ARROWS: Partial<Record<string, readonly [x: number, y: number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/**
 * A window over the map and under its controls. CSS keeps it on the right, out of the map's way,
 * until the CDK moves it by its title, anywhere inside the browser's tab; then where it was left is remembered. Closing it
 * draws it into its menu item, or into the place on the map it is about, and its content stays
 * alive for when it opens again.
 */
@Component({
  selector: 'app-floating-card',
  imports: [CdkDrag, CdkDragHandle, NgIcon],
  providers: [provideIcons({ phosphorDotsSixVertical, phosphorNotches, phosphorX })],
  host: {
    class: 'pointer-events-none absolute top-[calc(var(--spacing-toolbar)+2*var(--spacing-edge))] right-edge z-(--z-window) flex h-fit max-h-[calc(100%-2*var(--spacing-toolbar)-4*var(--spacing-edge))] max-w-[calc(100%-2*var(--spacing-edge))] flex-col',
    '[style.width]': 'width()',
    '[class.invisible]': 'state() === "closed"',
    '[attr.aria-hidden]': 'state() === "closed" || null',
  },
  template: `
    <div cdkDrag #frame cdkDragBoundary="body" [cdkDragConstrainPosition]="stiffen" class="flex min-h-0 flex-col" [class.pointer-events-auto]="isOpen()" (cdkDragStarted)="place = null; swing?.take()" (cdkDragEnded)="moveBy(swing?.drop() ?? { x: 0, y: 0 })">
      <div #surface class="glass relative flex min-h-0 flex-col overflow-hidden rounded-box [--glass-shadow:var(--shadow-window)] [--glass-blur:48px] [--glass-colour:1.1] [--glass-tint:80%]">
        <header class="grabber flex shrink-0 items-center gap-2 border-b border-black/5 pr-1.5">
          <h2 cdkDragHandle class="min-w-0 flex-1 cursor-grab truncate py-2 pl-4 text-sm font-semibold active:cursor-grabbing" title="Drag to move, double-click to centre" (dblclick)="centre()">{{ heading() }}</h2>
          <ng-content select="[cardActions]" />
          <!-- Only for the keyboard, and seen only by it: the pointer takes the window by its title. -->
          <button type="button" class="btn btn-ghost btn-square btn-xs sr-only text-base-content/60 focus-visible:not-sr-only focus-visible:size-6!"
            [attr.aria-label]="'Move ' + heading() + ' card'" title="Use the arrow keys to move" (keydown)="nudge($event)">
            <ng-icon name="phosphorDotsSixVertical" size="1rem" aria-hidden="true" />
          </button>
          <button type="button" class="btn btn-ghost btn-square btn-xs text-base-content/60 hover:text-base-content" [attr.aria-label]="'Close ' + heading()"
            title="Close; open it again from the menu" aria-keyshortcuts="Escape" (click)="close()">
            <ng-icon name="phosphorX" size="1rem" aria-hidden="true" />
          </button>
        </header>
        <!-- Windows fit the tab; only a very small one makes them scroll. -->
        <div class="min-h-0 overflow-y-auto overscroll-contain p-4 [scrollbar-width:none]">
          <ng-content />
        </div>
        @if (resizable()) {
          <button type="button" class="absolute bottom-0 left-0 grid size-5 cursor-nesw-resize touch-none place-items-center rounded-field text-base-content/50 hover:text-base-content"
            [attr.aria-label]="'Resize ' + heading()" title="Drag, or use the arrow keys, to resize" (pointerdown)="take($event)" (pointermove)="pull($event)" (lostpointercapture)="held = null" (keydown)="stretch($event)">
            <ng-icon name="phosphorNotches" size="0.875rem" class="-scale-x-100" aria-hidden="true" />
          </button>
        }
      </div>
    </div>
  `,
})
export class FloatingCard implements ManagedCard {
  readonly heading = input.required<string>();
  /** The menu route the card belongs to: it closes into that menu item and opens from it. */
  readonly menu = input.required<string>();
  readonly width = input.required<string>();
  /** Its free corner can be pulled. */
  readonly resizable = input(false);
  /** The size asked for with the corner, or null for its own: the page gives it its width and fills its height. */
  readonly resized = output<Size | null>();
  /** Where on the screen the place it is about is; null when it is about none. */
  readonly anchor = input<() => Anchor | null>(() => null);
  /** The card was closed: what it had opened on the map goes with it. */
  readonly closed = output();

  private readonly registry = inject(CardRegistry);
  private readonly drag = viewChild.required(CdkDrag);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');
  private readonly surface = viewChild.required<ElementRef<HTMLElement>>('surface');
  private readonly positionKey = computed(() => `bimap-card-position:${this.menu()}`);
  protected readonly state = signal<'open' | 'closing' | 'closed'>('open');
  /** The corner where the user left the card; null while it is in its own place or in the hand. */
  protected place: Point | null = null;
  /** Carries the window softly after the hand. */
  protected swing?: Swing;
  /** How far from the free corner the pointer took it. */
  protected held: Point | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => { this.registry.remove(this); this.swing?.stop(); });
    afterNextRender(() => {
      this.swing = new Swing(this.surface().nativeElement, this.frame().nativeElement, EDGE);
      this.registry.add(this);
      this.place = readStored(this.positionKey(), ({ x, y }) => (typeof x === 'number' && typeof y === 'number' ? { x, y } : null));
      // The tab or the card changed size: the whole card stays in view. This also runs once at the start,
      // which puts it where it was left.
      const observer = new ResizeObserver(() => this.settle());
      observer.observe(document.body);
      observer.observe(this.host);
      this.destroyRef.onDestroy(() => observer.disconnect());
      // A card closed earlier in this session stays in its menu item, without animating.
      if (readSessionFlag(closedKey(this.menu()))) this.state.set('closed');
      else if (this.anchor()()) this.arrive();
      else enter(this.surface().nativeElement);
    });
  }

  isOpen(): boolean {
    return this.state() === 'open';
  }

  bounds(): DOMRect | null {
    return this.isOpen() ? this.frame().nativeElement.getBoundingClientRect() : null;
  }

  /** Called before its content changes: a place goes back where it is before the next one comes; anything else dissolves meanwhile. */
  turn(from: Anchor | null): void {
    if (!this.isOpen()) return;
    leave(this.surface().nativeElement, from);
    afterNextRender(() => this.arrive(from !== null), { injector: this.injector });
  }

  /** Puts the card back at the side, in its own size. */
  reset(): void {
    this.swing?.take();
    this.place = null;
    this.drag().reset();
    store(this.positionKey(), null);
    this.resized.emit(null);
    this.swing?.drop();
  }

  /** Brings the card to the middle of the tab, in the size it has. */
  protected centre(): void {
    const { left, top, width, height } = this.frame().nativeElement.getBoundingClientRect();
    this.swing?.take();
    this.moveBy({ x: (innerWidth - width) / 2 - left, y: (innerHeight - height) / 2 - top });
    this.swing?.drop();
  }

  /** Grows the card back out of its place on the map, or of its menu item. */
  async open(): Promise<void> {
    // Said even while it looks open: a card still appearing reads next whether it had been closed.
    saveSessionFlag(closedKey(this.menu()), false);
    if (this.isOpen()) return;
    this.state.set('open');
    if (this.anchor()()) {
      afterNextRender(() => this.arrive(), { injector: this.injector });
      return;
    }
    const target = this.menuItem();
    if (target) await genie(this.surface().nativeElement, target, true);
  }

  /** Draws the card softly into its place on the map, or into its menu item, which then has the focus. */
  async close(): Promise<void> {
    if (!this.isOpen()) return;
    this.state.set('closing');
    // Remembered at once, so a reload during the animation still finds the card closed.
    saveSessionFlag(closedKey(this.menu()), true);
    const target = this.menuItem();
    const anchor = this.anchor()();
    if (anchor) leave(this.surface().nativeElement, anchor);
    else if (target) await genie(this.surface().nativeElement, target, false);
    if (this.destroyRef.destroyed) return;
    this.state.set('closed');
    this.closed.emit();
    target?.focus();
  }

  /** The corner of the dragged card, for a pointer that took it `held` pixels from there. */
  protected readonly stiffen = (pointer: Point, _: unknown, { left, top, width, height }: DOMRect, held: Point): Point => {
    const along = (moved: number, start: number, free: number) => EDGE + resist(pullOf(start - EDGE, free) + moved - start, free);
    return { x: along(pointer.x - held.x, left, innerWidth - width - 2 * EDGE), y: along(pointer.y - held.y, top, innerHeight - height - 2 * EDGE) };
  };

  protected nudge(event: KeyboardEvent): void {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const step = event.shiftKey ? STEP * 4 : STEP;
    this.moveBy({ x: arrow[0] * step, y: arrow[1] * step });
  }

  protected take(event: PointerEvent): void {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    const { left, bottom } = this.frame().nativeElement.getBoundingClientRect();
    this.held = { x: event.clientX - left, y: event.clientY - bottom };
  }

  protected pull({ clientX, clientY }: PointerEvent): void {
    if (this.held) this.cornerTo(clientX - this.held.x, clientY - this.held.y);
  }

  protected stretch(event: KeyboardEvent): void {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const { left, bottom } = this.frame().nativeElement.getBoundingClientRect();
    this.cornerTo(left + arrow[0] * SIZE_STEP, bottom + arrow[1] * SIZE_STEP);
  }

  /** Brings the free corner to a point; the opposite one stays where it is. */
  private cornerTo(left: number, bottom: number): void {
    const { right, top } = this.frame().nativeElement.getBoundingClientRect();
    const width = Math.round(Math.max(NARROWEST, Math.min(right - Math.max(left, EDGE), WIDEST)));
    if (this.place) {
      this.place = { x: right - width, y: top };
      store(this.positionKey(), this.place);
    }
    this.resized.emit({ width, height: Math.round(Math.min(bottom, innerHeight - EDGE) - top) });
  }

  /** Moves the card from where it shows, and remembers the place. */
  protected moveBy({ x, y }: Point): void {
    const { left, top } = this.frame().nativeElement.getBoundingClientRect();
    this.place = { x: left + x, y: top + y };
    this.place = this.settle();
    store(this.positionKey(), this.place);
  }

  private arrive(after = false): void {
    // A narrower or wider card settles first: it is measured where it will stay.
    this.settle();
    arrive(this.surface().nativeElement, this.anchor()(), after);
  }

  /** Puts the card at its place, or as close as the tab allows; returns where that is. */
  private settle(): Point | null {
    if (!this.place) return null;
    const { left, top, width, height } = this.frame().nativeElement.getBoundingClientRect();
    const corner = { x: fit(this.place.x, width, innerWidth), y: fit(this.place.y, height, innerHeight) };
    const { x, y } = this.drag().getFreeDragPosition();
    this.drag().setFreeDragPosition({ x: x + corner.x - left, y: y + corner.y - top });
    return corner;
  }

  private menuItem(): HTMLElement | null {
    return document.querySelector<HTMLElement>('a[aria-current="page"]');
  }
}
