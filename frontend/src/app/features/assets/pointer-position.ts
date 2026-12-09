import * as L from 'leaflet';

/**
 * The coordinates under the pointer, in the map's bottom-left corner, so the place a
 * click will pick is clear before clicking. Hidden while the pointer is off the map.
 */
export class PointerPosition extends L.Control {
  private map?: L.Map;
  private readonly label = L.DomUtil.create('div', 'leaflet-control-pointer');
  private readonly update = ({ latlng }: L.LeafletMouseEvent) => {
    this.label.textContent = `${latlng.lat.toFixed(5)}, ${latlng.lng.toFixed(5)}`;
    this.label.hidden = false;
  };
  private readonly hide = () => { this.label.hidden = true; };

  constructor() {
    super({ position: 'bottomleft' });
    this.label.hidden = true;
    this.label.setAttribute('aria-hidden', 'true');
  }

  override onAdd(map: L.Map): HTMLElement {
    this.map = map;
    map.on('mousemove', this.update).on('mouseout', this.hide);
    return this.label;
  }

  override onRemove(): void {
    this.map?.off('mousemove', this.update).off('mouseout', this.hide);
  }
}
