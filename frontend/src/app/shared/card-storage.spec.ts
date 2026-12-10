import { readSessionFlag, saveSessionFlag } from './card-storage';

describe('Card session memory', () => {
  const hour = 60 * 60 * 1000;
  const now = Date.UTC(2026, 11, 10, 9);

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('remembers what was open or closed during a working session', () => {
    expect(readSessionFlag('card:asset-form', now)).toBeNull();
    saveSessionFlag('card:asset-form', true, now);
    expect(readSessionFlag('card:asset-form', now + hour)).toBe(true);
    saveSessionFlag('card:asset-form', false, now);
    expect(readSessionFlag('card:asset-form', now + hour)).toBe(false);
  });

  it('forgets it the next day, and ignores what it cannot read', () => {
    saveSessionFlag('register', true, now);
    expect(readSessionFlag('register', now + 13 * hour)).toBeNull();
    expect(readSessionFlag('register', now - hour)).toBeNull();
    localStorage.setItem('bimap-session:register', '{broken');
    expect(readSessionFlag('register', now)).toBeNull();
    localStorage.setItem('bimap-session:register', JSON.stringify({ on: 'yes', at: now }));
    expect(readSessionFlag('register', now)).toBeNull();
  });
});
