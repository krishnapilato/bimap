/** A GeoJSON polygon (RFC 7946): one ring of [longitude, latitude] positions, the last the same as the first. */
export interface GeoPolygon {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface AssetForm {
  readonly id?: number;
  region: string;
  province: string;
  municipality: string;
  address: string;
  number: number;
  goodNaming: string;
  goodID: number;
  istatCode: string | null;
  latitude: number;
  longitude: number;
  /** The outline drawn on the map, if any. */
  area?: GeoPolygon | null;
}

export interface Asset {
  readonly id: number;
  idbene: number;
  prov: string;
  comune: string;
  indirizzo: string;
  civico: number;
  localizzazione: string;
  denominazione: string;
  provvTutela: string;
  proprieta: string;
  catato: string;
  trascrizione: string;
  vincolo: string;
}

/** A saved form as listed for the map, with its coordinates. */
export interface SavedAsset {
  readonly id: number;
  region: string;
  province: string;
  municipality: string;
  address: string;
  name: string;
  istatCode: string | null;
  latitude: number;
  longitude: number;
  number: number;
  goodID: number;
  area?: GeoPolygon | null;
}

export interface Municipality {
  nome: string;
  codice: string;
  coordinate: { lat: number; lng: number };
  provincia: { nome: string; sigla: string; regione: string };
}
