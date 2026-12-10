import { afterRenderEffect, Component, computed, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowClockwise, phosphorCaretLeft, phosphorCaretRight, phosphorMagnifyingGlass, phosphorMapPin, phosphorPlus, phosphorX } from '@ng-icons/phosphor-icons/regular';
import { cascade } from '../../shared/motion';
import { pageIndex } from '../../shared/pagination';
import { Asset } from './asset.models';
import { AssetRegisterState, Shown, SHOWN } from './asset-register-state';

/** Rows shown before the table has been measured, and the fewest it ever shows. */
const PAGE_SIZE = 5;
const MIN_ROWS = 3;
/** Row height used until a real row can be measured. */
const ROW_HEIGHT = 52;

/**
 * The heritage register beside the asset form: search, a placed/unplaced filter and as many
 * rows per page as fit. Choosing an entry copies it into the form.
 */
@Component({
  selector: 'app-asset-register',
  imports: [NgIcon],
  providers: [provideIcons({ phosphorArrowClockwise, phosphorCaretLeft, phosphorCaretRight, phosphorMagnifyingGlass, phosphorMapPin, phosphorPlus, phosphorX })],
  host: { class: 'flex min-w-0 flex-col gap-3 border-l border-base-300 pl-5', role: 'region', 'aria-label': 'Asset register' },
  template: `
    <div class="flex gap-2">
      <input #searchBox class="input input-sm min-w-0 flex-1" type="search" aria-label="Search assets" placeholder="Search name, municipality or address  ( / )" [value]="state.query()" (input)="state.search(searchBox.value)" />
      <ng-content select="[registerTools]" />
    </div>
    <div class="join" role="group" aria-label="Show assets">
      @for (option of shownOptions; track option[0]) {
        <button type="button" class="btn join-item btn-xs" [class.btn-active]="state.show() === option[0]" [attr.aria-pressed]="state.show() === option[0]" (click)="showOnly(option[0])">{{ option[1] }}</button>
      }
    </div>

    <!-- The form sets the card's height; the table shows as many rows as fit in it. -->
    <div #tableArea class="relative min-h-40 flex-1">
      <div class="absolute inset-0 overflow-hidden">
        <table class="table table-sm table-fixed">
          <thead>
            <tr>
              <th>Asset <span class="font-normal text-base-content/60">· choose one to copy it into the form</span></th>
              <th class="w-36">Municipality</th>
            </tr>
          </thead>
          <tbody>
            @for (asset of visible(); track asset.id) {
              <tr data-asset class="hover:bg-base-200" [class.is-target]="state.target() === asset.id" (mouseenter)="hovered.emit(asset)" (mouseleave)="hovered.emit(null)">
                <td>
                  <button type="button" class="block w-full text-left hover:underline" [disabled]="disabled()" (click)="chosen.emit(asset)" (focus)="hovered.emit(asset)" (blur)="hovered.emit(null)">
                    <span class="flex items-center gap-1.5 font-medium">
                      @if (state.placed().has(asset.idbene)) {
                        <ng-icon name="phosphorMapPin" size="0.875rem" class="shrink-0 text-amber-500" aria-label="On the map" />
                      }
                      <span class="truncate">{{ asset.denominazione || 'Unnamed asset' }}</span>
                    </span>
                    <span class="block min-h-[1lh] truncate text-xs text-base-content/60">{{ asset.indirizzo }} {{ asset.civico || '' }}</span>
                  </button>
                </td>
                <td class="truncate capitalize">{{ asset.comune.toLowerCase() }} <span class="text-base-content/60">{{ asset.prov }}</span></td>
              </tr>
            } @empty {
              @if (state.entries.isLoading()) {
                @for (row of skeletonRows(); track row) {
                  <tr aria-hidden="true">
                    <td><div class="skeleton mb-1.5 h-3.5 w-3/4"></div><div class="skeleton h-3 w-1/2"></div></td>
                    <td><div class="skeleton h-3.5 w-20"></div></td>
                  </tr>
                }
              } @else {
                <tr>
                  <td colspan="2" class="py-10">
                    <div class="flex flex-col items-center gap-3 text-center text-sm text-base-content/60">
                      @if (state.entries.error()) {
                        <p>Could not load the register.</p>
                        <button type="button" class="btn btn-sm" (click)="state.entries.reload()"><ng-icon name="phosphorArrowClockwise" size="0.875rem" aria-hidden="true" />Try again</button>
                      } @else if (state.query()) {
                        <ng-icon name="phosphorMagnifyingGlass" size="1.5rem" aria-hidden="true" />
                        <p>Nothing matches “{{ state.query() }}”.</p>
                        <button type="button" class="btn btn-sm" (click)="state.search('')"><ng-icon name="phosphorX" size="0.875rem" aria-hidden="true" />Clear search</button>
                      } @else if (state.show() !== 'all') {
                        <p>{{ state.show() === 'placed' ? 'No register asset is on the map yet.' : 'Every register asset is on the map.' }}</p>
                        <button type="button" class="btn btn-sm" (click)="showOnly('all')">Show all</button>
                      } @else {
                        <ng-icon name="phosphorMapPin" size="1.5rem" aria-hidden="true" />
                        <p>The register is empty. Click the map to place your first asset.</p>
                        <button type="button" class="btn btn-primary btn-sm" (click)="startNew.emit()"><ng-icon name="phosphorPlus" size="0.875rem" aria-hidden="true" />Start a new asset</button>
                      }
                    </div>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>
    </div>

    <div class="flex items-center justify-between gap-4">
      <span class="text-xs text-base-content/60">Page {{ page() + 1 }} of {{ pages() }} · {{ total() }} assets · {{ state.placed().size }} on the map</span>
      <div class="join">
        <button type="button" class="btn join-item btn-xs" [disabled]="page() === 0" (click)="goTo(page() - 1)"><ng-icon name="phosphorCaretLeft" size="0.875rem" aria-hidden="true" />Previous</button>
        <button type="button" class="btn join-item btn-xs" [disabled]="page() + 1 >= pages()" (click)="goTo(page() + 1)">Next<ng-icon name="phosphorCaretRight" size="0.875rem" aria-hidden="true" /></button>
      </div>
    </div>
  `,
})
export class AssetRegister {
  protected readonly state = inject(AssetRegisterState);
  /** Entries cannot be chosen while the form is saving. */
  readonly disabled = input(false);
  readonly chosen = output<Asset>();
  /** The entry under the pointer or focus, to light up its pin. */
  readonly hovered = output<Asset | null>();
  readonly startNew = output();

  protected readonly shownOptions = SHOWN;
  private readonly tableArea = viewChild.required<ElementRef<HTMLElement>>('tableArea');
  private readonly searchBox = viewChild.required<ElementRef<HTMLInputElement>>('searchBox');
  /** As many rows as fit beside the form. */
  private readonly pageSize = signal(PAGE_SIZE);
  protected readonly total = computed(() => this.state.matches().length);
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  protected readonly page = pageIndex(this.state.query, this.pages);
  protected readonly visible = computed(() => this.state.matches().slice(this.page() * this.pageSize(), (this.page() + 1) * this.pageSize()));
  /** Placeholder rows while the register loads. */
  protected readonly skeletonRows = computed(() => Array.from({ length: this.pageSize() }, (_, index) => index));

  constructor() {
    effect((onCleanup) => {
      const area = this.tableArea().nativeElement;
      const observer = new ResizeObserver(() => this.fitRows(area));
      observer.observe(area);
      onCleanup(() => observer.disconnect());
    });
    // Rows fade in one after another whenever the page or search changes.
    afterRenderEffect(() => {
      this.visible();
      cascade(this.tableArea().nativeElement.querySelectorAll('tr[data-asset]'));
    });
    // Keep the page on the row a pin pointed at, even as the number of rows that fit changes.
    effect(() => {
      const id = this.state.target();
      if (id === null) return;
      const index = this.state.matches().findIndex((asset) => asset.id === id);
      if (index >= 0) this.page.set(Math.floor(index / this.pageSize()));
    });
  }

  focusSearch(): void {
    this.searchBox().nativeElement.focus();
  }

  protected showOnly(show: Shown): void {
    this.state.showOnly(show);
    this.page.set(0);
  }

  protected goTo(page: number): void {
    this.state.target.set(null);
    this.page.set(page);
  }

  private fitRows(area: HTMLElement): void {
    const header = area.querySelector('thead')?.getBoundingClientRect().height ?? 0;
    const measured = area.querySelector('tr[data-asset]')?.getBoundingClientRect().height ?? 0;
    const row = measured > 0 ? measured : ROW_HEIGHT;
    const rows = Math.max(MIN_ROWS, Math.floor((area.clientHeight - header) / row));
    if (rows !== this.pageSize()) this.pageSize.set(rows);
  }
}
