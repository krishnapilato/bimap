import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';

/** How far the rim of a pane bends what is behind it, how wide the rim is, and how much the middle blurs, for what is read on it. */
const BEND = 48;
const RIM = 12;
const BLUR = 9;
const SVG = 'http://www.w3.org/2000/svg';

let made = 0;

/** The panes on the page, each with the angle its reflection has: one light goes round them all. */
const panes = new Map<HTMLElement, number>();
let pointer: PointerEvent | null = null;

function shine(): void {
  if (!pointer) return;
  const { clientX, clientY } = pointer;
  pointer = null;
  for (const [pane, before] of panes) {
    const { left, top, width, height } = pane.getBoundingClientRect();
    if (!width) continue;
    const [x, y] = [clientX - left - width / 2, clientY - top - height / 2];
    const towards = Math.atan2(y, x) * 180 / Math.PI;
    // The short way round, or the reflection would spin.
    const angle = before + ((towards - before) % 360 + 540) % 360 - 180;
    panes.set(pane, angle);
    pane.style.setProperty('--shine', `${angle.toFixed(1)}deg`);
    // Where the pointer is inside the pane, from -1 to 1: a pressed pane gives that way.
    pane.style.setProperty('--pull-x', Math.max(-1, Math.min(1, x / width * 2)).toFixed(2));
    pane.style.setProperty('--pull-y', Math.max(-1, Math.min(1, y / height * 2)).toFixed(2));
  }
}

function follow(event: PointerEvent): void {
  if (!pointer) requestAnimationFrame(shine);
  pointer = event;
}

const drawing = (width: number, height: number, inside: string) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="${SVG}" width="${width}" height="${height}">${inside}</svg>`);

/** The two pictures of a pane: how each point moves (red for across, green for down, grey for still), and its middle, which is out of focus. */
function pictures(width: number, height: number, radius: number): [bends: string, middle: string] {
  const all = `d="M0 0h${width}v${height}H0z"`;
  const inner = `x="${RIM / 2}" y="${RIM / 2}" width="${Math.max(0, width - RIM)}" height="${Math.max(0, height - RIM)}" rx="${radius}" style="filter:blur(${RIM / 3}px)"`;
  return [
    drawing(width, height, `<linearGradient id="x"><stop stop-color="#f00"/><stop offset="1"/></linearGradient><linearGradient id="y" x2="0" y2="1"><stop stop-color="#0f0"/><stop offset="1"/></linearGradient>
      <path fill="url(#x)" ${all}/><path fill="url(#y)" style="mix-blend-mode:screen" ${all}/><rect fill="#808080" ${inner}/>`),
    drawing(width, height, `<rect ${inner}/>`),
  ];
}

/** Makes a pane of clear glass: its rim bends the map like a lens, and its reflection follows the pointer. Returns what undoes it. */
export function lens(pane: HTMLElement): () => void {
  pane.classList.add('glass', 'lens');
  if (!panes.size) addEventListener('pointermove', follow, { passive: true });
  panes.set(pane, 225);
  const forget = () => {
    panes.delete(pane);
    if (!panes.size) removeEventListener('pointermove', follow);
  };
  // Only Chromium bends a backdrop: elsewhere the glass only blurs it.
  if (!('userAgentData' in navigator)) return forget;
  const id = `lens-${++made}`;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'lens-maker');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<filter id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feImage x="0" y="0" preserveAspectRatio="none" result="bends"/><feImage x="0" y="0" preserveAspectRatio="none" result="middle"/>
    <feDisplacementMap in="SourceGraphic" in2="bends" scale="${BEND}" xChannelSelector="R" yChannelSelector="G" result="rim"/>
    <feGaussianBlur in="SourceGraphic" stdDeviation="${BLUR}"/><feComposite in2="middle" operator="in" result="soft"/><feMerge><feMergeNode in="rim"/><feMergeNode in="soft"/></feMerge></filter>`;
  document.body.append(svg);
  const images = svg.querySelectorAll('feImage');
  const fit = new ResizeObserver(() => {
    const { offsetWidth: width, offsetHeight: height } = pane;
    if (!width || !height) return;
    const drawn = pictures(width, height, Math.min(parseFloat(getComputedStyle(pane).borderRadius) || 0, height / 2));
    for (const [turn, image] of images.entries()) {
      image.setAttribute('width', `${width}`);
      image.setAttribute('height', `${height}`);
      image.setAttribute('href', drawn[turn] ?? '');
    }
    pane.style.setProperty('--lens', `url(#${id})`);
  });
  fit.observe(pane);
  return () => { forget(); fit.disconnect(); svg.remove(); };
}

@Directive({ selector: '[appLens]' })
export class Lens {
  constructor() {
    inject(DestroyRef).onDestroy(lens(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement));
  }
}
