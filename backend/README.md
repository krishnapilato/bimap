# BiMap API

A small read-only API over the open catalogue of Italian heritage built in [`data/`](../data/README.md). Spring Boot 4.2, Java 27, one SQLite file.

## Run it

Build the database first, then start the API from this folder:

```bash
cd ../data && uv run bimap-data
cd ../backend && ./mvnw spring-boot:run
```

It answers on <http://localhost:8080>, with Swagger UI at `/swagger-ui.html`. In IntelliJ, use the shared **BiMap** run configuration.

## Endpoints

| Request | Answer |
|---|---|
| `GET /catalogue` | Source, licence, edition, counts by category and region |
| `GET /places?q=` | The municipality, province or region with this name, and where it is |
| `GET /assets` | Search by text, box, drawn area, category, place, years and protection, in pages |
| `GET /assets/map?zoom=` | The same search as clusters for the map |
| `GET /assets/{ref}` | One record, as published |
| `POST /assets/within` | What lies inside a GeoJSON polygon |
| `GET /export` | The search as CSV or GeoJSON, by `Accept` |
| `POST /nearby?radius=` | For each point of a CSV or GeoJSON file, the heritage around it |
| `GET`, `POST /auth/passkey` | The owner's sign-in |
| `GET /owner` | Limits, request counts and data edition; the only request that needs signing in |

`scope` chooses the records: `PLACES` (buildings, sites and gardens, the default), `OBJECTS` or `ALL`.

A CSV needs a column for the latitude and one for the longitude (`lat`, `latitudine`, `lon`, `longitudine`...). Semicolons with decimal commas, as Excel writes them in Italian, work too.

## Configuration

Everything is in [`application.properties`](src/main/resources/application.properties); these come from the environment or from `.env` (see [`.env.example`](.env.example)):

| Variable | Default | Meaning |
|---|---|---|
| `DB_PATH` | `../data/build/bimap.db` | The database, opened read-only |
| `APP_FRONTEND_URL` | `http://localhost:4200` | The site allowed to call the API; several are separated by commas |
| `OWNER_DOMAIN` | `localhost` | The domain the passkeys belong to |
| `OWNER_PASSKEYS` | none | The owner's public keys, separated by commas |
| `JWT_SECRET` | random at each start | Signs the one-hour tokens, at least 32 bytes |
| `API_DOCS_ENABLED` | `true` | Swagger UI |

The limits are together under `app.limits`: requests a minute and a day for each visitor; requests, working time and data a day for all of them together; the size of a body and of a file; and the rows and points allowed to visitors and to the owner. Each can be set from the environment, for example `APP_LIMITS_VISITOR_SPOTS=200`.

The API does not start if a site in `APP_FRONTEND_URL` is not HTTPS (except `localhost`) or does not belong to `OWNER_DOMAIN`.

## The owner's passkey

Visitors need no account. The owner signs in with a passkey, only to raise the limits: the data cannot be changed by anyone.

No endpoint creates passkeys. Open the site, run this in the browser's console, then click anywhere on the page (the browser wants the page, not the console, in focus):

```js
await new Promise((clicked) => addEventListener('click', clicked, { once: true }));
const passkey = await navigator.credentials.create({ publicKey: {
  challenge: crypto.getRandomValues(new Uint8Array(32)),
  rp: { id: location.hostname, name: 'BiMap' },
  user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'owner', displayName: 'BiMap owner' },
  pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
  authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
} });
console.log(new Uint8Array(passkey.response.getAuthenticatorData()).toBase64({ alphabet: 'base64url', omitPadding: true }));
```

Put the text it prints in `OWNER_PASSKEYS` and restart. It holds a public key, so it is not a secret; the private key never leaves the device. Make a second passkey on another device, in case the first is lost.

## Security

- **Data:** SQLite is opened with `mode=ro` and `immutable=1`. Every value reaches SQL as a parameter, and search text becomes quoted words.
- **Sign-in:** WebAuthn4J checks the signature, site, domain and user verification. A challenge is signed by the server, lasts two minutes and works once.
- **Routes:** everything that is not listed above is refused, and a test fails when a route is added without being declared.
- **Requests:** the server never opens an address sent by a client. A body too large is refused before it is read. Files are limited in size and points, and cells that a spreadsheet could run as formulas are neutralised.
- **Headers:** a strict Content Security Policy, no framing, no referrer. Only the configured site may call the API from a browser.

## Checks

```bash
./mvnw verify
```

It compiles without warnings, runs PMD, Checkstyle, SpotBugs and the tests, checks their coverage with JaCoCo (`target/site/jacoco/index.html` shows what they miss), and looks for unused dependencies. The tests use 57 real records in `src/test/resources/bimap.db`, made by the pipeline, and sign in with a simulated authenticator.

## Structure

```text
src/main/java/com/bimap
├── controller   Requests and answers
├── service      Geometry, files, passkeys and tokens
├── repository   SQL
├── model        Records
├── core         Security, limits, error page
└── validation   The drawn area
```
