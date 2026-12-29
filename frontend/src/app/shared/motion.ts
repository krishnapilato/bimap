import { afterNextRender, Directive, ElementRef, inject, input } from '@angular/core';
import { gsap } from 'gsap';
import { still } from './still';

const EASE = 'power3.out';

/** Fades an element in while it rises and settles into place. It is never hidden, so it can take the focus at once. */
export function enter(element: Element, delay = 0): void {
  if (still()) return;
  gsap.fromTo(element, { opacity: 0, y: 14, scale: 0.98 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, delay, ease: EASE, clearProps: 'opacity,transform' });
}

/** Runs a number to another value, calling `show` along the way; returns how to stop it. Nothing and something are never mixed: to or from 0 it jumps. */
export function run(from: number, to: number, show: (value: number) => void): () => void {
  if (still() || from === to || !from || !to) {
    show(to);
    return () => { /* Nothing is running. */ };
  }
  const moving = { value: from };
  const tween = gsap.to(moving, { value: to, duration: 0.25, ease: EASE, onUpdate: () => show(moving.value) });
  return () => { tween.kill(); };
}

const STRETCH = 0.4;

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
