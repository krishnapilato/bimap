# Decisions

Why BiMap is the way it is. Each decision also says what it costs, because every one gives something up.

[Product](#product) · [Interface](#interface) · [Data](#data) · [Engineering](#engineering) · [Known gaps](#known-gaps)

# Product

## The problem

Italy publishes its catalogue of immovable heritage as open data: about 131,000 records from ICCD, under CC BY 4.0. It is open, but hard to question. *What is catalogued in this area, and how sure is its position?* is a plain question, and while BiMap was built, answering it meant:

- downloading **one file of 320 MB** and opening it in a GIS;
- or writing SPARQL against the Ministry's endpoints, which **answered in 15 to 20 seconds or failed**;
- and then knowing which fields to trust: more than a third of the positions are worked out from an address, and thousands of records are published twice.

## Who it is for

Architects, surveyors, planners and public offices, at the moment before a site visit or a project. They know what they are looking for and have little time to learn a tool. They come with one of three questions, and each has its own way in:

| The question | The way in | The answer |
|---|---|---|
| Where is this thing? | Search | A record, its outline and how far its position can be trusted |
| What is in this area? | Draw a shape, or click an ISTAT boundary | How many records, and which |
| What is near my places? | Upload a list | For each place, how many records and the closest one |

## Principles

When two good ideas pull apart, these decide.

1. **The State's data is shown as published.** Nothing is corrected, translated or filled in. What looks wrong is pointed out beside it, in fields of our own.
2. **Say what is not known.** Every record says how its position was found. An empty map must not pass for an empty place.
3. **The map is the screen.** Everything else floats over it, stays quiet and can be put away.
4. **Free to run, whoever comes.** No accounts for visitors, nothing stored, and limits that stop the API before the free tier ends.

## What BiMap deliberately does not do

- **Edit the catalogue, or keep what a visitor sends.** The records are the State's. An uploaded list is read and forgotten.
- **Guess.** No building for a point worked out from an address, no height where none is mapped, no Street View from a photograph more than 50 m away. Of 124,085 records, 80,874 stay a point.
- **Replace an official check.** Coverage is uneven, and protection must be confirmed by the Soprintendenza.
- **Show the catalogue's photographs.** Their licence is non-commercial, so each record links to the official page instead.
- **Work on phones.** Reading a table beside a map needs the room of a desk.

# Interface

## Trust is part of the record

Every record states its position in words: right under its name: an official ICCD outline, a point placed by the cataloguers, or an approximate one worked out from the address. On the map, amber is the official outline and brown is a building from OpenStreetMap, and the record says that the second is not the area under protection.

- **Why:** a pin looks equally certain whether it was surveyed or guessed from a street number. For 43,929 records it is the second, and someone may plan a visit on it.
- **Cost:** more words in a record that would look cleaner without them.

## Few marks, each one true

Records are grouped by 192 pixels at every zoom, and a group is shown only at the zoom it was made for. All of Italy came down from 52 groups to 15. The farthest view is now about a province: from farther away there was little to tell apart.

- **Why:** a map covered in dots says "a lot" and nothing else. With fewer marks the eye finds the dense places, and Google's own places stay readable underneath.
- **Why a group never outlives its zoom:** kept on screen while the next answer loaded, a count for the whole of Rome once stood on a single street.
- **When the catalogue is silent:** the map empties, says so and asks again every five seconds.
- **Cost:** groups vanish for a moment at each change of zoom, and a large region, or a list of places all over Italy, does not fit in one view.

## A place is a place, not a word

A search looks for words from their beginning, so *Venezia* also finds *Rocca dei Veneziani*. When the words are the name of a municipality, a province or a region, the window offers to go there, and Enter does: the map flies, and the list becomes that place. Linking words such as *di* and *della* are left out, so *Duomo di Milano* finds the cathedral, which the catalogue calls just *Duomo*.

- **Why it waits for a yes:** the map would stop in Roma on the way to *Romanico*.
- **Why no geocoder:** the names and their boxes come from the records, so nothing is sent to anyone else.
- **Cost:** a place without records cannot be reached by its name, nor can a street or a district.

## The answer and its number change together

The count, the rows, the pages and the message of an empty list appear at the same moment. The count used to run up to its value.

- **Why:** halfway there it said 1,400 records over a list of seven. A number that is wrong for a quarter of a second is still wrong.

## One row of controls, and the rest behind a button

The search window shows one field. The kind of record, category, region, years, protection, precision and the limit to the map's view are behind the filters' button inside it, which counts the active ones. The ones in use come back as chips that are removed with a click; the limit to the view, on from the start, is said by the count at the foot of the list: "454 records in view". One *Download* button makes the file, and its format is chosen over the preview.

- **Why:** a filter that is not in use is noise in the path of the eye; one that is in use and hidden is a trap. The count and the chips settle both.
- **Cost:** one more click for whoever always filters.

## Windows that fit instead of scrolling

Tables show as many rows as the tab's height allows and turn pages. Only a long description scrolls, inside the record, and fades out where there is more to read.

- **Why:** a list that scrolls in a window that floats over a map that pans is three things to move with one wheel. A page that stays still can be read down its columns: name and protection first, the rest quieter, a town repeated from the row above quieter still.
- **Cost:** the height around the rows is a constant for each window, checked by a test at three tab heights.

## A record beside the map, not over it

A window opens at the side, so the map and its bright records are seen first. It can be dragged up to 15 pixels from each side of the tab, pulled wider by its corner, and remembers both. An opened record takes the place of its list in a narrower window. A double click on the title brings it to the middle of the tab; `L` puts it back at the side.

- **Why:** the record and its place are one answer in two halves. A version that filled 95% of the tab read well, but hid the map the records are about.
- **Why the Angular CDK:** edges, snapping and obstacle avoidance took about 200 lines of geometry for a window that people place by hand.
- **Cost:** the CDK applies its boundary only while dragging, so the arrow keys and a resized tab need a check of our own.

## Motion that explains

Animation is used where something would otherwise appear, vanish or jump:

| Movement | What it says |
|---|---|
| The landing photograph comes closer and dissolves over the map | You are going in, not somewhere else |
| A closing window bends into its menu item | This is where you will find it again |
| The zoom glides after the wheel, around the pointer | You have not lost your place |
| Each button plays the gesture of its icon: the map unfolds, the fingerprint is read | This can be pressed, and this is what it does |
| Under the pointer a bubble breathes out, and a window about to close draws in, and its menu item beats | This is what will happen, and where |
| A dragged window trails the hand on a spring, and settles | It has a weight, and it is yours to move |
| On the first visit only, about three seconds: the records light up and a window opens | The map can be pressed |

- **One family:** the gestures share one length and one curve. Tooltips follow the same style as the windows and show the keyboard shortcut.
- **How:** the zoom runs on the steps of Leaflet's own flights, because smooth-scrolling libraries move pages and not maps. CSS cannot bend an element, so a closing window is cut into strips. Each strip delays the start by a millisecond or two: 20 draw a smooth curve and still start at once. The effect waits while the window is cut, then keeps to the clock, or it would last for seconds on a computer without a graphics card. The [spring](../frontend/src/app/shared/swing.ts) moves only what is seen: the place that is kept is the hand's.
- **Cost:** the zoom uses Leaflet's private methods, so a new major version needs a look. All of it is skipped when the system asks for reduced motion.

## Glass that can be read through

The controls over the map are clear at the rim, which bends what lies behind, and out of focus in the middle, where the icons and the words are. One light falls on all of them and follows the pointer. The scale and the credits have no pane: they are cut into the map, which is polished smooth under them.

- **Why:** glass that bends everything looks best on its own and worst behind a word. What is read comes first.
- **Measured:** over 64 views, 16 places at four zooms, the worst contrast behind the credits is 4.9 to 1 and behind the controls more than 8 to 1. Engraved on the bare map, the credits failed in 56 of them.
- **Cost:** only Chromium bends a backdrop. Firefox and Safari show the same panes, only blurred; whoever asks the system for less transparency gets them plain.

## A map that is never empty

Under the sharp map lies the same map from far away: about thirty light tiles without labels, stretched at every zoom. A zoom asks only for the tiles of where it ends.

- **Why:** zooming out quickly showed grey squares, and six levels cost 277 requests, 185 of them cancelled. Now it costs 32, and a slow network shows soft land and sea until the sharp tiles arrive.
- **Why not an offline copy of Italy:** Google's terms forbid storing its map. An offline one would have to be drawn from OpenStreetMap, without Google's places.

## Street View and 3D look at the record

Street View turns from where Google took the photograph, frames the outline and looks up at the façade when its height is known. With no photograph within 50 m, it says so.

- **Why:** opened anywhere, Street View shows a road. The person asked for a building.
- **Cost:** only 2,163 of the buildings from OpenStreetMap have a height; for the others the view stays level.

## One light theme

- **Why:** the map fills the screen, and it is light. Dark windows would put the strongest contrast on the frame instead of the places. A dark map would lose Google's places of interest, which help people find their way.
- **Cost:** it ignores the system's dark mode.

## An interface in English over records in Italian

- **Why:** the project is read internationally. The records stay word for word because they are official: a translated protection measure would no longer be the one that applies. They carry `lang="it"`, so screen readers and browser translation treat them correctly.
- **Cost:** an Italian office may prefer Italian labels.

## One photograph, served with the app

Punta della Dogana in Venice, at dawn, on the landing page and the API's page. It replaced a gallery that picked a random picture from Wikimedia Commons.

- **Why:** a photograph chosen for the words over it always reads well and never fails to load. About 180 lines of loading and retry code went with the gallery.
- **Licence:** CC BY-SA 4.0. The small "Wikicommons" link opens its page, and its tooltip names the place, the author and the licence.

# Data

## One read-only file, rebuilt with every edition

A Python pipeline downloads the catalogue, checks it and writes one SQLite file with a spatial and a full-text index.

- **Why a copy, not a proxy:** a local file answers in milliseconds and does not go down with the Ministry's endpoints. A dated edition can also be checked before it goes online, and quoted.
- **Why nothing is corrected:** what looks wrong goes in separate columns: the municipality a record really lies in, how many share its point, and an `issue`. Some of it is right after all, such as wrecks at sea.
- **Measured:** the names, descriptions and histories of all 124,085 records are identical to the source. So are 6,342 of the 6,367 outlines, point by point; the other 25 are joined from pieces.

## One record for each thing

The catalogue publishes some things twice: as a point and as an outline, or under two record standards. The pipeline keeps the outline when there is one, and the fuller of two records with the same name on the same exact point. Houses that share a point only because their town is all that is known stay apart.

- **Measured:** 130,998 records became 124,085, with no distinct place lost.
- **Cost:** the poorer record of a pair cannot be reached from BiMap.

## Buildings from OpenStreetMap, kept apart

Where ICCD gives only an exact point, the map draws the building around it.

- **Only exact points of buildings:** a point worked out from an address falls on the wrong building too often, and the building around a plaque is not the plaque.
- **Two licences, two tables:** OpenStreetMap is under ODbL and the catalogue under CC BY, so each part keeps its own terms. Searches by area and distance go by ICCD's geometry alone.
- **Measured:** 36,844 of 57,543 exact points of buildings found theirs (64%).
- **Cost:** some points fall on the building next door, and the pipeline has to read a file of 2 GB.

## How the data is updated

1. ICCD publishes the whole catalogue again every three months, according to the [national open data portal](https://www.dati.gov.it/view-dataset/dataset?id=644a8797-56b6-485f-826a-37a5c7a2ee1a).
2. [`data.yml`](../.github/workflows/data.yml) runs on the 5th of January, April, July and October, or by hand. It builds the database, checks it and publishes it as a release named after the edition's date. If that edition is already out, it stops.
3. A file with far fewer records than expected, or with too many outside Italy, fails the run, and the edition online stays.
4. Putting the new file online is done by hand, after a look at the report.

The edition in use is always shown under the results.

## Open-data layers as static files

ISTAT's boundaries (20 regions, 110 provinces, 7,894 municipalities) and the Ministry's 6,123 places of culture are GeoJSON files served with the app. The scripts in `scripts/data/` rebuild them. Municipalities load one region at a time, from zoom 10.

- **Why:** the same files work on GitHub Pages and behind nginx, with no third-party API at run time.
- **Mergers:** ISTAT publishes the boundaries once a year, but municipalities merge and change name all year long. `boundaries.sh` reads what changed since from ISTAT's register, [SITUAS](https://situas.istat.it/), and joins the municipalities that merged. Land passed from one municipality to another waits for the next edition.
- **Cost:** about 4.5 MB in the repository, about 1 MB over the wire and only as needed. They are a snapshot until the scripts run again.

# Engineering

## A read-only API

Users, sign-up, email, JPA and the asset form are gone. The API only reads, and `JdbcClient` with plain SQL is enough for it.

- **Why:** nobody here can allow people to edit the State's records.
- **Cost:** nothing a visitor does is kept.

## SQLite inside the app, not a database service

- **Why:** queries take milliseconds with no network in between, `immutable=1` makes writing impossible, and there is nothing to pay or keep awake.
- **Cost:** new data means a new image. The driver has no real query timeout, so queries are bounded: eight search words, 100 rows a page, 2,000 groups. A first version that ranked each result on its own took 55 seconds on "chiesa"; joining the text index takes 0.13.

## One place for every limit

`app.limits` holds every limit, for visitors and for the owner. A request passes three doors, and only one that passes them all is counted, so a client that insists uses up nobody else's share:

| Door | Limit | Stops |
|---|---|---|
| Each visitor, a minute | 120 requests | A script |
| Everyone, a day | 20,000 requests, 4,000 seconds of work, 40 MB before compression | Many addresses together |
| Each visitor, a day | 1,500 requests | One visitor who would use up the day of all the others |

A file, an area sent to `/assets/within` or a sign-in counts as 12 requests, and every 10 kB received as one more in the visitor's day. A home network of IPv6 addresses is one visitor. A body is refused by its declared size, before it is read: 100 kB, or 2 MB for a file.

- **Why these numbers:** in a 31-day month they add up to 620,000 requests and 124,000 CPU seconds, against the 2 million and 180,000 that Cloud Run gives each month ([pricing](https://cloud.google.com/run/pricing), December 2026). The 100,000 requests a day of before were 3.1 million a month.
- **Measured:** a full visit costs 27 requests and 50 KB.
- **The site stops first:** it sends at most 100 requests a minute, and none after a refusal until the time in `Retry-After`. Anyone can go around it, so it saves requests but protects nothing: the API does.
- **Cost:** Cloud Run counts refused requests too, and the counters live in memory and start again with the instance. Only a [spend cap](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps) on the project stops the service whatever happens. Data sent to Europe may cost up to $0.12 a gigabyte from the first byte.

## A passkey for the only account

The owner signs in with WebAuthn. The server holds public keys in its configuration and gives a one-hour token.

- **Why not a password:** there is nothing to guess, leak or type into a fake site.
- **Why not Keycloak:** its documentation sizes it from about 1,250 MB of memory, for one person.
- **Why no registration endpoint:** it would be the most valuable one to attack. The public key is put in the configuration by hand.
- **Why a token in memory, not a cookie:** the site and the API are on different domains, where browsers increasingly block cookies, and any script in the page could read `localStorage`.
- **Cost:** a reload signs the owner out, and a new device means a change of configuration.

## The real site on GitHub Pages

The site is the whole application on the real API. It replaced a demo with a mock backend.

- **Why:** a visitor sees the real data. Pages cannot serve deep links, so routes live after a hash.
- **Cost:** the API sleeps when idle, so the first search may wait for it, and the page says why.

## A Content Security Policy in the page

Angular's `autoCsp` hashes the inline scripts, and a second policy in `index.html` covers styles, images, fonts, connections and frames.

- **Why:** GitHub Pages cannot send headers. `'strict-dynamic'` lets the Google Maps loader add its scripts without listing every Google host.
- **Cost:** `connect-src` names the API, so another deployment must add its exact address; a wildcard would let injected code send data to anyone's service. `style-src` keeps `'unsafe-inline'`, because Google Maps injects its styles at run time and a static host cannot give them a nonce. A `<meta>` policy cannot set `frame-ancestors`.

## The Google Maps key at build time

The key is a `define` filled from a repository secret, never committed.

- **Cost:** it still ships in the built JavaScript, as every browser key does. The real protection is restricting it to known addresses, with daily quotas, in Google Cloud.
- **Views are counted:** Google bills each Street View or 3D view when it is made, after 5,000 of each a month. A browser makes at most 10 a day. Clearing its storage starts the count again, so the hard stop is the daily quota.

## Drawing with Leaflet-Geoman, loaded on its own

- **Why:** a maintained plugin for Leaflet 1.9 leaves the map, Street View and 3D as they are, and loading it after the map keeps the first download small. Areas and perimeters come from a short spherical formula instead of another library.
- **Cost:** cutting and merging shapes are in its paid version.

## Tailwind CSS and daisyUI, with no SCSS

- **Why:** a look used once stays in its template. The stylesheets keep only the theme, the shared glass surface, the motion and what Leaflet draws. Tailwind 4 is not designed for preprocessors, and native CSS already nests.
- **Cost:** editors need the Tailwind CSS extension to understand `@plugin` and `@theme`.

## Checks where they are cheapest

A start runs the fast, offline checks. A push runs the tests. CI runs everything, and fails on any warning, on a bundle over its budget or on a Lighthouse score below 90.

- **Why:** a warning that does not stop the build gets ignored, and a start that takes a minute gets skipped.
- **Why no update check of our own:** Dependabot already opens the pull requests, and a second check would turn CI red for releases made elsewhere.
- **Cost:** an unused import stops the Docker build too. The hook can be bypassed with `--no-verify`; CI still catches it.

## TypeScript held at 6.0

TypeScript 7 is not supported by Angular 22.3 yet, so [`dependabot.yml`](../.github/dependabot.yml) ignores its newer versions.

## Docker

- **One origin:** nginx serves the app and forwards `/api/` over the private network. The API needs no CORS there and has no public port.
- **Small and unprivileged:** the final image has only the JRE and the jar, and does not run as root.
- **Liveness, not overall health:** a slow dependency never marks the app as down.
- **JVM options in `ENTRYPOINT`:** `JAVA_TOOL_OPTIONS` prints a line at the top of every log.
- **Native access granted at launch:** the SQLite driver loads a native library, which Java warns about today and will block in a future release.

# Known gaps

- **Coverage.** 15,134 records lie in Emilia-Romagna and 377 in Sicily. The interface can say so, but not fill the gap.
- **Buildings next door.** An exact point near a wall can fall on the neighbour. The record always says whose line it is.
- **A cold start.** After a quiet spell the first visitor waits a few seconds while the API wakes up.
- **Counters in memory.** The limits start again with the instance, which stops after a quiet spell. With one instance at most, only a day of many bursts and pauses could go over the free tier; the spend cap is there for that.
