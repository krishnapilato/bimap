import { allowView, countView, VIEWS_PER_DAY } from './google-maps';

describe('Google views', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ now: new Date(2026, 11, 27, 12) }); });
  afterEach(() => { localStorage.clear(); vi.useRealTimers(); });

  it('stop at the share of the day, and start again the next', () => {
    for (let index = 0; index < VIEWS_PER_DAY; index++) { allowView(); countView(); }
    expect(allowView).toThrow('start again tomorrow');
    vi.setSystemTime(new Date(2026, 11, 28, 0, 1));
    expect(allowView).not.toThrow();
  });
});
