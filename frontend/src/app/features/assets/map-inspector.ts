import * as L from 'leaflet';
import { saveFile } from '../../shared/csv';
import { circleRing } from '../workspace/measure';
import { areaReport, siteReport } from './area-report';
import { areaGeoJson, assetsIn, placesIn, toPolygon } from './asset-area';
import { GeoArea, GeoPolygon, Place, SavedAsset } from './asset.models';

/** The outline of a drawn shape; a circle becomes a many-sided polygon. */
export function outline(layer: L.Layer): GeoPolygon | null {
  if (layer instanceof L.Circle) return toPolygon(circleRing(layer.getLatLng(), layer.getRadius()));
  if (layer instanceof L.Polygon) return toPolygon(layer.getLatLngs().flat<L.LatLng[] | L.LatLng[][] | L.LatLng[][][], 2>(2));
  return null;
}

/** A file name for an area: "bimap-sant-agata.geojson" for a named place, else "bimap-area.geojson". */
const fileName = (name?: string) => `bimap-${name?.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/\W+/).filter(Boolean).join('-') || 'area'}.geojson`;

/** What the popups need from the asset card. */
export interface InspectorHost {
  map(): L.Map | undefined;
  savedAssets(): readonly SavedAsset[];
  /** The places of culture on the map; none while their layer is off. */
  places(): readonly Place[];
  /** Shows a saved asset picked from a popup. */
  select(asset: SavedAsset): void;
  /** Starts an asset from a place of culture. */
  register(name: string, at: L.LatLng): void;
  say(message: string): void;
}

/** A popup opens clear of the controls on the left and of the toolbar above. */
const POPUP: L.PopupOptions = { className: 'area-popup', minWidth: 220, maxWidth: 300, autoPanPaddingTopLeft: [64, 72], autoPanPaddingBottomRight: [16, 16] };

/**
 * The popups that tell what is on the map while the asset form is closed: what a sketched
 * shape or an ISTAT boundary holds (saved assets, and places of culture while they are shown),
 * with a GeoJSON download, and what a place of culture is.
 */
export class MapInspector {
  constructor(private readonly host: InspectorHost) {}

  /** A sketched shape: its popup works out the assets inside afresh each time it opens. */
  sketch(layer: L.Layer): void {
    if (!(layer instanceof L.Polygon || layer instanceof L.Circle)) return;
    const popup = L.popup(POPUP);
    layer.bindPopup(popup).on('popupopen', () => {
      const area = outline(layer);
      if (area) popup.setContent(this.report(area, () => layer.closePopup()));
    });
    layer.openPopup();
  }

  /** A municipality, province or region, where it was clicked. */
  boundary(area: GeoArea, name: string, at: L.LatLng): void {
    const popup = L.popup(POPUP).setLatLng(at);
    this.open(popup.setContent(this.report(area, () => popup.close(), name)));
  }

  /** A place of culture, with a button that makes it an asset. */
  site(name: string, type: string, at: L.LatLng): void {
    const popup = L.popup({ ...POPUP, offset: [0, -4] }).setLatLng(at);
    this.open(popup.setContent(siteReport(name, type, () => { popup.close(); this.host.register(name, at); })));
  }

  private open(popup: L.Popup): void {
    const map = this.host.map();
    if (map) popup.openOn(map);
  }

  private report(area: GeoArea, close: () => void, name?: string): HTMLElement {
    const inside = assetsIn(area, this.host.savedAssets());
    const places = placesIn(area, this.host.places());
    return areaReport(area, inside, {
      select: (asset) => { close(); this.host.select(asset); },
      register: (place) => { close(); this.host.register(place.name, L.latLng(place.lat, place.lng)); },
      download: () => void this.download(area, inside, name, places),
    }, name, places);
  }

  private async download(area: GeoArea, inside: readonly SavedAsset[], name?: string, places: readonly Place[] = []): Promise<void> {
    const file = new Blob([areaGeoJson(area, inside, name, places)], { type: 'application/geo+json' });
    try {
      if (await saveFile(file, { name: fileName(name), description: 'GeoJSON', mime: 'application/geo+json', extension: '.geojson' })) {
        this.host.say('GeoJSON saved or passed to your browser for download.');
      }
    } catch {
      this.host.say('Could not save the GeoJSON. Try again.');
    }
  }
}
