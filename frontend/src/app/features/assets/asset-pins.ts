import * as L from 'leaflet';
import { ringOf } from './asset-area';
import { SavedAsset } from './asset.models';

/** Pins closer than this many pixels are drawn as one numbered cluster. */
const CELL = 56;

/** Outlines are drawn from this zoom in, where a block of houses is a few pixels wide. */
const AREA_ZOOM = 14;

const escape = (text: string) => text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/**
 * Saved assets as pins on the map, with their outlines when zoomed in. Nearby pins merge into
 * clusters that split apart as the map zooms in; clicking a cluster zooms to it, clicking a pin
 * or an outline reports the asset.
 */
export class AssetPins {
  private readonly layer = L.layerGroup();
  private assets: readonly SavedAsset[] = [];
  private highlighted: number | null = null;
  private readonly redraw = () => this.draw();

  constructor(private readonly map: L.Map, private readonly select: (asset: SavedAsset) => void) {
    this.layer.addTo(map);
    map.on('zoomend moveend', this.redraw);
  }

  set(assets: readonly SavedAsset[]): void {
    this.assets = assets;
    this.draw();
  }

  /** Marks the pins of one register entry (its goodID), or none. */
  highlight(goodID: number | null): void {
    if (goodID === this.highlighted) return;
    this.highlighted = goodID;
    this.draw();
  }

  /** The saved asset for a register entry, if it has been placed on the map. */
  find(goodID: number): SavedAsset | undefined {
    return goodID > 0 ? this.assets.find((asset) => asset.goodID === goodID) : undefined;
  }

  remove(): void {
    this.map.off('zoomend moveend', this.redraw);
    this.layer.remove();
  }

  private draw(): void {
    this.layer.clearLayers();
    // Only pins in view (with a margin) are grouped, so panning stays quick.
    const view = this.map.getBounds().pad(0.25);
    const cells = new Map<string, SavedAsset[]>();
    if (this.map.getZoom() >= AREA_ZOOM) this.assets.filter((asset) => asset.area).forEach((asset) => this.outline(asset, view));
    for (const asset of this.assets) {
      const position = L.latLng(asset.latitude, asset.longitude);
      if (!view.contains(position)) continue;
      const point = this.map.project(position);
      const key = `${Math.floor(point.x / CELL)}:${Math.floor(point.y / CELL)}`;
      const cell = cells.get(key);
      if (cell) cell.push(asset);
      else cells.set(key, [asset]);
    }
    for (const group of cells.values()) {
      if (group.length === 1 || this.map.getZoom() >= this.map.getMaxZoom()) group.forEach((asset) => this.pin(asset));
      else this.cluster(group);
    }
  }

  private pin(asset: SavedAsset): void {
    const lit = this.highlighted !== null && asset.goodID === this.highlighted;
    const marker = L.marker([asset.latitude, asset.longitude], {
      icon: L.divIcon({ className: '', html: `<span class="asset-pin${lit ? ' is-lit' : ''}"></span>`, iconSize: [18, 18], iconAnchor: [9, 9] }),
      title: asset.name,
      keyboard: true,
      riseOnHover: true,
      zIndexOffset: lit ? 1000 : 0,
    });
    marker.bindTooltip(`<strong>${escape(asset.name)}</strong><br>${escape(asset.address)} ${asset.number || ''}, ${escape(asset.municipality)}`, { direction: 'top', offset: [0, -10] });
    marker.on('click', () => this.select(asset));
    this.layer.addLayer(marker);
  }

  private outline(asset: SavedAsset, view: L.LatLngBounds): void {
    if (!asset.area) return;
    const shape = L.polygon(ringOf(asset.area), { className: 'saved-area' });
    if (!view.intersects(shape.getBounds())) return;
    if (this.highlighted !== null && asset.goodID === this.highlighted) shape.options.className = 'saved-area is-lit';
    shape.bindTooltip(`<strong>${escape(asset.name)}</strong>`, { sticky: true, direction: 'top', offset: [0, -8] });
    shape.on('click', () => this.select(asset));
    this.layer.addLayer(shape);
  }

  private cluster(group: SavedAsset[]): void {
    const bounds = L.latLngBounds(group.map((asset) => [asset.latitude, asset.longitude]));
    const lit = this.highlighted !== null && group.some((asset) => asset.goodID === this.highlighted);
    // Bigger groups get a slightly bigger bubble: 32, 38 or 44 pixels.
    const size = 32 + 6 * Math.min(2, Math.floor(Math.log10(group.length)));
    const marker = L.marker(bounds.getCenter(), {
      icon: L.divIcon({ className: '', html: `<span class="asset-cluster${lit ? ' is-lit' : ''}">${group.length}</span>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] }),
      title: `${group.length} saved assets: zoom in`,
      keyboard: true,
      zIndexOffset: 500,
    });
    marker.on('click', () => this.map.flyToBounds(bounds, { padding: [80, 80], maxZoom: 17 }));
    this.layer.addLayer(marker);
  }
}
