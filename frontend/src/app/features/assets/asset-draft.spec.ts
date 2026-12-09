import { BLANK_ASSET, isBlank, readDraft, writeDraft } from './asset-draft';

describe('Asset draft', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('keeps a started form and forgets it once it is blank again', () => {
    const draft = { ...BLANK_ASSET, goodNaming: 'Villa Reale', latitude: 45.58 };
    writeDraft(draft);
    expect(readDraft()).toEqual(draft);

    writeDraft({ ...BLANK_ASSET });
    expect(readDraft()).toBeNull();
  });

  it('ignores a stored draft that does not have the expected shape', () => {
    localStorage.setItem('bimap-asset-draft', JSON.stringify({ ...BLANK_ASSET, latitude: 'north' }));
    expect(readDraft()).toBeNull();
    localStorage.setItem('bimap-asset-draft', '{not json');
    expect(readDraft()).toBeNull();
  });

  it('tells a blank form from a started one', () => {
    expect(isBlank(BLANK_ASSET)).toBe(true);
    expect(isBlank({ ...BLANK_ASSET, number: 0 })).toBe(false);
  });
});
