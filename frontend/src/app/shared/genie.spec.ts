import { away, line, trapezoid } from './genie';

describe('A window and its place on the map', () => {
  const box = new DOMRect(400, 100, 400, 600);

  it('shrinks to the place in sight', () => {
    expect(away(box, { x: 250, y: 700, seen: true })).toMatchObject({ opacity: 0, transformOrigin: '-150px 600px' });
  });

  it('only leans towards a place out of sight, and fades without one', () => {
    expect(away(box, { x: -900, y: 400, seen: false })).toEqual({ opacity: 0, x: -16, y: 0 });
    expect(away(box, null)).toEqual({ opacity: 0 });
  });
});

describe('Genie effect', () => {
  const path = { near: 100, far: 700, end: 20, box: { from: 300, to: 1100 }, target: { from: 1200, to: 1300 } };

  it('starts from the window and ends in the target', () => {
    expect(line(400, path, 0)).toEqual({ at: 400, from: 300, to: 1100 });
    for (const at of [100, 400, 700]) expect(line(at, path, 1)).toEqual({ at: 20, from: 1200, to: 1300 });
  });

  it('bends first the side nearer to the target, and never turns the window over', () => {
    const early = line(150, path, 0.2);
    expect((early.to - 1100) / 200).toBeGreaterThan((early.from - 300) / 900);
    for (let progress = 0; progress <= 1; progress += 0.05) for (let at = 100; at <= 700; at += 50) {
      const { from, to } = line(at, path, progress);
      expect(to - from).toBeGreaterThanOrEqual(100);
    }
  });

  it('lays each strip exactly between its two lines', () => {
    const start = line(200, path, 0.5);
    const stop = line(230, path, 0.5);
    for (const upright of [true, false]) {
      const at = trapezoid(800, 30, start, stop, upright);
      const project = (across: number, along: number) => {
        const [x, y] = upright ? [across, along] : [along, across];
        const row = (index: number) => (at[index] ?? 0) * x + (at[index + 4] ?? 0) * y + (at[index + 12] ?? 0);
        const point = [row(0) / row(3), row(1) / row(3)];
        return upright ? point : point.reverse();
      };
      const corners: [number[], number[]][] = [
        [project(0, 0), [start.from, start.at]], [project(800, 0), [start.to, start.at]],
        [project(0, 30), [stop.from, stop.at]], [project(800, 30), [stop.to, stop.at]],
      ];
      for (const [found, wanted] of corners) found.forEach((value, index) => expect(value).toBeCloseTo(wanted[index] ?? NaN, 6));
    }
  });
});
