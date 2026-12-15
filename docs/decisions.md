# Decisions

Why BiMap is the way it is: the problem it answers, the product choices that follow from it, and the engineering behind them. Every decision says what it costs, because each one gives something up.

## The problem

Italy publishes its catalogue of immovable heritage as open data: about 131,000 records from ICCD, under CC BY 4.0. It is open, but it is hard to question. Asking something as plain as *what is catalogued in this area, and how sure is its position* meant, while BiMap was built:

- downloading **one GeoJSON file of 320 MB** and opening it in a GIS;
- or writing SPARQL against the Ministry's endpoints, which **answered in 15 to 20 seconds or failed**;
- and in both cases knowing which fields to trust: half the positions are worked out from an address, and many records are published twice.

None of the ways in that we could use answers that question in a browser, for someone who is not a GIS specialist. The people who ask it most often are architects, surveyors, planners and public offices, before a site visit or a project. BiMap is built for them: open the map, draw an area or upload a list of addresses, and get an answer in seconds, with no account and no software to install.

## Principles

1. **The State's data is shown as published.** Nothing is corrected, translated or filled in. What looks wrong is pointed out next to it, in fields of our own.
2. **Say what is not known.** Every record says how its position was found; a point stays a point unless an outline is known; no record never means no heritage.
3. **Free to run, whoever comes.** No accounts for visitors, nothing stored, one instance that sleeps, and a daily limit that keeps the bill at zero.
4. **A tool for a desk.** A large map beside tables that are read at a glance: desktop only, no scroll bars, one light theme.

## Product decisions

| Problem | Decision | Measured |
|---|---|---|
| The catalogue publishes many things twice | [One record for each thing](#one-record-for-each-thing), keeping the outline and the fuller record | 130,998 records became 124,085, with no distinct place lost |
| Official data must not be embellished | [Shown word for word](#open-data-turned-into-one-read-only-sqlite-file); doubts in separate fields | All names, descriptions and histories identical to the source |
| Most records are only a point | [The building around each exact point, from OpenStreetMap](#buildings-from-openstreetmap-kept-apart), in its own colour, table and licence | 36,844 of 57,543 exact points of buildings found theirs (64%) |
| Street View and 3D opened anywhere | Both look at the record: Street View from where Google took the photograph, framing the outline and the façade's height; nothing is shown where Google has no photograph | Within 50 m, or a plain message instead |
| A public demo must not cost money | [One place for every limit](#one-place-for-every-limit), and a daily one for all visitors together | A visit costs 27 requests and 50 KB; a day is capped at 100,000 requests and 300 MB |
| Too many pins made the map slow | Groups of 128 pixels, and only the pins that change are redrawn | 52 groups became 21 over all of Italy; zooming holds 60 frames a second |

## What BiMap deliberately does not do

- **Edit the catalogue, or keep anything a visitor sends.** The records are the State's; an uploaded list is read and forgotten.
- **Guess.** No building for a point worked out from an address, no height where OpenStreetMap has none, no Street View from a photograph more than 50 m away. Of 124,085 records, 80,874 stay a point.
- **Replace an official check.** Coverage is uneven, and protection must be confirmed by the Soprintendenza.
- **Show the catalogue's photographs.** Their licence is non-commercial; each record links to the official one instead.
- **Work on phones.** It is a tool for a desk, and a map beside tables needs the room.

# Engineering

## Backend

### A read-only API instead of a register

Users, sign-up, email, JPA, Flyway and the asset form are gone. The API only reads the catalogue in `data/`, and `JdbcClient` with plain SQL is enough for it.

- **Why:** the records are the State's, published as they are: nobody here can allow people to edit them. What remains is real work on real data: search, areas, distances and files.
- **Cost:** nothing a visitor does is kept on the server.

### SQLite inside the app, not a database service

- **Why:** queries take milliseconds with no network in between, `immutable=1` makes writing impossible, and there is nothing to pay or keep awake. Supabase's free plan pauses a project after a week without much activity, which is what a portfolio has most of the time.
- **Cost:** new data means a new image. The driver has no real query timeout, so queries must be bounded: at most eight search words, 100 rows a page, 2,000 clusters. A first version that ranked each result on its own took 55 seconds on "chiesa"; joining the text index takes 0.13.

### A passkey for the only account

The owner signs in with WebAuthn. The server holds public keys in its configuration, checks answers with WebAuthn4J and gives a one-hour token. Challenges are signed rather than stored.

- **Why not Keycloak:** its documentation sizes it from about 1,250 MB of memory, for one person.
- **Why not a password:** there is nothing to guess, leak or type into a fake site, so there is no hash to protect and no attempt counter.
- **Why no registration endpoint:** it would be the most valuable one to attack. The passkey is made once in the browser's console, and its public key is put in the configuration by hand.
- **Why a token and not a cookie:** the site and the API are on different domains, where browsers increasingly block cookies. The token stays in memory.
- **Cost:** a new device means a change of configuration. Without `JWT_SECRET` a restart signs the owner out.

### One place for every limit

`app.limits` holds requests per minute, file size, rows and points, for visitors and for the owner. Visitors can try everything on a small scale without an account.

A daily limit for all visitors together, 100,000 requests and 300 MB of answers counted before compression, is what keeps the bill at zero: the per-minute limit stops one address, not many. Past it the API answers that it will be back tomorrow; the owner is never stopped. The count starts again when an idle instance is stopped, which happens only when nobody is using it.

- **Cost:** the counters live in memory, so they start again with the app and count per instance.

### Native access for the SQLite driver

`--enable-native-access=ALL-UNNAMED` is set in the jar manifest, the Surefire `argLine`, `spring-boot:run` and the shared IntelliJ run configuration.

- **Why:** the driver loads a native library, and Java 24+ warns about it unless native access is granted at launch. A future release will block it.

### Compiler warnings and analysis findings fail the build

`javac -Xlint:all -Werror`, PMD, the tests and the unused-dependency analysis run on every `mvnw verify`; the Docker image skips the tests, which CI runs.

- **Why:** a warning that doesn't stop the build gets ignored.
- **Cost:** an unused import or a wildcard import stops `docker compose up --build`.

### Quick checks on start, tests before push, everything in CI

A start runs only the fast, offline checks: compiler and PMD on the backend, type check, ESLint and knip on the frontend. A pre-push hook in `.githooks/` runs both test suites. CI runs everything, adding the bundle budgets, the unused-dependency analysis and Lighthouse.

- **Why:** each check runs once, where it is cheapest: a start stays at about 10 seconds, a push at about 40, and nothing unclean reaches `main`.
- **Cost:** the hook can be bypassed with `git push --no-verify`; CI still catches it.

### No update check of our own

Dependabot opens a pull request every week for npm, Maven, Docker and GitHub Actions; there is no separate check that fails the build when a dependency is behind.

- **Why:** such a check repeats what Dependabot already does and turns CI red for releases outside this repository. Dependabot also holds TypeScript back (see below).

### Lighthouse at 90 or more

CI builds the site and fails if performance, accessibility, best practices or SEO drop below 90 on the landing page and the map (median of three desktop runs: BiMap isn't for phones). The photograph is served with the app, so it counts in the score like everything else.

## Data

### Open data turned into one read-only SQLite file

The Python pipeline in `data/` downloads ICCD's georeferenced catalogue (CC BY 4.0, about 131,000 records), checks it and writes a SQLite file with an R*Tree and a full-text index. A GitHub workflow publishes it as a release every quarter, when the catalogue has changed.

- **Why a copy, not a proxy:** the Ministry's SPARQL endpoints answered in 15 to 20 seconds or failed while this was written. A local file answers in milliseconds and cannot go down with them.
- **Why nothing is corrected:** it is the State's data. What looks wrong is pointed out in separate columns: the ISTAT region and municipality a record really lies in, how many records share its point, and an `issue`. Some of it is right after all, such as wrecks at sea.
- **Why Python:** Shapely joins 131,000 points to 7,896 municipalities in seconds, and the code runs only offline, so it costs the app nothing.
- **Cost:** coverage is very uneven (16,560 records declared in Emilia-Romagna, 396 in Sicily), so no result never means no heritage, and the interface has to say so. Photographs are left out: their licence is stricter.

### One record for each thing

The catalogue publishes some entries more than once: as a point and as an outline, or under two record standards. The pipeline keeps one record for each, 124,085 out of 130,998: the outline when there is one, and the fuller of two records with the same name on the same exact point. Houses that share a point only because their town is all that is known about them stay apart.

- **Outlines are the publisher's:** 6,367 records have one, drawn by the cataloguers and shown as published; only the 25 drawn in several pieces are joined. The others are points.
- **Cost:** the poorer record of a pair isn't reachable from BiMap. The report in `data/build` says how many features were published and how many records are left.

### Buildings from OpenStreetMap, kept apart

Where ICCD gives only an exact point, the map draws the building around it, taken from OpenStreetMap. It is brown and finer, the official outlines are amber, and the record says that the line is the building and not the protected area, with a link to the element on OpenStreetMap.

- **Only exact points of buildings:** a point worked out from an address falls on the wrong building too often, and the building around a plaque is not the plaque.
- **Two licences, two tables:** OpenStreetMap is under ODbL, the catalogue under CC BY. The `building` table holds only what comes from OpenStreetMap, so each part keeps its own terms. Buildings are used for drawing alone: searches by area and distance go by ICCD's geometry.
- **Height, only when mapped:** where OpenStreetMap gives the building's height in metres, Street View looks up at the middle of the façade; anywhere else it stays level.
- **Measured:** 36,844 of the 57,543 exact points of buildings found theirs (64%), and 2,163 of those have a height.
- **Cost:** some points fall on the building next door, and the pipeline has to read a 2 GB file.

### How the data is updated

1. ICCD publishes the whole catalogue again as one file, every three months according to the [national open data portal](https://www.dati.gov.it/view-dataset/dataset?id=644a8797-56b6-485f-826a-37a5c7a2ee1a).
2. A GitHub workflow, [`data.yml`](../.github/workflows/data.yml), runs on the 5th of January, April, July and October, or by hand. It downloads the file, merges it, checks it and publishes the database as a release named after the edition's date. If the edition is already out, it stops there.
3. A file with far fewer records than expected, or with too many outside Italy, fails the run: the edition online stays.
4. The API opens the database read-only, so a new edition goes online by putting the new file in its place and restarting it. This last step is done by hand, after a look at the report.

The edition in use is always shown under the results and in `/catalogue`. ISTAT's boundaries change once a year, and the places of culture when the scripts in `scripts/data/` are run again.

- **Why not live:** heritage records change over months, not minutes. A dated copy answers faster, can be checked before it goes online and lets anyone say which edition they used.

## Docker

### One Dockerfile and one Compose file at the root

The root `Dockerfile` has a `backend` and a `frontend` target. In `compose.yaml` nginx serves the Angular build and proxies `/api/` to the backend over the private Compose network; only nginx publishes a port.

- **Why:** one entry point for the whole stack, and the browser talks to a single origin, so the API needs no CORS and no public port.
- **Cost:** both images build from the repository root, so `.dockerignore` must keep `node_modules`, `target` and `.env` files out of the context.

### Alpine JRE and a non-root user

The build stage uses the full JDK; the final image has only the JRE and the jar, and runs as `spring`.

- **Why:** a smaller image with fewer privileges.

### JVM options in `ENTRYPOINT`

- **Why:** `JAVA_TOOL_OPTIONS` prints a `Picked up` line at the top of the log on every start. Container support is already on by default, so only `MaxRAMPercentage` is set.

### Liveness, not overall health, for container checks

- **Why:** liveness only says whether the process works, so a slow dependency never marks the app as down.

## Frontend

### An interface in English over data in Italian

- **Why:** the code, the documentation and most of the people who read this project are international, and one language keeps every text in its template, with no translation files. The records stay in Italian, word for word: they are official descriptions, and a translated protection measure would no longer be the one that applies. They carry `lang="it"`, so screen readers and the browser's own translation handle them correctly.
- **Cost:** an Italian office may prefer Italian labels. Angular's i18n can add them at build time when someone needs it.

### One light theme

- **Why:** the map fills the screen and Google's base map is light. Dark windows over it would put the strongest contrast on the frame instead of on the places, and a dark map of the same quality would lose Google's places of interest, which help people find their way. One theme also means one set of colours to check for contrast.
- **Cost:** it ignores the system's dark mode.

### Tailwind CSS and daisyUI, with no SCSS

- **Why:** almost all styling stays in the templates. Tailwind 4 isn't designed to work with preprocessors like Sass, and SCSS would only shorten the source, which native CSS nesting already does: Sass compiles to the same rules, so the browser would download just as much.
- **How it stays small:** a look used once is utilities in its template; the stylesheet keeps the theme, the shared glass surface and what Leaflet and Geoman draw. Leaflet's and Geoman's own styles load in a cascade layer, so one class is enough to override them.
- **Cost:** editors report `@plugin` and `@theme` as unknown unless the Tailwind CSS IntelliSense extension is installed. This doesn't affect the build.

### The floating card on the Angular CDK

CSS centers a card and `cdkDrag` moves it from there; a moved card remembers its top-left corner, each page its own. It stays whole inside the browser's tab and passes under the map's controls and the toolbar; a double click on the title or `L` puts it back in the middle. An open record takes the place of its list, so the map shows beside it, and leaves the map when the card closes.

- **Why:** edges, snapping and obstacle avoidance took about 200 lines of geometry for a window people place by hand. The CDK comes from the Angular team and follows its releases. A version that filled 95% of the tab was tried and dropped: it read well, but hid the map the records are about.
- **Cost:** the CDK applies its boundary only while dragging, so the arrow keys and a resized tab need a check of our own.

### Windows that fit instead of scrolling

Tables show as many rows as the tab's height allows and turn pages; no window has a scroll bar. Only a long description scrolls, inside the record, and fades out where there is more to read.

- **Why:** a list that moves inside a window that floats over a map that pans is three things to scroll with one wheel. A page that stays still can be read down its columns: protection and name first, the rest quieter, a town repeated from the row above quieter still.
- **Cost:** the height around the rows is a constant per window, checked by an end-to-end test at three tab heights.

### TypeScript pinned to 6.0

- **Why:** TypeScript 7 is not supported by Angular 22.3 yet: Angular and `typescript-eslint` need a version below 6.1, and a newer one breaks `npm ci`. Dependabot ignores its minor and major updates in [`dependabot.yml`](../.github/dependabot.yml).

### The real site on GitHub Pages

The `pages` build is the whole application, with hash routing and the address of the API given at build time. It replaced a demo with a mock backend.

- **Why:** a visitor sees the real data and needs no account. Pages can't serve deep links without hash routes.
- **Cost:** the site depends on the API being up; when it sleeps, the first search waits for it and the page says why.

### Content Security Policy in `index.html`

`security.autoCsp` hashes the inline scripts and emits a strict `script-src` (`'strict-dynamic'` plus hashes). A second `<meta>` policy in `index.html` covers styles, images, fonts, connections and frames, and leaves `script-src` and `default-src` out so it can't block the hashed loader.

- **Why:** GitHub Pages can't send headers, so the policy has to live in the page. `'strict-dynamic'` lets the Google Maps loader add its own scripts without listing every Google host.
- **Cost:** `connect-src` names the API, so a deployment on another origin must add its exact address; a wildcard such as `*.run.app` would let injected code send data to anyone's service. `style-src` keeps `'unsafe-inline'`: the Google Maps script injects `<style>` elements at runtime, and only a per-request nonce could allow them, which a static host can't generate. Without it Street View is blocked. Injected CSS can't run script, and `img-src`, `font-src` and `connect-src` limit where it could send data. SonarQube rule Web:S7039 flags this line; it was reviewed and is safe. A `<meta>` policy can't set `frame-ancestors`; a real host should send that as a header.

### Google Maps key injected at build time

The key is a `GOOGLE_MAPS_KEY` build-time `define`, filled from a repository secret in CI and a build argument in Docker, never committed.

- **Why:** keeps the key out of the source and Git history, and GitHub push protection blocks it if it comes back.
- **Cost:** it still ships in the built JavaScript, as every browser key does, so the real protection is restricting it to known referrers in Google Cloud. Local Street View needs the key passed to `ng serve`.

### Drawing with Leaflet-Geoman Free, loaded on its own

The map offers polygon, rectangle and circle drawing with edit, move and remove, under the zoom. The tools act only on shapes drawn with them (opt-in), never on saved pins or outlines. Geoman (285.85 kB, under the 300 kB per-script budget) and its stylesheet load only after the map, with BiMap's own icons and colours. Area and perimeter come from a small spherical formula rather than Turf or Geoman Pro's measurements.

- **Why:** a maintained Leaflet 1.9 plugin keeps the map engine, Street View and the 3D view as they are; loading it apart keeps the first download unchanged.
- **Cost:** cutting and merging areas are Pro-only. The main bundle is about 1 kB under its budget, so anything GIS must keep loading lazily.

### Open-data layers as static files

The Layers panel shows ISTAT's boundaries of Italy (20 regions, 110 provinces, 7,896 municipalities at 1 January 2026) and the Ministry of Culture's 6,123 places of culture with coordinates. Both are GeoJSON files in `frontend/public`, rebuilt by the scripts in `scripts/data/`: mapshaper simplifies the municipalities and dissolves them into provinces and regions, so every border lines up; a SPARQL query reads the places of culture. Regions and provinces load whole, municipalities one region at a time for the regions in view and only from zoom 10, and the places draw on a canvas. A click on a boundary asks the API what the catalogue holds inside it.

- **Why:** the same files work on GitHub Pages and behind nginx, with no third-party API at run time, and the browser's HTTP cache keeps them between visits, so IndexedDB would add code for nothing.
- **Cost:** about 4.5 MB of data in the repository (about 1 MB compressed over the wire, loaded only as needed). The data is a snapshot: ISTAT's boundaries change once a year, and the places of culture need the script run again to pick up changes.

### The owner's token in memory

- **Why:** the site and the API are on different domains, where browsers block cookies, and a token in `localStorage` could be read by any script that got into the page. In memory it ends with the tab or after an hour, and signing in again is one touch.
- **Cost:** a reload signs the owner out. Visitors never notice: nothing they do needs a session.

### One photograph, served with the app

The landing page and the API's page show the same photograph, Punta della Dogana in Venice at dawn, kept as WebP in two sizes. It replaced a gallery that picked a random one from Wikimedia Commons on each visit.

- **Why:** a photograph chosen for the text and the colours always looks right, loads at once and never fails. The Content Security Policy no longer names Wikimedia, and about 180 lines of loading, caching and retry code are gone.
- **Licence:** it is CC BY-SA 4.0, which allows crediting through a link. The small “Wikicommons” link opens its page; the tooltip names the place, the author and the licence.

### Dependency override

The minimatch override resolves the vulnerable transitive development dependency without changing Angular’s supported TypeScript range. Revisit it when upstream tooling no longer needs it.

## Known gaps

- **Coverage:** ICCD's catalogue covers Italy unevenly (16,560 records in Emilia-Romagna, 396 in Sicily). The interface says so, but it cannot fill the gap.
- **Buildings next door:** an exact point near a wall can fall on the neighbouring building. The record always says that the line is OpenStreetMap's building, not the protected area.
- **Counters in memory:** the limits start again with the instance; with one instance at most, that is enough.
- **A cold start:** the first visitor after a quiet spell waits a few seconds while the API wakes up, and the page says why.
- **Secrets in Git history:** old commits contained real credentials. They must be rotated, because removing them from the current code doesn't invalidate them.
