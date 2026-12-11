import * as L from 'leaflet';
import type { Place } from '../assets/asset.models';

/** A place of culture from the Ministry of Culture's register (DBUnico). */
interface CultureSite { id: string; name: string; type: string; kind: string }

/** A place of culture was clicked: what it is and where. */
export type SitePick = (site: CultureSite, at: L.LatLng) => void;

/** Dots grow as the map zooms in: from afar thousands of them would cover the map. */
function radius(zoom: number): number {
  if (zoom < 10) return 2;
  return zoom < 12 ? 3 : 4.5;
}

/**
 * The Ministry of Culture's places of culture (museums, monuments, archaeological areas),
 * drawn as small dots on a canvas: thousands of them stay smooth to pan. They sit above
 * the boundaries and below the asset pins. A click goes to the current card, not to the map.
 */
export class CultureSites {
  private layer?: Promise<L.GeoJSON>;
  private size = 0;

  constructor(private readonly map: L.Map, private readonly pick: SitePick) {
    // The dots are resized only when the zoom crosses into another size, not on every zoom.
    map.on('zoomend', () => void this.layer?.then((layer) => {
      const size = radius(map.getZoom());
      if (size === this.size) return;
      this.size = size;
      layer.eachLayer((marker) => { if (marker instanceof L.CircleMarker) marker.setRadius(size); });
    }));
  }

  /** Shows or hides the places; returns the places on the map, none when hidden. */
  async show(on: boolean): Promise<Place[]> {
    if (!on && !this.layer) return [];
    const layer = await this.load();
    if (!on) {
      layer.remove();
      return [];
    }
    layer.addTo(this.map);
    return layer.getLayers().flatMap((marker) => {
      if (!(marker instanceof L.CircleMarker)) return [];
      const { name, type, kind } = (marker.feature as GeoJSON.Feature<GeoJSON.Point, CultureSite>).properties;
      const { lat, lng } = marker.getLatLng();
      return [{ name, type, kind, lat, lng }];
    });
  }

  private load(): Promise<L.GeoJSON> {
    this.layer ??= fetch('culture/sites.geojson')
      .then((response) => {
        if (!response.ok) throw new Error(`Places of culture: ${response.status}`);
        return response.json() as Promise<GeoJSON.FeatureCollection<GeoJSON.Point, CultureSite>>;
      })
      .then((data) => {
        this.map.createPane('sites').style.zIndex = '450';
        const renderer = L.canvas({ pane: 'sites', tolerance: 4 });
        this.size = radius(this.map.getZoom());
        return L.geoJSON<CultureSite, GeoJSON.Point>(data, {
          pointToLayer: (_, position) => L.circleMarker(position, { renderer, bubblingMouseEvents: false, radius: this.size, weight: 1.25, color: '#52525b', fillColor: '#fff', fillOpacity: 1 }),
          onEachFeature: ({ properties }, marker) => {
            marker.bindTooltip(properties.name, { className: 'measure-tip', direction: 'top', offset: [0, -6] });
            marker.on('click', ({ latlng }: L.LeafletMouseEvent) => { marker.closeTooltip(); this.pick(properties, latlng); });
          },
        });
      });
    // A failed load is tried again the next time the layer is turned on.
    void this.layer.catch(() => { this.layer = undefined; });
    return this.layer;
  }
}
