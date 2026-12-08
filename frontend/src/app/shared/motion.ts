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

/**
 * Folds an element away to nothing and hides it; resolves when it has gone. It is hidden
 * before its size is released, so it never flashes back at full height.
 */
export function collapse(element: HTMLElement): Promise<void> {
  gsap.killTweensOf(element);
  if (still()) {
    element.hidden = true;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    // No scrollbar while the height changes, or the content reflows on every frame.
    gsap.set(element, { overflow: 'hidden', height: element.offsetHeight });
    gsap.to(element, { height: 0, autoAlpha: 0, paddingTop: 0, paddingBottom: 0, duration: 0.28, ease: 'power2.inOut', onComplete: () => {
      element.hidden = true;
      gsap.set(element, { clearProps: 'height,opacity,visibility,paddingTop,paddingBottom,overflow' });
      resolve();
    } });
  });
}

/** Shows an element and unfolds it from nothing to its natural height; resolves when open. */
export function expand(element: HTMLElement): Promise<void> {
  gsap.killTweensOf(element);
  element.hidden = false;
  if (still()) return Promise.resolve();
  const { paddingTop, paddingBottom } = getComputedStyle(element);
  return new Promise((resolve) => {
    gsap.fromTo(element, { height: 0, autoAlpha: 0, paddingTop: 0, paddingBottom: 0, overflow: 'hidden' }, {
      height: 'auto', autoAlpha: 1, paddingTop, paddingBottom, duration: 0.32, ease: 'power2.inOut',
      clearProps: 'height,opacity,visibility,paddingTop,paddingBottom,overflow', onComplete: () => resolve(),
    });
  });
}

/**
 * Glides an element from its previous width to the width it now has, then hands the
 * width back to the given CSS value so bindings keep control of it.
 */
export function stretch(element: HTMLElement, fromPx: number, value: string): void {
  const toPx = element.offsetWidth;
  if (still() || !fromPx || fromPx === toPx) return;
  gsap.fromTo(element, { width: fromPx }, { width: toPx, duration: 0.4, ease: EASE, onComplete: () => { element.style.width = value; } });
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

/** Tweens a number, for things that are not elements such as map layers; returns a stop function. */
export function fade(from: number, to: number, update: (value: number) => void, done: () => void): () => void {
  if (still()) {
    update(to);
    done();
    return () => undefined;
  }
  const state = { value: from };
  const tween = gsap.to(state, { value: to, duration: 0.6, ease: 'power2.inOut', onUpdate: () => update(state.value), onComplete: done });
  return () => { tween.kill(); };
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
