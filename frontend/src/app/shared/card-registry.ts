import { Injectable, signal } from '@angular/core';

/** What the registry needs from a floating card. */
export interface ManagedCard {
  menu(): string | undefined;
  zIndex(): number;
  isOpen(): boolean;
  isClosed(): boolean;
  /** Where the card is on screen while it is open. */
  bounds(): DOMRect | null;
  settle(): void;
  reset(): void;
  close(): Promise<void>;
  reveal(): void;
}

/** The first z-index cards use, above the map and its controls. */
const FIRST_Z = 1010;

/**
 * The floating cards on screen: which one is in front, which menu items have their card
 * closed, and actions that apply to every card at once.
 */
@Injectable({ providedIn: 'root' })
export class CardRegistry {
  private readonly cards = new Set<ManagedCard>();
  private front = FIRST_Z;
  private readonly closed = signal<ReadonlySet<string>>(new Set());
  /** Menu routes whose card is closed: the menu shows none of them as current. */
  readonly closedMenus = this.closed.asReadonly();

  add(card: ManagedCard): void {
    this.cards.add(card);
  }

  remove(card: ManagedCard): void {
    this.cards.delete(card);
    const route = card.menu();
    if (route) this.setMenuClosed(route, false);
  }

  /** The z-index that puts a card in front of every other. */
  raise(current: number): number {
    return current === this.front ? current : ++this.front;
  }

  get frontZ(): number {
    return this.front;
  }

  setMenuClosed(route: string, closed: boolean): void {
    this.closed.update((routes) => {
      const next = new Set(routes);
      if (closed) next.add(route);
      else next.delete(route);
      return next;
    });
  }

  /** Re-places every card, such as when the map beside them changes size. */
  settleAll(): void {
    for (const card of this.cards) card.settle();
  }

  /** Puts every card back where it starts. */
  resetAll(): void {
    for (const card of this.cards) card.reset();
  }

  /** Closes the open card in front into its menu item; false when no card can be closed. */
  closeFront(): boolean {
    const [top] = [...this.cards].filter((card) => card.isOpen() && card.menu()).toSorted((a, b) => b.zIndex() - a.zIndex());
    if (top) void top.close();
    return top !== undefined;
  }

  /** Where the open cards are on screen. */
  openBounds(): DOMRect[] {
    return [...this.cards].map((card) => card.bounds()).filter((box) => box !== null);
  }

  /** Opens the closed card of a menu route, growing out of its menu item. */
  reopen(route: string): void {
    for (const card of this.cards) if (card.menu() === route && card.isClosed()) card.reveal();
  }
}
