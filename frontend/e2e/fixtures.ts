import { expect, test as base } from '@playwright/test';

/** Alessandria as the Comuni-ITA API describes it. */
const ALESSANDRIA = {
  nome: 'Alessandria',
  codice: '006003',
  coordinate: { lat: 44.9125, lng: 8.6153 },
  provincia: { nome: 'Alessandria', sigla: 'AL', regione: 'Piemonte' },
};

/** Where the fake address lookup places every address. */
export const PLACE = { lat: 44.912718, lng: 8.615511 };

function comuni(path: string): unknown {
  if (path.endsWith('/regioni')) return ['Lombardia', 'Piemonte'];
  if (path.includes('/province/')) return [{ nome: 'Alessandria' }, { nome: 'Asti' }];
  return [ALESSANDRIA];
}

/**
 * Every test starts on a fresh demo with no outside services: places and addresses come
 * from fixed answers, and map tiles and landing photos are not loaded at all.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(/^https?:\/\/(?!localhost)/, (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'comuni-ita.nicolorebaioli.dev') return route.fulfill({ json: comuni(url.pathname) });
      if (url.hostname === 'nominatim.openstreetmap.org') {
        return route.fulfill({ json: [{ lat: String(PLACE.lat), lon: String(PLACE.lng), address: { city: 'Alessandria' } }] });
      }
      return route.abort();
    });
    await use(page);
  },
});

export { expect };
