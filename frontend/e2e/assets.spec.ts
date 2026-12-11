import { expect, PLACE, test } from './fixtures';
import type { Page } from '@playwright/test';

async function choose(page: Page, field: string, option: string): Promise<void> {
  await page.getByRole('combobox', { name: field }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/#/assets');
});

test('saves a new asset at the address it finds', async ({ page }) => {
  await choose(page, 'Region', 'Piemonte');
  await choose(page, 'Province', 'Alessandria');
  await choose(page, 'Municipality', 'Alessandria');
  await page.getByRole('textbox', { name: 'Address' }).fill('Piazza della Libertà');
  await page.getByRole('spinbutton', { name: 'Street number' }).fill('1');
  await page.getByRole('textbox', { name: 'Asset name' }).fill('Palazzo di prova');
  await expect(page.getByRole('spinbutton', { name: 'Latitude' })).toHaveValue(String(PLACE.lat));
  await expect(page.getByRole('textbox', { name: 'ISTAT code' })).toHaveValue('006003');

  await page.getByRole('button', { name: 'Save asset' }).click();

  await expect(page.getByRole('status').filter({ hasText: 'Palazzo di prova was saved.' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Asset name' })).toHaveValue('');
});

test('points at the first field to fix when saving an incomplete form', async ({ page }) => {
  await page.getByRole('button', { name: 'Save asset' }).click();

  await expect(page.getByRole('combobox', { name: 'Region' })).toBeFocused();
  await expect(page.getByText('Click the map to set the coordinates.')).toHaveAttribute('role', 'alert');
});

test('filters the register and copies an entry into the form', async ({ page }) => {
  await page.getByRole('button', { name: 'Asset register' }).click();
  const register = page.getByRole('region', { name: 'Asset register' });
  await expect(register.getByText(/687 assets · 11 on the map/)).toBeVisible();

  await register.getByRole('button', { name: 'On the map' }).click();
  await expect(register.getByText(/· 11 assets ·/)).toBeVisible();

  await register.getByRole('searchbox', { name: 'Search assets' }).fill('Sinagoga');
  await register.getByRole('button', { name: /Sinagoga di Alessandria/ }).click();

  await expect(page.getByRole('textbox', { name: 'Asset name' })).toHaveValue('Sinagoga di Alessandria');
  await expect(page.getByRole('combobox', { name: 'Municipality' })).toHaveValue('Alessandria');
  await expect(page.getByRole('spinbutton', { name: 'Latitude' })).toHaveValue('44.914176');
});

test('previews the CSV export before saving it', async ({ page }) => {
  await page.getByRole('button', { name: 'Asset register' }).click();
  await page.getByRole('button', { name: 'Download CSV' }).click();

  const preview = page.getByRole('dialog', { name: 'Preview CSV export' });
  await expect(preview).toBeVisible();
  await expect(preview.getByRole('cell', { name: 'Sinagoga di Alessandria' })).toBeVisible();
  await preview.getByRole('button', { name: 'Cancel' }).click();
  await expect(preview).toBeHidden();
});

test('keeps an unsaved form after a reload until it is discarded', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Asset name' }).fill('Villa in bozza');
  await page.reload();

  await expect(page.getByRole('textbox', { name: 'Asset name' })).toHaveValue('Villa in bozza');
  const toast = page.getByRole('status').filter({ hasText: 'Your unsaved asset was restored.' });
  await toast.getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByRole('textbox', { name: 'Asset name' })).toHaveValue('');
});

/** Finds an address, waits for the map to land on it and outlines a square round its pin. */
async function outlineAroundPin(page: Page): Promise<{ x: number; y: number }> {
  await choose(page, 'Region', 'Piemonte');
  await choose(page, 'Province', 'Alessandria');
  await choose(page, 'Municipality', 'Alessandria');
  await page.getByRole('textbox', { name: 'Address' }).fill('Piazza della Libertà');
  await page.getByRole('textbox', { name: 'Asset name' }).fill('Area di prova');
  await expect(page.getByRole('spinbutton', { name: 'Latitude' })).toHaveValue(String(PLACE.lat));

  // The outline goes round the asset's pin.
  // The map flies to the address first; the pin is measured once it has landed.
  const marker = page.locator('path.asset-marker');
  let last = '';
  await expect.poll(async () => {
    const box = JSON.stringify(await marker.boundingBox());
    const settled = box === last;
    last = box;
    return settled;
  }, { intervals: [250] }).toBe(true);
  const pin = await marker.boundingBox();
  if (!pin) throw new Error('The asset pin is not on the map.');
  const [x, y] = [pin.x + pin.width / 2, pin.y + pin.height / 2];
  await page.getByRole('button', { name: 'Draw area' }).click();
  await expect(page.locator('.leaflet-pm-toolbar .button-container.active')).toHaveCount(1);
  for (const [dx, dy] of [[-60, -60], [60, -60], [60, 60], [-60, 60], [-60, -60]] as const) await page.mouse.click(x + dx, y + dy);
  return { x, y };
}

test('outlines an asset around its pin, measures it and saves it with the asset', async ({ page }) => {
  await outlineAroundPin(page);

  const area = page.getByRole('group', { name: 'Asset area' });
  await expect(area).toContainText(/Area [\d.,]+ (m²|ha) · [\d.,]+ (m|km)/);
  await expect(page.getByRole('spinbutton', { name: 'Latitude' })).toHaveValue(String(PLACE.lat));

  const outlines = page.locator('path.saved-area');
  const before = await outlines.count();
  await page.getByRole('button', { name: 'Save asset' }).click();

  await expect(page.getByRole('status').filter({ hasText: 'Area di prova was saved.' })).toBeVisible();
  await expect(area).toContainText('Outline on the map');
  // The outline now belongs to the saved asset, drawn with the other saved ones.
  await expect(outlines).toHaveCount(before + 1);
});

test('erases the outline from its middle, and leaves saved pins alone', async ({ page }) => {
  const { x, y } = await outlineAroundPin(page);
  const area = page.getByRole('group', { name: 'Asset area' });
  await expect(area).toContainText('Area ');

  await page.getByTitle('Remove Layers').click();
  // The size label lies across the middle of the outline; erasing through it still takes the outline.
  // (The very middle holds the saved pin of the demo asset at this address.)
  await page.mouse.click(x + 40, y);
  await expect(area).toContainText('Outline on the map');
  await expect(page.locator('path.drawn-shape')).toHaveCount(0);
  await expect(page.locator('path.asset-marker')).toHaveCount(1);

  // A saved pin is not a drawing: the eraser leaves it on the map.
  const pins = page.locator('.asset-pin');
  const count = await pins.count();
  await pins.first().dispatchEvent('click');
  await expect(pins).toHaveCount(count);
});

test('tells which saved assets lie inside a sketched area', async ({ page }) => {
  await page.getByRole('button', { name: 'Close Register an asset' }).click();
  await expect(page.getByRole('heading', { name: 'Register an asset', level: 2 })).toBeHidden();

  // A wide rectangle over central Alessandria, where the demo assets are.
  await page.getByTitle('Draw Rectangle').click();
  await page.mouse.click(300, 160);
  await page.mouse.click(1300, 820);

  const report = page.getByRole('region', { name: 'Assets in this area' });
  await expect(report).toContainText(/saved assets? inside/);
  await expect(report.locator('.area-report-asset').first()).toBeVisible();
  await expect(report.getByRole('button', { name: 'Download GeoJSON' })).toBeVisible();
  const first = report.locator('.area-report-asset').first();
  const name = await first.locator('.area-report-name').textContent();
  await first.click();
  await expect(page.getByRole('heading', { name: 'Register an asset', level: 2 })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Asset register' })).toContainText(name ?? '');
});

test('lists the places of culture inside a sketched area while their layer is on', async ({ page }) => {
  await page.getByRole('button', { name: 'Close Register an asset' }).click();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByRole('region', { name: 'Map layers' }).getByRole('checkbox', { name: /Places of culture/ }).check();
  await expect(page.locator('.leaflet-control-attribution')).toContainText('MiC');
  await page.keyboard.press('Escape');

  await page.getByTitle('Draw Rectangle').click();
  await page.mouse.click(300, 160);
  await page.mouse.click(1300, 820);

  const report = page.getByRole('region', { name: 'Assets in this area' });
  await expect(report).toContainText(/of culture/);
  // A place in the list starts an asset with its name.
  const place = report.locator('.area-report-heading + .area-report-list .area-report-asset').first();
  const name = (await place.locator('.area-report-name').textContent()) ?? '';
  await place.click();
  await expect(page.getByRole('heading', { name: 'Register an asset', level: 2 })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Asset name' })).toHaveValue(name);
});
