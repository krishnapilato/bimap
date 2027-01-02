import { drawn, followed, Motion, swung, within } from './swing';

describe('swung', () => {
  const to = { x: 400, y: 0 };
  const path = (frame: number) => {
    let motion: Motion = { at: { x: 0, y: 0 }, speed: { x: 0, y: 0 } };
    return Array.from({ length: Math.round(1.2 / frame) }, () => { motion = swung(motion, to, frame); return motion.at.x; });
  };

  it('trails the hand, swings past it a little, and settles on it', () => {
    const places = path(1 / 60);
    // Two frames after the hand, not half way there yet.
    expect(places[1]).toBeLessThan(200);
    expect(Math.max(...places)).toBeGreaterThan(400);
    expect(Math.max(...places)).toBeLessThan(430);
    expect(places.at(-1)).toBeCloseTo(400, 0);
  });

  it('starts from where a box on the page is', () => {
    // Its x and y are not its own properties: a copy made by spreading it would have none.
    expect(swung({ at: new DOMRect(40, 0, 600, 700), speed: { x: 0, y: 0 } }, to, 1 / 60).at.x).toBeGreaterThan(40);
  });

  it('goes the same way on a slow screen, and never runs off after a pause', () => {
    expect(path(1 / 20).at(-1)).toBeCloseTo(400, 0);
    expect(Math.max(...path(1 / 20))).toBeLessThan(430);
    expect(swung({ at: { x: 0, y: 0 }, speed: { x: 0, y: 0 } }, to, 60).at.x).toBeLessThan(430);
  });
});

describe('the hand', () => {
  it('has a speed while it goes, and soon none once it holds still', () => {
    let speed = { x: 0, y: 0 };
    for (let frame = 0; frame < 12; frame++) speed = followed(speed, { x: frame * 10, y: 0 }, { x: frame * 10 + 10, y: 0 }, 1 / 60);
    expect(speed.x).toBeGreaterThan(550);
    for (let frame = 0; frame < 15; frame++) speed = followed(speed, { x: 120, y: 0 }, { x: 120, y: 0 }, 1 / 60);
    expect(speed.x).toBeLessThan(5);
    expect(followed(speed, { x: 0, y: 0 }, { x: 9, y: 9 }, 0)).toEqual(speed);
  });
});

describe('a held window', () => {
  const size = { width: 600, height: 700 };

  it('grows a little, longer along its way and thinner across it', () => {
    const still = drawn({ x: 0, y: 0 }, 0, size);
    expect(still.grown.x).toBeCloseTo(0);
    const fast = drawn({ x: 9000, y: 0 }, 0, size);
    expect(fast.a).toBeGreaterThan(1);
    expect(fast.d).toBeLessThan(1);
    expect(fast.grown.x).toBeCloseTo(9);
  });

  it('is never seen nearer than its edge, wherever the spring throws it', () => {
    for (const at of [-900, -20, 0, 20, 900]) {
      const left = 100 + within(at, 100, 600, 1440, 15);
      expect(left).toBeGreaterThanOrEqual(15);
      expect(left + 600).toBeLessThanOrEqual(1425);
    }
    expect(within(20, 100, 600, 1440, 15)).toBe(20);
  });
});
