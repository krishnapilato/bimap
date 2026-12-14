import { addPasskey, expect, test } from './fixtures';

test('the owner signs in with a passkey, sees the limits and signs out', async ({ page }) => {
  await addPasskey(page, true);
  await page.goto('/#/explore');
  await page.getByRole('button', { name: "Owner's sign-in" }).click();
  await expect(page.getByRole('row', { name: /Points in a file/ })).toContainText('10,000');

  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Owner' })).toBeHidden();
  await expect(page).toHaveURL(/explore/);
});

test('a passkey made by a visitor opens nothing', async ({ page }) => {
  await addPasskey(page, false);
  await page.goto('/#/explore');
  // What anyone can run in the browser's console: the device makes a passkey, the API does not know it.
  await page.evaluate(async () => {
    await navigator.credentials.create({ publicKey: {
      challenge: new Uint8Array(32), rp: { id: 'localhost', name: 'BiMap' },
      user: { id: new Uint8Array([1]), name: 'visitor', displayName: 'Visitor' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    } });
  });
  const answer = page.waitForResponse((response) => response.url().endsWith('/auth/passkey') && response.request().method() === 'POST');
  await page.getByRole('button', { name: "Owner's sign-in" }).click();
  expect((await answer).status()).toBe(401);
  await expect(page.getByRole('link', { name: 'Owner' })).toBeHidden();
});

test('the owner\'s page cannot be opened by its address', async ({ page }) => {
  await page.goto('/#/owner');
  await expect(page).toHaveURL(/explore/);
});
