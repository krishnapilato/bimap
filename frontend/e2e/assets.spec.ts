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
