import { Component, computed, DestroyRef, effect, inject, linkedSignal, signal } from '@angular/core';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorShieldCheckFill } from '@ng-icons/phosphor-icons/fill';
import { phosphorArrowRight, phosphorDownloadSimple, phosphorFileArrowUp, phosphorX } from '@ng-icons/phosphor-icons/regular';
import * as L from 'leaflet';
import { firstValueFrom } from 'rxjs';
import { Api, FileType, Neighbourhood } from '../../core/api';
import { OwnerService } from '../../core/owner.service';
import { apiError } from '../../shared/api-error';
import { saveFile } from '../../shared/files';
import { fittingRows } from '../../shared/fitting-rows';
import { FloatingCard } from '../../shared/floating-card';
import { Pager } from '../../shared/pager';
import { ExploreState } from '../explore/explore-state';
import { count } from '../explore/labels';
import { CLOSE_ZOOM, WorkspaceMap } from '../workspace/workspace-map';
import { ListState } from './list-state';

const RADII = [50, 100, 200, 500, 1000, 2000];
/** The height of a row of the table, and of all that is above and below it, in pixels. */
const ROW = 44;
const REST = 350;

/** Real places to try the page with: a station for each of 80 Italian cities, from Wikidata (CC0). */
const EXAMPLE = { url: 'example/stations.csv', name: '80 railway stations.csv', radius: 500 };

const typeOf = (file: File): FileType => (/\.(geo)?json$/i.test(file.name) ? 'application/geo+json' : 'text/csv');

interface View { centre: L.LatLng; zoom: number }
const viewOf = (map: L.Map): View => ({ centre: map.getCenter(), zoom: map.getZoom() });

/** The user's own points: what heritage lies near each. The file is read by the API and never kept. */
@Component({
  selector: 'app-list',
  imports: [FloatingCard, NgIcon, Pager],
  providers: [provideIcons({ phosphorArrowRight, phosphorDownloadSimple, phosphorFileArrowUp, phosphorShieldCheckFill, phosphorX })],
  templateUrl: './list.html',
})
export class List {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly explore = inject(ExploreState);
  private readonly workspace = inject(WorkspaceMap);
  protected readonly owner = inject(OwnerService);

  protected readonly radii = RADII;
  protected readonly count = count;
  private readonly state = inject(ListState);
  protected readonly radius = this.state.radius;
  protected readonly file = this.state.file;
  protected readonly places = this.state.places;
  protected readonly rows = fittingRows(ROW, REST);
  protected readonly page = linkedSignal({ source: () => [this.places(), this.rows()], computation: () => 0 });
  protected readonly pages = computed(() => Math.ceil(this.places().length / this.rows()));
  protected readonly shown = computed(() => this.places().slice(this.page() * this.rows(), (this.page() + 1) * this.rows()));
  protected readonly near = computed(() => this.places().filter((place) => place.found > 0).length);
  protected readonly dragging = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  constructor() {
    let before: View | undefined;
    let there: View | undefined;
    // The map went to the places for this window alone: unless the user has moved it since, it goes back with it.
    inject(DestroyRef).onDestroy(() => {
      const map = this.workspace.map();
      const moved = map && there && (map.getZoom() !== there.zoom || !map.getCenter().equals(there.centre));
      if (map && before && !moved && !this.explore.selected()) map.setView(before.centre, before.zoom, { animate: false });
    });
    effect((onCleanup) => {
      const map = this.workspace.map();
      const places = this.places();
      if (!map || !places.length) return;
      const points = L.featureGroup(places.map((place) => {
        const { spot, found } = place;
        return L.circleMarker([spot.lat, spot.lon], { radius: 6, weight: 2, color: '#fff', fillColor: found ? '#f59e0b' : '#71717a', fillOpacity: 1 })
          .bindTooltip(() => Object.assign(document.createElement('span'), { textContent: `${spot.label}: ${found}` }), { direction: 'top', offset: [0, -6] })
          .on('click', () => this.show(place));
      }));
      points.addTo(map);
      before ??= viewOf(map);
      void this.workspace.fitTo(points.getBounds()).then(() => { there = viewOf(map); });
      onCleanup(() => points.remove());
    });
  }

  protected async tryExample(): Promise<void> {
    const example = await fetch(EXAMPLE.url).then((response) => (response.ok ? response.blob() : null)).catch(() => null);
    if (!example) {
      this.error.set('The example could not be loaded. Try again.');
      return;
    }
    this.radius.set(EXAMPLE.radius);
    await this.read(new File([example], EXAMPLE.name));
  }

  protected drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    void this.read(event.dataTransfer?.files[0]);
  }

  protected async read(file: File | null | undefined): Promise<void> {
    if (!file || this.busy()) return;
    // The same file at another distance keeps its table until the new answer, so the window holds its size.
    if (file !== this.file()) this.places.set([]);
    this.file.set(file);
    const answer = await this.ask('application/geo+json');
    if (!answer) {
      this.places.set([]);
      return;
    }
    const { features } = JSON.parse(await answer.text()) as { features: { properties: Neighbourhood }[] };
    this.places.set(features.map((feature) => feature.properties));
  }

  protected change(radius: string): void {
    this.radius.set(Number(radius));
    void this.read(this.file());
  }

  protected async save(): Promise<void> {
    const answer = await this.ask('text/csv');
    if (answer) await saveFile(answer, { name: 'nearby.csv', description: 'CSV', mime: 'text/csv', extension: '.csv' });
  }

  protected clear(): void {
    this.file.set(null);
    this.places.set([]);
    this.error.set('');
  }

  protected show({ spot }: Neighbourhood): void {
    void this.workspace.flyTo([spot.lat, spot.lon], CLOSE_ZOOM);
  }

  protected openRecord(place: Neighbourhood): void {
    const asset = place.nearest[0]?.asset;
    if (!asset) return;
    this.explore.open(asset);
    void this.router.navigate(['/explore'], { queryParams: { record: asset.ref } });
  }

  private async ask(type: FileType): Promise<Blob | null> {
    const file = this.file();
    if (!file) return null;
    this.busy.set(true);
    this.error.set('');
    try {
      return await firstValueFrom(this.api.nearby(file, typeOf(file), type, this.radius(), 'PLACES'));
    } catch (error) {
      this.error.set(apiError(error, 'The file could not be read. Try again.'));
      return null;
    } finally {
      this.busy.set(false);
    }
  }
}
