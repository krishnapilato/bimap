import { gsap } from 'gsap';
import { still } from './still';

/** Strips the element is cut into. Their sides meet, so a few already draw a smooth curve; each more delays the start by a millisecond or two. */
const STRIPS = 20;
const DURATION = 0.72;
/** How much later the side farther from the target starts to bend: the window follows like cloth, not like a board. */
const TRAIL = 0.08;
/** Cutting a window takes a few frames: the effect waits for them instead of skipping ahead. */
const wait = () => gsap.ticker.lagSmoothing(40, 16);
/** From then on it keeps to the clock: where every frame is slow, without a graphics card, waiting for each would make it last for seconds. */
const keepTime = () => gsap.ticker.lagSmoothing(0);
const CUTTING = 3;
wait();

interface Side { from: number; to: number }
type Line = Side & { at: number };
/** A window and its target, along the way it slides and across it. */
interface Path { near: number; far: number; end: number; box: Side; target: Side }

const running = new WeakMap<Element, { tween: gsap.core.Tween; state: { progress: number }; stage: HTMLElement }>();

const share = (value: number) => Math.max(0, Math.min(1, value));
/** From 0 to 1 without a start or a stop to be seen, in the curve of the sides and in time. */
const smooth = (value: number) => value ** 3 * (value * (value * 6 - 15) + 10);

/** Where a line of the window is, and how wide, at a moment of the effect. */
export function line(at: number, { near, far, end, box, target }: Path, progress: number): Line {
  // First the sides bend into a funnel, then everything runs down it, faster and faster.
  const bend = (late: number) => smooth(share((progress - late) / 0.5));
  const gone = share((progress - 0.16) / 0.84);
  const slide = gone ** 2 * (1.5 - 0.5 * gone);
  const moved = at + (end - far) * slide;
  // What reaches the target stays there, squeezed to nothing.
  const place = end < near ? Math.max(end, moved) : Math.min(end, moved);
  const narrow = smooth(share((place - far) / (end - far)));
  const middle = target.from + target.to;
  const leads = Math.abs(2 * box.from - middle) < Math.abs(2 * box.to - middle);
  return { at: place, from: box.from + (target.from - box.from) * narrow * bend(leads ? 0 : TRAIL), to: box.to + (target.to - box.to) * narrow * bend(leads ? TRAIL : 0) };
}

/** The CSS matrix that lays a strip between two lines: a trapezoid, so neighbours share an edge. */
export function trapezoid(width: number, height: number, start: Line, stop: Line, upright: boolean): number[] {
  const wide = (start.to - start.from) / width;
  const ratio = (start.to - start.from) / (stop.to - stop.from);
  const lean = (ratio * stop.from - start.from) / height;
  const drop = (ratio * stop.at - start.at) / height;
  const depth = (ratio - 1) / height;
  return upright
    ? [wide, 0, 0, 0, lean, drop, 0, depth, 0, 0, 1, 0, start.from, start.at, 0, 1]
    : [drop, lean, 0, depth, 0, wide, 0, 0, 0, 0, 1, 0, start.at, start.from, 0, 1];
}

/** Copies the element once for each strip, on a stage of its own. */
function cut(element: HTMLElement, box: DOMRect, upright: boolean, strips = STRIPS): HTMLElement {
  const stage = document.createElement('div');
  stage.className = 'genie';
  stage.inert = true;
  const size = (upright ? box.height : box.width) / strips;
  for (let index = 0; index < strips; index++) {
    const strip = document.createElement('div');
    // A pixel more than its share hides the seam with the next one.
    Object.assign(strip.style, { width: `${upright ? box.width : size + 1}px`, height: `${upright ? size + 1 : box.height}px` });
    const copy = element.cloneNode(true) as HTMLElement;
    copy.removeAttribute('style');
    Object.assign(copy.style, {
      position: 'absolute', inset: 'auto', margin: '0', maxHeight: 'none', width: `${box.width}px`, height: `${box.height}px`,
      left: `${upright ? 0 : -index * size}px`, top: `${upright ? -index * size : 0}px`,
    });
    strip.append(copy);
    stage.append(strip);
  }
  return stage;
}

/** Stops whatever moves the element, and shows it as it is at rest. */
function rest(element: HTMLElement): void {
  const before = running.get(element);
  before?.tween.kill();
  before?.stage.remove();
  running.delete(element);
  element.style.visibility = '';
  gsap.killTweensOf(element);
  gsap.set(element, { clearProps: 'opacity,transform,transformOrigin' });
}

/** Where on the screen something is, and whether the map shows it there. */
export interface Anchor { x: number; y: number; seen: boolean }

const ARRIVE = 0.42;
const LEAVE = 0.2;
/** How far an element moves towards what is out of sight, in pixels. */
const HINT = 16;

/** An element drawn into its anchor; without one in sight it fades, leaning towards where that is. */
export function away({ left, top, width, height }: DOMRectReadOnly, anchor: Anchor | null): gsap.TweenVars {
  if (!anchor) return { opacity: 0 };
  if (anchor.seen) return { opacity: 0, scale: 0.08, transformOrigin: `${anchor.x - left}px ${anchor.y - top}px` };
  const [x, y] = [anchor.x - left - width / 2, anchor.y - top - height / 2];
  const far = Math.hypot(x, y) || 1;
  return { opacity: 0, x: (x / far) * HINT, y: (y / far) * HINT };
}

/** Grows an element out of its anchor, `after` the one before it has left. It can take the focus at once. */
export function arrive(element: HTMLElement, anchor: Anchor | null, after = false): void {
  rest(element);
  if (still()) return;
  const from = away(element.getBoundingClientRect(), anchor);
  gsap.fromTo(element, from, { ...from, opacity: 1, scale: 1, x: 0, y: 0, duration: ARRIVE, delay: after ? LEAVE * 0.6 : 0, ease: 'back.out(1.15)', clearProps: 'opacity,transform,transformOrigin' });
}

/** Draws a copy of the element into its anchor, so the element itself can already show something else. */
export function leave(element: HTMLElement, anchor: Anchor | null): void {
  const { opacity, transform, transformOrigin } = element.style;
  rest(element);
  if (still()) return;
  const box = element.getBoundingClientRect();
  const stage = cut(element, box, true, 1);
  stage.classList.add('is-whole');
  const copy = stage.firstElementChild as HTMLElement;
  Object.assign(copy.style, { left: `${box.left}px`, top: `${box.top}px` });
  // Caught while still arriving, it fades from where it was.
  if (opacity) Object.assign(copy.style, { opacity, transform, transformOrigin });
  document.body.append(stage);
  gsap.to(copy, { ...(opacity ? { opacity: 0 } : away(box, anchor)), duration: LEAVE, ease: 'power2.in', onComplete: () => stage.remove() });
}

/** What swallows a window, or lets it out, feels it; a window that lands gives a little, like a drop. */
function gulp(target: Element): void {
  target.animate([{ scale: 1 }, { scale: 1.1, offset: 0.35 }, { scale: 0.98, offset: 0.7 }, { scale: 1 }], { duration: 420, easing: 'ease-out' });
}
function land(element: HTMLElement, upright: boolean): void {
  element.animate([{ scale: '1 1' }, { scale: upright ? '0.994 1.01' : '1.01 0.994', offset: 0.35 }, { scale: '1.002 0.998', offset: 0.7 }, { scale: '1 1' }], { duration: 480, easing: 'ease-out' });
}

/**
 * Draws an element into a target like macOS minimizing a window into the Dock, or (`open`)
 * brings it back out. The element is cut into strips that follow a funnel, so what it shows
 * bends with it. Turning back midway starts from where it is. Resolves when finished; a
 * closed element is left invisible.
 */
export function genie(element: HTMLElement, target: Element, open: boolean): Promise<void> {
  const before = running.get(element);
  rest(element);
  if (still()) return Promise.resolve();
  const box = element.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const middle = { x: to.left + to.width / 2, y: to.top + to.height / 2 };
  // Towards what is above or below it the window slides upright, towards what is beside it sideways.
  const upright = middle.y < box.top || middle.y > box.bottom;
  const [start, stop, end] = upright ? [box.top, box.bottom, middle.y] : [box.left, box.right, middle.x];
  const [near, far] = end < (start + stop) / 2 ? [start, stop] : [stop, start];
  const across = ({ left, right, top, bottom }: DOMRect): Side => (upright ? { from: left, to: right } : { from: top, to: bottom });
  const path = { near, far, end, box: across(box), target: across(to) };

  const stage = cut(element, box, upright);
  const strips = [...stage.children] as HTMLElement[];
  const size = (stop - start) / STRIPS;
  const width = path.box.to - path.box.from;
  const state = { progress: before?.state.progress ?? (open ? 1 : 0) };
  const frame = () => {
    // The last of it melts into the target.
    stage.style.opacity = `${1 - smooth(share((state.progress - 0.84) / 0.16))}`;
    let above = line(start, path, state.progress);
    strips.forEach((strip, index) => {
      const below = line(start + (index + 1) * size, path, state.progress);
      const gone = below.at - above.at < 0.01;
      strip.style.visibility = gone ? 'hidden' : '';
      if (!gone) strip.style.transform = `matrix3d(${trapezoid(width, size, above, below, upright).map((value) => value.toFixed(8)).join()})`;
      above = below;
    });
  };
  frame();
  document.body.append(stage);
  element.style.visibility = 'hidden';
  if (open) gulp(target);
  wait();
  let frames = 0;
  return new Promise((resolve) => {
    const tween = gsap.to(state, {
      progress: open ? 0 : 1,
      duration: DURATION * Math.abs((open ? 0 : 1) - state.progress),
      ease: open ? 'sine.out' : 'sine.inOut',
      onUpdate: () => {
        if (++frames === CUTTING) keepTime();
        frame();
      },
      onComplete: () => {
        stage.remove();
        running.delete(element);
        if (open) {
          element.style.visibility = '';
          land(element, upright);
        } else gulp(target);
        resolve();
      },
    });
    running.set(element, { tween, state, stage });
  });
}
