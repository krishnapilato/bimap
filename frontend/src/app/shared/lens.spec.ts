import { lens } from './lens';

describe('lens', () => {
  it('turns its reflection towards the pointer the short way round, until it is undone', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => { queueMicrotask(() => { frame(0); }); return 0; });
    const pane = document.createElement('div');
    vi.spyOn(pane, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 40, 40));
    const undo = lens(pane);
    const shine = async (clientX: number, clientY: number) => {
      dispatchEvent(Object.assign(new Event('pointermove'), { clientX, clientY }));
      await Promise.resolve();
      return pane.style.getPropertyValue('--shine');
    };
    expect(pane.className).toBe('glass lens');
    expect(await shine(120, 0)).toBe('270.0deg');
    // To the right: 90 degrees on, not 270 back.
    expect(await shine(300, 120)).toBe('360.0deg');
    expect(pane.style.getPropertyValue('--pull-x')).toBe('1.00');
    undo();
    expect(await shine(120, 300)).toBe('360.0deg');
  });
});
