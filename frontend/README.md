# BiMap Frontend

Angular client for registering Italian heritage assets on a map, outlining and measuring them, querying what an area or an ISTAT boundary holds, showing the Ministry of Culture's places of culture, managing users and exploring places in Street View.

**Live demo:** [krishnapilato.github.io/bimap](https://krishnapilato.github.io/bimap/)

![An asset outlined and measured on the map](../docs/screenshots/frontend-assets.jpg)

## Pages

| Route | Page | Access |
|---|---|---|
| `/` | Landing page with a live Italian heritage photograph | public |
| `/login` | Sign in and sign up | public |
| `/assets` | Full-screen workspace: a map with Street View coverage, an optional Street View panel beside it, and a floating card to register assets that expands into the asset register | signed in |
| `/users` | User management in a card over the same map: create, edit, enable or disable, delete, welcome email | administrator |

Saved assets appear on the map as pins that group into numbered clusters when zoomed out. Hovering a register row lights up its pin, and clicking a pin opens its row. The map remembers its place, zoom, base map and panel between visits. Deleting a user can be undone for six seconds, and a few minutes before the session ends the app offers to keep it going. Press `?` in the workspace for the keyboard shortcuts.

The workspace is built for desktop screens. Each card is either open or closed into its menu item, which leaves the map clear and keeps whatever was typed. An open card stays centered until it is dragged; then it remembers where it was left, and a double click on its header puts it back in the middle. The old `/street-view` address redirects to `/assets`.

## Running

```bash
npm install
npm start
```

Open <http://localhost:4200>. The app expects the [backend](../backend/README.md) on `http://localhost:8080`.

### Checks

The checks run in three places, each one stricter than the last:

| When | Command | Steps |
|---|---|---|
| `npm start`, `npm run start:demo` | `npm run check:start` | `typecheck`, `lint`, `knip`: about 10 seconds, no network |
| Before every `git push` | `ng test` | The unit tests |
| [CI](../.github/workflows/ci.yml) | `npm run check`, `npm run e2e`, `npm run lighthouse` | The start checks, then `ng test`, `ng build`, `e2e` and `lighthouse` |

| Step | Fails on |
|---|---|
| `typecheck` | Any TypeScript or Angular template error, including unused locals and parameters |
| `lint` | Any ESLint error or warning |
| `knip` | Unused files, exports or dependencies |
| `ng test` | Any failing unit test |
| `ng build` | Any bundle over its budget in [`angular.json`](angular.json) |
| `e2e` | Any failing [Playwright](e2e/) test: the demo is served and driven in Chrome at 1440 × 900, with the outside services replaced by fixed answers |
| `lighthouse` | Performance, accessibility, best practices or SEO below 90 on the demo build (median of three mobile runs, needs Chrome; Wikimedia is blocked so the score measures this app, not Commons) |

`npm install` points Git at the shared hooks in [`.githooks/`](../.githooks/pre-push); the pre-push hook runs the backend and frontend tests. Updates come from Dependabot, which holds TypeScript at 6.0 because TypeScript 7 is not supported by Angular 22.3 yet.

### Demo mode

```bash
npm run start:demo
```

The demo build needs no backend and starts signed in as an administrator. Guards still enforce authentication and roles. All 687 real reference assets are loaded lazily on opening the register and cached in sessionStorage; corrupt or unavailable storage falls back to the bundled catalog. User edits and saved forms remain in memory and reset on reload. Comuni-ITA, Nominatim, Wikimedia Commons and Google Maps are called for real.

## Building

| Command | Output |
|---|---|
| `npm run build` | Production build against the real backend |
| `npm run build:demo` | Demo build for GitHub Pages, served from `/bimap/` |

Both write to `dist/frontend/browser`.

## How it is built

- **Standalone components, signals and zoneless change detection** throughout.
- **Signal Forms** (`@angular/forms/signals`) for every form, with validation in the schema.
- **`rxResource`** for loading data, including the region → province → municipality chain.
- **Tailwind CSS and daisyUI** for all styling, with no component stylesheets. The theme lives in `src/tailwind.css`.
- **Functional guards and interceptors**; the JWT is kept in a signal-based `AuthService`.
- **Angular style guide naming**: feature folders and component files without a `.component` suffix.
- **No UI library besides daisyUI**: notifications go through a small `ToastService`.
- **Icons** from [ng-icons](https://ng-icons.github.io/ng-icons/) with the Lucide set; no hand-drawn SVGs.
- **GSAP** for entrances and the genie effect that closes cards into their menu item. It loads with the workspace, not on the first page, and every animation is skipped when the system asks for reduced motion.

## External services

| Service | Used for |
|---|---|
| [Comuni-ITA](https://github.com/Samurai016/Comuni-ITA) | Regions, provinces, municipalities and ISTAT codes |
| [Nominatim](https://nominatim.org/) | Turning an address into coordinates |
| Google Maps JavaScript API | Map tiles and Street View |

### Google Maps key

Street View needs a Google Maps JavaScript API key. It isn't in the source: the build inserts it as `GOOGLE_MAPS_KEY` through Angular's `define` option, and without one Street View doesn't load.

| Where | How |
|---|---|
| Local | `npx ng serve --define 'GOOGLE_MAPS_KEY="<your key>"'` |
| GitHub Pages demo | The `GOOGLE_MAPS_KEY` repository secret, read by [`pages.yml`](../.github/workflows/pages.yml) |
| Docker | `GOOGLE_MAPS_KEY` in your shell or the root `.env` before `docker compose up --build` |

A browser key always ends up in the built JavaScript, so restrict it in Google Cloud to the sites that use it (HTTP referrers) and to the Maps JavaScript API.

## Project structure

```
e2e                      Playwright tests of the main flows, with fixtures for the outside services
src/app
├── core                 App-wide plumbing
│   ├── auth             AuthService, guards, interceptor and auth models
│   └── demo             Mock data and the interceptor used by the demo build
├── shared               Autocomplete, dialogs, floating cards, animations, gallery, CSV preview, navbar, password field and toasts
└── features             One folder per page
    ├── home             Landing page
    ├── login            Sign in, sign up and sign out
    ├── assets           Asset registration, its service and models
    ├── workspace        Full-screen map, Street View panel and the shared map service
    └── users            User management, its service and models
```

## Reliability and UI

The unit suite covers sessions, late authentication responses, asynchronous place selection, autocomplete keyboard navigation, user actions, demo storage, photographs and CSV parsing/saving. TypeScript targets ESNext with explicit ES2023 and DOM libraries; it remains pinned to the Angular-compatible 6.0 release.

State uses Angular signals and rxResource, with dedicated auth and demo services. Sessions validate expiry, synchronize across tabs and retain an in-memory fallback when storage is blocked. Native dialogs handle focus and background interaction. Place autocomplete supports keyboard selection.

CSV export opens a bounded preview of the first ten records. Save CSV opens the native location picker where supported; other browsers use their configured download behavior. The table scrolls inside the dialog.

## Live heritage photographs

Home and login use the same gallery as the backend landing. The configured Wikimedia Commons API discovers freely licensed Italian Wiki Loves Monuments photographs, without a city list, photo URLs or an API key. One photograph is selected per page load. Titles are cleaned and credits link to the source and license.

The gallery requests 960-pixel thumbnails, keeps a five-photo metadata queue in sessionStorage for six hours, preloads queued images into the browser HTTP cache and replenishes near exhaustion. Image bytes are never written to sessionStorage. Initial retrieval still depends on Commons; requests and image loads time out after ten seconds and offer Retry on failure. The narrowly scoped CSP allows Commons API and image hosts while retaining autoCsp and Google Maps style support.
