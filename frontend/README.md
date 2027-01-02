# BiMap Frontend

Angular client of BiMap: searches the open catalogue of Italian heritage on a map, asks what an area or an ISTAT boundary holds, finds the heritage near a list of points, and opens any place in Street View and in 3D.

![The catalogue over Florence](../docs/screenshots/explore.jpg)

## Pages

| Route | Page | Access |
|---|---|---|
| `/` | Landing page over a photograph of Venice | everyone |
| `/explore` | Search, filters and records over the full-screen map; `?record=` opens one of them | everyone |
| `/list` | Check a whole list of places, as CSV or GeoJSON: how many records lie around each, and which is the closest. Try it with the 80 stations of the example | everyone |
| `/owner` | State of the API and its limits | the owner, with a passkey |

The map stays in place while the cards over it change, and remembers its place between visits. Records are grouped by the API at each zoom; a pin that no zoom can split lists its records. The name of a town, a province or a region takes the map there. Clicking an ISTAT boundary asks what lies inside; a drawn area also limits the list, the map and the file to it. Press `?` for the keyboard shortcuts.

Cards open at the side, over a map that is seen first, and can be dragged anywhere in the tab; each remembers where it was left, and closes into its menu item. On the first visit a silent demonstration of about three seconds shows that the records can be opened; any key or click ends it. Their tables show as many rows as fit, so no card scrolls.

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
| `npm start` | `npm run check:start` | `typecheck`, `lint`, `knip`: about 10 seconds, no network |
| Before every `git push` | `ng test` | The unit tests |
| [CI](../.github/workflows/ci.yml) | `npm run check`, `npm run e2e`, `npm run lighthouse` | The start checks, then `ng test`, `ng build`, `e2e` and `lighthouse` |

| Step | Fails on |
|---|---|
| `typecheck` | Any TypeScript or Angular template error, including unused locals and parameters |
| `lint` | Any ESLint error or warning |
| `knip` | Unused files, exports or dependencies |
| `ng test` | Any failing unit test |
| `ng build` | Any bundle over its budget in [`angular.json`](angular.json) |
| `e2e` | Any failing [Playwright](e2e/) test: the site runs on the real API with a sample of the catalogue, driven in Chrome at 1440 × 900 with a virtual passkey. Build the API first: `./mvnw package` in `backend` |
| `lighthouse` | Performance, accessibility, best practices or SEO below 90 on the GitHub Pages build (median of three desktop runs, needs Chrome) |

`npm install` points Git at the shared hooks in [`.githooks/`](../.githooks/pre-push); the pre-push hook runs the backend and frontend tests. Updates come from Dependabot, which holds TypeScript at 6.0 because TypeScript 7 is not supported by Angular 22.3 yet.

## Building

| Command | Output |
|---|---|
| `npm run build` | Production build against the real backend |
| `npm run build:pages` | Build for GitHub Pages, served from `/bimap/`; takes the API's address as `--define API_URL` |

Both write to `dist/frontend/browser`.

## How it is built

- **Standalone components, signals and zoneless change detection** throughout.
- **`rxResource`** for loading data; the last answer stays on screen while the next one loads.
- **Tailwind CSS and daisyUI** for all styling. The theme lives in `src/tailwind.css`; what only the map or its glass wears is in the few stylesheets loaded with them, so the first page stays light.
- **Functional guards and interceptors**; the owner's token lives in memory, in `OwnerService`, and goes only to the API.
- **Angular style guide naming**: feature folders and component files without a `.component` suffix.
- **No UI library besides daisyUI**: notifications go through a small `ToastService`.
- **Icons** from [ng-icons](https://ng-icons.github.io/ng-icons/) with the Phosphor set; no hand-drawn SVGs.
- **Angular CDK** (`@angular/cdk/drag-drop`) to drag the floating card, anywhere in the tab.
- **GSAP** for entrances and the genie effect that closes cards into their menu item. It loads with the workspace, not on the first page, and every animation is skipped when the system asks for reduced motion.

## External services

| Service | Used for |
|---|---|
| [BiMap API](../backend/README.md) | The catalogue |
| Google Maps JavaScript API | Map tiles and Street View |

### Google Maps key

Street View needs a Google Maps JavaScript API key. It isn't in the source: the build inserts it as `GOOGLE_MAPS_KEY` through Angular's `define` option, and without one Street View and the 3D view don't load.

| Where | How |
|---|---|
| Local | `npx ng serve --define 'GOOGLE_MAPS_KEY="<your key>"'` |
| GitHub Pages | The `GOOGLE_MAPS_KEY` repository secret, read by [`pages.yml`](../.github/workflows/pages.yml) |
| Docker | `GOOGLE_MAPS_KEY` in your shell or the root `.env` before `docker compose up --build` |

A browser key always ends up in the built JavaScript, so restrict it in Google Cloud to the sites that use it (HTTP referrers) and to the Maps JavaScript API.

## Project structure

```
e2e                      Playwright tests on the real API
src/app
├── core                 The API client and the owner's session
├── shared               Floating cards, animations, navbar, pager, files, storage and toasts
└── features             One folder per page
    ├── home             Landing page
    ├── workspace        Full-screen map, drawing tools, layers, Street View and 3D
    ├── explore          Search, pins, records and the questions asked on the map
    ├── list             The user's own points
    └── owner            State and limits of the API
```
