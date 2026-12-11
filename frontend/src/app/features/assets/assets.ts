import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { form, FormField, FormRoot, maxLength, min, readonly, required, validate } from '@angular/forms/signals';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorArrowClockwise, phosphorFloppyDisk, phosphorPolygon, phosphorTable, phosphorX } from '@ng-icons/phosphor-icons/regular';
import * as L from 'leaflet';
import { firstValueFrom, of } from 'rxjs';
import { apiError } from '../../shared/api-error';
import { Autocomplete } from '../../shared/autocomplete';
import { FieldError, focusFirstError } from '../../shared/field-error';
import { readSessionFlag, saveSessionFlag } from '../../shared/card-storage';
import { saveFile } from '../../shared/csv';
import { FloatingCard } from '../../shared/floating-card';
import { Enter } from '../../shared/motion';
import { listOf } from '../../shared/resource';
import { shortcutKey } from '../../shared/shortcuts';
import { ToastService } from '../../shared/toast.service';
import { integerError, PLAIN_TEXT, singleLine, TEXT_MESSAGE, textError } from '../../shared/validation';
import { WorkspaceMap } from '../workspace/workspace-map';
import { areaReport, siteReport } from './area-report';
import { circleRing } from '../workspace/measure';
import { areaGeoJson, assetsIn, describeArea, ringOf, toPolygon } from './asset-area';
import { AssetDraft, BLANK_ASSET, isBlank, readDraft, writeDraft } from './asset-draft';
import { Asset, GeoArea, GeoPolygon, SavedAsset } from './asset.models';
import { AssetPins } from './asset-pins';
import { AssetRegister } from './asset-register';
import { AssetRegisterState } from './asset-register-state';
import { AssetsService } from './assets.service';
import { CsvExport } from './csv-export';
import { PointerPosition } from './pointer-position';

/** How long the card takes to widen for the register (see stretch in motion.ts), plus a frame. */
const WIDEN_MS = 450;

const istat = (code?: string) => (code && /^\d{6}$/.test(code) ? code : '');

/** The outline of a drawn shape; a circle becomes a many-sided polygon. */
function outline(layer: L.Layer): GeoPolygon | null {
  if (layer instanceof L.Circle) return toPolygon(circleRing(layer.getLatLng(), layer.getRadius()));
  if (layer instanceof L.Polygon) return toPolygon(layer.getLatLngs().flat<L.LatLng[] | L.LatLng[][] | L.LatLng[][][], 2>(2));
  return null;
}

/**
 * The asset form: pick a place from the lists or the map, check it in Street View and save it.
 * The register beside it and the pins on the map share their data through AssetRegisterState.
 */
@Component({
  selector: 'app-assets',
  imports: [FormField, FormRoot, Autocomplete, AssetRegister, CsvExport, FloatingCard, FieldError, NgIcon, Enter],
  providers: [AssetRegisterState, provideIcons({ phosphorArrowClockwise, phosphorFloppyDisk, phosphorPolygon, phosphorTable, phosphorX })],
  host: { '(document:keydown)': 'shortcut($event)' },
  templateUrl: './assets.html',
})
export class Assets {
  private readonly api = inject(AssetsService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly workspace = inject(WorkspaceMap);
  protected readonly registerState = inject(AssetRegisterState);
  private locationVersion = 0;
  private selectionVersion = 0;
  private readonly formCard = viewChild.required<FloatingCard>('formCard');
  private readonly registerView = viewChild(AssetRegister);
  private readonly regionField = viewChild<Autocomplete>('regionField');
  private readonly formElement = viewChild<ElementRef<HTMLFormElement>>('assetForm');
  private pins?: AssetPins;
  private pointer?: PointerPosition;
  /** The place chosen for the asset, from the map or its address. */
  private readonly chosenPlace = computed(() => {
    const { latitude, longitude } = this.asset();
    return latitude === null || longitude === null ? null : { lat: latitude, lng: longitude };
  }, { equal: (a, b) => a?.lat === b?.lat && a?.lng === b?.lng });
  /** The shape on the map that outlines the asset in the form. */
  private areaLayer?: L.Layer;
  private readonly marker = L.circleMarker([0, 0], { radius: 8, color: '#fff', weight: 3, fillColor: '#18181b', fillOpacity: 1, className: 'asset-marker', interactive: false });

  /** The asset register widens the form card to show the table beside the form. */
  protected readonly registerOpen = signal(readSessionFlag('asset-register') === true);
  protected readonly error = signal('');
  protected readonly locating = signal(false);
  /** Set when a save was tried, to point at the map if no place was chosen. */
  protected readonly submitted = signal(false);
  /**
   * The place is checked here rather than with a form rule: signal forms skip the rules of
   * read-only fields, and the coordinates are read-only because they come from the map.
   */
  protected readonly locationRequired = computed(() => this.submitted() && (this.asset().latitude === null || this.asset().longitude === null));

  private readonly asset = signal<AssetDraft>(readDraft() ?? { ...BLANK_ASSET });
  /** "1.24 ha · 480 m" for the drawn outline, or empty without one. */
  protected readonly areaSize = computed(() => { const { area } = this.asset(); return area ? describeArea(area) : ''; });
  protected readonly form = form(
    this.asset,
    (asset) => {
      required(asset.region);
      required(asset.province);
      required(asset.municipality);
      validate(asset.region, ({ value }) => this.fromList(value(), this.regions(), 'region'));
      validate(asset.province, ({ value }) => this.fromList(value(), this.provinces(), 'province'));
      validate(asset.municipality, ({ value }) => this.fromList(value(), this.municipalityNames(), 'municipality'));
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

  constructor() {
    // The saved pins live as long as this page and the map.
    effect((onCleanup) => {
      const map = this.workspace.map();
      if (!map) return;
      const pins = new AssetPins(map, (asset) => this.showSaved(asset));
      this.pins = pins;
      onCleanup(() => {
        pins.remove();
        this.pins = undefined;
      });
    });
    // While the form is open, the map shows its place, a crosshair and the pointer's
    // coordinates; once it is closed into the menu, the map is left clear.
    effect((onCleanup) => {
      const map = this.workspace.map();
      if (!map || this.formCard().isClosed()) return;
      const pointer = new PointerPosition().addTo(map);
      this.pointer = pointer;
      this.pointer.choose(this.chosenPlace());
      map.getContainer().classList.add('is-picking');
      const { latitude, longitude } = untracked(this.asset);
      if (latitude !== null && longitude !== null) {
        this.marker.setLatLng([latitude, longitude]).addTo(map);
        this.workspace.focus.set({ lat: latitude, lng: longitude });
      }
      this.showArea(map);
      onCleanup(() => {
        pointer.remove();
        this.pointer = undefined;
        map.getContainer().classList.remove('is-picking');
        this.marker.remove();
        this.areaLayer?.remove();
      });
    });
    // The corner pill falls back to the chosen place whenever the pointer is off the map.
    effect(() => {
      const place = this.chosenPlace();
      untracked(() => this.pointer?.choose(place));
    });
    effect(() => {
      const assets = this.registerState.savedAssets();
      this.workspace.map();
      this.pins?.set(assets);
    });
    // The pin of the asset in the form stays lit.
    effect(() => {
      const id = this.asset().goodID;
      this.workspace.map();
      this.pins?.highlight(id || null);
    });
    effect(() => writeDraft(this.asset()));
    effect(() => saveSessionFlag('asset-register', this.registerOpen()));
    if (!isBlank(this.asset())) {
      this.toast.show('Your unsaved asset was restored.', { duration: 6000, action: { label: 'Discard', run: () => this.newAsset() } });
    }
    // A closed form is not filled in by map clicks; they only point Street View.
    const stopPicking = this.workspace.onPick((position) => {
      if (this.formCard().isClosed()) this.workspace.look(position);
      else this.pick(position);
    });
    // While the form is open, a shape drawn on the map becomes the asset's outline.
    // With the form closed, it is a sketch that tells what lies inside it.
    const stopShapes = this.workspace.onShape((layer) => { if (this.formCard().isClosed()) this.inspect(layer); else this.takeArea(layer); });
    // An ISTAT boundary tells what lies inside it too, while the form is not picking a place.
    // A place of culture fills the open form, or offers to start one.
    const stopSites = this.workspace.onSite(({ name, type }, at) => { if (this.formCard().isClosed()) this.inspectSite(name, type, at); else this.registerSite(name, at); });
    const stopBoundaries = this.workspace.onBoundary((area, name, at) => { if (this.formCard().isClosed()) this.inspectBoundary(area, name, at); });
    this.destroyRef.onDestroy(() => {
      stopPicking();
      stopShapes();
      stopBoundaries();
      stopSites();
      this.areaLayer?.remove();
      this.marker.remove();
      this.workspace.focus.set(null);
    });
  }

  /** Lights up the pin of the register row under the pointer, or else the one in the form. */
  protected light(asset: Asset | null): void {
    this.pins?.highlight(asset?.idbene ?? (this.asset().goodID || null));
  }

  /** A pin was clicked: fly to it, look at it in Street View and show its register row. */
  private showSaved(saved: SavedAsset): void {
    const position = L.latLng(saved.latitude, saved.longitude);
    const zoom = Math.max(this.map?.getZoom() ?? 17, 17);
    this.workspace.focus.set({ lat: position.lat, lng: position.lng });
    this.workspace.look(position);
    if (!this.registerState.reveal(saved.goodID)) {
      this.workspace.flyTo(position, zoom);
      this.toast.show(`${saved.name}: an unlisted asset, not in the register.`);
      return;
    }
    this.registerOpen.set(true);
    this.formCard().open();
    // Fly once the card has finished widening for the register, so the pin lands beside it.
    setTimeout(() => { if (!this.destroyRef.destroyed) this.workspace.flyTo(position, zoom); }, WIDEN_MS);
  }

  /** Opens the drawing tools to outline the asset on the map. */
  protected drawArea(): void {
    this.workspace.drawArea();
  }

  /** Forgets the drawn outline and takes it off the map. */
  protected clearArea(): void {
    this.areaLayer?.remove();
    this.areaLayer = undefined;
    this.asset.update((form) => ({ ...form, area: null }));
  }

  /** Makes a drawn shape the asset's outline, in place of any earlier one, and follows its edits. */
  private takeArea(layer: L.Layer): void {
    const area = outline(layer);
    if (!area) return;
    if (this.areaLayer !== layer) this.areaLayer?.remove();
    this.areaLayer = layer;
    layer.on('pm:edit pm:dragend', () => { if (this.areaLayer === layer) this.asset.update((form) => ({ ...form, area: outline(layer) })); });
    layer.on('pm:remove', () => { if (this.areaLayer === layer) this.clearArea(); });
    this.asset.update((form) => ({ ...form, area }));
    // An outline drawn first also places the asset, at its middle.
    const { latitude } = this.asset();
    if (latitude === null && (layer instanceof L.Polygon || layer instanceof L.Circle)) this.pick(layer.getBounds().getCenter());
  }

  /** A sketched shape opens a popup with the saved assets inside it, worked out afresh each time it opens. */
  private inspect(layer: L.Layer): void {
    if (!(layer instanceof L.Polygon || layer instanceof L.Circle)) return;
    const popup = L.popup({ className: 'area-popup', minWidth: 220, maxWidth: 300 });
    layer.bindPopup(popup).on('popupopen', () => {
      const area = outline(layer);
      if (!area) return;
      const inside = assetsIn(area, this.registerState.savedAssets());
      popup.setContent(areaReport(area, inside, {
        select: (asset) => { layer.closePopup(); this.showSaved(asset); },
        download: () => void this.downloadArea(area, inside),
      }));
    });
    layer.openPopup();
  }

  /** A municipality, province or region tells which saved assets lie inside it, where it was clicked. */
  private inspectBoundary(area: GeoArea, name: string, at: L.LatLng): void {
    const inside = assetsIn(area, this.registerState.savedAssets());
    const popup = L.popup({ className: 'area-popup', minWidth: 220, maxWidth: 300 }).setLatLng(at);
    popup.setContent(areaReport(area, inside, {
      select: (asset) => { popup.close(); this.showSaved(asset); },
      download: () => void this.downloadArea(area, inside, name),
    }, name));
    if (this.map) popup.openOn(this.map);
  }

  private inspectSite(name: string, type: string, at: L.LatLng): void {
    const popup = L.popup({ className: 'area-popup', minWidth: 220, maxWidth: 300, offset: [0, -4] }).setLatLng(at);
    popup.setContent(siteReport(name, type, () => { popup.close(); this.registerSite(name, at); }));
    if (this.map) popup.openOn(this.map);
  }

  /** Starts an asset from a place of culture: its name and place; the rest is for the user. */
  private registerSite(name: string, at: L.LatLng): void {
    if (this.formCard().isClosed()) this.newAsset();
    this.pick(at);
    this.asset.update((form) => ({ ...form, goodNaming: singleLine(name) }));
  }

  private async downloadArea(area: GeoArea, inside: readonly SavedAsset[], name?: string): Promise<void> {
    const file = new Blob([areaGeoJson(area, inside, name)], { type: 'application/geo+json' });
    const slug = name?.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/\W+/).filter(Boolean).join('-') || 'area';
    try {
      if (await saveFile(file, { name: `bimap-${slug}.geojson`, description: 'GeoJSON', mime: 'application/geo+json', extension: '.geojson' })) {
        this.toast.show('GeoJSON saved or passed to your browser for download.');
      }
    } catch {
      this.toast.show('Could not save the GeoJSON. Try again.');
    }
  }

  /** Puts the outline back on the map when the form opens, drawing it again from a restored draft. */
  private showArea(map: L.Map): void {
    const { area } = untracked(this.asset);
    if (!area) return;
    if (!this.areaLayer) {
      const restored = L.polygon(ringOf(area), { className: 'drawn-shape', weight: 2, pmIgnore: false });
      this.takeArea(restored.bindTooltip(describeArea(area), { className: 'measure-tip', direction: 'center', permanent: true }));
    }
    this.areaLayer?.addTo(map);
  }

  /** Clears the form for a new asset and puts the cursor in its first field. */
  protected newAsset(): void {
    if (this.form().submitting()) return;
    this.selectionVersion++;
    this.resetLocation();
    this.clearArea();
    this.asset.set({ ...BLANK_ASSET });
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
      setTimeout(() => this.registerView()?.focusSearch());
    } else if (key === 'r') this.registerOpen.update((open) => !open);
    else return;
    event.preventDefault();
  }

  private get map(): L.Map | undefined {
    return this.workspace.map();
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
    if (place) this.workspace.flyTo(place.coordinate, 13);
  }

  protected async locateAddress(): Promise<void> {
    const { address, number, municipality } = this.asset();
    if (address && municipality) await this.locate(address, number, municipality);
    else this.resetLocation();
  }

  /** Copies a register entry into the form, then finds where it is. */
  protected async useAsset(asset: Asset): Promise<void> {
    if (this.form().submitting()) return;
    const selection = ++this.selectionVersion;
    this.resetLocation();
    this.error.set('');
    const address = singleLine(asset.indirizzo);
    const goodNaming = singleLine(asset.denominazione);
    this.clearArea();
    this.asset.set({ ...BLANK_ASSET, address, number: asset.civico || null, goodNaming, goodID: asset.idbene });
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
      this.workspace.flyTo(position, 17);
    } else await this.locate(address, asset.civico, place?.nome ?? asset.comune);
  }

  protected retryPlaces(): void {
    this.regionsResource.reload();
    this.provincesResource.reload();
    this.municipalitiesResource.reload();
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
      this.workspace.flyTo(place, 17);
    } else this.error.set('Address not found. Click the map to choose the location.');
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
    const { number, goodID, istatCode, latitude, longitude, area, ...fields } = this.asset();
    if (latitude === null || longitude === null) {
      this.submitted.set(true);
      return undefined;
    }
    const asset = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, singleLine(value)])) as typeof fields;
    try {
      await firstValueFrom(
        this.api.save({ ...asset, number: number ?? 0, goodID: goodID ?? 0, istatCode: istatCode || null, latitude, longitude, area }),
      );
      this.clearArea();
      this.asset.set({ ...BLANK_ASSET });
      this.form().reset();
      this.marker.remove();
      this.workspace.focus.set(null);
      this.error.set('');
      this.submitted.set(false);
      this.registerState.saved.reload();
      this.toast.show(`${asset.goodNaming} was saved.`);
    } catch (error) {
      this.error.set(apiError(error, error instanceof HttpErrorResponse && error.status === 400 ? 'Some fields are not valid. Check them and try again.' : 'Could not save the asset. Try again.'));
    }
    return undefined;
  }
}
