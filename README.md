# BiMap

**Italy's heritage on one map.** 124,000 records from the open catalogue of the Ministry of Culture, for the people who need an answer before a site visit and not a file to open in a GIS.

**[Open the map →](https://krishnapilato.github.io/bimap/)** Nothing to install, no account. Made for a desktop screen.

![A tour of BiMap in 41 seconds: from the landing page to Venice by its name, the record of Palazzo Ducale and the palace in 3D, the years chosen among the filters, the records inside a drawn rectangle, the window carried by hand and drawn into the menu, and 80 railway stations checked at once](docs/screenshots/tour.webp)

<sub>Recorded on the site, slightly faster than life; the wait for Google's 3D view is cut.</sub>

[![Quality checks](https://img.shields.io/github/actions/workflow/status/krishnapilato/bimap/ci.yml?branch=main&label=quality%20checks)](https://github.com/krishnapilato/bimap/actions/workflows/ci.yml)
[![Site](https://img.shields.io/github/actions/workflow/status/krishnapilato/bimap/pages.yml?branch=main&label=site)](https://krishnapilato.github.io/bimap/)
[![Lighthouse](https://img.shields.io/badge/lighthouse-100%20%C2%B7%20100%20%C2%B7%20100%20%C2%B7%2092-brightgreen)](#lighthouse)
[![Java 27](https://img.shields.io/badge/Java-27-orange)](backend/README.md)
[![Spring Boot 4.2](https://img.shields.io/badge/Spring_Boot-4.2-6db33f)](backend/README.md)
[![Angular 22](https://img.shields.io/badge/Angular-22-dd0031)](frontend/README.md)
[![License: All rights reserved](https://img.shields.io/badge/license-All%20rights%20reserved-blue)](LICENSE)

[The problem](#the-problem) · [Three questions](#three-questions-three-ways-in) · [Design](#design) · [Limits](#what-it-will-not-tell-you) · [Engineering](#engineering) · [Getting started](#getting-started) · [Decisions](docs/decisions.md)

---

## The problem

The State's catalogue of heritage is open, but hard to question. *What is catalogued in this area, and how sure is its position?* meant downloading **one file of 320 MB** into a GIS, or writing SPARQL against endpoints that **answered in 15 to 20 seconds or failed**. Then came the harder part, knowing what to trust: more than a third of the positions are worked out from an address, and thousands of records are published twice.

Architects, surveyors, planners and public offices ask that question all the time, and most of them are not GIS specialists. BiMap answers it in the browser, in seconds.

## Three questions, three ways in

**Where is it?** Search by name, kind, town or address; the name of a town, a province or a region takes the map there. Each record says how its position was found, and links to the official one.

**What is in this area?** Draw a shape, and the list, the map and the file keep to it. Or click a region, a province or a municipality.

**What is near my places?** Upload a list, and see how many records lie around each place and which is the closest.

| A record, with the outline its cataloguers drew | The building around an exact point, from OpenStreetMap |
|---|---|
| ![A fortress with its outline beside its record](docs/screenshots/record.jpg) | ![The Reggia di Caserta with its courtyards](docs/screenshots/building.jpg) |

| Street View, turned to the façade | A record in Google's photorealistic 3D |
|---|---|
| ![Street View looking up at a palace in Naples](docs/screenshots/street-view.jpg) | ![Castel Sant'Angelo in 3D beside its record](docs/screenshots/view-3d.jpg) |

Search results can be saved as CSV or GeoJSON, ready for QGIS, after a look at what the file holds; a checked list as CSV.

## Design

Four principles decide when two good ideas pull apart.

| Principle | On the screen |
|---|---|
| **The State's data is shown as published** | Records stay word for word, in Italian. Doubts stand beside them, in fields of their own |
| **Say what is not known** | Exact and approximate positions are told apart in words. Amber is the official outline, brown is OpenStreetMap's. When the catalogue does not answer, the map says so |
| **The map is the screen** | Windows float, move and fold away into the menu. One light theme, no scrolling tables, and only the filters in use on show |
| **Free to run, whoever comes** | No accounts for visitors, nothing stored, and limits that stop the API before the free tier ends |

What they changed, in numbers:

| Problem | Decision | Result |
|---|---|---|
| Dots covered the map | Group records by 192 pixels, and show a group only at the zoom it was made for | 52 groups became 15, measured over all of Italy |
| From far away there was little to tell apart | The farthest view is about a province | About 330 × 200 km on a laptop's screen |
| Zooming out showed grey squares | A light map underneath, and only the tiles of where the zoom ends | 277 requests became 32 over six levels |
| Many things were published twice | One record for each, keeping the outline and the fuller text | 130,998 records became 124,085, with no distinct place lost |
| A point does not say which building it is | Draw the building from OpenStreetMap, and say it is not the protected area | 36,844 of 57,543 exact points of buildings found theirs |

The reasoning and the cost of each choice are in **[Decisions](docs/decisions.md)**, with [what BiMap deliberately does not do](docs/decisions.md#what-bimap-deliberately-does-not-do).

## What it will not tell you

- **That a place has no heritage.** The catalogue covers Italy unevenly: 15,134 records lie in Emilia-Romagna, 377 in Sicily.
- **That a building is protected today.** Only the Soprintendenza can confirm it. BiMap is for a first look.
- **What happened yesterday.** The catalogue comes out every three months. The edition in use is shown under the results.

## Engineering

BiMap started in 2023 on Angular 15, Java 17 and MySQL, with records typed in by hand. It has been carried forward through every major release since, and made smaller on the way: accounts, emails and forms are gone, and what is left is a map, a read-only API and a data pipeline.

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

| Folder | What is in it |
|---|---|
| [`frontend/`](frontend/README.md) | The Angular 22 app: Tailwind CSS, daisyUI and Leaflet, with Google Street View and 3D |
| [`backend/`](backend/README.md) | The read-only API: Java 27 and Spring Boot 4.2, documented with OpenAPI |
| [`data/`](data/README.md) | The Python pipeline that turns the catalogue into one SQLite file |
| [`scripts/data/`](scripts/data/) | The scripts that rebuild the open-data layers |
| [`docs/`](docs/decisions.md) | Decisions and screenshots |

### Quality

Both sides follow the same bar: strict compilers, no warnings, no unused code or dependencies, and tests that pass before a push. Each check runs where it is cheapest:

| When | Backend | Frontend |
|---|---|---|
| Every start | Compiler, PMD and Checkstyle | Types, ESLint and knip |
| Before every push | Tests | Tests |
| [CI](.github/workflows/ci.yml) | Everything (`mvnw verify`) | Everything, with end-to-end tests and Lighthouse |

The [data pipeline](data/README.md) has its own CI job, with Ruff and pytest. `npm install` in `frontend/` turns on the [pre-push hook](.githooks/pre-push).

<details>
<summary><strong>Every check, side by side</strong></summary>

| Check | Backend | Frontend |
|---|---|---|
| Compiler | `javac -Xlint:all -Werror` | `ngc` and `tsc` with TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters` |
| Templates | — | Angular strict templates, extended diagnostics as errors |
| Static analysis | [PMD 7](backend/pmd-ruleset.xml): unused code, bug patterns, clean-code rules, cognitive complexity up to 15. [SpotBugs](backend/spotbugs-exclude.xml) on the compiled code, at its highest effort and lowest threshold | [ESLint](frontend/eslint.config.mjs) with zero warnings: `typescript-eslint` strict type-checked, `angular-eslint`, SonarJS (cognitive complexity up to 15) |
| Layout and naming | [Checkstyle](backend/checkstyle.xml), tests included | — |
| Unused code and dependencies | `dependency:analyze`: no unused declared dependency | knip: no unused file, export or dependency |
| Tests | JUnit 6 and MockMvc against a real sample of the catalogue: queries, files, limits, hostile input, passkey sign-in and the exact list of routes (71 tests) | Vitest (79 tests) |
| Coverage | JaCoCo: at least 95% of the lines and 80% of the branches | — |
| End-to-end tests | — | [Playwright](frontend/e2e/) drives the site on the real API in Chrome: search, places by name, filters, shared links, drawn areas, boundaries, exports, uploaded files, an API that is down, and signing in with the right and the wrong passkey (74 tests) |
| Budgets | — | Initial bundle up to 450 kB, any script up to 302 kB, any component style up to 4 kB |
| Lighthouse | — | 90 or more in every category, see below |
| Security headers | Content Security Policy with `default-src 'none'` and only `'self'` scripts and styles, `frame-ancestors 'none'`, `no-referrer` | Strict Content Security Policy: hashed scripts with `'strict-dynamic'` (`autoCsp`), `object-src 'none'`, `base-uri 'self'`; `'unsafe-eval'` only because the WebAssembly of Google's 3D view needs it |
| Docker | Both images built in CI | Both images built in CI |
| Dependabot | Weekly | Weekly; TypeScript held at 6.0 because TypeScript 7 is not supported by Angular 22.3 yet |

</details>

### Lighthouse

In CI, the site is built and Lighthouse runs three times on the landing page and the map with its desktop settings, the only device BiMap is for. It fails if the median of any category is below 90.

| Page | Performance | Accessibility | Best practices | SEO |
|---|:-:|:-:|:-:|:-:|
| Landing page | 100 | 100 | 100 | 92 |
| Map | 98 | 100 | 96 | 92 |

Median of three runs, measured on 2 January 2027. The API is not running there, so the map is measured while it waits for its data.

### Deployment

Every push to `main` builds the site and publishes it to GitHub Pages through [`pages.yml`](.github/workflows/pages.yml), once the `API_URL` repository variable holds the address of the API; until then the workflow leaves the published site alone. That address must also be in the `connect-src` of [`index.html`](frontend/src/index.html).

The API runs on Google Cloud Run: one instance at most, none while nobody uses it, with [limits](docs/decisions.md#one-place-for-every-limit) that stop it before the free tier ends; the first visitor after a pause waits a few seconds. Its image carries the database, so a new edition of the data is a new image:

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

The catalogue's photographs have a non-commercial licence, so records link to them instead of showing them.

| Layer | Source | Licence |
|---|---|---|
| The catalogue (130,998 places, merged into one record each) | [ICCD](https://dati.cultura.gov.it/), Catalogo generale dei beni culturali, immovable heritage | CC BY 4.0 |
| Buildings around the exact points | [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, extract by [Geofabrik](https://download.geofabrik.de/europe/italy.html) | ODbL 1.0 |
| Regions, provinces, municipalities | [ISTAT](https://www.istat.it/), generalised administrative boundaries at 1 January 2026, with the mergers and new names up to 2 January 2027 | CC BY |
| Places of culture (6,123 with coordinates) | [Ministry of Culture](https://dati.cultura.gov.it/), DBUnico places of culture, read in December 2026 | CC BY 3.0 IT |

The map credits always name all of them.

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
| Any API endpoint | `/api` + the path from the [API reference](backend/README.md#endpoints), for example `GET http://localhost:8080/api/catalogue` |

### Without Docker

Build the database as described in the [data README](data/README.md) and start the API as in the [backend README](backend/README.md), then the frontend. It requires Node.js and npm.

```bash
cd frontend
npm install
npm start
```

`npm start` runs the quick [checks](frontend/README.md#checks), then opens <http://localhost:4200>. The frontend talks to the API at `http://localhost:8080`, set in `frontend/src/environments/`. For Street View, start it with your key instead: `npx ng serve --define 'GOOGLE_MAPS_KEY="<your key>"'`.

## License

All rights reserved. The source is published to be read, not reused: see [LICENSE](LICENSE).
