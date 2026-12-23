/** Animations are skipped when the system asks for reduced motion. */
export function still(): boolean {
  // jsdom, used by the unit tests, has no matchMedia.
  const query = (globalThis as { matchMedia?: typeof matchMedia }).matchMedia;
  return typeof query === 'function' && query('(prefers-reduced-motion: reduce)').matches;
}
