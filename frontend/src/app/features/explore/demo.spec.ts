import { densest } from './demo';

const ROOM = { left: 100, top: 50, right: 900, bottom: 700 };
const AREA = { width: 300, height: 200 };

describe('densest', () => {
  it('takes in the most records, not the most pins', () => {
    const corner = densest([{ x: 200, y: 200, count: 1 }, { x: 220, y: 210, count: 1 }, { x: 700, y: 500, count: 40 }], ROOM, AREA);
    expect([corner?.x, corner?.y]).toEqual([550, 400]);
  });

  it('stays inside the room', () => {
    const corner = densest([{ x: 890, y: 690, count: 5 }], ROOM, AREA);
    expect([corner?.x, corner?.y]).toEqual([600, 500]);
  });

  it('finds nothing without records, or without room', () => {
    expect(densest([], ROOM, AREA)).toBeNull();
    expect(densest([{ x: 50, y: 50, count: 9 }], ROOM, AREA)).toBeNull();
    expect(densest([{ x: 200, y: 200, count: 9 }], { ...ROOM, right: 300 }, AREA)).toBeNull();
  });
});
