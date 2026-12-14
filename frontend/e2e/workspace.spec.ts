import { expect, test } from './fixtures';

test('opens the map from the landing page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Open the map' }).click();

  await expect(page.getByRole('heading', { name: 'Register an asset', level: 2 })).toBeVisible();
  const menu = page.getByRole('navigation', { name: 'Main' });
  await expect(menu.getByRole('link', { name: 'Assets' })).toHaveAttribute('aria-current', 'page');
  await expect(menu.getByRole('link', { name: 'Users' })).toBeVisible();
});

test('asks before signing out, then signs in as a user without admin rights', async ({ page }) => {
  await page.goto('/#/assets');
  const menu = page.getByRole('navigation', { name: 'Main' });

  await menu.getByRole('button', { name: 'Sign out' }).click();
  const question = page.getByRole('alertdialog', { name: 'Sign out of BiMap?' });
  await expect(question).toBeVisible();
  await expect(question.getByRole('button', { name: 'Cancel' })).toBeFocused();
  const shortcuts = page.getByRole('button', { name: 'Shortcuts', exact: true });
  await expect(shortcuts).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  await expect(shortcuts).toBeVisible();

  await menu.getByRole('button', { name: 'Sign out' }).click();
  await question.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/#\/login/);

  await page.getByRole('textbox', { name: 'Email' }).fill('marco.bianchi@example.com');
  await page.getByPlaceholder('Password').fill('any-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Register an asset', level: 2 })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Users' })).toHaveCount(0);
});

test('switches to the 3D view and back', async ({ page }) => {
  await page.goto('/#/assets');

  await page.getByRole('button', { name: 'Switch to 3D' }).click();
  await expect(page.getByRole('heading', { name: "The 3D view isn't set up here" })).toBeVisible();

  await page.getByRole('button', { name: 'Switch to 2D' }).click();
  await expect(page.getByRole('heading', { name: "The 3D view isn't set up here" })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Zoom in' })).toBeVisible();
});

test('opens the shortcuts from the menu and puts them away with Escape or ?', async ({ page }) => {
  await page.goto('/#/assets');
  const button = page.getByRole('button', { name: 'Shortcuts', exact: true });
  const list = page.getByRole('region', { name: 'Keyboard shortcuts' });

  await button.click();
  await expect(list).toBeVisible();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  // Its name would show under the open list.
  await expect(button).not.toHaveClass(/(^| )tooltip( |$)/);

  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();

  await page.keyboard.press('?');
  await expect(list).toBeVisible();
  await page.keyboard.press('?');
  await expect(list).toBeHidden();
});

test('shows the open-data layers and what a municipality holds', async ({ page }) => {
  await page.goto('/#/assets');
  await page.getByRole('button', { name: 'Close Register an asset' }).click();
  const button = page.getByRole('button', { name: 'Layers', exact: true });
  const panel = page.getByRole('region', { name: 'Map layers' });
  const credits = page.locator('.leaflet-control-attribution');

  await button.click();
  await panel.getByRole('checkbox', { name: /Municipalities/ }).check();
  await expect(page.locator('.leaflet-boundaries-pane canvas')).toBeAttached();
  await expect(credits).toContainText('ISTAT');

  // A press outside puts the panel away; on a municipality it also tells what lies inside.
  await page.mouse.click(500, 780);
  await expect(panel).toBeHidden();
  const report = page.getByRole('region', { name: 'Assets in this area' });
  await expect(report).toContainText('Alessandria');
  await expect(report).toContainText(/saved assets? inside/);

  await button.click();
  await panel.getByRole('checkbox', { name: /Museums and sites/ }).check();
  await expect(page.locator('.leaflet-sites-pane canvas')).toBeAttached();
  await expect(credits).toContainText('MiC');
});
