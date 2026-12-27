import { settling } from './explore-state';

describe('settling', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits while the text is typed, and not for a new page', () => {
    const wait = settling();
    const asked = (text: string, after: number) => {
      let done = false;
      wait(text).subscribe(() => { done = true; });
      vi.advanceTimersByTime(after);
      return done;
    };
    expect(asked('', 0)).toBe(true);
    expect(asked('pal', 200)).toBe(false);
    expect(asked('palazzo', 250)).toBe(true);
    expect(asked('palazzo', 0)).toBe(true);
  });
});
