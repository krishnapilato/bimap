import { Directive, effect, ElementRef, inject, input } from '@angular/core';
import { run } from './motion';

/** Shows a number and, when it changes, runs to the new one. Screen readers get the final value elsewhere. */
@Directive({ selector: '[appCountUp]' })
export class CountUp {
  readonly appCountUp = input.required<number>();

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let shown = 0;
    effect((onCleanup) => {
      const stop = run(shown, this.appCountUp(), (value) => {
        shown = Math.round(value);
        element.textContent = shown.toLocaleString('en');
      });
      onCleanup(stop);
    });
  }
}
