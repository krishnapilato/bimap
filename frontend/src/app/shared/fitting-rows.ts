import { computed, Signal, signal } from '@angular/core';

/** The browser tab's height, followed as it changes. */
const height = signal(innerHeight);
addEventListener('resize', () => height.set(innerHeight));

/** What a window leaves clear above and below it, and how tall it grows on a tall screen. */
const CLEAR = 124;
const TALLEST = 780;

/** How many rows of a list show without scrolling, given the height the rest of its window takes. */
export function fittingRows(row: number, rest: number): Signal<number> {
  return computed(() => Math.max(3, Math.floor((Math.min(height() - CLEAR, TALLEST) - rest) / row)));
}
