# BiMap

Italy's heritage on one map: 124,000 records from the open catalogue of the Ministry of Culture, made easy to question. Search them, draw an area to see what it holds, see the building in Street View or in 3D, or upload a list of addresses and find the heritage near each one.

[![Quality checks](https://img.shields.io/github/actions/workflow/status/krishnapilato/bimap/ci.yml?branch=main&label=quality%20checks)](https://github.com/krishnapilato/bimap/actions/workflows/ci.yml)
[![Site](https://img.shields.io/github/actions/workflow/status/krishnapilato/bimap/pages.yml?branch=main&label=site)](https://krishnapilato.github.io/bimap/)
[![Lighthouse](https://img.shields.io/badge/lighthouse-100%20%C2%B7%20100%20%C2%B7%20100%20%C2%B7%2092-brightgreen)](#lighthouse)
[![Java 27](https://img.shields.io/badge/Java-27-orange)](backend/README.md)
[![Spring Boot 4.2](https://img.shields.io/badge/Spring_Boot-4.2-6db33f)](backend/README.md)
[![Angular 22](https://img.shields.io/badge/Angular-22-dd0031)](frontend/README.md)
[![License: All rights reserved](https://img.shields.io/badge/license-All%20rights%20reserved-blue)](LICENSE)

**[Open the map →](https://krishnapilato.github.io/bimap/)** No account needed.

> [!NOTE]
> **Desktop only.** BiMap is a working tool, with a large map beside its tables. It is deliberately not responsive: phones and small tablets are not supported.

[Why it exists](#why-it-exists) · [What it does](#what-it-does) · [Product decisions](#product-decisions) · [The five Ws](#the-five-ws) · [How it evolved](#how-it-evolved) · [Engineering](#engineering) · [Getting started](#getting-started)

---

## Why it exists

The State's catalogue of heritage is open, but hard to question. Asking *what is catalogued in this area, and how sure is its position* meant downloading **one file of 320 MB** and opening it in a GIS, or writing SPARQL against endpoints that **answered in 15 to 20 seconds or failed**, and then knowing which fields to trust: half the positions come from an address, and many records are published twice.

None of the ways in that we could use answers that question in a browser, for someone who is not a GIS specialist. BiMap does, in seconds, with no account and nothing to install, for the people who ask it most: architects, surveyors, planners and public offices.

It keeps four promises, explained in [`docs/decisions.md`](docs/decisions.md#principles): the State's data is shown as published; what is not known is said; it is free to run, whoever comes; and it is a tool for a desk.

## What it does

| Search the whole catalogue, grouped at every zoom | Each record says where it comes from and how sure its position is |
|---|---|
| ![The catalogue over Florence](docs/screenshots/explore.jpg) | ![A fortress with its outline, as the cataloguers drew it](docs/screenshots/record.jpg) |

| The building around an exact point, from OpenStreetMap, and said so | Street View looks at the record, up at its façade when its height is known |
|---|---|
| ![The Reggia di Caserta drawn from OpenStreetMap, with its courtyards](docs/screenshots/building.jpg) | ![Street View turned to a palace in Naples, looking up at its façade](docs/screenshots/street-view.jpg) |

| The record in Google's photorealistic 3D | What a drawn area holds |
|---|---|
| ![Castel Sant'Angelo in 3D beside its record](docs/screenshots/view-3d.jpg) | ![Records inside a drawn area](docs/screenshots/area.jpg) |

| Which places of a list are near heritage | Landing page |
|---|---|
| ![80 railway stations with the closest record to each](docs/screenshots/check-places.jpg) | ![Landing page](docs/screenshots/home.jpg) |

## Product decisions

The choices that shaped BiMap, and the numbers behind them. The full reasoning, and [what BiMap deliberately does not do](docs/decisions.md#what-bimap-deliberately-does-not-do), are in [`docs/decisions.md`](docs/decisions.md).

| Problem | Decision | Measured |
|---|---|---|
| The catalogue publishes many things twice: as a point and as an outline, or under two record standards | Merge them into one record each, keeping the outline and the fuller record; never merge houses that only share a town's point | 130,998 records became 124,085, with no distinct place lost |
| Official data must not be embellished | Show it word for word, and point out what looks wrong in separate fields instead of correcting it | All 124,085 names, descriptions and histories identical to the source; 6,342 of 6,367 outlines identical point by point, the other 25 joined from pieces |
| A public demo must not cost money, whoever uses it | No accounts for visitors, one instance that sleeps when idle, and a daily limit for all visitors together; the owner signs in with a passkey | A full visit costs 27 requests and 50 KB; the limit caps a day at 100,000 requests and 300 MB |
| Street View and 3D opened anywhere | Both look at the record: Street View turns from where Google took the photograph, frames the outline and looks up at the façade when its height is known; where Google has no photograph it says so instead of loading one | Nothing is guessed: no outline means Google's default view, no height means a level view, no photograph within 50 m means no Street View |
| Most records are only a point, which does not say which building it is | Draw the building around each exact point from OpenStreetMap, in its own colour, table and licence, and say that it is not the protected area | 36,844 of 57,543 exact points of buildings found theirs (64%); 2,163 have a height, which Street View uses to look up at the façade |
| Too many pins made the map slow and hard to read | Group records by 128 pixels and update only the pins that change | 52 groups became 21 over all of Italy; zooming holds 60 frames a second |

## The five Ws

- **What:** a read-only WebGIS on the State's open data. It searches ICCD's catalogue by text, category, region, period and protection, groups it on the map at every zoom, answers what lies inside a drawn area or an ISTAT boundary, and exports the results as CSV or GeoJSON for QGIS. Each record says how far its position can be trusted and links to the official one.
- **Why:** the catalogue is open but hard to question: a single file of 320 MB. It started as a chance to work hands-on with map layers while keeping the visual quality very high.
- **Who:** anyone who works around heritage: architects, surveyors, planners, public offices, researchers. Nobody needs an account; the owner signs in with a passkey for higher limits and the state of the service.
- **Where:** in the browser, for the whole of Italy.
- **When:** for a first look: before a site visit, while planning works, or to check a list of addresses. It isn't an official check: the catalogue doesn't cover Italy evenly, so no record doesn't mean no heritage, and protection must be confirmed by the Soprintendenza.

### In short

- **Why is it in English?** The project is read internationally. The records stay in Italian, exactly as the Ministry publishes them.
- **Why only a light theme?** The map is the screen, and it is light: dark windows would draw the eye to the frame instead of the places.
- **Is the data real, and how fresh?** Every record and position is ICCD's own, and so are the outlines in amber. The brown ones are buildings from OpenStreetMap, and say so. The catalogue comes out every three months, and a [scheduled workflow](.github/workflows/data.yml) rebuilds and checks the database after each edition. The edition in use is shown under the results.

The longer answers are in [`docs/decisions.md`](docs/decisions.md).

## How it evolved

BiMap started in 2023 as a personal project. Instead of being rewritten from scratch, it has been carried forward through every major release since.

| | Started with | Today |
|---|---|---|
| Frontend | Angular 15 | Angular 22 |
| Backend | Java 17, Spring Boot 3 | Java 27, Spring Boot 4.2 |
| Database | MySQL | One read-only SQLite file with spatial and full-text indexes |
| Data | Entered by hand | ICCD open data, through a Python pipeline |

- **Frontend:** standalone components, signals, resources and the new template control flow. The UI grew into a full-screen map with floating cards, Street View, a photorealistic 3D view, drawing, measuring and open-data layers.
- **Backend:** accounts, emails and forms are gone. What is left is a small read-only API with spatial and text queries, rate limits and one passkey.
- **Delivery:** the site on GitHub Pages, one Docker setup for the whole stack, and quality checks on every start, push and CI build.

The reasons behind each step are in [`docs/decisions.md`](docs/decisions.md).

## Engineering

The product is small on purpose; the engineering behind it is not. Everything below is for the people who build and run it.

### Quality

Nothing unclean reaches `main`. Both sides follow the same bar: strict compilers, static analysis with zero warnings and the same complexity limit, no unused code or dependencies, and tests that must pass before a push. The checks run in three places, each one stricter than the last, so a start stays fast:

| When | Backend | Frontend |
|---|---|---|
| Every start | Compiler and PMD (`spring-boot:run`, IntelliJ) | Type check, ESLint and knip (`npm start`) |
| Before every `git push` | Tests (`mvnw test`) | Tests (`ng test`) |
| [CI](.github/workflows/ci.yml) | Everything (`mvnw verify`) | Everything (`npm run check`, `npm run e2e`, `npm run lighthouse`) |

The [data pipeline](data/README.md) has its own CI job: Ruff and pytest.

The pre-push hook lives in [`.githooks/`](.githooks/pre-push); `npm install` in `frontend/` enables it.

<details>
<summary><strong>Every check, side by side</strong></summary>

| Check | Backend | Frontend |
|---|---|---|
| Compiler | `javac -Xlint:all -Werror` | `ngc` and `tsc` with TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters` |
| Templates | — | Angular strict templates, extended diagnostics as errors |
| Static analysis | [PMD 7](backend/pmd-ruleset.xml): unused code, bug patterns, clean-code rules, cognitive complexity up to 15 | [ESLint](frontend/eslint.config.mjs) with zero warnings: `typescript-eslint` strict type-checked, `angular-eslint`, SonarJS (cognitive complexity up to 15) |
| Unused code and dependencies | `dependency:analyze`: no unused declared dependency | knip: no unused file, export or dependency |
| Tests | JUnit 6 and MockMvc against a real sample of the catalogue: queries, files, limits, hostile input, passkey sign-in and the exact list of routes (57 tests) | Vitest (23 tests) |
| End-to-end tests | — | [Playwright](frontend/e2e/) drives the site on the real API in Chrome: search, filters, shared links, drawn areas, boundaries, exports, uploaded files, an API that is down, and signing in with the right and the wrong passkey (23 tests) |
| Budgets | — | Initial bundle up to 450 kB, any script up to 300 kB, any component style up to 4 kB |
| Lighthouse | — | 90 or more in every category, see below |
| Security headers | Content Security Policy with `default-src 'none'` and only `'self'` scripts and styles, `frame-ancestors 'none'`, `no-referrer` | Strict Content Security Policy: hashed scripts with `'strict-dynamic'` (`autoCsp`), `object-src 'none'`, `base-uri 'self'`; `'unsafe-eval'` only because the WebAssembly of Google's 3D view needs it |
| Docker | Both images built in CI | Both images built in CI |
| Dependabot | Weekly | Weekly; TypeScript held at 6.0 because TypeScript 7 is not supported by Angular 22.3 yet |

</details>

#### Lighthouse

In CI, the site is built and Lighthouse runs three times on the landing page and the map with its desktop settings, the only device BiMap is for. It fails if the median of any category is below 90.

| Page | Performance | Accessibility | Best practices | SEO |
|---|:-:|:-:|:-:|:-:|
| Landing page | 100 | 100 | 100 | 92 |
| Map | 97 | 96 | 96 | 92 |

Median of three runs, measured on 14 December 2026. The API is not running there, so the map is measured while it waits for its data.

### Architecture

```mermaid
flowchart LR
    iccd(["ICCD · Ministry of Culture<br/>open catalogue, 320 MB"])
    pipeline["Python pipeline<br/>checks · ISTAT places · indexes"]
    user((Desktop<br/>browser))
    web["Angular app<br/>GitHub Pages or nginx"]
    google(["Google Maps<br/>tiles · Street View · 3D"])

    subgraph api["API container"]
        spring["Spring Boot<br/>read-only REST"]
        db[("SQLite<br/>R*Tree · FTS5")]
    end

    iccd --> pipeline --> db
    user --> web
    user --> spring --> db
    user -.-> google

    classDef app fill:#5a3423,stroke:#5a3423,color:#fff
    classDef store fill:#f59e0b,stroke:#b45309,color:#18181b
    classDef service fill:#f4f4f5,stroke:#a1a1aa,color:#18181b
    class web,spring,pipeline app
    class db store
    class google,iccd service
```

- **Frontend** — Angular 22 single-page app styled with Tailwind CSS and daisyUI, with a Leaflet map, Google Street View and Google's photorealistic 3D view.
- **Backend** — a stateless API that only reads, documented with OpenAPI. The one account is the owner's, opened by a passkey set in its configuration.
- **Data** — one SQLite file built by the pipeline and opened read-only: nothing a visitor sends is ever stored.
- **Docker** — one image per service from the root [`Dockerfile`](Dockerfile). In [`compose.yaml`](compose.yaml), nginx serves the frontend and forwards `/api` to the backend over the private Compose network; the backend has no published port.

### Repository

| Folder | What is in it |
|---|---|
| [`data/`](data/README.md) | The Python pipeline that turns the open catalogue into the database. |
| [`backend/`](backend/README.md) | The read-only API. |
| [`frontend/`](frontend/README.md) | The Angular app. |
| [`docs/`](docs/decisions.md) | Project decisions and screenshots. |
| [`scripts/data/`](scripts/data/) | The scripts that rebuild the open-data layers from their sources. |

### Deployment

Every push to `main` builds the site and publishes it to GitHub Pages through [`pages.yml`](.github/workflows/pages.yml), once the `API_URL` repository variable holds the address of the API; until then the workflow leaves the published site alone. That address must also be in the `connect-src` of [`index.html`](frontend/src/index.html).

The API runs on Google Cloud Run: one instance at most, none while nobody uses it, so it stays within the free tier and the first visitor after a pause waits a few seconds. Its image carries the database, so a new edition of the data is a new image:

```bash
cd data && uv run bimap-data && cd ..
gcloud builds submit --region=europe-west1
gcloud run deploy bimap-api --region=europe-west1 --image=europe-west1-docker.pkg.dev/<project>/bimap/api \
  --allow-unauthenticated --max-instances=1 --memory=1Gi --cpu-boost \
  --set-env-vars=APP_FRONTEND_URL=<site's origin>,OWNER_DOMAIN=<site's domain>,OWNER_PASSKEYS=<public key>,SERVER_FORWARD_HEADERS_STRATEGY=native
```

`native` makes the API count requests by the address Google saw, not by one a visitor can write in a header.

For a server of your own, `docker compose up -d --build` runs the full stack: put it behind an HTTPS reverse proxy.

### Open data

Everything on the map is public open data. The catalogue goes through the [pipeline](data/README.md); the layers are rebuilt with the scripts in [`scripts/data/`](scripts/data/) and served as static files with the app. The photographs of the catalogue have a non-commercial licence, so records link to them instead of showing them.

| Layer | Source | Licence |
|---|---|---|
| The catalogue (130,998 places, merged into one record each) | [ICCD](https://dati.cultura.gov.it/), Catalogo generale dei beni culturali, immovable heritage | CC BY 4.0 |
| Buildings around the exact points | [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, extract by [Geofabrik](https://download.geofabrik.de/europe/italy.html) | ODbL 1.0 |
| Regions, provinces, municipalities | [ISTAT](https://www.istat.it/), generalised administrative boundaries at 1 January 2026 | CC BY |
| Places of culture (6,123 with coordinates) | [Ministry of Culture](https://dati.cultura.gov.it/), DBUnico places of culture, read in December 2026 | CC BY 3.0 IT |

The map credits name ICCD always, ISTAT and MiC while their layers are shown.

The photograph on the landing page is [Punta della Dogana, Venice](https://commons.wikimedia.org/wiki/File:Venezia_-_Punta_della_Dogana_-_2024-09-24_07-52-02_001.jpg) by Matteo Pappadopoli, resized, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The 80 railway stations of the example are from [Wikidata](https://www.wikidata.org/), CC0.

## Getting started

> [!NOTE]
> **Bring your own Google Maps API key.** The repository doesn't include one, and the key of the live site is restricted to its address, so it won't work on another address. Everything else runs without a key; only Street View and the 3D view need one. Create a key for the Maps JavaScript API in [Google Cloud](https://console.cloud.google.com/google/maps-apis/credentials); for the 3D view, also enable the Map Tiles API and raise the Maps JavaScript API quotas named "3D Map loads", which start at 0. Restrict the key to your own addresses (for example `http://localhost:4200/*` and `http://localhost:8080/*`), and pass it as `GOOGLE_MAPS_KEY` as described in the [frontend README](frontend/README.md#google-maps-key).

### With Docker

Requires Docker with Compose, and [uv](https://docs.astral.sh/uv/) to build the database first (it downloads 320 MB once). From the repository root:

```bash
cd data && uv run bimap-data && cd ..
docker compose up -d --build
```

For Street View, put `GOOGLE_MAPS_KEY=<your key>` in a `.env` file at the repository root; Git ignores it.

Everything goes through one port. nginx serves the app and forwards every path under `/api/` to the backend, which has no port of its own:

| What | Address |
|---|---|
| The app | <http://localhost:8080> |
| Backend landing page | <http://localhost:8080/api/> |
| Swagger UI | <http://localhost:8080/api/swagger-ui.html> |
| Health check | <http://localhost:8080/api/actuator/health> |
| Any API endpoint | `/api` + the path from the [API reference](backend/README.md#api), for example `GET http://localhost:8080/api/catalogue` |

### Without Docker

Build the database as described in the [data README](data/README.md) and start the API as in the [backend README](backend/README.md), then the frontend. It requires Node.js and npm.

```bash
cd frontend
npm install
npm start
```

`npm start` runs the quick [checks](frontend/README.md#checks), then opens <http://localhost:4200>. The frontend talks to the API at `http://localhost:8080`, set in `frontend/src/environments/`. For Street View, start it with your key instead: `npx ng serve --define 'GOOGLE_MAPS_KEY="<your key>"'`.

## License

All rights reserved — see LICENSE
