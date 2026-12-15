import { Component } from '@angular/core';

/** One arch lying on its side, from its left end: the letter's bowls and the contour lines inside them. */
const arch = (middle: number, radius: number, length: number) => `M15 ${middle - radius}h${length}a${radius} ${radius} 0 0 1 0 ${2 * radius}h-${length}`;

/**
 * BiMap's logo: a portico of two arches turned into a B. The arches nest like the contour
 * lines of a map, and the amber dot is the place just found. The lines draw themselves once.
 * The favicon is the same mark with fewer lines, so it stays clear at 16 pixels.
 */
@Component({
  selector: 'app-logo',
  host: { class: 'inline-flex items-center gap-2.5 text-3xl font-semibold tracking-tight' },
  template: `
    <svg class="h-14 w-auto" viewBox="12 6 38 52" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true">
      @for (line of lines; track line) {
        <path [attr.d]="line" pathLength="1" class="motion-safe:animate-draw" [style.animation-delay.ms]="$index * 90" />
      }
      <circle cx="33" cy="43.5" r="3.4" stroke="none" class="origin-center fill-lit transform-fill motion-safe:animate-drop" />
    </svg>
    BiMap
  `,
})
export class Logo {
  protected readonly lines = [arch(20.5, 11.5, 14), arch(43.5, 11.5, 18), arch(20.5, 7, 14), arch(43.5, 7, 18), arch(20.5, 2.5, 14)];
}
