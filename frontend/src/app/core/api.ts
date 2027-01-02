import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, from, Observable, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';

/** West, south, east and north, in degrees. */
export type Box = readonly [west: number, south: number, east: number, north: number];
/** PLACES are buildings, sites and gardens; OBJECTS are works, plaques and short records. */
export type Scope = 'PLACES' | 'OBJECTS' | 'ALL';
/** Something about a record's position worth telling the reader; not always a mistake. */
export type Issue = 'outside-boundaries' | 'other-region' | 'other-town';
export type FileType = 'text/csv' | 'application/geo+json';

export interface Filter {
  q: string;
  scope: Scope;
  category: string;
  region: string;
  province: string;
  municipality: string;
  /** A drawn area, as the longitudes and latitudes of its corners. */
  area: string;
  from: number | null;
  to: number | null;
  protectedOnly: boolean;
  preciseOnly: boolean;
}

export interface Summary {
  ref: string;
  name: string;
  category: string;
  kind: string;
  period: string | null;
  municipality: string | null;
  region: string | null;
  protection: string | null;
  url: string;
  lon: number;
  lat: number;
  precise: boolean;
  sharing: number;
  issue: Issue | null;
}

/** A record as ICCD publishes it, with where ISTAT's boundaries place it. */
export interface Asset extends Omit<Summary, 'municipality' | 'region' | 'precise'> {
  code: string;
  otherNames: string | null;
  address: string | null;
  town: string | null;
  province: string | null;
  region: string | null;
  description: string | null;
  history: string | null;
  agency: string | null;
  positionedBy: string | null;
  updated: string | null;
  /** The outline ICCD drew, where it did. */
  shape: GeoJSON.Geometry | null;
  /** The building the point falls in, from OpenStreetMap: not what is protected. */
  building: GeoJSON.Geometry | null;
  /** Its OpenStreetMap element, such as `way/123`. */
  osm: string | null;
  /** The building's height in metres, when OpenStreetMap has it. */
  height: number | null;
  istatRegion: string | null;
  istatMunicipality: string | null;
}

/** A municipality, province or region that has records, and the box around them. */
export interface NamedPlace { level: 'municipality' | 'province' | 'region'; name: string; province: string | null; west: number; south: number; east: number; north: number; records: number }
export interface Cluster { lon: number; lat: number; count: number; west: number; south: number; east: number; north: number; ref: string; name: string; category: string; kind?: string | null; period?: string | null; municipality?: string | null }
export interface Page { total: number; items: Summary[] }
interface Source { name: string; holder: string; licence: string; licenceUrl: string; page: string; url: string; modified: string; records: number }
/** The first and the last year of the catalogue; years before Christ are negative. */
export interface Years { oldest: number; newest: number }
/** The API is put online by hand, after the app: one from before the years does not send them. */
export interface Catalogue { source: Source; categories: Record<string, number>; regions: Record<string, number>; years?: Years }
export interface Neighbourhood { spot: { label: string; lon: number; lat: number }; found: number; nearest: { metres: number; asset: Summary }[] }
interface FileLimits { rows: number; spots: number }
export interface OwnerStatus { started: string; requests: { served: number; refused: number }; limits: { requestsPerMinute: number; clientPerDay: number; requestsPerDay: number; secondsPerDay: number; bytesPerDay: number; visitor: FileLimits; owner: FileLimits }; source: Source }

/** BiMap's API: reads the open catalogue, never changes it. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  private readonly url = environment.apiUrl;

  catalogue(): Observable<Catalogue> {
    return this.http.get<Catalogue>(`${this.url}/catalogue`);
  }

  search(filter: Filter, box: Box | null, page: number, size: number): Observable<Page> {
    return this.http.get<Page>(`${this.url}/assets`, { params: params(filter, box).set('page', page).set('size', size) });
  }

  map(filter: Filter, box: Box, zoom: number): Observable<Cluster[]> {
    return this.http.get<Cluster[]>(`${this.url}/assets/map`, { params: params(filter, box).set('zoom', zoom) });
  }

  find(ref: string): Observable<Asset> {
    return this.http.get<Asset>(`${this.url}/assets/${encodeURIComponent(ref)}`);
  }

  /** The places with exactly this name, the smallest first. */
  places(q: string): Observable<NamedPlace[]> {
    return this.http.get<NamedPlace[]>(`${this.url}/places`, { params: { q } });
  }

  export(filter: Filter, box: Box | null, type: FileType): Observable<Blob> {
    return this.http.get(`${this.url}/export`, { params: params(filter, box), headers: { Accept: type }, responseType: 'blob' }).pipe(catchError(readable));
  }

  /** The heritage around each point of a file, as CSV or GeoJSON. */
  nearby(file: Blob, from: FileType, to: FileType, radius: number, scope: Scope): Observable<Blob> {
    return this.http.post(`${this.url}/nearby`, file, { params: { radius, scope }, headers: { 'Content-Type': from, Accept: to }, responseType: 'blob' }).pipe(catchError(readable));
  }

  owner(): Observable<OwnerStatus> {
    return this.http.get<OwnerStatus>(`${this.url}/owner`);
  }
}

/** A refused file request brings its reason as a file too: reads it back as the usual JSON. */
function readable(error: unknown): Observable<never> {
  if (!(error instanceof HttpErrorResponse) || !(error.error instanceof Blob)) return throwError(() => error);
  const { status, headers } = error;
  return from(error.error.text()).pipe(switchMap((text) => throwError(() => new HttpErrorResponse({ status, headers, error: JSON.parse(text) as unknown }))));
}

/** Only what is set is sent, so equal searches have equal addresses and the browser can keep their answers. */
function params(filter: Filter, box: Box | null): HttpParams {
  const given = Object.entries(filter).filter(([, value]) => value !== null && value !== '' && value !== false);
  const all = new HttpParams({ fromObject: Object.fromEntries(given) });
  return box ? all.set('bbox', box.join(',')) : all;
}
