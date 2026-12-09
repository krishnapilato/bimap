/** The asset form while it is being filled in: empty text, or null for a number not given yet. */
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
};

export type AssetDraft = typeof BLANK_ASSET;

/** The unsaved form is kept under this key, so a reload or a closed card loses nothing. */
const DRAFT_KEY = 'bimap-asset-draft';

export const isBlank = (draft: AssetDraft) => Object.values(draft).every((value) => value === '' || value === null);

/** The stored draft, or null when there is none or it does not have the expected shape. */
export function readDraft(): AssetDraft | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    if (!value || typeof value !== 'object') return null;
    const draft = { ...BLANK_ASSET };
    for (const key of Object.keys(BLANK_ASSET) as (keyof AssetDraft)[]) {
      const field = (value as Record<string, unknown>)[key];
      const text = typeof BLANK_ASSET[key] === 'string';
      if (text ? typeof field !== 'string' : field !== null && !Number.isFinite(field)) return null;
      (draft as Record<string, unknown>)[key] = field;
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
