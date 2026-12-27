import * as L from 'leaflet';

/** The administrative levels ISTAT publishes, from the largest to the smallest. */
const LEVELS = ['regions', 'provinces', 'municipalities'] as const;
export type Level = (typeof LEVELS)[number];

/** Municipalities are drawn from this zoom: below it there are too many to tell apart. */
const MUNICIPALITIES_ZOOM = 10;

type Outline = GeoJSON.Polygon | GeoJSON.MultiPolygon;
interface Unit { name: string; code?: number }
type Boundary = GeoJSON.FeatureCollection<Outline, Unit>;

/** The lines of each level, heavier for the larger units; the theme's colour is filled in on load. */
const LINES: Record<Level, L.PathOptions> = {
  regions: { weight: 1.75, opacity: 0.6 },
  provinces: { weight: 1, opacity: 0.45, dashArray: '6 4' },
  municipalities: { weight: 0.5, opacity: 0.35 },
};

/** The smallest level shown is filled faintly, and amber under the pointer like a saved area. */
const FILL = { fillOpacity: 0.03 };
const LIT = { fillColor: '#f59e0b', fillOpacity: 0.16 };

/** A boundary was clicked: its level, its name and where the click landed. */
export interface BoundaryPick { level: Level; name: string; at: L.LatLng }

/**
 * ISTAT's administrative boundaries of Italy, drawn under the assets. Regions and provinces
 * load whole the first time they are shown; municipalities load one region at a time, for the
 * regions in view. Only the smallest level shown is filled, so a click inside picks the
 * smallest unit; the larger ones above it are outlines.
 */
export class Boundaries {
  private readonly layers: Record<Level, L.FeatureGroup> = { regions: L.featureGroup(), provinces: L.featureGroup(), municipalities: L.featureGroup() };
  private readonly files = new Map<string, Promise<Boundary>>();
  /** The files already on their level: the regions' is also read to find the municipalities in view, without being drawn. */
  private readonly drawn = new Set<string>();
  /** The box round each region, worked out once: the map asks on every move. */
  private regionBoxes?: { code?: number; box: L.LatLngBounds }[];
  private readonly renderer: L.Renderer;
  private wanted: ReadonlySet<Level> = new Set();
  /** The level that is filled now. */
  private finest?: Level;
  private readonly colour: string;

  constructor(private readonly map: L.Map, private readonly pick: (boundary: BoundaryPick) => void) {
    // Between the map tiles and the drawn shapes, so drawings and pins stay on top.
    map.createPane('boundaries').style.zIndex = '350';
    // Thousands of municipalities redraw on a canvas far faster than as SVG paths.
    this.renderer = L.canvas({ pane: 'boundaries' });
    this.colour = getComputedStyle(map.getContainer()).getPropertyValue('--color-primary').trim() || '#5a3423';
    // A failed load while panning is tried again on the next move.
    map.on('moveend', () => void this.update().catch(() => undefined));
  }

  /** Shows exactly these levels, loading what they need. */
  show(levels: ReadonlySet<Level>): Promise<void> {
    this.wanted = levels;
    return this.update();
  }

  /** The levels drawn now: municipalities wait for the map to zoom in. */
  private visible(): Level[] {
    return LEVELS.filter((level) => this.wanted.has(level) && (level !== 'municipalities' || this.map.getZoom() >= MUNICIPALITIES_ZOOM));
  }

  private async update(): Promise<void> {
    const visible = this.visible();
    this.apply(visible);
    await Promise.all(visible.map((level) => (level === 'municipalities' ? this.loadMunicipalities() : this.loadOnce(level, `${level}.geojson`))));
    this.apply(this.visible());
  }

  private apply(visible: readonly Level[]): void {
    const finest = visible.at(-1);
    if (finest !== this.finest) {
      for (const level of LEVELS) if (level === finest || level === this.finest) this.layers[level].setStyle({ fill: level === finest });
      this.finest = finest;
    }
    let added = false;
    for (const level of LEVELS) {
      const layer = this.layers[level];
      if (!visible.includes(level)) layer.remove();
      else if (!this.map.hasLayer(layer)) {
        layer.addTo(this.map);
        added = true;
      }
    }
    // The smaller levels go on top, so a click picks the smallest unit.
    if (added) for (const level of visible) this.layers[level].bringToFront();
  }

  /** The municipalities of every region in view; the region outlines say which those are. */
  private async loadMunicipalities(): Promise<void> {
    this.regionBoxes ??= (await this.file('regions.geojson')).features.map(({ geometry, properties: { code } }) => ({ code, box: L.geoJSON(geometry).getBounds() }));
    const view = this.map.getBounds();
    const inView = this.regionBoxes.filter(({ box }) => box.intersects(view));
    await Promise.all(inView.map(({ code }) => this.loadOnce('municipalities', `municipalities/${code ?? 0}.geojson`)));
  }

  /** Adds a file's boundaries to a level, the first time it is asked for. */
  private async loadOnce(level: Level, path: string): Promise<void> {
    const data = await this.file(path);
    if (this.drawn.has(path)) return;
    this.drawn.add(path);
    this.layers[level].addLayer(this.draw(level, data));
    // The smaller levels already drawn stay on top.
    for (const smaller of LEVELS.slice(LEVELS.indexOf(level) + 1)) if (this.map.hasLayer(this.layers[smaller])) this.layers[smaller].bringToFront();
  }

  private file(path: string): Promise<Boundary> {
    const known = this.files.get(path);
    if (known) return known;
    const request = fetch(`boundaries/${path}`).then((response) => {
      if (!response.ok) throw new Error(`Boundaries ${path}: ${response.status}`);
      return response.json() as Promise<Boundary>;
    });
    // A failed load is tried again the next time it is needed.
    void request.catch(() => this.files.delete(path));
    this.files.set(path, request);
    return request;
  }

  private draw(level: Level, data: Boundary): L.GeoJSON {
    return L.geoJSON<Unit, Outline>(data, {
      style: () => ({ renderer: this.renderer, color: this.colour, fillColor: this.colour, ...FILL, ...LINES[level], fill: level === this.finest }),
      onEachFeature: ({ properties: { name } }, shape) => {
        if (shape instanceof L.Path) shape.on('mouseover', () => shape.setStyle(LIT)).on('mouseout', () => shape.setStyle({ fillColor: this.colour, ...FILL }));
        shape.bindTooltip(name, { sticky: true, direction: 'top', offset: [0, -8] });
        shape.on('click', ({ latlng }: L.LeafletMouseEvent) => this.pick({ level, name, at: latlng }));
      },
    });
  }
}
