import { clamp, docked, edgesNear, Frame, freeSpot, home, LOOSE, place } from './card-geometry';

const frame: Frame = { container: { width: 1000, height: 800 }, card: { width: 300, height: 200 } };

describe('Card geometry', () => {
  it('keeps a card inside the margins', () => {
    expect(clamp({ x: -50, y: 5000 }, frame)).toEqual({ x: 12, y: 588 });
  });

  it('holds a docked card against its edges as the container changes', () => {
    const wider = { ...frame, container: { width: 1400, height: 800 } };
    expect(docked({ x: 500, y: 300 }, { x: 'end', y: null }, wider)).toEqual({ x: 1088, y: 300 });
    expect(docked({ x: 500, y: 300 }, { x: 'start', y: 'end' }, frame)).toEqual({ x: 12, y: 588 });
  });

  it('sticks only to edges a card is let go close to', () => {
    expect(edgesNear({ x: 20, y: 300 }, frame)).toEqual({ x: 'start', y: null });
    expect(edgesNear({ x: 400, y: 580 }, frame)).toEqual({ x: null, y: 'end' });
    expect(edgesNear({ x: 400, y: 300 }, frame)).toEqual(LOOSE);
  });

  it('moves a card just clear of an obstacle it would cover', () => {
    const zoom = { left: 0, top: 0, right: 60, bottom: 100 };
    expect(freeSpot({ x: 12, y: 12 }, frame, [zoom])).toEqual({ x: 60, y: 12 });
    expect(freeSpot({ x: 400, y: 300 }, frame, [zoom])).toEqual({ x: 400, y: 300 });
  });

  it('keeps an unmoved card centered, below the toolbar', () => {
    expect(home(frame, 72)).toEqual({ x: 350, y: 300 });
    const wide = { ...frame, card: { width: 990, height: 700 } };
    expect(home(wide, 72)).toEqual({ x: 5, y: 72 });
    expect(place(home(wide, 72), LOOSE, wide, [])).toEqual({ x: 12, y: 72 });
    expect(place({ x: 349.6, y: 300.4 }, LOOSE, frame, [])).toEqual({ x: 350, y: 300 });
  });
});
