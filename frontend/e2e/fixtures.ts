import { expect, type Page, test as base } from '@playwright/test';
import { DOMAIN, PASSKEY } from './passkey';

/** Palmanova, where most of the sample's records are. */
export const PALMANOVA = { lat: 45.9056, lng: 13.3097 };

/** Every test runs on the site and its API alone: map tiles and any other service are not loaded. */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
    await page.addInitScript((view) => { localStorage.setItem('bimap-map-view', view); }, JSON.stringify({ ...PALMANOVA, zoom: 15 }));
    await use(page);
  },
});

/** Gives the browser a fingerprint reader that holds a passkey, or an empty one. */
export async function addPasskey(page: Page, owner: boolean): Promise<void> {
  const chrome = await page.context().newCDPSession(page);
  await chrome.send('WebAuthn.enable');
  const { authenticatorId } = await chrome.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  if (owner) {
    const { credentialId, privateKey } = PASSKEY;
    // The API refuses a passkey whose counter does not grow, as a copy would: the clock keeps it growing.
    await chrome.send('WebAuthn.addCredential', {
      authenticatorId,
      credential: { credentialId, privateKey, isResidentCredential: true, rpId: DOMAIN, userHandle: btoa('owner'), signCount: Math.floor(Date.now() / 1000) },
    });
  }
}

export { expect };
