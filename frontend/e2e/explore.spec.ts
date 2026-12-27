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
  await expect(record.getByText('Exact, placed by the cataloguers')).toBeVisible();
  await expect(record.getByRole('link', { name: 'Official record' })).toHaveAttribute('href', /catalogo\.beniculturali\.it/);

  await page.reload();
  await expect(record.getByRole('heading', { name: 'Palazzo del Provveditore Generale' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to results' }).click();
  await expect(record).toBeHidden();
  await expect(page).not.toHaveURL(/record=/);
});

test('lists what the map shows, or all of Italy', async ({ page }) => {
  await page.getByLabel('Search', { exact: true }).fill('cattedrale');
  await expect(page.getByText('No record here.')).toBeVisible();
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
  await expect(page.locator('.leaflet-marker-pane').getByTitle('Caserma Challant')).toBeInViewport();
  // Without a Google key the 3D view offers Google Maps at its camera, which must be the record.
  await page.getByRole('button', { name: 'Switch to 3D' }).click();
  await expect(page.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute('href', /@45\.7388\d*,7\.3164/);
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
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
});

test('lists the records that share one point of the map', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('bimap-map-view', JSON.stringify({ lat: 45.8997, lng: 13.3036, zoom: 17 })); });
  await page.reload();
  await page.getByRole('button', { name: 'Objects' }).click();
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
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'GeoJSON' }).click();
  expect((await download).suggestedFilename()).toBe('bimap.geojson');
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

test('opens in the middle, then where it was left', async ({ page }) => {
  const title = page.getByRole('heading', { name: 'Explore', exact: true });
  const middle = async () => { const box = await page.locator('app-floating-card > div').boundingBox(); return box ? [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)] : null; };
  const corner = async () => { const box = await page.locator('app-floating-card > div').boundingBox(); return box ? [box.x, box.y] : [0, 0]; };
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
  await expect.poll(middle).toEqual([720, 450]);

  await title.hover();
  await page.mouse.down();
  await page.mouse.move(900, 200, { steps: 8 });
  await page.mouse.up();
  const left = await corner();
  // The browser rounds a moved window to whole pixels.
  const moved = async () => { const now = await corner(); return Math.hypot((now[0] ?? 0) - (left[0] ?? 0), (now[1] ?? 0) - (left[1] ?? 0)); };
  expect(await middle()).not.toEqual([720, 450]);
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await page.getByRole('link', { name: 'Check places' }).click();
  await page.getByRole('link', { name: 'Explore' }).click();
  await expect.poll(moved).toBeLessThan(2);
  await page.reload();
  await expect.poll(moved).toBeLessThan(2);
  await title.dblclick();
  await expect.poll(middle).toEqual([720, 450]);
});

test('draws an outline only when the map has arrived', async ({ page }) => {
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByLabel('Category').selectOption({ label: 'Fortifications' });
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
  await page.getByLabel('In map view').uncheck();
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
  await page.getByRole('button', { name: 'Zoom in' }).click();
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

test('searches with a key from anywhere', async ({ page }) => {
  const search = page.getByLabel('Search', { exact: true });
  await page.getByRole('table', { name: 'Results' }).getByRole('button').first().click();
  await expect(page.getByRole('region', { name: 'Record' })).toBeVisible();
  await page.keyboard.press('/');
  await expect(search).toBeFocused();
  await page.getByRole('button', { name: 'Close Explore' }).click();
  await page.keyboard.press('/');
  await expect(search).toBeFocused();
  await page.getByRole('link', { name: 'Check places' }).click();
  await expect(page.getByRole('heading', { name: 'Check your places', level: 2 })).toBeVisible();
  await page.keyboard.press('/');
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

test('shows every title in the style of the app, with its key', async ({ page }) => {
  const tip = page.locator('app-tips');
  const layers = page.getByRole('button', { name: 'Layers', exact: true });
  // The drawing tools arrive later and push it down.
  await expect(page.getByRole('button', { name: 'Draw Polygons' })).toBeVisible();
  await layers.hover();
  await expect(tip).toHaveText('Map layersB');
  await expect(tip).toBeVisible();
  // Held back from the browser, which would show its own over it.
  await expect(layers).not.toHaveAttribute('title');
  await page.getByRole('button', { name: 'Zoom in' }).hover();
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
  await expect(page.getByRole('button', { name: 'Draw Polygons' })).toBeVisible();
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
  await page.getByRole('button', { name: 'Zoom in' }).click();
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
