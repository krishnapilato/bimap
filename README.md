# BiMap

A web application for registering Italian heritage assets on a map: pick a place, check it in Street View or in 3D, outline and measure the site, save its details. Administrators manage who can use it.

[![Quality checks](https://img.shields.io/github/actions/workflow/status/krishnapilato/bimap/ci.yml?branch=main&label=quality%20checks)](https://github.com/krishnapilato/bimap/actions/workflows/ci.yml)
[![Demo](https://img.shields.io/github/actions/workflow/status/krishnapilato/bimap/pages.yml?branch=main&label=demo)](https://krishnapilato.github.io/bimap/)
[![Lighthouse](https://img.shields.io/badge/lighthouse-100%20%C2%B7%20100%20%C2%B7%20100%20%C2%B7%2092-brightgreen)](#lighthouse)
[![Java 27](https://img.shields.io/badge/Java-27-orange)](backend/README.md)
[![Spring Boot 4.2](https://img.shields.io/badge/Spring_Boot-4.2-6db33f)](backend/README.md)
[![Angular 22](https://img.shields.io/badge/Angular-22-dd0031)](frontend/README.md)
[![License: All rights reserved](https://img.shields.io/badge/license-All%20rights%20reserved-blue)](LICENSE)

**[Try the live demo →](https://krishnapilato.github.io/bimap/)** It runs entirely in the browser with mock data, no sign-in needed.

> [!NOTE]
> **Desktop only.** BiMap is a back-office tool, built for long working sessions at a computer with a large map beside the forms. It is deliberately not responsive: phones and small tablets are not supported.

[The five Ws](#the-five-ws) · [How it evolved](#how-it-evolved) · [Screenshots](#screenshots) · [Quality](#quality) · [Architecture](#architecture) · [Getting started](#getting-started) · [Deployment](#deployment)

---

## The five Ws

- **What:** a map-first register of Italian heritage assets. You pick a place on the map or from the register, check it in Street View, outline the site, and save its address, ISTAT code, coordinates and area. Any area you sketch, and any region, province or municipality from the ISTAT boundaries, tells which saved assets and places of culture lie inside it, and exports them as GeoJSON for QGIS. The Ministry of Culture's places of culture show on the map and can become assets in one click. Administrators manage users and roles.
- **Why:** it started as a chance to work hands-on with map layers (tiles, overlays, clustered pins, Street View coverage) while keeping the visual quality very high.
- **Who:** people who catalogue heritage sites, and the administrators who decide who can sign in and edit.
- **Where:** in the browser. The map covers Italy only, from Lampedusa to the Alps. The live demo runs on GitHub Pages with mock data, and the full stack runs with Docker.
- **When:** whenever an asset needs to be placed or checked on the ground: before a site visit, while cleaning up register entries, or when a location has to be confirmed in Street View.

## How it evolved

BiMap started in 2023 as a personal project. Instead of being rewritten from scratch, it has been carried forward through every major release since.

| | Started with | Today |
|---|---|---|
| Frontend | Angular 15 | Angular 22 |
| Backend | Java 17, Spring Boot 3 | Java 27, Spring Boot 4.2 |
| Database | MySQL | SQLite with Flyway migrations |

- **Frontend:** now built on standalone components, signals, resources, the new template control flow and Signal Forms. The UI grew into a full-screen map workspace with floating cards, Street View, a photorealistic 3D view and light GIS tools: drawing, measuring, area queries, GeoJSON export and open-data layers (ISTAT boundaries, the Ministry of Culture's places of culture).
- **Backend:** records for requests and responses, Java module imports, Jackson 3, and Spring Security's built-in JWT support in place of a hand-written token layer.
- **Delivery:** one Docker setup for the whole stack, a browser-only demo on GitHub Pages, and quality checks on every start, push and CI build.

The reasons behind each step are in [`docs/decisions.md`](docs/decisions.md).

## Screenshots

| An asset outlined and measured, beside a saved outline | What a sketched area holds, ready to export as GeoJSON |
|---|---|
| ![Register an asset with its outline](docs/screenshots/frontend-assets.jpg) | ![Saved assets inside a sketched area](docs/screenshots/frontend-area-query.jpg) |

| Users | Landing page |
|---|---|
| ![Users](docs/screenshots/frontend-users.jpg) | ![Landing page](docs/screenshots/frontend-home.jpg) |

| API documentation | |
|---|---|
| ![Swagger UI](docs/screenshots/backend-swagger.jpg) | |

## Quality

Nothing unclean reaches `main`. Both sides follow the same bar: strict compilers, static analysis with zero warnings and the same complexity limit, no unused code or dependencies, and tests that must pass before a push. The checks run in three places, each one stricter than the last, so a start stays fast:

| When | Backend | Frontend |
|---|---|---|
| Every start | Compiler and PMD (`spring-boot:run`, IntelliJ) | Type check, ESLint and knip (`npm start`) |
| Before every `git push` | Tests (`mvnw test`) | Tests (`ng test`) |
| [CI](.github/workflows/ci.yml) | Everything (`mvnw verify`) | Everything (`npm run check`, `npm run e2e`, `npm run lighthouse`) |

The pre-push hook lives in [`.githooks/`](.githooks/pre-push); `npm install` in `frontend/` enables it.

<details>
<summary><strong>Every check, side by side</strong></summary>

| Check | Backend | Frontend |
|---|---|---|
| Compiler | `javac -Xlint:all -Werror` | `ngc` and `tsc` with TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters` |
| Templates | — | Angular strict templates, extended diagnostics as errors |
| Static analysis | [PMD 7](backend/pmd-ruleset.xml): unused code, bug patterns, clean-code rules, cognitive complexity up to 15 | [ESLint](frontend/eslint.config.mjs) with zero warnings: `typescript-eslint` strict type-checked, `angular-eslint`, SonarJS (cognitive complexity up to 15) |
| Unused code and dependencies | `dependency:analyze`: no unused declared dependency | knip: no unused file, export or dependency |
| Tests | JUnit 6, MockMvc and Mockito against real SQLite, with concurrent account/rate-limit checks, migration/backup coverage and area validation (83 tests) | Vitest (79 tests) |
| End-to-end tests | — | [Playwright](frontend/e2e/) drives the demo in Chrome at desktop size: sign-in and confirmed sign-out, saving an asset with its outline, area queries and the eraser, the map layers and the places of culture inside an area, the register and CSV preview, cards remembered across reloads, shortcuts and users (24 tests) |
| Budgets | — | Initial bundle up to 450 kB, any script up to 300 kB, any component style up to 4 kB |
| Lighthouse | — | 90 or more in every category, see below |
| Security headers | Content Security Policy with `default-src 'none'` and only `'self'` scripts and styles, `frame-ancestors 'none'`, `no-referrer` | Strict Content Security Policy: hashed scripts with `'strict-dynamic'` (`autoCsp`), `object-src 'none'`, `base-uri 'self'`; `'unsafe-eval'` only because the WebAssembly of Google's 3D view needs it |
| Docker | Both images built in CI | Both images built in CI |
| Dependabot | Weekly | Weekly; TypeScript held at 6.0 because TypeScript 7 is not supported by Angular 22.3 yet |

</details>

### Lighthouse

In CI, the demo is built and Lighthouse runs three times on the landing and sign-in pages with mobile settings (simulated slow 4G, 4× slower CPU). It fails if the median of any category is below 90.

| Page | Performance | Accessibility | Best practices | SEO |
|---|:-:|:-:|:-:|:-:|
| Landing page | 100 | 100 | 100 | 92 |
| Sign in | 99 | 100 | 100 | 92 |

Median of three runs, measured on 9 December 2026 with Lighthouse 13.6.

## Architecture

```mermaid
flowchart LR
    user((Desktop<br/>browser))

    subgraph compose["Docker Compose"]
        web["nginx + Angular app<br/>port 8080"]
        api["Spring Boot REST API<br/>JWT · OpenAPI"]
        db[("SQLite<br/>Docker volume")]
    end

    subgraph external["External services"]
        google(["Google Maps<br/>tiles · Street View · 3D"])
        comuni(["Comuni-ITA API<br/>regions · provinces · ISTAT codes"])
        nominatim(["Nominatim<br/>address lookup"])
        opendata(["ISTAT · Ministry of Culture<br/>open data, built into the app"])
        smtp(["SMTP server<br/>emails"])
    end

    user --> web
    web -- "/api" --> api
    api --> db
    api --> smtp
    user -.-> google
    user -.-> comuni
    user -.-> nominatim
    opendata -. "scripts/data" .-> web

    classDef app fill:#18181b,stroke:#18181b,color:#fff
    classDef store fill:#f59e0b,stroke:#b45309,color:#18181b
    classDef service fill:#f4f4f5,stroke:#a1a1aa,color:#18181b
    class web,api app
    class db store
    class google,comuni,nominatim,smtp,opendata service
```

Solid arrows are requests inside the Compose network; dotted arrows are calls the app makes straight from the browser.

- **Frontend** — Angular 22 single-page app styled with Tailwind CSS and daisyUI, with a Leaflet map, Google Street View and Google's photorealistic 3D view.
- **Backend** — stateless REST API secured with JWT, documented with OpenAPI.
- **Database** — SQLite with Flyway migrations, holding users, saved forms and the asset register.
- **Docker** — one image per service from the root [`Dockerfile`](Dockerfile). In [`compose.yaml`](compose.yaml), nginx serves the frontend and forwards `/api` to the backend over the private Compose network; the backend has no published port.

## Repository

| Folder | What is in it |
|---|---|
| [`backend/`](backend/README.md) | The REST API, security and database migrations. |
| [`frontend/`](frontend/README.md) | The Angular client, including the demo build for GitHub Pages. |
| [`docs/`](docs/decisions.md) | Project decisions and screenshots. |
| [`scripts/data/`](scripts/data/) | The scripts that rebuild the open-data layers from their sources. |

## Getting started

> [!NOTE]
> **Bring your own Google Maps API key.** The repository doesn't include one, and the key used by the live demo is restricted to the demo's site, so it won't work on another address. Everything else runs without a key; only Street View and the 3D view need one. Create a key for the Maps JavaScript API in [Google Cloud](https://console.cloud.google.com/google/maps-apis/credentials); for the 3D view, also enable the Map Tiles API and raise the Maps JavaScript API quotas named "3D Map loads", which start at 0. Restrict the key to your own addresses (for example `http://localhost:4200/*` and `http://localhost:8080/*`), and pass it as `GOOGLE_MAPS_KEY` as described in the [frontend README](frontend/README.md#google-maps-key).

### With Docker

Requires Docker with Compose. From the repository root:

```bash
cp backend/.env.example backend/.env
docker compose up -d --build
```

Fill in `backend/.env` first. For Street View, also put `GOOGLE_MAPS_KEY=<your key>` in a `.env` file at the repository root; Git ignores it.

Everything goes through one port. nginx serves the app and forwards every path under `/api/` to the backend, which has no port of its own:

| What | Address |
|---|---|
| The app | <http://localhost:8080> |
| Backend landing page | <http://localhost:8080/api/> |
| Swagger UI | <http://localhost:8080/api/swagger-ui.html> |
| Health check | <http://localhost:8080/api/actuator/health> |
| Any API endpoint | `/api` + the path from the [API reference](backend/README.md#api), for example `POST http://localhost:8080/api/auth/login` |

The database lives in the `bimap-data` volume; `docker compose down -v` deletes it.

### Without Docker

Start the backend as described in the [backend README](backend/README.md), then the frontend. It requires Node.js and npm.

```bash
cd frontend
npm install
npm start
```

`npm start` runs the quick [checks](frontend/README.md#checks), then opens <http://localhost:4200>. The frontend talks to the API at `http://localhost:8080`, set in `frontend/src/environments/`. For Street View, start it with your key instead: `npx ng serve --define 'GOOGLE_MAPS_KEY="<your key>"'`.

With the `dev` profile enabled in `backend/.env`, the backend creates demo accounts with the password `12345678`, for example `giulia.rossi@bimap.com` (administrator) and `marco.bianchi@bimap.com` (user).

To try the frontend without any backend, run `npm run start:demo` instead.

## Deployment

Every push to `main` builds the demo and publishes it to GitHub Pages through [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

For a server, `docker compose up -d --build` runs the full stack. Put it behind an HTTPS reverse proxy, set the secrets in `backend/.env` as real environment variables, leave the `dev` profile off and back up the `bimap-data` volume with `sqlite3 .backup`. The [backend README](backend/README.md#before-going-to-production) has the full checklist, and [`docs/decisions.md`](docs/decisions.md) lists the known gaps.

## Open data

The map layers come from public open data, rebuilt with the scripts in [`scripts/data/`](scripts/data/) and served as static files with the app:

| Layer | Source | Licence |
|---|---|---|
| Regions, provinces, municipalities | [ISTAT](https://www.istat.it/), generalised administrative boundaries at 1 January 2026 | CC BY |
| Places of culture (6,123 with coordinates) | [Ministry of Culture](https://dati.cultura.gov.it/), DBUnico places of culture, read in December 2026 | CC BY 3.0 IT |

The map credits name ISTAT and MiC while their layers are shown.

The photograph on the landing and sign-in pages is [Punta della Dogana, Venice](https://commons.wikimedia.org/wiki/File:Venezia_-_Punta_della_Dogana_-_2024-09-24_07-52-02_001.jpg) by Matteo Pappadopoli, resized, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## License

All rights reserved — see LICENSE
