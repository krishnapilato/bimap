import { computed, inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { listOf } from '../../shared/resource';
import { readStored, store } from '../../shared/storage';
import { Asset } from './asset.models';
import { AssetsService } from './assets.service';

const SHOWN_KEY = 'bimap-register-shown';
export const SHOWN = [['all', 'All'], ['placed', 'On the map'], ['unplaced', 'Not placed']] as const;
export type Shown = (typeof SHOWN)[number][0];

const readShown = () => readStored(SHOWN_KEY, ({ shown }) => SHOWN.find(([key]) => key === shown)?.[0] ?? null) ?? 'all';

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
  /** The register with the text each entry is searched by, worked out once rather than on every key. */
  private readonly searchable = computed(() => this.register().map((asset) => ({ asset, text: `${asset.denominazione} ${asset.comune} ${asset.indirizzo}`.toLowerCase() })));
  readonly matches = computed(() => {
    const query = this.query().trim().toLowerCase();
    const show = this.show();
    const placed = this.placed();
    return this.searchable()
      .filter(({ asset, text }) => (show === 'all' || placed.has(asset.idbene) === (show === 'placed')) && text.includes(query))
      .map(({ asset }) => asset);
  });

  search(query: string): void {
    this.target.set(null);
    this.query.set(query);
  }

  showOnly(show: Shown): void {
    this.target.set(null);
    this.show.set(show);
    store(SHOWN_KEY, { shown: show });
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
