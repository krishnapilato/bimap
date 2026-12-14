import { readStored, store } from '../../shared/storage';
import { isArea } from './asset-area';
import { GeoPolygon } from './asset.models';

/** The asset form while it is being filled in: empty text, or null for a number or area not given yet. */
export const BLANK_ASSET = {
  region: '',
  province: '',
  municipality: '',
  istatCode: '',
  address: '',
  number: null as number | null,
  goodNaming: '',
  goodID: null as number | null,
  latitude: null as number | null,
  longitude: null as number | null,
  area: null as GeoPolygon | null,
};

export type AssetDraft = typeof BLANK_ASSET;

/** The unsaved form is kept under this key, so a reload or a closed card loses nothing. */
const DRAFT_KEY = 'bimap-asset-draft';

export const isBlank = (draft: AssetDraft) => Object.values(draft).every((value) => value === '' || value === null);

/** Whether a stored field has the shape its blank value says it should. */
function fits(key: keyof AssetDraft, field: unknown): boolean {
  if (key === 'area') return field === null || field === undefined || isArea(field);
  if (typeof BLANK_ASSET[key] === 'string') return typeof field === 'string';
  return field === null || Number.isFinite(field);
}

/** The stored draft, or null when there is none or it does not have the expected shape. */
export function readDraft(): AssetDraft | null {
  return readStored(DRAFT_KEY, (value) => {
    const keys = Object.keys(BLANK_ASSET) as (keyof AssetDraft)[];
    if (!keys.every((key) => fits(key, value[key]))) return null;
    return Object.fromEntries(keys.map((key) => [key, value[key] ?? BLANK_ASSET[key]])) as AssetDraft;
  });
}

/** Keeps the draft, or forgets it once the form is blank again. */
export const writeDraft = (draft: AssetDraft) => store(DRAFT_KEY, isBlank(draft) ? null : draft);
