import * as L from 'leaflet';
import { Box, Cluster, Summary } from '../../core/api';
import { count } from './labels';

/** Records closer than this, in degrees (about 5 metres), cannot be told apart on the map. */
const SAME_PLACE = 0.00005;

interface PinActions {
  select(ref: string): void;
  /** Lists the records of a pin that no zoom can split. */
  list(box: Box): void;
  /** Zooms into the records of a pin. */
  zoom(bounds: L.LatLngBounds): void;
}

/** A span that shows published text as text, never as HTML. */
function label(className: string, text = ''): HTMLElement {
  return Object.assign(document.createElement('span'), { className, textContent: text });
}

const keyOf = ({ ref, count: records, lat, lon }: Cluster) => `${ref}:${records}:${lat}:${lon}`;

/**
 * The catalogue on the map: a pin for one record, a bubble with a number for several. The API
 * groups them for each zoom, so the map never holds more than what can be read.
 */
export class HeritagePins {
  private readonly layer = L.layerGroup();
  private readonly lit = L.layerGroup();
  private readonly area = L.layerGroup();
  private outlined: GeoJSON.Geometry | null = null;
  /** What is already on the map: only what is new appears, or every move would make them all blink. */
  private drawn = new Set<string>();

  constructor(private readonly map: L.Map, private readonly actions: PinActions) {
    this.layer.addTo(map);
    this.area.addTo(map);
    this.lit.addTo(map);
  }

  draw(clusters: readonly Cluster[]): void {
    const before = this.drawn;
    this.drawn = new Set(clusters.map(keyOf));
    this.layer.clearLayers();
    for (const cluster of clusters) {
      const fresh = before.has(keyOf(cluster)) ? '' : ' is-new';
      this.layer.addLayer(cluster.count === 1 ? this.pin(cluster, fresh) : this.bubble(cluster, fresh));
    }
  }

  /** Draws the outline of the open record, as a pen would; null takes it away. */
  outline(shape: GeoJSON.Geometry | null): void {
    if (shape === this.outlined) return;
    this.outlined = shape;
    this.area.clearLayers();
    if (!shape) return;
    const lines = L.geoJSON(shape, { style: { className: 'saved-area is-lit' }, interactive: false }).addTo(this.area);
    lines.eachLayer((line) => { if (line instanceof L.Path) line.getElement()?.setAttribute('pathLength', '1'); });
  }

  /** Marks one record. */
  light(record: Pick<Summary, 'lat' | 'lon'> | null): void {
    this.lit.clearLayers();
    if (record) {
      const icon = L.divIcon({ className: '', html: label('asset-pin is-lit'), iconSize: [18, 18] });
      this.lit.addLayer(L.marker([record.lat, record.lon], { icon, interactive: false, keyboard: false, zIndexOffset: 1000 }));
    }
  }

  remove(): void {
    this.layer.remove();
    this.lit.remove();
    this.area.remove();
  }

  private pin({ lat, lon, name, ref }: Cluster, fresh: string): L.Marker {
    return L.marker([lat, lon], { icon: L.divIcon({ className: '', html: label(`asset-pin${fresh}`), iconSize: [18, 18] }), title: name, alt: name, riseOnHover: true })
      .on('click', () => this.actions.select(ref));
  }

  private bubble({ lat, lon, count: records, west, south, east, north }: Cluster, fresh: string): L.Marker {
    // 32 pixels for a few records, 6 more for each further digit.
    const size = 32 + 6 * Math.min(3, Math.floor(Math.log10(records)));
    const title = `${count(records)} records`;
    return L.marker([lat, lon], { icon: L.divIcon({ className: '', html: label(`asset-cluster${fresh}`, count(records)), iconSize: [size, size] }), title, alt: title })
      .on('click', () => {
        const together = east - west < SAME_PLACE && north - south < SAME_PLACE;
        if (together || this.map.getZoom() >= this.map.getMaxZoom()) {
          this.actions.list([west - SAME_PLACE, south - SAME_PLACE, east + SAME_PLACE, north + SAME_PLACE]);
        } else this.actions.zoom(L.latLngBounds([south, west], [north, east]));
      });
  }
}
