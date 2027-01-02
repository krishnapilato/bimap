import * as L from 'leaflet';
import { Box, Cluster, Summary } from '../../core/api';
import { still } from '../../shared/still';
import { count, kindLabel, yearsLabel } from './labels';

/** Up to this many new pins come one after the other; more come together. */
const FEW = 12;

/** Records closer than this, in degrees (about 5 metres), cannot be told apart on the map. */
const SAME_PLACE = 0.00005;

interface PinActions {
  select(record: Pick<Cluster, 'ref' | 'lat' | 'lon'>): void;
  /** The pointer or the focus is on the pin of a record; null when it leaves. */
  point(ref: string | null): void;
  /** Lists the records of a pin that no zoom can split. */
  list(box: Box): void;
  /** Zooms into the records of a pin. */
  zoom(bounds: L.LatLngBounds): void;
}

/** A span that shows published text as text, never as HTML. */
function label(className: string, text = ''): HTMLElement {
  return Object.assign(document.createElement('span'), { className, textContent: text });
}

/** What a pin says before it is opened: name, municipality, kind and years, as in the table. */
function card({ name, municipality, kind, period }: Cluster): HTMLElement {
  const said = label('');
  said.lang = 'it';
  said.append(label('name', name));
  if (municipality) said.append(label('', municipality));
  const facts = [kind && kindLabel(kind), period && yearsLabel(period)].filter(Boolean).join(' · ');
  if (facts) said.append(label('capital', facts));
  return said;
}

const CARD: L.TooltipOptions = { className: 'pin-card', direction: 'top', offset: [0, -12], opacity: 1 };

const keyOf = ({ ref, count: records, lat, lon }: Cluster) => `${ref}:${records}:${lat}:${lon}`;

/**
 * The catalogue on the map: a pin for one record, a bubble with a number for several. The API
 * groups them for each zoom, so the map never holds more than what can be read.
 */
export class HeritagePins {
  private readonly layer = L.layerGroup();
  private readonly lit = L.layerGroup();
  private readonly area = L.layerGroup();
  private marked = '';
  private outlined: GeoJSON.Geometry | null = null;
  /** What is already on the map, by place and count: a move adds and takes away only what changed. */
  private drawn = new Map<string, L.Marker>();

  constructor(private readonly map: L.Map, private readonly actions: PinActions) {
    this.layer.addTo(map);
    this.area.addTo(map);
    this.lit.addTo(map);
  }

  draw(clusters: readonly Cluster[]): void {
    const before = this.drawn;
    this.drawn = new Map();
    const fresh: L.Marker[] = [];
    for (const cluster of clusters) {
      const key = keyOf(cluster);
      let marker = before.get(key);
      if (!marker) {
        marker = (cluster.count === 1 ? this.pin(cluster) : this.bubble(cluster)).addTo(this.layer);
        fresh.push(marker);
      }
      before.delete(key);
      this.drawn.set(key, marker);
    }
    if (fresh.length <= FEW) fresh.forEach((marker, turn) => marker.getElement()?.style.setProperty('--turn', `${turn}`));
    for (const gone of before.values()) {
      // A map left with nothing empties calmly.
      const fading = clusters.length || still() ? null : gone.getElement()?.animate({ opacity: 0 }, { duration: 250, easing: 'ease-out', fill: 'forwards' });
      if (fading) fading.onfinish = () => this.layer.removeLayer(gone);
      else this.layer.removeLayer(gone);
    }
  }

  /** Draws the outline of the open record, as a pen would; null takes it away. Only ICCD's own is amber. */
  outline(shape: GeoJSON.Geometry | null, official = true): void {
    if (shape === this.outlined) return;
    this.outlined = shape;
    this.area.clearLayers();
    if (!shape) return;
    const lines = L.geoJSON(shape, { style: { className: official ? 'saved-area is-lit' : 'osm-building' }, interactive: false }).addTo(this.area);
    lines.eachLayer((line) => { if (line instanceof L.Path) line.getElement()?.setAttribute('pathLength', '1'); });
  }

  /** Marks one record. */
  light(record: Pick<Summary, 'lat' | 'lon'> | null): void {
    // Already marked, such as a result that is then opened: it does not pulse again.
    const place = record ? `${record.lat}:${record.lon}` : '';
    if (place === this.marked) return;
    this.marked = place;
    this.lit.clearLayers();
    if (record) {
      const icon = L.divIcon({ className: '', html: label('asset-pin is-lit'), iconSize: [18, 18] });
      this.lit.addLayer(L.marker([record.lat, record.lon], { icon, interactive: false, keyboard: false, zIndexOffset: 1000 }));
    }
  }

  /** Lights all that is drawn inside an area; null puts it out. */
  lightIn(bounds: L.LatLngBounds | null): void {
    for (const marker of this.drawn.values()) marker.getElement()?.firstElementChild?.classList.toggle('is-lit', bounds?.contains(marker.getLatLng()) ?? false);
  }

  remove(): void {
    this.layer.remove();
    this.lit.remove();
    this.area.remove();
  }

  private pin(cluster: Cluster): L.Marker {
    const { lat, lon, name, ref } = cluster;
    const marker = L.marker([lat, lon], { icon: L.divIcon({ className: '', html: label('asset-pin is-new'), iconSize: [18, 18] }), riseOnHover: true })
      .bindTooltip(() => card(cluster), CARD)
      .on('click', () => this.actions.select({ ref, lat, lon }))
      .on('mouseover', () => this.actions.point(ref))
      .on('mouseout remove', () => this.actions.point(null));
    // Leaflet passes on the pointer's events, not the focus.
    return marker.on('add', () => {
      // Its name for a screen reader; what the eye reads is the card.
      marker.getElement()?.setAttribute('aria-label', name);
      marker.getElement()?.addEventListener('focus', () => this.actions.point(ref));
      marker.getElement()?.addEventListener('blur', () => this.actions.point(null));
    });
  }

  private bubble({ lat, lon, count: records, west, south, east, north }: Cluster): L.Marker {
    // 28 pixels for a few records, 5 more for each further digit.
    const size = 28 + 5 * Math.min(4, Math.floor(Math.log10(records)));
    const together = east - west < SAME_PLACE && north - south < SAME_PLACE;
    const opens = !together && this.map.getZoom() < this.map.getMaxZoom();
    const title = `${count(records)} records: ${opens ? 'zoom in' : 'show the list'}`;
    return L.marker([lat, lon], { icon: L.divIcon({ className: '', html: label(`asset-cluster is-new${opens ? ' opens' : ''}`, count(records)), iconSize: [size, size] }), title })
      // Its name for a screen reader: the tip takes the title away while it shows.
      .on('add', ({ target }) => (target as L.Marker).getElement()?.setAttribute('aria-label', title))
      .on('click', () => {
        if (opens) this.actions.zoom(L.latLngBounds([south, west], [north, east]));
        else this.actions.list([west - SAME_PLACE, south - SAME_PLACE, east + SAME_PLACE, north + SAME_PLACE]);
      });
  }
}
