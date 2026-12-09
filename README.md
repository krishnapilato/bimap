# BiMap

A web application for registering Italian heritage assets on a map: pick a place, check it in Street View, save its details. Administrators manage who can use it.

[![CI](https://github.com/krishnapilato/bimap/actions/workflows/ci.yml/badge.svg)](https://github.com/krishnapilato/bimap/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Live demo:** [krishnapilato.github.io/bimap](https://krishnapilato.github.io/bimap/) — runs entirely in the browser with mock data, no sign-in needed.

---

## The five Ws

- **What:** a map-first register of Italian heritage assets. You pick a place on the map or from the register, check it in Street View, and save its address, ISTAT code and coordinates. Administrators manage users and roles.
- **Why:** it started as a chance to work hands-on with map layers (tiles, overlays, clustered pins, Street View coverage) while keeping the visual quality very high.
- **Who:** people who catalogue heritage sites, and the administrators who decide who can sign in and edit.
- **Where:** in the browser. The map covers Italy only, from Lampedusa to the Alps. The live demo runs on GitHub Pages with mock data, and the full stack runs with Docker.
- **When:** whenever an asset needs to be placed or checked on the ground: before a site visit, while cleaning up register entries, or when a location has to be confirmed in Street View.

## Screenshots

### Frontend

| Landing page | Sign in |
|---|---|
| ![Landing page](docs/screenshots/frontend-home.jpg) | ![Sign in](docs/screenshots/frontend-login.jpg) |

| Asset register with saved pins | Street View panel (build without a Maps key) |
|---|---|
| ![Register an asset](docs/screenshots/frontend-assets.jpg) | ![Street View](docs/screenshots/frontend-street-view.jpg) |

| Users | Edit a user |
|---|---|
| ![Users](docs/screenshots/frontend-users.jpg) | ![Edit a user](docs/screenshots/frontend-users-edit.jpg) |

| CSV preview | Keyboard shortcuts |
|---|---|
| ![CSV preview](docs/screenshots/frontend-csv.jpg) | ![Keyboard shortcuts](docs/screenshots/frontend-shortcuts.jpg) |

### Backend

| Landing page | API documentation |
|---|---|
| ![Backend landing page](docs/screenshots/backend-landing.jpg) | ![Swagger UI](docs/screenshots/backend-swagger.jpg) |

![Generic browser error page](docs/screenshots/backend-error.jpg)

## Quality

Nothing unclean reaches `main`; the checks run in three places, each one stricter than the last, so a start stays fast:

| When | Backend | Frontend |
|---|---|---|
| Every start | Compiler and PMD (`spring-boot:run`, IntelliJ) | Type check, ESLint and knip (`npm start`) |
| Before every `git push` | Tests (`mvnw test`) | Tests (`ng test`) |
| [CI](.github/workflows/ci.yml) | Everything (`mvnw verify`) | Everything (`npm run check`, `npm run lighthouse`) |

The pre-push hook lives in [`.githooks/`](.githooks/pre-push); `npm install` in `frontend/` enables it.

| Check | Backend | Frontend |
|---|---|---|
| Compiler | `javac -Xlint:all -Werror` | `ngc` and `tsc` with TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters` |
| Templates | — | Angular strict templates, extended diagnostics as errors |
| Static analysis | [PMD 7](backend/pmd-ruleset.xml): unused code, bug patterns, clean-code rules | [ESLint](frontend/eslint.config.mjs) with zero warnings: `typescript-eslint` strict type-checked, `angular-eslint`, SonarJS |
| Unused code and dependencies | `dependency:analyze`: no unused declared dependency | knip: no unused file, export or dependency |
| Tests | JUnit 6, MockMvc and Mockito against real SQLite, with concurrent account/rate-limit checks and migration/backup coverage (77 tests) | Vitest (40 tests) |
| Budgets | — | Initial bundle up to 450 kB, any script up to 300 kB, any component style up to 4 kB |
| Lighthouse | — | 90 or more in every category, see below |
| Security headers | Content Security Policy with `default-src 'none'` and only `'self'` scripts and styles, `frame-ancestors 'none'`, `no-referrer` | Strict Content Security Policy: hashed scripts with `'strict-dynamic'` (`autoCsp`), `object-src 'none'`, `base-uri 'self'` |
| Docker | Both images built in CI | Both images built in CI |
| Dependabot | Weekly | Weekly; TypeScript held at 6.0 because TypeScript 7 is not supported by Angular 22.3 yet |

### Lighthouse

In CI, the demo is built and Lighthouse runs three times on the landing and sign-in pages with mobile settings (simulated slow 4G, 4× slower CPU). It fails if the median of any category is below 90. Wikimedia is blocked during the runs, so the score measures this app rather than the latency of the Commons API ([why](docs/decisions.md#lighthouse-at-90-or-more-without-wikimedia)).

| Page | Performance | Accessibility | Best practices | SEO |
|---|:-:|:-:|:-:|:-:|
| Landing page | 100 | 100 | 100 | 92 |
| Sign in | 100 | 100 | 100 | 92 |

Measured on 20 November 2026 with Lighthouse 13.6.

## Architecture

```
Browser ──▶ nginx + Angular (port 8080) ──/api──▶ Spring Boot API ──▶ SQLite (Docker volume)
                │                                  │
                │                                  └──▶ SMTP server (emails)
                ├──▶ Comuni-ITA API (regions, provinces, municipalities, ISTAT codes)
                ├──▶ Nominatim (address lookup)
                └──▶ Google Maps (tiles and Street View)
```

- **Frontend** — Angular 22 single-page app styled with Tailwind CSS and daisyUI, with a Leaflet map and Google Street View.
- **Backend** — stateless REST API secured with JWT, documented with OpenAPI.
- **Database** — SQLite with Flyway migrations, holding users, saved forms and the asset register.
- **Docker** — one image per service from the root [`Dockerfile`](Dockerfile). In [`compose.yaml`](compose.yaml), nginx serves the frontend and forwards `/api` to the backend over the private Compose network; the backend has no published port.

## Repository

| Folder | What is in it |
|---|---|
| [`backend/`](backend/README.md) | The REST API, security and database migrations. |
| [`frontend/`](frontend/README.md) | The Angular client, including the demo build for GitHub Pages. |
| [`docs/`](docs/decisions.md) | Project decisions and screenshots. |

## Getting started

> [!NOTE]
> **Bring your own Google Maps API key.** The repository doesn't include one, and the key used by the live demo is restricted to the demo's site, so it won't work on another address. Everything else runs without a key; only Street View needs one. Create a key for the Maps JavaScript API in [Google Cloud](https://console.cloud.google.com/google/maps-apis/credentials), restrict it to your own addresses (for example `http://localhost:4200/*` and `http://localhost:8080/*`), and pass it as `GOOGLE_MAPS_KEY` as described in the [frontend README](frontend/README.md#google-maps-key).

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

## License

[MIT](LICENSE) © 2026 Khova Krishna Pilato
