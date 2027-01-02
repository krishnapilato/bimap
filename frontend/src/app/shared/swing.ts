import { still } from './still';

interface Point { x: number; y: number }
export interface Motion { at: Point; speed: Point }

/** The spring a held window hangs from, and what slows it: soft enough to trail the hand, firm enough to swing past only once. */
const SPRING = 520;
const AIR = 33;
/** The longest step that is still exact: a slow frame is made of several. */
const STEP = 1 / 120;
/** How much higher a held window is, how far its own speed draws it out, and how long it glides once let go; the hand's speed is that of its last 40 ms or so. */
const LIFT = 0.014;
const DRAWN = { most: 0.03, at: 3000 };
const GLIDE = { time: 0.07, most: 90 };
const HAND = 25;

/** Where the spring has taken the window after `time` seconds. */
export function swung({ at, speed }: Motion, to: Point, time: number): Motion {
  let now: Motion = { at, speed };
  for (let left = Math.min(time, 0.1); left > 0; left -= STEP) {
    const dt = Math.min(left, STEP);
    const next = (axis: 'x' | 'y') => now.speed[axis] + ((to[axis] - now.at[axis]) * SPRING - now.speed[axis] * AIR) * dt;
    const faster = { x: next('x'), y: next('y') };
    now = { at: { x: now.at.x + faster.x * dt, y: now.at.y + faster.y * dt }, speed: faster };
  }
  return now;
}

/** The shape of a window `lift` higher than the map and drawn out along its `speed`: a matrix, and how much it grows on each side of its middle. */
export function drawn({ x, y }: Point, lift: number, { width, height }: { width: number; height: number }) {
  const fast = Math.hypot(x, y);
  const [along, across] = fast ? [x / fast, y / fast] : [1, 0];
  const out = Math.min(fast / DRAWN.at, 1) * DRAWN.most;
  const [long, thin] = [(1 + lift) * (1 + out), (1 + lift) * (1 - out / 2)];
  const [a, b, d] = [along ** 2 * long + across ** 2 * thin, along * across * (long - thin), across ** 2 * long + along ** 2 * thin];
  return { a, b, d, grown: { x: ((a - 1) * width + Math.abs(b) * height) / 2, y: ((d - 1) * height + Math.abs(b) * width) / 2 } };
}

/** The closest to `at` that keeps what starts at `start` and is `length` long `edge` pixels clear of both ends of `size`. */
export const within = (at: number, start: number, length: number, size: number, edge: number): number => Math.max(edge - start, Math.min(at, size - edge - start - length));

/** The speed of what went from `was` to `at` in `time` seconds, after it had gone at `speed`. */
export function followed(speed: Point, was: Point, at: Point, time: number): Point {
  if (!time) return speed;
  const part = 1 - Math.exp(-time * HAND);
  const now = (axis: 'x' | 'y') => speed[axis] + ((at[axis] - was[axis]) / time - speed[axis]) * part;
  return { x: now('x'), y: now('y') };
}

/** Carries a window after the hand, from when it is taken until it has settled where it was let go. */
export class Swing {
  private motion: Motion = { at: { x: 0, y: 0 }, speed: { x: 0, y: 0 } };
  /** Where the hand was, and its speed: the spring's own would throw a window back from the side it was pushed against. */
  private hand: Motion = this.motion;
  private held = false;
  private lift = 0;
  private next = 0;
  private before = 0;

  /** @param frame what the hand moves, without any spring; `edge`: how clear of the sides of the tab the window stays, as it is seen. */
  constructor(private readonly window: HTMLElement, private readonly frame: HTMLElement, private readonly edge: number) {}

  take(): void {
    if (still()) return;
    this.held = true;
    if (this.next) return;
    this.hand = this.motion = { at: this.frame.getBoundingClientRect(), speed: { x: 0, y: 0 } };
    this.before = performance.now();
    this.next = requestAnimationFrame((now) => { this.move(now); });
  }

  /** Lets go; returns how much further the window glides by itself. */
  drop(): Point {
    if (!this.held) return { x: 0, y: 0 };
    this.held = false;
    const glide = (speed: number) => Math.max(-GLIDE.most, Math.min(GLIDE.most, speed * GLIDE.time));
    return { x: glide(this.hand.speed.x), y: glide(this.hand.speed.y) };
  }

  stop(): void {
    cancelAnimationFrame(this.next);
    this.next = 0;
    this.window.style.transform = '';
  }

  private move(now: number): void {
    const time = Math.max(0, now - this.before) / 1000;
    this.before = now;
    const to = this.frame.getBoundingClientRect();
    this.hand = { at: to, speed: followed(this.hand.speed, this.hand.at, to, time) };
    this.motion = swung(this.motion, to, time);
    this.lift += ((this.held ? LIFT : 0) - this.lift) * (1 - Math.exp(-time * 12));
    const { at, speed } = this.motion;
    const [x, y, fast] = [at.x - to.x, at.y - to.y, Math.hypot(speed.x, speed.y)];
    if (!this.held && Math.hypot(x, y) < 0.2 && fast < 4 && this.lift < 0.0005) {
      this.stop();
      return;
    }
    const { a, b, d, grown } = drawn(speed, this.lift, to);
    const seen = {
      x: within(x, to.x - grown.x, to.width + 2 * grown.x, innerWidth, this.edge),
      y: within(y, to.y - grown.y, to.height + 2 * grown.y, innerHeight, this.edge),
    };
    this.window.style.transform = `matrix(${[a, b, b, d, seen.x, seen.y].map((value) => value.toFixed(5)).join()})`;
    this.next = requestAnimationFrame((later) => { this.move(later); });
  }
}
