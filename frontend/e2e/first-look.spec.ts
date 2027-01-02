import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const search = (page: Page) => page.getByLabel('Search', { exact: true });
const card = (page: Page) => page.locator('app-floating-card > div');
/** With motion, as most people have it. */
const moving = (page: Page) => page.emulateMedia({ reducedMotion: 'no-preference' });

test('starts from the landing page with the chosen function at hand', async ({ page }) => {
  const start = page.getByRole('navigation', { name: 'Start with' });
  await page.goto('/');
  await start.getByRole('link', { name: 'Search a place' }).click();
  await expect(search(page)).toBeFocused();

  await page.goto('/');
  await start.getByRole('link', { name: 'Draw an area' }).click();
  await expect(page.locator('.button-container.active')).toBeVisible();
  await page.mouse.click(300, 250);
  await page.mouse.click(700, 650);
  await expect(page.getByRole('region', { name: 'Heritage in this area' })).toBeVisible();

  await page.goto('/');
  await start.getByRole('link', { name: 'Check your list' }).click();
  await expect(page.getByRole('heading', { name: 'Check your places', level: 2 })).toBeVisible();
});

test('keeps the years of the filter sensible, in order and before Christ', async ({ page }) => {
  // The sample has no year before Christ: the whole catalogue goes back two million years.
  await page.route(/\/catalogue$/, async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, json: { ...await answer.json() as object, years: { oldest: -2_000_000, newest: 2026 } } });
  });
  await page.goto('/#/explore');
  await page.getByRole('button', { name: 'Filters' }).click();
  const from = page.getByRole('spinbutton', { name: 'From year' });
  const to = page.getByRole('spinbutton', { name: 'To year' });
  await from.press('ArrowUp');
  await expect(from).toHaveValue('1500');
  await from.press('ArrowUp');
  await expect(from).toHaveValue('1550');
  await to.fill('9999');
  await to.press('Tab');
  await expect(to).toHaveValue('2026');
  await expect(page.getByRole('button', { name: 'Remove 1550 – 2026' })).toBeVisible();

  await to.fill('1200');
  await to.press('Tab');
  await expect(from).toHaveValue('1200');
  await expect(to).toHaveValue('1550');

  const asked = page.waitForRequest(/\/assets\?.*from=-5\b/);
  await from.fill('-5');
  await from.press('Tab');
  await asked;
  await expect(from).toHaveValue('5 BC');
  await expect(page.getByRole('button', { name: 'Remove 5 BC – 1550' })).toBeVisible();

  await from.fill('abc');
  await from.press('Tab');
  await to.fill('');
  await to.press('Tab');
  await expect(page.getByRole('button', { name: 'Filters', exact: true })).toBeVisible();
});

test('offers real examples to search for, until the field is clicked', async ({ page }) => {
  await page.clock.install();
  await moving(page);
  await page.goto('/#/explore');
  await expect(search(page)).toHaveAttribute('placeholder', 'Search Duomo di Milano');
  // Letter by letter, until the next one begins: the page notes each, as a slow computer would miss some from here.
  await search(page).evaluate((field) => {
    const written: string[] = [];
    Object.assign(globalThis, { written });
    new MutationObserver(() => written.push(field.getAttribute('placeholder') ?? '')).observe(field, { attributeFilter: ['placeholder'] });
  });
  let written: string[] = [];
  for (let step = 0; step < 100 && !written.includes('Search Pav'); step++) {
    await page.clock.runFor(50);
    written = await page.evaluate(() => (globalThis as unknown as { written: string[] }).written);
  }
  expect(written).toEqual(expect.arrayContaining(['Search Duomo', 'Search P', 'Search Pav']));
  // Used halfway through a word, it leaves the word whole.
  await search(page).click();
  const kept = await search(page).getAttribute('placeholder') ?? '';
  expect(kept).toBe('Search Pavia');
  await page.clock.runFor(20_000);
  await expect(search(page)).toHaveAttribute('placeholder', kept);
});

test('says what a pin is before it is opened', async ({ page }) => {
  await page.goto('/#/explore');
  await search(page).fill('provveditore');
  const pin = page.getByRole('region', { name: 'Map' }).getByRole('button', { name: 'Palazzo del Provveditore Generale' });
  await pin.hover();
  const about = page.locator('.pin-card');
  await expect(about).toContainText('Palazzo del Provveditore Generale');
  await expect(about).toContainText('Palmanova');
  // The browser's own label stays away, and so does the app's.
  await expect(page.locator('app-tips')).toBeHidden();
  await pin.click();
  await expect(page.getByRole('region', { name: 'Record' })).toBeVisible();
});

test('takes the size its corner is pulled to, and keeps it', async ({ page }) => {
  await page.goto('/#/explore');
  const rows = page.getByRole('table', { name: 'Results' }).getByRole('button');
  await expect(rows).toHaveCount(8);
  const before = await card(page).boundingBox();
  const corner = await page.getByRole('button', { name: 'Resize Explore' }).boundingBox();
  if (!before || !corner) throw new Error('no window');
  const [x, y] = [corner.x + corner.width / 2, corner.y + corner.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 200, y - 130, { steps: 5 });
  await page.mouse.up();
  const width = async () => Math.round((await card(page).boundingBox())?.width ?? 0);
  await expect.poll(width).toBe(Math.round(before.width) + 200);
  await expect(rows).toHaveCount(5);
  await page.reload();
  await expect.poll(width).toBe(Math.round(before.width) + 200);
  await page.keyboard.press('l');
  await expect.poll(width).toBe(Math.round(before.width));
  await expect(rows).toHaveCount(8);
});

test('names every tool of the map at once, beside them all', async ({ page }) => {
  await page.goto('/#/explore');
  const tools = page.getByRole('group', { name: 'Map tools' });
  const column = await tools.boundingBox();
  // What changes a shape comes with the first one.
  await expect(tools.getByRole('button', { name: 'Draw a rectangle' })).toBeVisible();
  await expect(tools.getByRole('button', { name: 'Erase a shape' })).toBeHidden();
  await tools.getByRole('button', { name: 'Draw a rectangle' }).click();
  await page.mouse.click(300, 250);
  await page.mouse.click(700, 650);
  const names = ['Search the catalogue', 'Check a list of places', 'Draw a polygon', 'Draw a rectangle', 'Draw a circle', 'Edit a shape', 'Move a shape', 'Erase a shape', 'Layers', 'Switch to 3D', 'Street View', 'Zoom in', 'Zoom out'];
  await expect(tools.getByRole('button')).toHaveCount(names.length);
  for (const name of names) {
    const tool = tools.getByRole('button', { name, exact: true });
    await tool.hover();
    await expect(page.locator('app-tips')).toBeVisible({ timeout: 300 });
    const [tip, button] = [await page.locator('app-tips').boundingBox(), await tool.boundingBox()];
    if (!tip || !button || !column) throw new Error(name);
    expect(tip.x).toBeGreaterThan(column.x + column.width);
    expect(Math.abs(tip.y + tip.height / 2 - button.y - button.height / 2)).toBeLessThan(2);
  }
});

test('opens every panel whole inside the tab, also in a low one', async ({ page }) => {
  await page.goto('/#/explore');
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
  for (const height of [900, 500]) {
    await page.setViewportSize({ width: 1280, height });
    for (const [button, panel] of [['Layers', 'Map layers'], ['Shortcuts', 'Keyboard shortcuts'], ['Filters', 'Filters'], ['Download', 'Download']] as const) {
      await page.getByRole('button', { name: button }).first().click();
      await expect(page.locator(`section[aria-label="${panel}"], [popover][aria-label="${panel}"]`)).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
    }
  }
});

test('wears glass that bends the map and sends the choice across it', async ({ page }) => {
  await moving(page);
  await page.goto('/#/explore');
  const pane = page.locator('.map-tools .lens').first();
  await expect(pane).toHaveCSS('backdrop-filter', /url\("#lens-\d+"\)/);
  await page.mouse.move(200, 400);
  const before = await pane.evaluate((glass) => glass.style.getPropertyValue('--shine'));
  await page.mouse.move(600, 30);
  await expect.poll(() => pane.evaluate((glass) => glass.style.getPropertyValue('--shine'))).not.toBe(before);

  await page.getByRole('button', { name: 'Filters' }).click();
  const kinds = page.getByRole('group', { name: 'Kind of record' });
  const all = kinds.getByRole('button', { name: 'All', exact: true });
  await all.click();
  const apart = () => kinds.evaluate((group) => {
    const last = group.querySelector<HTMLElement>('button:last-child');
    return Math.abs(parseFloat(getComputedStyle(group, '::before').left) - (last?.offsetLeft ?? NaN));
  });
  await expect.poll(apart).toBeLessThan(2);
});

test('carries the window softly after the hand, and leaves it where it was let go', async ({ page }) => {
  await moving(page);
  await page.goto('/#/explore');
  const card = page.locator('app-floating-card .glass').first();
  const heading = page.getByRole('heading', { name: 'Explore', level: 2 });
  // Once it has arrived: until then its title is still on the way.
  await heading.hover({ position: { x: 20, y: 10 } });
  const title = await heading.boundingBox();
  if (!title) throw new Error('No window');
  await page.mouse.down();
  await page.mouse.move(title.x - 200, title.y + 60, { steps: 4 });
  await expect(card).toHaveAttribute('style', /matrix\(/);
  await page.mouse.up();
  await expect(card).not.toHaveAttribute('style', /transform/);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('bimap-card-position:/explore') ?? '{}') as { x?: number });
  await expect.poll(async () => Math.abs((await card.boundingBox())?.x ?? NaN) - (kept.x ?? NaN)).toBeLessThan(1);
});

test('keeps the window 15 pixels from every side of the tab, however hard it is thrown', async ({ page }) => {
  await moving(page);
  // Short enough to have room above and below.
  await page.addInitScript(() => {
    localStorage.setItem('bimap-card-position:/explore', JSON.stringify({ x: 400, y: 120 }));
    localStorage.setItem('bimap-card-size:/explore', JSON.stringify({ width: 500, height: 560 }));
  });
  await page.goto('/#/explore');
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
  const glass = page.locator('app-floating-card .glass').first();
  const title = page.getByRole('heading', { name: 'Explore', level: 2 });
  for (const [x, y] of [[0, 0], [1439, 0], [1439, 899], [0, 899]] as const) {
    await title.hover({ position: { x: 100, y: 10 } });
    await page.mouse.down();
    // The nearest it is drawn to any side, from now until it rests: read after each step of its spring, as the screen shows it.
    await glass.evaluate((element) => {
      const seen = { closest: Infinity };
      Object.assign(globalThis, { seen });
      new MutationObserver(() => {
        const { left, top, right, bottom } = element.getBoundingClientRect();
        seen.closest = Math.min(seen.closest, left, top, innerWidth - right, innerHeight - bottom);
      }).observe(element, { attributeFilter: ['style'] });
    });
    await page.mouse.move(x, y, { steps: 5 });
    await page.mouse.up();
    await expect(glass).not.toHaveAttribute('style', /transform/);
    expect(await page.evaluate(() => (globalThis as unknown as { seen: { closest: number } }).seen.closest)).toBeGreaterThan(14);
    const box = await glass.boundingBox();
    if (!box) throw new Error('No window');
    expect(x ? 1440 - box.x - box.width : box.x).toBeCloseTo(15, 0);
    expect(y ? 900 - box.y - box.height : box.y).toBeCloseTo(15, 0);
  }
});

test('shows before a press what it does: a bubble opens, a window goes to its menu item', async ({ page }) => {
  await moving(page);
  await page.goto('/#/explore');
  const bubble = page.locator('.leaflet-marker-icon:has(> .opens)').first();
  await expect(bubble).toHaveCSS('cursor', 'zoom-in');
  await expect(bubble).toHaveAccessibleName(/records: zoom in/);
  await page.getByRole('button', { name: 'Close Explore' }).hover();
  await expect(page.getByRole('link', { name: 'Explore' }).locator('ng-icon')).toHaveCSS('animation-name', 'calls');
});

test('names everyone whose data the map can show, whatever layers are on', async ({ page }) => {
  await page.goto('/#/explore');
  const credits = page.locator('.leaflet-control-attribution');
  for (const name of ['ICCD', 'OpenStreetMap', 'ISTAT', 'MiC']) await expect(credits.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(credits.getByRole('img', { name: 'Google' })).toBeVisible();
  const before = await credits.innerHTML();
  await page.keyboard.press('b');
  await page.getByLabel(/Regions/).check();
  expect(await credits.innerHTML()).toBe(before);
});

test.describe('the demonstration', () => {
  const scene = (page: Page) => page.locator('.demo-scene');

  /** A map never opened before, with many records in one place. */
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => { localStorage.removeItem('bimap-map-view'); });
    await page.route(/\/assets\/map\?/, (route) => {
      const [west = 0, south = 0, east = 0, north = 0] = (new URL(route.request().url()).searchParams.get('bbox') ?? '').split(',').map(Number);
      const [lon, lat] = [(west + east) / 2, (south + north) / 2];
      return route.fulfill({ json: [{ lon, lat, count: 454, west: lon - 0.001, south: lat - 0.001, east: lon + 0.001, north: lat + 0.001, ref: 'a', name: 'A', category: 'B' }], headers: { 'access-control-allow-origin': '*' } });
    });
    await page.route(/\/assets\?.*area=/, (route) => route.fulfill({ json: { total: 454, items: [] }, headers: { 'access-control-allow-origin': '*' } }));
  });

  test('plays at the first visit only, and leaves nothing behind', async ({ page }) => {
    await moving(page);
    await page.goto('/#/explore');
    await expect(scene(page)).toBeVisible();
    await expect(page.getByText('454 records here')).toBeVisible();
    await expect(page.locator('.is-lit')).not.toHaveCount(0);
    await expect(page.locator('app-demo')).toHaveCount(0);
    await expect(page.locator('.is-lit')).toHaveCount(0);

    await page.reload();
    await expect(page.locator('.asset-cluster')).not.toHaveCount(0);
    await expect(page.locator('app-demo')).toHaveCount(0);
  });

  for (const [name, act] of Object.entries({
    'a movement': (page: Page) => page.mouse.move(400, 400, { steps: 2 }),
    'a click': (page: Page) => page.mouse.click(400, 400),
    'a key': (page: Page) => page.keyboard.press('Tab'),
  })) {
    test(`ends at once with ${name}`, async ({ page }) => {
      await moving(page);
      await page.goto('/#/explore');
      await expect(scene(page)).toBeVisible();
      await act(page);
      await expect(page.locator('app-demo')).toHaveCount(0, { timeout: 300 });
    });
  }

  test('does not play when the system asks for no motion', async ({ page }) => {
    await page.goto('/#/explore');
    await expect(page.locator('.asset-cluster')).not.toHaveCount(0);
    await expect(page.locator('app-demo')).toHaveCount(0);
  });
});
