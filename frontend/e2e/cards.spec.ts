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

test('drags a card up to the edges of the tab, under the map controls, and centers it on a double click', async ({ page }) => {
  const card = page.locator('app-floating-card [cdkDrag]');
  const corner = async () => {
    const box = await card.boundingBox();
    return box ? [Math.floor(box.x), Math.floor(box.y)] : [];
  };
  await expect(page.getByTitle('Draw Rectangle')).toBeVisible();
  const [x = 0, y = 0] = await corner();

  await page.mouse.move(x + 100, y + 20);
  await page.mouse.down();
  await page.mouse.move(2, 2, { steps: 5 });
  await page.mouse.up();
  expect(await corner()).toEqual([0, 0]);
  // The zoom lies over the card, and still works.
  await page.getByRole('button', { name: 'Zoom in' }).click();

  await page.reload();
  await expect.poll(corner).toEqual([0, 0]);
  await page.mouse.dblclick(100, 20);
  await expect.poll(corner).toEqual([x, y]);

  // The grip centers it too, and the middle is that of the tab, both ways.
  const grip = page.getByRole('button', { name: 'Move Register an asset card' });
  await grip.press('Shift+ArrowLeft');
  await grip.press('Shift+ArrowUp');
  expect(await corner()).toEqual([x - 64, y - 64]);
  await grip.dblclick();
  const box = await card.boundingBox();
  expect(box && [box.x + box.width / 2, box.y + box.height / 2].map(Math.floor)).toEqual([720, 450]);
});

test('keeps a card in view when the tab gets smaller', async ({ page }) => {
  const card = page.locator('app-floating-card [cdkDrag]');
  const grip = page.getByRole('button', { name: 'Move Register an asset card' });
  for (let step = 0; step < 12; step++) await grip.press('Shift+ArrowRight');
  const right = async () => {
    const box = await card.boundingBox();
    return box ? Math.round(box.x + box.width) : NaN;
  };
  expect(await right()).toBe(1440);

  await page.setViewportSize({ width: 1100, height: 800 });
  await expect.poll(right).toBe(1100);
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
