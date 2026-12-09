/** Where floating cards may go, worked out without the DOM so every rule can be tested alone. */

export type Edge = 'start' | 'end' | null;
/** The edges a card sticks to, if any, as the container changes size. */
export interface Dock { x: Edge; y: Edge }
export interface Point { x: number; y: number }
interface Size { width: number; height: number }
export interface Box { left: number; top: number; right: number; bottom: number }
/** A card of some size inside a container of some size. */
export interface Frame { container: Size; card: Size }

/** The gap kept between a card and the container's edges. */
export const MARGIN = 12;
/** A card let go this close to an edge sticks to it. */
const SNAP = 24;
export const LOOSE: Dock = { x: null, y: null };

function limits({ container, card }: Frame): { maxX: number; maxY: number } {
  return {
    maxX: Math.max(MARGIN, container.width - card.width - MARGIN),
    maxY: Math.max(MARGIN, container.height - card.height - MARGIN),
  };
}

/** Keeps a card's top-left corner where the whole card stays inside the margins. */
export function clamp({ x, y }: Point, frame: Frame): Point {
  const { maxX, maxY } = limits(frame);
  return { x: Math.min(Math.max(x, MARGIN), maxX), y: Math.min(Math.max(y, MARGIN), maxY) };
}

/** A docked card is held against its edges; on a loose axis it stays where it was put. */
export function docked(point: Point, dock: Dock, frame: Frame): Point {
  const { maxX, maxY } = limits(frame);
  const at = (edge: Edge, value: number, max: number) => {
    if (edge === 'start') return MARGIN;
    return edge === 'end' ? max : value;
  };
  return { x: at(dock.x, point.x, maxX), y: at(dock.y, point.y, maxY) };
}

/** The edges a card let go at `point` is close enough to stick to. */
export function edgesNear(point: Point, frame: Frame): Dock {
  const { maxX, maxY } = limits(frame);
  const edge = (value: number, max: number): Edge => {
    if (value <= MARGIN + SNAP) return 'start';
    return value >= max - SNAP ? 'end' : null;
  };
  return { x: edge(point.x, maxX), y: edge(point.y, maxY) };
}

/** The nearest spot to `wanted` where the card covers no obstacle, or `wanted` itself if there is none. */
export function freeSpot(wanted: Point, frame: Frame, obstacles: readonly Box[]): Point {
  const { width, height } = frame.card;
  const covered = ({ x, y }: Point) => obstacles.filter((box) => x < box.right && x + width > box.left && y < box.bottom && y + height > box.top);
  const distance = ({ x, y }: Point) => Math.hypot(x - wanted.x, y - wanted.y);
  // Try the spot itself, then just beside each obstacle it covers, a few times over.
  let spots = [wanted];
  for (let round = 0; round < 3; round++) {
    const [best] = spots.filter((spot) => covered(spot).length === 0).sort((a, b) => distance(a) - distance(b));
    if (best) return best;
    spots = spots.flatMap((spot) => covered(spot).flatMap((box) => [
      { x: box.left - width, y: spot.y },
      { x: box.right, y: spot.y },
      { x: spot.x, y: box.top - height },
      { x: spot.x, y: box.bottom },
    ])).map((spot) => clamp(spot, frame));
  }
  return wanted;
}

/** Where a card shows for where it was put: held to its edges, inside the margins and clear of obstacles. */
export function place(wanted: Point, dock: Dock, frame: Frame, obstacles: readonly Box[]): Point {
  const { x, y } = freeSpot(clamp(docked(wanted, dock, frame), frame), frame, obstacles);
  return { x: Math.round(x), y: Math.round(y) };
}

/** A free side narrower than this is no better than the middle. */
const MIN_CLEAR = 120;

/**
 * How far from the middle of `view` a place should land so that no card covers it: the
 * middle of the wider side left or right of the card over the middle, or no shift at all.
 */
export function clearShift(view: Box, cards: readonly Box[]): Point {
  const x = (view.left + view.right) / 2;
  const y = (view.top + view.bottom) / 2;
  const card = cards.find((box) => box.left <= x && box.right >= x && box.top <= y && box.bottom >= y);
  if (!card) return { x: 0, y: 0 };
  const left = card.left - view.left;
  const right = view.right - card.right;
  if (Math.max(left, right) < MIN_CLEAR) return { x: 0, y: 0 };
  const target = left > right ? view.left + left / 2 : card.right + right / 2;
  return { x: Math.round(target - x), y: 0 };
}

/** Where a card stays until the user moves it: centered, but never higher than `top`. */
export function home({ container, card }: Frame, top: number): Point {
  return { x: (container.width - card.width) / 2, y: Math.max(top, (container.height - card.height) / 2) };
}
