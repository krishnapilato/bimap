import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, PALMANOVA, test } from './fixtures';

test.beforeEach(async ({ page }) => { await page.goto('/#/explore'); });

test('finds a record, shows it and shares its address', async ({ page }) => {
  await page.getByLabel('Search', { exact: true }).fill('provveditore');
  const results = page.getByRole('table', { name: 'Results' });
  await expect(results.getByRole('button')).toHaveCount(1);
  await results.getByRole('button', { name: /Palazzo del Provveditore Generale/ }).click();

  const record = page.getByRole('region', { name: 'Record' });
  await expect(record.getByRole('heading', { name: 'Palazzo del Provveditore Generale' })).toBeVisible();
  await expect(record.getByText('Palmanova (UD)')).toBeVisible();
  await expect(record.getByRole('region', { name: 'Position' })).toBeVisible();
  await expect(record.getByRole('link', { name: 'Official record' })).toHaveAttribute('href', /catalogo\.beniculturali\.it/);

  await page.reload();
  await expect(record.getByRole('heading', { name: 'Palazzo del Provveditore Generale' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to results' }).click();
  await expect(record).toBeHidden();
  await expect(page).not.toHaveURL(/record=/);
});

test('lists what the map shows, or all of Italy', async ({ page }) => {
  await page.getByLabel('Search', { exact: true }).fill('cattedrale');
  await expect(page.getByText('Here the catalogue does not know')).toBeVisible();
  await page.getByRole('button', { name: 'Search all of Italy' }).click();
  await expect(page.getByRole('button', { name: /Cattedrale di S. Bartolomeo/ })).toBeVisible();
});

test('gives the map its place even before the stylesheet comes', async ({ page }) => {
  await page.route(/styles[^/]*\.css/, (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('region', { name: 'Map', exact: true })).toHaveCSS('height', '900px');
});

test('never scrolls a window, whatever the height of the tab', async ({ page }) => {
  for (const height of [620, 768, 1080]) {
    await page.setViewportSize({ width: 1440, height });
    await expect(page.getByRole('table', { name: 'Results' }).getByRole('button')).not.toHaveCount(0);
    await expect.poll(() => page.locator('app-floating-card').evaluate((card) =>
      [...card.querySelectorAll('div')].some((box) => getComputedStyle(box).overflowY === 'auto' && box.scrollHeight > box.clientHeight))).toBe(false);
  }
});

test('shows a record on the map, then its list again', async ({ page }) => {
  const rows = page.getByRole('table', { name: 'Results' }).getByRole('button');
  await expect(rows).not.toHaveCount(0);
  const before = await rows.count();
  await rows.nth(2).click();
  await expect(page.getByRole('region', { name: 'Record' })).toBeVisible();
  await expect(page.locator('.asset-pin.is-lit')).toBeInViewport();
  await expect(rows).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to results' }).click();
  await expect(rows).toHaveCount(before);
});

test('opens a shared record where it is, even if the window had been closed', async ({ page }) => {
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await expect(page.getByRole('table', { name: 'Results' })).toBeHidden();
  await page.goto('/#/explore?record=1495106111381-geometry-1');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Caserma Challant' })).toBeVisible();
  await expect(page.locator('.leaflet-marker-pane').getByLabel('Caserma Challant')).toBeInViewport();
  // Without a Google key the 3D view offers Google Maps at its camera, which must be the record.
  await page.getByRole('button', { name: 'Switch to 3D' }).click();
  await expect(page.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute('href', /@45\.7388\d*,7\.3164/);
});

test('says over the map that a view cannot load, and leaves everything as it was', async ({ page }) => {
  const panel = page.locator('app-street-view-panel');
  for (const [button, title, key] of [['Switch to 3D', "The 3D view isn't set up here", 'd'], ['Street View', "Street View isn't set up here", 'p']] as const) {
    const opener = page.getByRole('button', { name: button, exact: true });
    const dialog = page.getByRole('dialog', { name: title });
    await opener.click();
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    // The tip that comes with the focus does not take the next shortcut.
    await expect(page.locator('.tip')).toBeVisible();
    await page.keyboard.press(key);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
  }
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
});

for (const [ref, says, mark] of [
  ['0600007801-0-geometry-polygon-1', 'Exact position — official ICCD outline', 'border-lit'],
  ['1100232543-geometry-point', 'Approximate position — worked out from the address', 'border-dashed'],
  ['0600157981-geometry-point-1', 'Building from OpenStreetMap — not the protected area', 'border-primary'],
  ['0600007801-1-geometry-point-1', 'Exact position — point placed by the cataloguers', 'rounded-full'],
] as const) {
  test(`says right after the name how far a position can be trusted: ${says}`, async ({ page }) => {
    await page.goto(`/#/explore?record=${ref}`);
    await page.reload();
    const record = page.getByRole('region', { name: 'Record' });
    const position = record.getByRole('region', { name: 'Position' });
    await expect(position).toContainText(says);
    await expect(position).toContainText('Catalogue of 13 Dec 2026');
    await expect(position.getByRole('link', { name: 'Official record' })).toHaveAttribute('href', /catalogo\.beniculturali\.it/);
    await expect(position.locator('[aria-hidden]').first()).toHaveClass(new RegExp(mark));
    // Nothing is read between the name and the position, and nothing moves here.
    await expect(record.locator('header:has(h3) + section')).toHaveAttribute('aria-label', 'Position');
    await expect(position).toHaveCSS('animation-name', 'none');
  });
}

test('lays out a record in order, with its figures aligned and nothing that jumps', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
  await page.evaluate(() => {
    // Where each fact stands in the window, frame by frame.
    const places: Record<string, number[]> = {};
    Object.assign(window, { places });
    // Laid out, whatever moves it for a moment: an animated box is a new origin for what it holds.
    const down = (element: Element | null): number => (element instanceof HTMLElement ? element.offsetTop + down(element.offsetParent) : 0);
    const look = () => {
      const top = down(document.querySelector('app-record-view'));
      for (const label of document.querySelectorAll('dt')) {
        const seen = (places[label.textContent] ??= []);
        const at = down(label) - top;
        if (!seen.includes(at)) seen.push(at);
      }
      requestAnimationFrame(look);
    };
    look();
  });
  await page.getByLabel('Search', { exact: true }).fill('provveditore');
  await page.getByRole('table', { name: 'Results' }).getByRole('button', { name: /Palazzo del Provveditore Generale/ }).click();
  const record = page.getByRole('region', { name: 'Record' });
  await expect(record.getByText('Coordinates')).toBeVisible();
  const labels = await record.locator('dt').allTextContents();
  expect(labels[0]).toBe('Kind');
  expect(labels.slice(-2)).toEqual(['Updated', 'Catalogued by']);
  const coordinates = record.getByText(/^45\.\d{5}, 13\.\d{5}$/);
  await expect(coordinates).toHaveCSS('font-variant-numeric', 'tabular-nums');
  // Both lists share the same two columns.
  const starts = await record.locator('dl dd').evaluateAll((values) => values.map((value) => value.getBoundingClientRect().left));
  expect(new Set(starts).size).toBeLessThanOrEqual(2);
  await page.evaluate(() => Promise.all(document.getAnimations().map(({ finished }) => finished.catch(() => null))));
  const places = await page.evaluate(() => (window as unknown as { places: Record<string, number[]> }).places);
  expect(Object.keys(places)).toContain('ICCD code');
  expect(Object.entries(places).filter(([, seen]) => seen.length > 1)).toEqual([]);
});

test('lets no text be selected, in a record either', async ({ page }) => {
  await page.getByRole('table', { name: 'Results' }).getByRole('button').first().click();
  const facts = page.getByRole('region', { name: 'Record' }).locator('dd');
  await expect(facts.last()).toBeVisible();
  for (const fact of await facts.all()) {
    await fact.click({ clickCount: 3 });
    expect(await page.evaluate(() => getSelection()?.toString())).toBe('');
  }
  await page.keyboard.press('ControlOrMeta+a');
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('');
});

test('filters, counts and turns the pages', async ({ page }) => {
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByLabel('Category').selectOption({ label: 'Fortifications' });
  await expect(page.getByRole('status').first()).toHaveText('8 records');
  await expect(page.getByRole('table', { name: 'Results' }).getByRole('button')).toHaveCount(8);
  await expect(page.getByRole('button', { name: 'Filters 1' })).toBeVisible();
  // Escape puts away the menu, not the window under it.
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Category')).toBeHidden();
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove Fortifications' }).click();
  await page.getByRole('button', { name: 'Filters' }).click();
  await expect(page.getByLabel('Category')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Clear filters' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText(/^Page 2 of \d+$/)).toBeVisible();
});

test('lists the records that share one point of the map', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('bimap-map-view', JSON.stringify({ lat: 45.8997, lng: 13.3036, zoom: 17 })); });
  await page.reload();
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Remove Objects' })).toBeVisible();
  const shared = page.getByTitle('2 records');
  await expect(shared).toHaveCount(1);
  await shared.dispatchEvent('click');
  await expect(page.getByRole('button', { name: 'Remove At one point of the map' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Results' }).getByRole('button')).toHaveCount(2);
});

test('answers what lies in a drawn area', async ({ page }) => {
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await page.locator('.leaflet-pm-icon-rectangle').click();
  await page.mouse.click(500, 250);
  await page.mouse.click(900, 650);
  const report = page.getByRole('region', { name: 'Heritage in this area' });
  await expect(report).toContainText(/\d records/);
  await report.getByRole('button').first().click();
  await expect(page.getByRole('region', { name: 'Record' })).toBeVisible();
});

test('answers what lies in an ISTAT boundary', async ({ page }) => {
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByLabel(/Municipalities/).check();
  await page.keyboard.press('Escape');
  const report = page.getByRole('region', { name: 'Heritage in this area' });
  // The boundaries are drawn on a canvas: only a click tells when they are there.
  await expect(async () => {
    await page.mouse.click(810, 460);
    await expect(report.last()).toContainText('Palmanova', { timeout: 1000 });
  }).toPass();
  await report.last().getByRole('button', { name: 'List them' }).click();
  await expect(page.getByRole('button', { name: 'Remove Palmanova' })).toBeVisible();
});

test('draws the regions after the municipalities have used their outlines', async ({ page }) => {
  await page.getByRole('button', { name: 'Close Explore' }).click();
  const regions = page.waitForResponse(/boundaries\/regions\.geojson/);
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByLabel(/Municipalities/).check();
  await regions;
  await page.getByLabel(/Municipalities/).uncheck();
  await page.getByLabel(/Regions/).check();
  await page.keyboard.press('Escape');
  await expect(async () => {
    await page.mouse.click(810, 460);
    await expect(page.getByRole('region', { name: 'Heritage in this area' }).last()).toContainText('Friuli', { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
});

test('saves the listed records', async ({ page }) => {
  await page.evaluate(() => { Reflect.deleteProperty(window, 'showSaveFilePicker'); });
  const preview = page.getByRole('dialog', { name: 'Download' });
  for (const [format, name, type] of [['CSV', 'bimap.csv', 'text/csv'], ['GeoJSON', 'bimap.geojson', 'application/geo+json']] as const) {
    const made = page.waitForResponse((response) => response.url().includes('/export?') && (response.headers()['content-type'] ?? '').startsWith(type));
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    await preview.getByRole('button', { name: format, exact: true }).click();
    await expect(preview.getByRole('button', { name: format, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(preview).toContainText('In map view');
    await expect(preview).toContainText('14 columns: ref, name, category');
    const download = page.waitForEvent('download');
    await preview.getByRole('button', { name: `Save ${format}` }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(name);
    // The file saved is the API's, byte for byte.
    expect(await readFile(await file.path())).toEqual(await (await made).body());
    await expect(preview).toBeHidden();
  }
});

test('shows a file before it is saved, and drops it on a no', async ({ page }) => {
  let downloads = 0;
  page.on('download', () => downloads++);
  await page.route(/\/export\?/, async (route) => {
    const response = await route.fetch();
    const lines = (await response.text()).split('\n');
    await route.fulfill({ response, body: `${lines.slice(0, 3).join('\n')}\n` });
  });
  const button = page.getByRole('button', { name: 'Download', exact: true });
  const preview = page.getByRole('dialog', { name: 'Download' });
  await expect(button).toBeEnabled();
  await button.focus();
  await page.keyboard.press('Enter');
  // A file the API has cut short says so.
  await expect(preview).toContainText(/2 of \d+ records/);
  await expect(preview).toContainText('The file stops at 2.');
  await page.keyboard.press('Escape');
  await expect(preview).toBeHidden();
  await expect(button).toBeFocused();
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
  await page.keyboard.press('Enter');
  await preview.getByRole('button', { name: 'Cancel' }).click();
  await expect(preview).toBeHidden();
  await page.unroute(/\/export\?/);
  await page.route(/\/export\?/, (route) => route.abort());
  await button.click();
  await expect(preview).toContainText('Cannot reach the server.');
  await expect(preview.getByRole('button', { name: 'Save CSV' })).toBeDisabled();
  expect(downloads).toBe(0);
});

test('says when the API has reached its limit for the day', async ({ page }) => {
  await page.route(/\/assets\?/, (route) => route.fulfill({ status: 429, contentType: 'application/problem+json', json: { status: 429, detail: 'BiMap has reached its limit for today. It will be back tomorrow.' } }));
  await page.getByLabel('Search', { exact: true }).fill('palazzo');
  await expect(page.getByRole('alert')).toContainText('BiMap has reached its limit for today');
});

test('says so when the catalogue does not answer', async ({ page }) => {
  await page.route(/\/assets\?/, (route) => route.abort());
  await page.getByLabel('Search', { exact: true }).fill('palazzo');
  await expect(page.getByText('The catalogue is not answering.')).toBeVisible();
  await page.unroute(/\/assets\?/);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
});

test('finds the heritage near the points of a file', async ({ page }) => {
  await page.getByRole('link', { name: 'Check places' }).click();
  const points = `name,lat,lon\nCentre,${PALMANOVA.lat},${PALMANOVA.lng}\nSea,44.5,13.0\n`;
  await page.getByLabel('File of points').setInputFiles({ name: 'points.csv', mimeType: 'text/csv', buffer: Buffer.from(points) });
  await expect(page.getByText('1 of 2 places have heritage within')).toBeVisible();
  await page.getByRole('row', { name: /Centre/ }).getByRole('button').last().click();
  await expect(page.getByRole('region', { name: 'Record' })).toBeVisible();
});

test('shows what it is for with an example', async ({ page }) => {
  await page.getByRole('link', { name: 'Check places' }).click();
  await page.getByRole('button', { name: 'Try it now' }).click();
  await expect(page.getByText(/of 80 places have heritage within/)).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByRole('heading', { name: 'Which of your places are near heritage?' })).toBeVisible();
});

test('flies to a place of the list, and keeps the list while a record is open', async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  await page.goto('/#/list');
  const places = `name,lat,lon\nPalmanova,${PALMANOVA.lat},${PALMANOVA.lng}\nPalermo,38.11,13.367\n`;
  await page.getByLabel('File of points').setInputFiles({ name: 'far.csv', mimeType: 'text/csv', buffer: Buffer.from(places) });
  const row = page.getByRole('row', { name: /Palmanova/ });
  // Out of sight in flight, or the map would stretch the dots over everything; back on landing.
  const flying = page.waitForFunction(() => {
    const dots = document.querySelector('.is-flying .leaflet-overlay-pane svg');
    return dots && getComputedStyle(dots).visibility === 'hidden';
  });
  await row.getByRole('button').first().click();
  await flying;
  await expect(page.locator('.leaflet-map-pane.is-flying')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('.leaflet-overlay-pane svg')).toBeVisible();

  await row.getByRole('button').last().click();
  await expect(page.getByRole('region', { name: 'Record' })).toBeVisible();
  await page.getByRole('link', { name: 'Check places' }).click();
  await expect(row).toBeVisible();
  await page.close();
});

test('explains a file it cannot read', async ({ page }) => {
  await page.getByRole('link', { name: 'Check places' }).click();
  await page.getByLabel('File of points').setInputFiles({ name: 'points.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') });
  await expect(page.getByRole('alert')).toContainText(/lat/i);
});

test('opens a window from the menu at the first click, and closes it with what it had shown', async ({ page }) => {
  const menu = page.getByRole('navigation', { name: 'Main' });
  const explore = menu.getByRole('link', { name: 'Explore' });
  await page.getByRole('table', { name: 'Results' }).getByRole('button').first().click();
  await expect(page.locator('.asset-pin.is-lit')).toBeVisible();
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await page.mouse.move(700, 700);
  await expect(page.locator('.asset-pin.is-lit')).toHaveCount(0);
  await expect(page).not.toHaveURL(/record=/);
  await expect(explore).not.toHaveClass(/btn-active/);
  await expect(explore).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await explore.blur();
  await expect(explore).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

  await menu.getByRole('link', { name: 'Check places' }).click();
  await expect(page.getByRole('heading', { name: 'Check your places', level: 2 })).toBeVisible();
  await explore.click();
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
});

test('opens beside the map, then where it was left', async ({ page }) => {
  const title = page.getByRole('heading', { name: 'Explore', exact: true });
  // Against the right edge and under the menu, out of the way of the map.
  const beside = async () => { const box = await page.locator('app-floating-card > div').boundingBox(); return !!box && box.x > 720 && box.x + box.width > 1420 && box.y < 80; };
  const corner = async () => { const box = await page.locator('app-floating-card > div').boundingBox(); return box ? [box.x, box.y] : [0, 0]; };
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
  await expect.poll(beside).toBe(true);

  await title.hover();
  await page.mouse.down();
  await page.mouse.move(900, 200, { steps: 8 });
  await page.mouse.up();
  const left = await corner();
  // The browser rounds a moved window to whole pixels.
  const moved = async () => { const now = await corner(); return Math.hypot((now[0] ?? 0) - (left[0] ?? 0), (now[1] ?? 0) - (left[1] ?? 0)); };
  expect(await beside()).toBe(false);
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await page.getByRole('link', { name: 'Check places' }).click();
  await page.getByRole('link', { name: 'Explore' }).click();
  await expect.poll(moved).toBeLessThan(2);
  await page.reload();
  await expect.poll(moved).toBeLessThan(2);
  await title.dblclick();
  await expect.poll(async () => {
    const box = await page.locator('app-floating-card > div').boundingBox();
    return box ? Math.hypot(box.x + box.width / 2 - 720, box.y + box.height / 2 - 450) : Infinity;
  }).toBeLessThan(1);
  await page.keyboard.press('l');
  await expect.poll(beside).toBe(true);
});

test('resists a window pulled towards the edge, and takes it up again without a jump', async ({ page }) => {
  // Away from the edges, where nothing holds it yet.
  await page.addInitScript(() => { localStorage.setItem('bimap-card-position:/explore', JSON.stringify({ x: 500, y: 200 })); });
  await page.reload();
  const window = page.locator('app-floating-card > div');
  const left = async () => (await window.boundingBox())?.x ?? NaN;
  const title = page.getByRole('heading', { name: 'Explore', exact: true });
  const start = await left();
  await title.hover({ position: { x: 100, y: 10 } });
  await page.mouse.down();
  await page.mouse.move(start + 100 - (start - 15), 200, { steps: 6 });
  // The pointer asks for its limit, 15 pixels from the edge; the window gives less.
  const held = await left();
  expect(held).toBeGreaterThan(16);
  expect(held).toBeLessThan(22);
  await page.mouse.up();
  await title.hover({ position: { x: 100, y: 10 } });
  await page.mouse.down();
  await page.mouse.move(held + 108, 200, { steps: 2 });
  expect(Math.abs((await left()) - held)).toBeLessThan(10);
  await page.mouse.up();
});

test('draws an outline only when the map has arrived', async ({ page }) => {
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByLabel('Category').selectOption({ label: 'Fortifications' });
  await page.keyboard.press('Escape');
  // From the frame the outline appears in, the map must hold still.
  const places = page.evaluate(() => new Promise<number>((done) => {
    const seen: string[] = [];
    const look = () => {
      const outline = document.querySelector('.saved-area.is-lit');
      if (outline) seen.push([outline.getAttribute('d'), ...[...document.querySelectorAll('.leaflet-map-pane, .leaflet-overlay-pane svg')].map((pane) => pane.getAttribute('style'))].join());
      if (seen.length < 40) requestAnimationFrame(look);
      else done(new Set(seen).size);
    };
    look();
  }));
  await page.getByRole('table', { name: 'Results' }).getByRole('button', { name: /Complesso cinta fortificata/ }).click();
  expect(await places).toBe(1);
});

test('draws the outline even when a press on the map stops the flight', async ({ browser }) => {
  // With motion, or there would be no flight to stop.
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  await page.goto('/#/explore');
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByLabel('In map view').uncheck();
  await page.keyboard.press('Escape');
  await page.getByLabel('Search', { exact: true }).fill('complesso cinta');
  const result = page.getByRole('table', { name: 'Results' }).getByRole('button', { name: /Complesso cinta fortificata/ });
  await expect(result).toBeVisible();
  await page.evaluate(() => {
    // As soon as the map moves, the press comes.
    const pane = document.querySelector('.leaflet-map-pane');
    const watch = new MutationObserver(() => {
      watch.disconnect();
      document.querySelector('.leaflet-container')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100, clientY: 700 }));
    });
    if (pane) watch.observe(pane, { attributes: true, subtree: true });
  });
  const refused: string[] = [];
  page.on('response', (response) => { if (response.status() === 400) refused.push(response.url()); });
  await result.click();
  await expect(page.locator('.saved-area.is-lit')).toBeVisible();
  // The press leaves the map between two zooms, which the API must not be asked for.
  await page.getByRole('button', { name: 'Back to results' }).click();
  const answer = page.waitForResponse(/\/assets\/map/);
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await answer;
  expect(refused).toEqual([]);
  await page.close();
});

test('keeps the focus between the list and a record', async ({ page }) => {
  const row = page.getByRole('table', { name: 'Results' }).getByRole('button').nth(1);
  await row.press('Enter');
  const back = page.getByRole('button', { name: 'Back to results' });
  await expect(back).toBeFocused();
  await back.press('Enter');
  await expect(row).toBeFocused();
});

test('searches with one button from anywhere', async ({ page }) => {
  const search = page.getByLabel('Search', { exact: true });
  const button = page.getByRole('button', { name: 'Search the catalogue' });
  await page.getByRole('table', { name: 'Results' }).getByRole('button').first().click();
  await expect(page.getByRole('region', { name: 'Record' })).toBeVisible();
  await button.click();
  await expect(search).toBeFocused();
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await button.click();
  await expect(search).toBeFocused();
  await page.getByRole('link', { name: 'Check places' }).click();
  await expect(page.getByRole('heading', { name: 'Check your places', level: 2 })).toBeVisible();
  await button.click();
  await expect(search).toBeFocused();
});

test('says so when the example does not load', async ({ page }) => {
  await page.getByRole('link', { name: 'Check places' }).click();
  await page.route(/stations\.csv/, (route) => route.abort());
  await page.getByRole('button', { name: 'Try it now' }).click();
  await expect(page.getByRole('alert')).toContainText('The example could not be loaded');
});

test('zooms with the wheel to a whole level, and stops where a press catches it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const zoom = () => page.evaluate(() => (JSON.parse(localStorage.getItem('bimap-map-view') ?? '{}') as { zoom: number }).zoom);
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await page.mouse.move(300, 700);
  await page.mouse.wheel(0, -130);
  await expect.poll(zoom).toBe(16);
  await page.getByRole('region', { name: 'Map' }).evaluate((map) => {
    for (let turn = 0; turn < 6; turn++) map.dispatchEvent(new WheelEvent('wheel', { deltaY: 25, clientX: 300, clientY: 700, cancelable: true }));
  });
  await expect.poll(zoom).toBe(14);
  await page.mouse.wheel(0, -100);
  await page.mouse.down();
  await page.mouse.up();
  expect(await zoom()).toBe(15);
});

test('draws a window into its menu item and back, even when called back midway', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const results = page.getByRole('table', { name: 'Results' });
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await expect(page.locator('.genie')).toHaveCount(1);
  await page.getByRole('link', { name: 'Explore' }).click();
  await expect(page.locator('.genie')).toHaveCount(0);
  await expect(results).toBeVisible();
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await expect(page.locator('.genie')).toHaveCount(0);
  await expect(results).toBeHidden();
  await expect(page.getByRole('link', { name: 'Explore' })).toBeFocused();
});

test('grows a record out of its pin, and draws it back there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const card = page.locator('app-floating-card .glass').first();
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await expect(card).toBeHidden();
  await expect(page.locator('.genie')).toHaveCount(0);
  // One the map can be pressed at: nothing lies over it.
  const pin = await page.locator('.leaflet-marker-icon:has(.asset-pin)').evaluateAll((pins) => pins
    .map((each) => ({ each, box: each.getBoundingClientRect() }))
    .map(({ each, box }) => ({ each, x: box.x + box.width / 2, y: box.y + box.height / 2 }))
    .filter(({ each, x, y }) => each.contains(document.elementFromPoint(x, y)))
    .map(({ x, y }) => ({ x, y }))[0]);
  if (!pin) throw new Error('No pin in sight');
  // The first frame with the record in the window tells where it grows from.
  const grows = page.evaluate(() => new Promise<{ x: number; y: number }>((done) => {
    const look = () => {
      const window = document.querySelector<HTMLElement>('app-floating-card .glass');
      if (!window?.style.transformOrigin || !window.querySelector('app-record-view')) { requestAnimationFrame(look); return; }
      const [x, y] = window.style.transformOrigin.split(' ').map(Number.parseFloat);
      const frame = window.parentElement?.getBoundingClientRect();
      done({ x: (frame?.x ?? 0) + (x ?? 0), y: (frame?.y ?? 0) + (y ?? 0) });
    };
    look();
  }));
  await page.mouse.click(pin.x, pin.y);
  const from = await grows;
  expect(Math.hypot(from.x - pin.x, from.y - pin.y)).toBeLessThan(3);
  await expect(page.getByRole('region', { name: 'Record' })).toBeVisible();
  await expect(card).not.toHaveAttribute('style', /transform|opacity/);

  await page.getByRole('button', { name: 'Close Explore' }).click();
  await expect(card).toBeHidden();
  await expect(page.locator('.genie')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Explore' })).toBeFocused();
});

test('says in an empty area that the catalogue does not know, until the area or the filters change', async ({ page }) => {
  await page.getByRole('button', { name: 'Close Explore' }).click();
  const report = page.getByRole('region', { name: 'Heritage in this area' });
  await page.locator('.leaflet-pm-icon-rectangle').click();
  // Out in the fields, where the sample has nothing.
  await page.mouse.click(200, 760);
  await page.mouse.click(260, 820);
  await expect(report).toContainText('Here the catalogue does not know');
  await expect(report).toContainText('no record does not mean no heritage');
  await expect(report).not.toContainText('0 records');
  await expect(report.getByRole('alert')).toHaveCount(0);
  await page.getByRole('link', { name: 'Explore' }).click();
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await expect(report).toHaveCount(0);
});

test('empties the map and the list calmly, and fills them again', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const pins = page.locator('.leaflet-marker-icon');
  const silence = page.getByText('Here the catalogue does not know');
  await expect(pins).not.toHaveCount(0);
  await page.getByLabel('Search', { exact: true }).fill('zzzzqq');
  await expect(silence).toBeVisible();
  await expect(pins).toHaveCount(0);
  await page.getByLabel('Search', { exact: true }).fill('');
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
  await expect(silence).toHaveCount(0);
  await expect(pins).not.toHaveCount(0);
});

test('lights the row of the pin under the pointer or with the focus, and the pin of the row', async ({ page }) => {
  const rows = page.getByRole('table', { name: 'Results' }).locator('tbody tr');
  const lit = page.locator('.asset-pin.is-lit');
  await expect(rows).not.toHaveCount(0);
  await rows.nth(1).hover();
  await expect(lit).toHaveCount(1);
  await page.mouse.move(2, 2);
  await expect(lit).toHaveCount(0);
  // A pin whose record is in this page of the list.
  const names = await rows.locator('.row-button').allTextContents();
  const pins = await page.locator('.leaflet-marker-icon:has(.asset-pin)').evaluateAll((all) => all.map((pin) => pin.getAttribute('aria-label') ?? ''));
  const name = pins.find((title) => names.filter((each) => each === title).length === 1 && pins.filter((each) => each === title).length === 1);
  if (!name) throw new Error('No pin of a listed record');
  const pin = page.locator(`.leaflet-marker-icon[aria-label="${name}"]`);
  const row = rows.filter({ has: page.getByRole('button', { name, exact: true }) });
  const before = await row.boundingBox();
  await pin.focus();
  await expect(row).toHaveClass(/is-current/);
  expect(await row.boundingBox()).toEqual(before);
  await pin.blur();
  await expect(row).not.toHaveClass(/is-current/);
  await pin.dispatchEvent('mouseover');
  await expect(row).toHaveClass(/is-current/);
  await pin.dispatchEvent('mouseout');
  await expect(row).not.toHaveClass(/is-current/);
});

test('shows the open record beside its window, even in a narrow tab', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await page.getByRole('table', { name: 'Results' }).getByRole('button').nth(2).click();
  await expect(page.getByRole('region', { name: 'Record' })).toBeVisible();
  await expect.poll(async () => {
    const pin = await page.locator('.asset-pin.is-lit').boundingBox();
    const card = await page.locator('app-floating-card .glass').first().boundingBox();
    return !!pin && !!card && pin.x > 0 && pin.x + pin.width < 900 && (pin.x + pin.width <= card.x || pin.x >= card.x + card.width);
  }).toBe(true);
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`lets a drawn area down on the map, and takes it away: ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.evaluate(() => {
      const play = Reflect.get(Element.prototype, 'animate') as (this: Element, ...args: Parameters<Element['animate']>) => Animation;
      const played: number[] = [];
      Object.assign(window, { played });
      Element.prototype.animate = function (...args) {
        if (this.matches('.drawn-shape')) played.push((args[1] as KeyframeAnimationOptions).duration as number);
        return play.apply(this, args);
      };
    });
    const played = () => page.evaluate(() => (window as unknown as { played: number[] }).played);
    await page.getByRole('button', { name: 'Close Explore' }).click();
    await page.locator('.leaflet-pm-icon-rectangle').click();
    await page.mouse.click(500, 250);
    await page.mouse.click(700, 450);
    await expect(page.getByRole('region', { name: 'Heritage in this area' })).toBeVisible();
    expect(await played()).toEqual(reducedMotion === 'reduce' ? [] : [250]);
    await page.locator('.leaflet-pm-icon-delete').click();
    await page.mouse.click(520, 430);
    await expect(page.locator('.drawn-shape')).toHaveCount(0);
    expect(await played()).toEqual(reducedMotion === 'reduce' ? [] : [250, 200]);
  });
}

test('changes records without motion when the system asks for none', async ({ page }) => {
  await page.getByRole('table', { name: 'Results' }).getByRole('button').first().click();
  const moved = await page.evaluate(() => [document.querySelectorAll('.genie').length, document.querySelector('app-floating-card .glass')?.getAttribute('style') ?? '']);
  expect(moved[0]).toBe(0);
  expect(moved[1]).not.toMatch(/transform|opacity/);
  await expect(page.getByRole('region', { name: 'Record' })).toBeVisible();
});

test('shows every title in the style of the app, with its key', async ({ page }) => {
  const tip = page.locator('app-tips');
  const layers = page.getByRole('button', { name: 'Layers', exact: true });
  // The drawing tools arrive later and push it down.
  await expect(page.getByRole('button', { name: 'Draw a polygon' })).toBeVisible();
  await layers.hover();
  await expect(tip).toHaveText('Map layersB');
  await expect(tip).toBeVisible();
  // Held back from the browser, which would show its own over it.
  await expect(layers).not.toHaveAttribute('title');
  await page.getByRole('button', { name: 'Zoom in', exact: true }).hover();
  await expect(tip).toHaveText('Zoom in');
  await expect(layers).toHaveAttribute('title', 'Map layers');
  await page.mouse.down();
  await expect(tip).toBeHidden();
  await page.mouse.up();
});

test('passes from the landing page into the map', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.getByRole('link', { name: 'Open the map' }).click();
  await expect.poll(() => page.evaluate(() => document.getAnimations().some((animation) => (animation as CSSAnimation).animationName === 'photo-away'))).toBe(true);
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
  await expect(page.locator('app-home')).toHaveCount(0);
});

test('asks only for the map tiles of where a quick zoom ends', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'Close Explore' }).click();
  const levels = new Set<string>();
  page.on('request', (request) => { const level = /google\.com.*[?&]z=(\d+)/.exec(request.url())?.[1]; if (level) levels.add(level); });
  await page.getByRole('region', { name: 'Map' }).evaluate((map) => {
    for (let turn = 0; turn < 6; turn++) map.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, clientX: 700, clientY: 450, cancelable: true }));
  });
  await expect.poll(() => [...levels]).toContain('9');
  expect([...levels].filter((level) => level !== '15')).toEqual(['9']);
});

test('comes in whole after a reload, even without a single map tile', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await expect(page.getByRole('region', { name: 'Map' })).toHaveClass(/is-here/);
  await expect(page.getByRole('button', { name: 'Draw a polygon' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Street View' })).toBeVisible();
});

test('never leaves a group at a zoom it was not made for, and asks a silent catalogue again', async ({ page }) => {
  let first = '';
  let silent = true;
  await page.route(/\/assets\/map/, (route) => {
    const zoom = new URL(route.request().url()).searchParams.get('zoom') ?? '';
    first ||= zoom;
    if (zoom !== first) return silent ? route.abort() : route.continue();
    const { lat, lng: lon } = PALMANOVA;
    return route.fulfill({ json: [{ lon, lat, count: 1127, west: lon - 0.2, south: lat - 0.2, east: lon + 0.2, north: lat + 0.2, ref: 'a', name: 'A', category: 'B' }], headers: { 'access-control-allow-origin': '*' } });
  });
  await page.reload();
  const group = page.getByRole('button', { name: '1,127' });
  await expect(group).toHaveCount(1);
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect(group).toHaveCount(0);
  await expect(page.getByText('The catalogue is not answering. Trying again…')).toBeVisible();
  await expect(group).toHaveCount(0);
  silent = false;
  await expect(page.locator('.asset-pin, .asset-cluster').first()).toBeVisible({ timeout: 10_000 });
});

test('gives the map back as soon as a window starts to close', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const scale = page.locator('.leaflet-control-scale');
  const before = await scale.innerText();
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await expect(page.locator('.genie')).toHaveCount(1);
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 100);
  await expect(scale).not.toHaveText(before);
});

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('bimap-map-view') ?? '{}') as { lat: number; lng: number; zoom: number });

test('goes to a place by its name, offered or with Enter', async ({ page }) => {
  const search = page.getByLabel('Search', { exact: true });
  await search.fill('pennabilli');
  await page.getByRole('button', { name: 'Go to Pennabilli' }).click();
  await expect(page.getByRole('button', { name: 'Remove Pennabilli' })).toBeVisible();
  await expect(search).toHaveValue('');
  await expect(page.locator('.leaflet-marker-icon')).not.toHaveCount(0);
  await expect.poll(async () => Math.round((await saved(page)).lat * 10)).toBe(438);

  await search.fill('Palmanova');
  await search.press('Enter');
  await expect(page.getByRole('button', { name: 'Remove Palmanova' })).toBeVisible();
  await expect.poll(async () => Math.round((await saved(page)).lat * 10)).toBe(459);
});

test('limits the list and the file to a drawn area, until it is taken away', async ({ page }) => {
  const status = page.getByRole('status').filter({ hasText: /^\d+ records?$/ });
  await expect(status).toHaveText(/\d/);
  const before = await status.textContent();
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await page.locator('.leaflet-pm-icon-rectangle').click();
  await page.mouse.click(620, 350);
  await page.mouse.click(800, 550);
  const report = page.getByRole('region', { name: 'Heritage in this area' });
  await expect(report).toContainText(/\d records/);
  const found = await report.getByText(/^\d+ records$/).innerText();
  expect(found).not.toBe(before);

  await page.getByRole('link', { name: 'Explore' }).click();
  await expect(status).toHaveText(found);
  const file = page.waitForRequest(/\/export\?.*area=/);
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  await file;
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Remove Drawn area' }).click();
  await expect(status).toHaveText(before ?? '');
});

test('takes the map back when the places of a file are put away', async ({ page }) => {
  const before = await saved(page);
  await page.getByRole('link', { name: 'Check places' }).click();
  await page.getByRole('button', { name: 'Try it now' }).click();
  // No farther than a province, even for places all over Italy.
  await expect.poll(async () => (await saved(page)).zoom).toBe(9);
  await page.getByRole('link', { name: 'Explore' }).click();
  await expect.poll(async () => (await saved(page)).zoom).toBe(before.zoom);
  expect((await saved(page)).lat).toBeCloseTo(before.lat, 3);
});

test('never counts records over an empty list, nor none over a full one or a blank one', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
  await page.evaluate(() => {
    const look = () => {
      const count = document.querySelector('app-explore strong.tabular-nums')?.textContent;
      const rows = document.querySelectorAll('app-explore tbody tr').length;
      const message = [...document.querySelectorAll('app-explore strong')].find((text) => text.textContent.includes('does not know'))?.parentElement?.parentElement;
      const said = !!message && Number(getComputedStyle(message).opacity) >= 0.5;
      const final = [...document.querySelectorAll('app-explore [role=status]')].find((text) => /^\d/.test(text.textContent))?.textContent.split(' ')[0];
      if (count !== final) document.body.dataset['wrong'] = `${count} on the way to ${final}`;
      if (count !== undefined && ((count === '0') !== (rows === 0) || (count === '0') !== said)) document.body.dataset['wrong'] = `${count} over ${rows} rows`;
      requestAnimationFrame(look);
    };
    look();
  });
  const search = page.getByLabel('Search', { exact: true });
  await search.fill('zzzzqq');
  await expect(page.getByText('Here the catalogue does not know')).toBeVisible();
  await search.fill('palazzo');
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
  // The number has stopped running.
  await expect(page.locator('app-explore strong.tabular-nums')).toHaveText(/^\d+$/);
  const total = /^\d+/.exec(await page.getByRole('status').filter({ hasText: /^\d+ records?$/ }).innerText())?.[0] ?? '';
  await expect(page.locator('app-explore strong.tabular-nums')).toHaveText(total);
  expect(await page.locator('body').getAttribute('data-wrong')).toBeNull();
});
