import type { Filter } from '../../core/api';
import { inOrder, settling } from './explore-state';

describe('inOrder', () => {
  const years = (from: number | null, to: number | null) => {
    const { from: first, to: last } = inOrder({ from, to } as Filter);
    return [first, last];
  };

  it('puts two years typed the wrong way round in order, and leaves the others', () => {
    expect(years(1800, 1500)).toEqual([1500, 1800]);
    expect(years(100, -200)).toEqual([-200, 100]);
    expect(years(1500, 1800)).toEqual([1500, 1800]);
    expect(years(1800, null)).toEqual([1800, null]);
    expect(years(null, 1500)).toEqual([null, 1500]);
  });
});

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
