import { computed, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { listOf } from '../../shared/resource';
import { Asset } from './asset.models';
import { AssetsService } from './assets.service';

const SHOWN_KEY = 'bimap-register-shown';
export const SHOWN = [['all', 'All'], ['placed', 'On the map'], ['unplaced', 'Not placed']] as const;
export type Shown = (typeof SHOWN)[number][0];

function readShown(): Shown {
  try {
    const value = localStorage.getItem(SHOWN_KEY);
    return SHOWN.find(([key]) => key === value)?.[0] ?? 'all';
  } catch {
    return 'all';
  }
}

/**
 * The heritage register and the assets saved on the map, shared by the asset form, the
 * register table and the map pins of one assets page.
 */
@Injectable()
export class AssetRegisterState {
  private readonly api = inject(AssetsService);

  readonly entries = rxResource({ stream: () => this.api.findAll(), defaultValue: [] });
  readonly register = listOf(this.entries);
  /** Saved assets, shown as pins on the map. */
  readonly saved = rxResource({ stream: () => this.api.saved(), defaultValue: [] });
  readonly savedAssets = listOf(this.saved);
  /** Register entries (by goodID) that have been placed on the map. */
  readonly placed = computed(() => new Set(this.savedAssets().map((asset) => asset.goodID).filter((id) => id > 0)));

  readonly query = signal('');
  readonly show = signal<Shown>(readShown());
  /** The register row a pin pointed at: its page is shown and the row is marked. */
  readonly target = signal<number | null>(null);
  readonly matches = computed(() => {
    const query = this.query().trim().toLowerCase();
    const show = this.show();
    const placed = this.placed();
    return this.register().filter((asset) => (show === 'all' || placed.has(asset.idbene) === (show === 'placed'))
      && `${asset.denominazione} ${asset.comune} ${asset.indirizzo}`.toLowerCase().includes(query));
  });

  search(query: string): void {
    this.target.set(null);
    this.query.set(query);
  }

  showOnly(show: Shown): void {
    this.target.set(null);
    this.show.set(show);
    try { localStorage.setItem(SHOWN_KEY, show); }
    catch { /* Blocked storage only means the choice is not remembered. */ }
  }

  /** Points the register at the entry of a saved asset; undefined when it is not in the register. */
  reveal(goodID: number): Asset | undefined {
    const entry = this.register().find((asset) => asset.idbene === goodID);
    if (entry) {
      this.query.set('');
      this.target.set(entry.id);
    }
    return entry;
  }
}
