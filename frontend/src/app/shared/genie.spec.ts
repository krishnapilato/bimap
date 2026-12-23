import { line, trapezoid } from './genie';

describe('Genie effect', () => {
  const path = { near: 100, far: 700, end: 20, box: { from: 300, to: 1100 }, target: { from: 1200, to: 1300 } };

  it('starts from the window and ends in the target', () => {
    expect(line(400, path, 0)).toEqual({ at: 400, from: 300, to: 1100 });
    for (const at of [100, 400, 700]) expect(line(at, path, 1)).toEqual({ at: 20, from: 1200, to: 1300 });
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
