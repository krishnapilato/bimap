import { readMemory, sameSpot, writeMemory } from './street-view-memory';

describe('Street View memory', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  const memory = { pano: 'abc123', at: { lat: 44.912718, lng: 8.615511 }, heading: 210, pitch: -4, zoom: 1 };

  it('keeps the last panorama and the way the viewer looked', () => {
    expect(readMemory()).toBeNull();
    writeMemory(memory);
    expect(readMemory()).toEqual(memory);
  });

  it('ignores a stored view without the expected shape', () => {
    localStorage.setItem('bimap-street-view', '{broken');
    expect(readMemory()).toBeNull();
    localStorage.setItem('bimap-street-view', JSON.stringify({ ...memory, heading: 'north' }));
    expect(readMemory()).toBeNull();
    localStorage.setItem('bimap-street-view', JSON.stringify({ ...memory, pano: '' }));
    expect(readMemory()).toBeNull();
  });

  it('treats places a few metres apart as the same spot', () => {
    expect(sameSpot(memory.at, { lat: 44.912719, lng: 8.615512 })).toBe(true);
    expect(sameSpot(memory.at, { lat: 44.9128, lng: 8.6156 })).toBe(false);
  });
});
