import { computed, Injectable, signal } from '@angular/core';
import { saveSessionFlag } from './storage';

/** Where it is remembered that the window of a menu route was closed. */
export const closedKey = (route: string) => `closed:${route}`;

/** What the rest of the workspace may ask of the floating card. */
export interface ManagedCard {
  /** The menu route the card belongs to. */
  menu(): string;
  isOpen(): boolean;
  /** Where the card is on screen while it is open. */
  bounds(): DOMRect | null;
  reset(): void;
  open(): Promise<void>;
  close(): Promise<void>;
}

/** The floating card of the current page, for the menu, the map and the keyboard shortcuts. */
@Injectable({ providedIn: 'root' })
export class CardRegistry {
  private readonly card = signal<ManagedCard | null>(null);
  /** The menu route whose card is open: the menu shows it as current. */
  readonly openMenu = computed(() => {
    const card = this.card();
    return card?.isOpen() ? card.menu() : null;
  });

  add(card: ManagedCard): void {
    this.card.set(card);
  }

  remove(card: ManagedCard): void {
    this.card.update((current) => (current === card ? null : current));
  }

  /** Puts the card back in its own place. */
  reset(): void {
    this.card()?.reset();
  }

  /** Closes the card into its menu item; false when none is open. */
  close(): boolean {
    const card = this.card();
    if (!card?.isOpen()) return false;
    void card.close();
    return true;
  }

  bounds(): DOMRect | null {
    return this.card()?.bounds() ?? null;
  }

  /** Opens the card of a menu route, growing out of its menu item; a page still to load will find it open. */
  reopen(route: string): void {
    const card = this.card();
    if (card?.menu() === route) void card.open();
    else saveSessionFlag(closedKey(route), false);
  }
}
