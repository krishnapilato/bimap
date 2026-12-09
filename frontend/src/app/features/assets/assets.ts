import { HttpErrorResponse } from '@angular/common/http';
import { afterRenderEffect, Component, computed, DestroyRef, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { form, FormField, FormRoot, maxLength, min, readonly, required, validate } from '@angular/forms/signals';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideChevronRight, lucideCrosshair, lucideDownload, lucideMapPin, lucidePlus, lucideRotateCw, lucideSave, lucideSearchX, lucideTable2, lucideX } from '@ng-icons/lucide';
import * as L from 'leaflet';
import { firstValueFrom, of } from 'rxjs';
import { listOf } from '../../shared/resource';
import { ToastService } from '../../shared/toast.service';
import { Asset, SavedAsset } from './asset.models';
import { AssetPins } from './asset-pins';
import { FieldError, focusFirstError } from '../../shared/field-error';
import { PointerPosition } from './pointer-position';
import { shortcutKey } from '../../shared/shortcuts';
import { AssetsService } from './assets.service';
import { apiError } from '../../shared/api-error';
import { pageIndex } from '../../shared/pagination';
import { integerError, PLAIN_TEXT, singleLine, TEXT_MESSAGE, textError } from '../../shared/validation';
import { Autocomplete } from '../../shared/autocomplete';
import { Modal } from '../../shared/modal';
import { CsvPreview, parseCsv, saveCsv } from '../../shared/csv';
import { FloatingCard } from '../../shared/floating-card';
import { cascade, Enter } from '../../shared/motion';
import { WorkspaceMap } from '../workspace/workspace-map';

/** Rows shown before the table has been measured, and the fewest it ever shows. */
const PAGE_SIZE = 5;
const MIN_ROWS = 3;
const EMPTY = {
  region: '',
  province: '',
  municipality: '',
  istatCode: '',
  address: '',
  number: null as number | null,
  goodNaming: '',
  goodID: null as number | null,
  latitude: null as number | null,
  longitude: null as number | null,
};

const istat = (code?: string) => (code && /^\d{6}$/.test(code) ? code : '');

type Draft = typeof EMPTY;
/** The unsaved form is kept under this key, so a reload or a closed card loses nothing. */
const DRAFT_KEY = 'bimap-asset-draft';
const SHOWN_KEY = 'bimap-register-shown';
const SHOWN = [['all', 'All'], ['placed', 'On the map'], ['unplaced', 'Not placed']] as const;
type Shown = (typeof SHOWN)[number][0];

function readShown(): Shown {
  try {
    const value = localStorage.getItem(SHOWN_KEY);
    return SHOWN.find(([key]) => key === value)?.[0] ?? 'all';
  } catch {
    return 'all';
  }
}

function readDraft(): Draft | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    if (!value || typeof value !== 'object') return null;
    const draft = { ...EMPTY };
    for (const key of Object.keys(EMPTY) as (keyof Draft)[]) {
      const field = (value as Record<string, unknown>)[key];
      const text = typeof EMPTY[key] === 'string';
      if (text ? typeof field !== 'string' : field !== null && !Number.isFinite(field)) return null;
      (draft as Record<string, unknown>)[key] = field;
    }
    return draft;
  } catch {
    return null;
  }
}

const isBlank = (draft: Draft) => Object.values(draft).every((value) => value === '' || value === null);

@Component({
  selector: 'app-assets',
  imports: [FormField, FormRoot, Autocomplete, Modal, FloatingCard, FieldError, NgIcon, Enter],
  providers: [provideIcons({ lucideChevronLeft, lucideChevronRight, lucideCrosshair, lucideDownload, lucideMapPin, lucidePlus, lucideRotateCw, lucideSave, lucideSearchX, lucideTable2, lucideX })],
  host: { '(document:keydown)': 'shortcut($event)' },
  templateUrl: './assets.html',
})
export class Assets {
  private readonly api = inject(AssetsService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private locationVersion = 0;
  private selectionVersion = 0;
  private readonly workspace = inject(WorkspaceMap);
  private readonly formCard = viewChild.required<FloatingCard>('formCard');
  private readonly tableArea = viewChild<ElementRef<HTMLElement>>('tableArea');
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchBox');
  private readonly regionField = viewChild<Autocomplete>('regionField');
  private pins?: AssetPins;
  private readonly marker = L.circleMarker([0, 0], { radius: 8, color: '#fff', weight: 3, fillColor: '#18181b', fillOpacity: 1 });

  /** The asset register widens the form card to show the table beside the form. */
  protected readonly registerOpen = signal(false);
  protected readonly error = signal('');
  protected readonly locating = signal(false);
  protected readonly exporting = signal(false);
  protected readonly savingCsv = signal(false);
  protected readonly csvPreview = signal<(CsvPreview & { blob: Blob }) | null>(null);
  /** Set when a save was tried without coordinates, to point at the map. */
  protected readonly submitted = signal(false);

  private readonly asset = signal<Draft>(readDraft() ?? { ...EMPTY });
  private readonly formElement = viewChild<ElementRef<HTMLFormElement>>('assetForm');
  protected readonly form = form(
    this.asset,
    (asset) => {
      required(asset.region);
      required(asset.province);
      required(asset.municipality);
      validate(asset.region, ({ value }) => this.fromList(value(), this.regions(), 'region'));
      validate(asset.province, ({ value }) => this.fromList(value(), this.provinces(), 'province'));
      validate(asset.municipality, ({ value }) => this.fromList(value(), this.municipalities().map((place) => place.nome), 'municipality'));
      required(asset.address);
      required(asset.goodNaming);
      for (const field of [asset.region, asset.province, asset.municipality, asset.address, asset.goodNaming]) {
        maxLength(field, 255);
        validate(field, ({ value }) => textError(singleLine(value()), PLAIN_TEXT, TEXT_MESSAGE));
      }
      validate(asset.number, ({ value }) => integerError(value()));
      validate(asset.goodID, ({ value }) => integerError(value()));
      min(asset.number, 0);
      min(asset.goodID, 0);
      required(asset.latitude);
      required(asset.longitude);
      readonly(asset.istatCode);
      readonly(asset.latitude);
      readonly(asset.longitude);
    },
    {
      submission: {
        action: () => this.save(),
        // Each field shows its own message; nothing is repeated in a summary.
        onInvalid: () => {
          this.error.set('');
          this.submitted.set(true);
          focusFirstError(this.formElement()?.nativeElement);
        },
      },
    },
  );

  private readonly regionsResource = rxResource({ stream: () => this.api.regions(), defaultValue: [] });
  protected readonly regions = listOf(this.regionsResource);
  private readonly provincesResource = rxResource({
    params: () => (this.regions().includes(this.asset().region) ? this.asset().region : undefined),
    stream: ({ params }) => this.api.provinces(params),
    defaultValue: [],
  });
  protected readonly provinces = listOf(this.provincesResource);
  private readonly municipalitiesResource = rxResource({
    params: () => (this.provinces().includes(this.asset().province) ? this.asset().province : undefined),
    stream: ({ params }) => this.api.municipalities(params),
    defaultValue: [],
  });
  protected readonly municipalities = listOf(this.municipalitiesResource);
  protected readonly municipalityNames = computed(() => this.municipalities().map((place) => place.nome));
  protected readonly placesLoading = computed(() => this.regionsResource.isLoading() || this.provincesResource.isLoading() || this.municipalitiesResource.isLoading());
  protected readonly placesError = computed(() => [this.regionsResource.error(), this.provincesResource.error(), this.municipalitiesResource.error()].some((error) => error !== undefined));

  protected readonly assets = rxResource({ stream: () => this.api.findAll(), defaultValue: [] });
  private readonly register = listOf(this.assets);
  protected readonly query = signal('');
  protected readonly show = signal<Shown>(readShown());
  protected readonly shownOptions = SHOWN;
  private readonly matches = computed(() => {
    const query = this.query().trim().toLowerCase();
    const show = this.show();
    const placed = this.placed();
    return this.register().filter((asset) => (show === 'all' || placed.has(asset.idbene) === (show === 'placed'))
      && `${asset.denominazione} ${asset.comune} ${asset.indirizzo}`.toLowerCase().includes(query));
  });
  protected readonly total = computed(() => this.matches().length);
  /** As many rows as fit beside the form. */
  private readonly pageSize = signal(PAGE_SIZE);
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  protected readonly page = pageIndex(this.query, this.pages);
  protected readonly visible = computed(() => this.matches().slice(this.page() * this.pageSize(), (this.page() + 1) * this.pageSize()));
  /** Placeholder rows while the register loads. */
  protected readonly skeletonRows = computed(() => Array.from({ length: this.pageSize() }, (_, index) => index));

  /** Saved assets, shown as pins on the map. */
  protected readonly saved = rxResource({ stream: () => this.api.saved(), defaultValue: [] });
  private readonly savedAssets = listOf(this.saved);
  /** Register entries (by goodID) that have been placed on the map. */
  protected readonly placed = computed(() => new Set(this.savedAssets().map((asset) => asset.goodID).filter((id) => id > 0)));
  /** The register row a pin pointed at: its page is shown and the row is marked. */
  protected readonly target = signal<number | null>(null);

  constructor() {
    effect((onCleanup) => {
      const area = this.tableArea()?.nativeElement;
      if (!area) return;
      const observer = new ResizeObserver(() => this.fitRows(area));
      observer.observe(area);
      onCleanup(() => observer.disconnect());
    });
    // Rows fade in one after another whenever the page or search changes.
    afterRenderEffect(() => {
      this.visible();
      const area = this.tableArea()?.nativeElement;
      if (area) cascade(area.querySelectorAll('tr[data-asset]'));
    });
    // Pins follow the saved assets and live as long as this card and the map.
    effect((onCleanup) => {
      const map = this.workspace.map();
      if (!map) return;
      const pins = new AssetPins(map, (asset) => this.showSaved(asset));
      this.pins = pins;
      const pointer = new PointerPosition().addTo(map);
      map.getContainer().classList.add('is-picking');
      const { latitude, longitude } = untracked(this.asset);
      if (latitude !== null && longitude !== null) untracked(() => this.pick(L.latLng(latitude, longitude)));
      onCleanup(() => {
        pins.remove();
        pointer.remove();
        map.getContainer().classList.remove('is-picking');
        this.pins = undefined;
      });
    });
    effect(() => {
      const assets = this.savedAssets();
      this.workspace.map();
      this.pins?.set(assets);
    });
    // The pin of the asset in the form stays lit.
    effect(() => {
      const id = this.asset().goodID;
      this.workspace.map();
      this.pins?.highlight(id === 0 ? null : id);
    });
    effect(() => {
      const draft = this.asset();
      try {
        if (isBlank(draft)) localStorage.removeItem(DRAFT_KEY);
        else localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      } catch { /* Blocked storage only means the draft is not kept. */ }
    });
    if (!isBlank(this.asset())) {
      this.toast.show('Your unsaved asset was restored.', { duration: 6000, action: { label: 'Discard', run: () => this.newAsset() } });
    }
    // Keep the page on the row a pin pointed at, even as the number of rows that fit changes.
    effect(() => {
      const id = this.target();
      if (id === null) return;
      const index = this.matches().findIndex((asset) => asset.id === id);
      if (index >= 0) this.page.set(Math.floor(index / this.pageSize()));
    });
    const stopPicking = this.workspace.onPick((position) => this.pick(position));
    this.destroyRef.onDestroy(() => {
      stopPicking();
      this.marker.remove();
      this.workspace.focus.set(null);
    });
  }

  /** Lights up the pin of the register row under the pointer. */
  protected light(asset: Asset | null): void {
    const current = this.asset().goodID;
    this.pins?.highlight(asset?.idbene ?? (current === 0 ? null : current));
  }

  protected showOnly(show: Shown): void {
    this.target.set(null);
    this.show.set(show);
    this.page.set(0);
    try { localStorage.setItem(SHOWN_KEY, show); }
    catch { /* Blocked storage only means the choice is not remembered. */ }
  }

  protected search(query: string): void {
    this.target.set(null);
    this.query.set(query);
  }

  protected goTo(page: number): void {
    this.target.set(null);
    this.page.set(page);
  }

  protected clearSearch(): void {
    const input = this.searchInput()?.nativeElement;
    if (input) input.value = '';
    this.search('');
  }

  /** A pin was clicked: fly to it, look at it in Street View and show its register row. */
  private showSaved(saved: SavedAsset): void {
    const position = L.latLng(saved.latitude, saved.longitude);
    this.map?.flyTo(position, Math.max(this.map.getZoom(), 17));
    this.workspace.focus.set({ lat: position.lat, lng: position.lng });
    this.workspace.look(position);
    const entry = this.register().find((asset) => asset.idbene === saved.goodID);
    if (!entry) {
      this.toast.show(`${saved.name}: an unlisted asset, not in the register.`);
      return;
    }
    this.registerOpen.set(true);
    this.formCard().open();
    this.clearSearch();
    this.target.set(entry.id);
  }

  /** Clears the form for a new asset and puts the cursor in its first field. */
  protected newAsset(): void {
    if (this.form().submitting()) return;
    this.selectionVersion++;
    this.resetLocation();
    this.asset.set({ ...EMPTY });
    this.form().reset();
    this.error.set('');
    this.submitted.set(false);
    this.formCard().open();
    setTimeout(() => this.regionField()?.focus());
  }

  protected shortcut(event: KeyboardEvent): void {
    const key = shortcutKey(event);
    if (key === 'n') this.newAsset();
    else if (key === '/') {
      this.registerOpen.set(true);
      this.formCard().open();
      setTimeout(() => this.searchInput()?.nativeElement.focus());
    } else if (key === 'r') this.registerOpen.update((open) => !open);
    else return;
    event.preventDefault();
  }

  private get map(): L.Map | undefined {
    return this.workspace.map();
  }

  private fitRows(area: HTMLElement): void {
    const header = area.querySelector('thead')?.getBoundingClientRect().height ?? 0;
    const measured = area.querySelector('tr[data-asset]')?.getBoundingClientRect().height ?? 0;
    const row = measured > 0 ? measured : 52;
    const rows = Math.max(MIN_ROWS, Math.floor((area.clientHeight - header) / row));
    if (rows !== this.pageSize()) this.pageSize.set(rows);
  }

  private fromList(value: string, list: string[], field: string) {
    return value && !list.includes(value) ? { kind: 'unknown', message: `Pick a ${field} from the list` } : null;
  }

  protected selectRegion(region: string): void {
    this.selectionVersion++;
    this.resetLocation();
    this.asset.update((form) => ({ ...form, region, province: '', municipality: '', istatCode: '' }));
  }

  protected selectProvince(province: string): void {
    this.selectionVersion++;
    this.resetLocation();
    this.asset.update((form) => ({ ...form, province, municipality: '', istatCode: '' }));
  }

  protected selectMunicipality(name: string): void {
    this.selectionVersion++;
    this.resetLocation();
    const place = this.municipalities().find((municipality) => municipality.nome === name);
    this.asset.update((form) => ({ ...form, municipality: name, istatCode: istat(place?.codice) }));
    if (place) this.map?.flyTo(place.coordinate, 13);
  }

  protected async locateAddress(): Promise<void> {
    const { address, number, municipality } = this.asset();
    if (address && municipality) await this.locate(address, number, municipality);
    else this.resetLocation();
  }

  protected async useAsset(asset: Asset): Promise<void> {
    if (this.form().submitting()) return;
    const selection = ++this.selectionVersion;
    this.resetLocation();
    this.error.set('');
    const address = singleLine(asset.indirizzo);
    const goodNaming = singleLine(asset.denominazione);
    this.asset.set({ ...EMPTY, address, number: asset.civico || null, goodNaming, goodID: asset.idbene });
    this.formCard().open();
    const place = await firstValueFrom(asset.prov ? this.api.findMunicipality(asset.comune, asset.prov) : of(undefined)).catch(() => undefined);
    if (selection !== this.selectionVersion || this.destroyRef.destroyed) return;
    this.asset.update((form) => ({
      ...form,
      region: place?.provincia.regione ?? '',
      province: place?.provincia.nome ?? '',
      municipality: place?.nome ?? '',
      istatCode: istat(place?.codice),
      address,
      number: asset.civico || null,
      goodNaming,
      goodID: asset.idbene,
    }));
    // A register entry that was saved before already has exact coordinates.
    const saved = this.pins?.find(asset.idbene);
    if (saved) {
      const position = L.latLng(saved.latitude, saved.longitude);
      this.pick(position);
      this.map?.flyTo(position, 17);
    } else await this.locate(address, asset.civico, place?.nome ?? asset.comune);
  }

  protected retryPlaces(): void {
    this.regionsResource.reload();
    this.provincesResource.reload();
    this.municipalitiesResource.reload();
  }

  protected useMapCentre(): void {
    if (this.map) this.pick(this.map.getCenter());
  }

  protected async exportCsv(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    try {
      const csv = await firstValueFrom(this.api.exportForms());
      const text = await csv.slice(0, 65_536).text();
      this.csvPreview.set({ ...parseCsv(text, 10, csv.size <= 65_536), blob: csv });
      this.error.set('');
    } catch (error) {
      this.error.set(apiError(error, 'Could not download the CSV. Try again.'));
    } finally {
      this.exporting.set(false);
    }
  }

  protected closeCsv(event?: Event): void {
    event?.preventDefault();
    if (!this.savingCsv()) this.csvPreview.set(null);
  }

  protected async confirmCsv(): Promise<void> {
    const preview = this.csvPreview();
    if (!preview || this.savingCsv()) return;
    this.savingCsv.set(true);
    try {
      if (await saveCsv(preview.blob)) { this.csvPreview.set(null); this.toast.show('CSV saved or passed to your browser for download.'); }
    } catch (error) { this.error.set(apiError(error, 'Could not save the CSV. Try again.')); }
    finally { this.savingCsv.set(false); }
  }

  private resetLocation(): void {
    this.locationVersion++;
    this.locating.set(false);
    this.marker.remove();
    this.workspace.focus.set(null);
    this.asset.update((asset) => ({ ...asset, latitude: null, longitude: null }));
  }

  private async locate(street: string, number: number | null, city: string): Promise<void> {
    this.resetLocation();
    const version = this.locationVersion;
    this.locating.set(true);
    const find = (street: string) => firstValueFrom(this.api.geocode(street, city)).catch(() => undefined);
    const place = (number ? await find(`${number} ${street}`) : undefined) ?? (await find(street));
    if (version !== this.locationVersion || this.destroyRef.destroyed) return;
    this.locating.set(false);
    if (place) {
      this.pick(L.latLng(place.lat, place.lng));
      this.map?.flyTo(place, 17);
    } else this.error.set('Address not found. Click the map or use its centre to choose a location.');
  }

  private pick(position: L.LatLng): void {
    this.selectionVersion++;
    this.locationVersion++;
    this.locating.set(false);
    this.error.set('');
    this.submitted.set(false);
    if (this.map) this.marker.setLatLng(position).addTo(this.map);
    this.workspace.focus.set({ lat: position.lat, lng: position.lng });
    this.workspace.look(position);
    this.asset.update((form) => ({ ...form, latitude: +position.lat.toFixed(6), longitude: +position.lng.toFixed(6) }));
  }

  private async save(): Promise<undefined> {
    if (this.locating() || this.placesLoading()) return undefined;
    const { number, goodID, istatCode, latitude, longitude, ...fields } = this.asset();
    if (latitude === null || longitude === null) return undefined;
    const asset = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, singleLine(value)])) as typeof fields;
    try {
      await firstValueFrom(
        this.api.save({ ...asset, number: number ?? 0, goodID: goodID ?? 0, istatCode: istatCode || null, latitude, longitude }),
      );
      this.asset.set({ ...EMPTY });
      this.form().reset();
      this.marker.remove();
      this.workspace.focus.set(null);
      this.error.set('');
      this.submitted.set(false);
      this.saved.reload();
      this.toast.show(`${asset.goodNaming} was saved.`);
    } catch (error) {
      this.error.set(apiError(error, error instanceof HttpErrorResponse && error.status === 400 ? 'Some fields are not valid. Check them and try again.' : 'Could not save the asset. Try again.'));
    }
    return undefined;
  }
}
