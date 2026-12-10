import * as L from 'leaflet';

const describe = ({ lat, lng }: L.LatLngLiteral) => `lat: ${lat.toFixed(5)} · lon: ${lng.toFixed(5)}`;

/**
 * Coordinates in the map's bottom-left corner: those under the pointer while it is on the map,
 * so the place a click will pick is clear before clicking, and otherwise the place chosen for
 * the asset. Hidden when there is neither.
 */
export class PointerPosition extends L.Control {
  private map?: L.Map;
  private chosen: L.LatLngLiteral | null = null;
  private readonly label = L.DomUtil.create('div', 'leaflet-control-pointer');
  private readonly update = ({ latlng }: L.LeafletMouseEvent) => this.show(latlng);
  private readonly leave = () => this.show(this.chosen);

  constructor() {
    super({ position: 'bottomleft' });
    this.label.hidden = true;
    this.label.setAttribute('aria-hidden', 'true');
  }

  /** The place chosen for the asset, shown while the pointer is off the map. */
  choose(place: L.LatLngLiteral | null): void {
    this.chosen = place;
    this.show(place);
  }

  override onAdd(map: L.Map): HTMLElement {
    this.map = map;
    map.on('mousemove', this.update).on('mouseout', this.leave);
    return this.label;
  }

  override onRemove(): void {
    this.map?.off('mousemove', this.update).off('mouseout', this.leave);
  }

  private show(place: L.LatLngLiteral | null): void {
    this.label.hidden = place === null;
    if (place) this.label.textContent = describe(place);
  }
}
