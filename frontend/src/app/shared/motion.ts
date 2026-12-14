import { afterNextRender, Directive, ElementRef, inject, input } from '@angular/core';
import { gsap } from 'gsap';

const EASE = 'power3.out';

/** Animations are skipped when the system asks for reduced motion. */
function still(): boolean {
  // jsdom, used by the unit tests, has no matchMedia.
  const query = (globalThis as { matchMedia?: typeof matchMedia }).matchMedia;
  return typeof query === 'function' && query('(prefers-reduced-motion: reduce)').matches;
}

/** Fades an element in while it rises and settles into place. */
export function enter(element: Element, delay = 0): void {
  if (still()) return;
  gsap.fromTo(element, { autoAlpha: 0, y: 14, scale: 0.98 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.45, delay, ease: EASE, clearProps: 'opacity,visibility,transform' });
}

/** Fades a group of elements in one after another. */
export function cascade(elements: ArrayLike<Element>, delay = 0): void {
  if (still() || !elements.length) return;
  gsap.fromTo(elements, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.3, delay, ease: EASE, stagger: 0.03, clearProps: 'opacity,visibility,transform' });
}

const STRETCH = 0.4;
/** When a stretched element has surely settled, in milliseconds: its duration and a few frames. */
export const STRETCHED_MS = STRETCH * 1000 + 50;

/**
 * Glides an element from its previous width to the width it now has, then hands the
 * width back to the given CSS value so bindings keep control of it.
 */
export function stretch(element: HTMLElement, fromPx: number, value: string): void {
  const toPx = element.offsetWidth;
  if (still() || !fromPx || fromPx === toPx) return;
  gsap.fromTo(element, { width: fromPx }, { width: toPx, duration: STRETCH, ease: EASE, onComplete: () => { element.style.width = value; } });
}

/** Grows a flex item open from nothing, or shrinks it away; resolves when finished. */
export function slide(element: HTMLElement, open: boolean): Promise<void> {
  if (still()) return Promise.resolve();
  return new Promise((resolve) => {
    gsap.fromTo(element, open ? { flexGrow: 0.0001, autoAlpha: 0 } : { flexGrow: 1, autoAlpha: 1 }, {
      flexGrow: open ? 1 : 0.0001, autoAlpha: open ? 1 : 0, duration: 0.45, ease: open ? EASE : 'power2.in',
      clearProps: open ? 'flexGrow,opacity,visibility' : '', onComplete: () => resolve(),
    });
  });
}

const GENIE_ROWS = 32;
/** The share of the effect spent bending the element into a funnel before it slides in. */
const BEND = 0.45;
const genies = new WeakMap<Element, gsap.core.Tween>();

interface Funnel { width: number; height: number; dx: number; dy: number }

/** How far the element's centre is from the target's, measured once while it rests. */
function funnel(element: HTMLElement, target: Element): Funnel {
  const box = element.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  return {
    width: box.width,
    height: box.height,
    dx: to.left + to.width / 2 - (box.left + box.width / 2),
    dy: to.top + to.height / 2 - (box.top + box.height / 2),
  };
}

/**
 * One frame of the genie effect, like macOS minimizing a window into the Dock. First the
 * element bends: the side facing the target tilts away and pinches into a curved funnel
 * leaning towards it. Then it slides along the funnel and is squeezed into the target.
 */
function genieFrame(element: HTMLElement, { width, height, dx, dy }: Funnel, progress: number): void {
  const bend = Math.min(1, progress / BEND);
  const slide = Math.max(0, (progress - BEND) / (1 - BEND));
  const smooth = (value: number) => value * value * (3 - 2 * value);
  // The side nearer the target narrows into a neck with curved sides.
  const above = dy < 0;
  const left: string[] = [];
  const right: string[] = [];
  for (let row = 0; row <= GENIE_ROWS; row++) {
    const v = row / GENIE_ROWS;
    const near = above ? 1 - v : v;
    const pinch = smooth(Math.min(1, bend * near ** 2 * 0.8 + slide * 0.9));
    const inset = (pinch * width * 0.46).toFixed(1);
    const y = (v * height).toFixed(1);
    left.push(`${inset}px ${y}px`);
    right.unshift(`calc(100% - ${inset}px) ${y}px`);
  }
  element.style.clipPath = `polygon(${[...left, ...right].join(',')})`;
  const lean = Math.max(-18, Math.min(18, (Math.atan2(dx, Math.abs(dy) + height) * 180) / Math.PI));
  gsap.set(element, {
    transformOrigin: '50% 50%',
    transformPerspective: 900,
    rotationX: (above ? 1 : -1) * 38 * smooth(bend) * (1 - slide),
    skewX: -lean * smooth(bend) * (above ? 1 : -1),
    x: dx * smooth(slide),
    y: dy * smooth(slide),
    scale: 1 - 0.96 * slide,
    autoAlpha: slide > 0.8 ? (1 - slide) / 0.2 : 1,
  });
}

/**
 * Draws an element into a target with the genie effect, or (`open`) brings it back out.
 * Resolves when finished; a closed element is left transformed and invisible.
 */
export function genie(element: HTMLElement, target: Element, open: boolean): Promise<void> {
  genies.get(element)?.kill();
  const done = () => {
    element.classList.remove('is-moving');
    if (open) gsap.set(element, { clearProps: 'clipPath,transform,opacity,visibility' });
  };
  if (still()) {
    done();
    return Promise.resolve();
  }
  // A plain surface stands in for the blur while it moves (see .glass.is-moving), which keeps it smooth.
  element.classList.add('is-moving');
  // Measured once, where the element rests, so the funnel aims at a fixed point.
  gsap.set(element, { clearProps: 'clipPath,transform,opacity,visibility' });
  const shape = funnel(element, target);
  const state = { progress: open ? 1 : 0 };
  genieFrame(element, shape, state.progress);
  return new Promise((resolve) => {
    const tween = gsap.to(state, {
      progress: open ? 0 : 1,
      duration: 0.75,
      ease: 'power1.inOut',
      onUpdate: () => genieFrame(element, shape, state.progress),
      onComplete: () => { done(); resolve(); },
    });
    genies.set(element, tween);
  });
}

/** How far, in pixels, items slip towards the side they leave by or come from. */
const SLIP = 16;

/**
 * Draws a row of items away to the right one after another, the rightmost first, softly
 * blurring as if pulled into what sits at the end of the row; resolves when they are gone.
 * Only opacity changes, never visibility, so what replaces them can take the focus at once.
 */
export function slipOut(items: ArrayLike<Element>): Promise<void> {
  if (still() || !items.length) return Promise.resolve();
  return new Promise((resolve) => {
    gsap.to(items, {
      x: SLIP, opacity: 0, filter: 'blur(4px)', duration: 0.2, ease: 'power2.in',
      stagger: { each: 0.03, from: 'end' }, onComplete: () => resolve(),
    });
  });
}

/** Brings a row of items out from the right one after another, the rightmost first. */
export function slipIn(items: ArrayLike<Element>): void {
  if (still() || !items.length) return;
  gsap.fromTo(items, { x: SLIP, opacity: 0, filter: 'blur(4px)' }, {
    x: 0, opacity: 1, filter: 'blur(0px)', duration: 0.4, ease: EASE,
    stagger: { each: 0.05, from: 'end' }, clearProps: 'transform,opacity,filter',
  });
}

/**
 * The move between the flat map and the 3D view, like a camera pitching up: the flat map
 * tilts back while the 3D view fades in over it, or (`open` false) the way back. Only
 * transforms and opacity move, which the graphics card handles; a blur on the full-screen
 * map, or scaling the 3D canvas, would be redrawn on every frame and stutter.
 */
export function tilt(map: HTMLElement, scene: HTMLElement, open: boolean): Promise<void> {
  if (still()) return Promise.resolve();
  const flat = { rotationX: 0, scale: 1 };
  const tilted = { rotationX: 38, scale: 1.12 };
  gsap.set(map, { transformPerspective: 1200, transformOrigin: '50% 100%', willChange: 'transform' });
  gsap.set(scene, { willChange: 'opacity' });
  return new Promise((resolve) => {
    gsap.timeline({
      onComplete: () => {
        gsap.set(map, { clearProps: 'transform,willChange' });
        gsap.set(scene, { clearProps: 'opacity,willChange' });
        resolve();
      },
    })
      .fromTo(map, open ? flat : tilted, { ...(open ? tilted : flat), duration: open ? 0.7 : 0.55, ease: open ? 'power2.inOut' : 'power3.out' }, 0)
      .fromTo(scene, { opacity: open ? 0 : 1 }, { opacity: open ? 1 : 0, duration: open ? 0.5 : 0.3, ease: 'power2.out' }, open ? 0.2 : 0);
  });
}

/** Fades its element in when it first appears. */
@Directive({ selector: '[appEnter]' })
export class Enter {
  /** Seconds to wait before appearing, to stagger neighbours. */
  readonly appEnter = input(0, { transform: (value: string | number) => Number(value) || 0 });

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => enter(element, this.appEnter()));
  }
}
