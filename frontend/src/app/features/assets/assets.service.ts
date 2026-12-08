import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Asset, AssetForm, Municipality, SavedAsset } from './asset.models';

const COMUNI = 'https://comuni-ita.nicolorebaioli.dev/v5';
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';

interface Place {
  lat: string;
  lon: string;
  address: { city?: string; town?: string; village?: string };
}

@Injectable({ providedIn: 'root' })
export class AssetsService {
  private readonly http = inject(HttpClient);
  private readonly url = environment.baseApiUrl;

  regions(): Observable<string[]> {
    return this.http.get<string[]>(`${COMUNI}/regioni`).pipe(timeout(10_000));
  }

  provinces(region: string): Observable<string[]> {
    return this.http
      .get<{ nome: string }[]>(`${COMUNI}/province/${encodeURIComponent(region)}`, { params: { fields: 'nome', sort: 'nome' } })
      .pipe(timeout(10_000), map((provinces) => provinces.map((province) => province.nome)));
  }

  municipalities(province: string): Observable<Municipality[]> {
    return this.http.get<Municipality[]>(`${COMUNI}/comuni/provincia/${encodeURIComponent(province)}`, { params: { sort: 'nome' } }).pipe(timeout(10_000));
  }

  findMunicipality(name: string, provinceCode: string): Observable<Municipality | undefined> {
    return this.http
      .get<Municipality[]>(`${COMUNI}/comuni`, { params: { q: name } })
      .pipe(timeout(10_000), map((found) => found.find((place) => place.nome.toLowerCase() === name.toLowerCase() && place.provincia.sigla === provinceCode)));
  }

  findAll(): Observable<Asset[]> {
    return this.http.get<Asset[]>(`${this.url}/assets`);
  }

  /** Saved forms with coordinates, shown as pins on the map. */
  saved(): Observable<SavedAsset[]> {
    return this.http.get<SavedAsset[]>(`${this.url}/forms`);
  }

  save(form: AssetForm): Observable<AssetForm> {
    return this.http.post<AssetForm>(`${this.url}/forms`, form);
  }

  exportForms(): Observable<Blob> {
    return this.http.get(`${this.url}/forms/export.csv`, { responseType: 'blob' });
  }

  geocode(street: string, city: string): Observable<{ lat: number; lng: number } | undefined> {
    return this.http
      .get<Place[]>(NOMINATIM, { params: { format: 'json', addressdetails: 1, limit: 5, street, city, country: 'Italia', 'accept-language': 'it' } })
      .pipe(
        timeout(10_000),
        map((places) => places.find(({ address }) => [address.city, address.town, address.village].some((name) => name?.toLowerCase() === city.toLowerCase()))),
        map((place) => place && { lat: Number(place.lat), lng: Number(place.lon) }),
        map((place) => place && Number.isFinite(place.lat) && Number.isFinite(place.lng) && Math.abs(place.lat) <= 90 && Math.abs(place.lng) <= 180 ? place : undefined),
      );
  }
}
