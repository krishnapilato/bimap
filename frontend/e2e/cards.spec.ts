import { expect, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/#/assets');
});

test('closes a card into its menu item and opens it again from there', async ({ page }) => {
  const heading = page.getByRole('heading', { name: 'Register an asset', level: 2 });
  const assets = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Assets' });
  await expect(assets).toHaveClass(/btn-active/);

  await page.getByRole('button', { name: 'Close Register an asset' }).click();
  await expect(heading).toBeHidden();
  await expect(assets).not.toHaveClass(/btn-active/);

  await assets.click();
  await expect(heading).toBeVisible();
  await expect(assets).toHaveClass(/btn-active/);
});

test('closes the card in front with Escape and keeps what was typed', async ({ page }) => {
  const name = page.getByRole('textbox', { name: 'Asset name' });
  await name.fill('Villa in corso');
  await name.blur();

  await page.keyboard.press('Escape');
  await expect(name).toBeHidden();
  await expect(page.locator('.leaflet-container')).not.toHaveClass(/is-picking/);

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Assets' }).click();
  await expect(name).toHaveValue('Villa in corso');
});

test('leaves a closed form alone when the map is clicked', async ({ page }) => {
  await page.getByRole('button', { name: 'Close Register an asset' }).click();
  await expect(page.getByRole('heading', { name: 'Register an asset', level: 2 })).toBeHidden();

  await page.mouse.click(900, 500);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Assets' }).click();
  await expect(page.getByRole('spinbutton', { name: 'Latitude' })).toHaveValue('');
});

test('keeps cards clear of the map controls when dragged onto them', async ({ page }) => {
  const grip = page.getByRole('button', { name: 'Move Register an asset card' });
  const box = await grip.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(0, 0, { steps: 5 });
  await page.mouse.up();

  const card = await page.locator('app-floating-card').boundingBox();
  const zoom = await page.locator('.leaflet-control-zoom').boundingBox();
  expect(card && zoom).toBeTruthy();
  if (!card || !zoom) return;
  const overlaps = card.x < zoom.x + zoom.width && card.x + card.width > zoom.x && card.y < zoom.y + zoom.height && card.y + card.height > zoom.y;
  expect(overlaps).toBe(false);
});

test('keeps an unmoved card centered when the register widens it', async ({ page }) => {
  const card = page.locator('app-floating-card');
  const middle = async () => {
    const box = await card.boundingBox();
    return box ? Math.round(box.x + box.width / 2) : NaN;
  };
  expect(await middle()).toBe(720);

  await page.getByRole('button', { name: 'Asset register' }).click();
  await expect(page.getByRole('region', { name: 'Asset register' })).toBeVisible();
  await expect.poll(middle).toBe(720);
});

test('remembers a closed card and the open register across a reload', async ({ page }) => {
  const heading = page.getByRole('heading', { name: 'Register an asset', level: 2 });
  const assets = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Assets' });
  await page.getByRole('button', { name: 'Asset register' }).click();
  await page.getByRole('button', { name: 'Close Register an asset' }).click();
  await expect(heading).toBeHidden();

  await page.reload();
  await expect(assets).toBeVisible();
  await expect(heading).toBeHidden();
  await expect(assets).not.toHaveClass(/btn-active/);

  await assets.click();
  await expect(heading).toBeVisible();
  await expect(page.getByRole('region', { name: 'Asset register' })).toBeVisible();

  await page.reload();
  await expect(heading).toBeVisible();
});
