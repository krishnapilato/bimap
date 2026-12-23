import { CdkDrag, CdkDragHandle } from '@angular/cdk/drag-drop';
import { afterNextRender, afterRenderEffect, Component, computed, DestroyRef, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorDotsSixVertical, phosphorX } from '@ng-icons/phosphor-icons/regular';
import { CardRegistry, closedKey, ManagedCard } from './card-registry';
import { genie } from './genie';
import { enter, stretch } from './motion';
import { readSessionFlag, readStored, saveSessionFlag, store } from './storage';

interface Point { x: number; y: number }

/** How far an arrow key moves the card, in pixels; Shift goes four times as far. */
const STEP = 16;
/** The closest place to `start` where something `length` long fits between 0 and `size`. */
const fit = (start: number, length: number, size: number) => Math.max(0, Math.min(start, size - length));
const ARROWS: Partial<Record<string, readonly [x: number, y: number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/**
 * A window over the map and under its controls. CSS keeps it centered until the CDK moves it by
 * its title, anywhere inside the browser's tab; then where it was left is remembered. Closing it
 * draws it into its menu item, and its content stays alive for when it opens again.
 */
@Component({
  selector: 'app-floating-card',
  imports: [CdkDrag, CdkDragHandle, NgIcon],
  providers: [provideIcons({ phosphorDotsSixVertical, phosphorX })],
  host: {
    class: 'pointer-events-none absolute inset-0 z-(--z-window) m-auto flex h-fit max-h-[calc(100%-2*var(--spacing-toolbar)-4*var(--spacing-edge))] max-w-[calc(100%-2*var(--spacing-edge))] flex-col',
    '[style.width]': 'width()',
    '[class.invisible]': 'state() === "closed"',
    '[attr.aria-hidden]': 'state() === "closed" || null',
  },
  template: `
    <div cdkDrag #frame cdkDragBoundary="body" class="flex min-h-0 flex-col" [class.pointer-events-auto]="isOpen()" (cdkDragStarted)="place = null" (cdkDragEnded)="moveBy({ x: 0, y: 0 })">
      <div #surface class="glass flex min-h-0 flex-col overflow-hidden rounded-box [--glass-shadow:var(--shadow-window)]">
        <header class="flex shrink-0 items-center gap-2 border-b border-black/5 pr-1.5">
          <h2 cdkDragHandle class="min-w-0 flex-1 cursor-grab truncate py-2 pl-4 text-sm font-semibold active:cursor-grabbing" title="Drag to move, double-click to center" (dblclick)="reset()">{{ heading() }}</h2>
          <ng-content select="[cardActions]" />
          <button type="button" cdkDragHandle class="btn btn-ghost btn-square btn-xs cursor-grab text-base-content/60 active:cursor-grabbing"
            [attr.aria-label]="'Move ' + heading() + ' card'" title="Drag, or use the arrow keys, to move; double-click to center" (dblclick)="reset()" (keydown)="nudge($event)">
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
      </div>
    </div>
  `,
})
export class FloatingCard implements ManagedCard {
  readonly heading = input.required<string>();
  /** The menu route the card belongs to: it closes into that menu item and opens from it. */
  readonly menu = input.required<string>();
  readonly width = input.required<string>();
  /** The card was closed: what it had opened on the map goes with it. */
  readonly closed = output();

  private readonly registry = inject(CardRegistry);
  private readonly drag = viewChild.required(CdkDrag);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);
  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');
  private readonly surface = viewChild.required<ElementRef<HTMLElement>>('surface');
  private readonly positionKey = computed(() => `bimap-card-position:${this.menu()}`);
  protected readonly state = signal<'open' | 'closing' | 'closed'>('open');
  private renderedWidth = 0;
  /** The corner where the user left the card; null while it is centered or in the hand. */
  protected place: Point | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.registry.remove(this));
    afterNextRender(() => {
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
      else enter(this.surface().nativeElement);
    });
    // Glide to a new width (such as when a record opens) instead of jumping.
    afterRenderEffect(() => {
      const width = this.width();
      const before = this.renderedWidth;
      this.renderedWidth = this.host.offsetWidth;
      stretch(this.host, before, width);
    });
  }

  isOpen(): boolean {
    return this.state() === 'open';
  }

  /** Where the card is, or is about to be while it glides to another width. */
  bounds(): DOMRect | null {
    if (!this.isOpen()) return null;
    const { style } = this.host;
    const gliding = style.width;
    style.width = this.width();
    const bounds = this.frame().nativeElement.getBoundingClientRect();
    style.width = gliding;
    return bounds;
  }

  reset(): void {
    this.place = null;
    this.drag().reset();
    store(this.positionKey(), null);
  }

  /** Grows the card back out of its menu item; resolves when it is there. */
  async open(): Promise<void> {
    // Said even while it looks open: a card still appearing reads next whether it had been closed.
    saveSessionFlag(closedKey(this.menu()), false);
    if (this.isOpen()) return;
    this.state.set('open');
    const target = this.menuItem();
    if (target) await genie(this.surface().nativeElement, target, true);
  }

  /** Draws the card softly into its menu item, which then has the focus. */
  async close(): Promise<void> {
    if (!this.isOpen()) return;
    this.state.set('closing');
    // Remembered at once, so a reload during the animation still finds the card closed.
    saveSessionFlag(closedKey(this.menu()), true);
    const target = this.menuItem();
    if (target) await genie(this.surface().nativeElement, target, false);
    if (this.destroyRef.destroyed) return;
    this.state.set('closed');
    this.closed.emit();
    target?.focus();
  }

  protected nudge(event: KeyboardEvent): void {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const step = event.shiftKey ? STEP * 4 : STEP;
    this.moveBy({ x: arrow[0] * step, y: arrow[1] * step });
  }

  /** Moves the card from where it shows, and remembers the place. */
  protected moveBy({ x, y }: Point): void {
    const { left, top } = this.frame().nativeElement.getBoundingClientRect();
    this.place = { x: left + x, y: top + y };
    this.place = this.settle();
    store(this.positionKey(), this.place);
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
