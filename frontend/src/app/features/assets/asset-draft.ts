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
  try {
    const value: unknown = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    if (!value || typeof value !== 'object') return null;
    const draft = { ...BLANK_ASSET };
    for (const key of Object.keys(BLANK_ASSET) as (keyof AssetDraft)[]) {
      const field = (value as Record<string, unknown>)[key];
      if (!fits(key, field)) return null;
      (draft as Record<string, unknown>)[key] = field ?? BLANK_ASSET[key];
    }
    return draft;
  } catch {
    return null;
  }
}

/** Keeps the draft, or forgets it once the form is blank again. */
export function writeDraft(draft: AssetDraft): void {
  try {
    if (isBlank(draft)) localStorage.removeItem(DRAFT_KEY);
    else localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch { /* Blocked storage only means the draft is not kept. */ }
}
