import { clearShift } from './workspace-map';

describe('Workspace map', () => {
  const box = (left: number, top: number, right: number, bottom: number) => new DOMRect(left, top, right - left, bottom - top);

  it('shifts a place beside the card that covers the middle of the map', () => {
    const view = box(0, 0, 1440, 900);
    expect(clearShift(view, box(504, 200, 936, 700))).toBe(468);
    expect(clearShift(view, box(120, 200, 900, 700))).toBe(450);
    expect(clearShift(view, box(20, 20, 400, 400))).toBe(0);
    expect(clearShift(view, box(30, 0, 1400, 900))).toBe(0);
    expect(clearShift(view, null)).toBe(0);
    expect(clearShift(view, box(996, 62, 1428, 700))).toBe(0);
    // In a narrow tab the window on the right starts where the middle ends.
    expect(clearShift(box(0, 0, 900, 900), box(456, 62, 888, 700))).toBe(-222);
  });
});
