import { expect, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/#/users');
});

test('adds a user who appears in the list', async ({ page }) => {
  await page.getByRole('button', { name: 'New user' }).click();
  const form = page.getByRole('dialog', { name: 'New user' });
  await form.getByRole('textbox', { name: 'Name', exact: true }).fill('Lucia');
  await form.getByRole('textbox', { name: 'Surname' }).fill('Verdi');
  await form.getByRole('textbox', { name: 'Email' }).fill('lucia.verdi@example.com');
  await form.getByLabel('Password', { exact: true }).fill('Heritage-2026');
  await form.getByRole('button', { name: 'Create user' }).click();

  await expect(form).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: 'Lucia Verdi was added.' })).toBeVisible();
  // Five users fit on a page, so the sixth is found by searching for her.
  await page.getByRole('searchbox', { name: 'Search users' }).fill('Lucia');
  await expect(page.getByRole('row', { name: /Lucia Verdi/ })).toBeVisible();
});

test('deletes a user and brings them back with Undo', async ({ page }) => {
  const row = page.getByRole('row', { name: /Marco Bianchi/ });
  await row.getByRole('button', { name: 'Delete' }).click();
  await expect(row).toBeHidden();

  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('row', { name: /Marco Bianchi/ })).toBeVisible();
});

test('keeps the signed-in administrator from deleting themselves', async ({ page }) => {
  await expect(page.getByRole('row', { name: /Giulia Rossi/ }).getByRole('button', { name: 'Delete' })).toBeDisabled();
});
