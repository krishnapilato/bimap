# BiMap data

Turns Italian open data on cultural heritage into the read-only SQLite file BiMap queries.

```bash
uv run bimap-data
```

It needs [uv](https://docs.astral.sh/uv/) and about 10 GB of disk, most of it for a temporary index. The first run downloads the catalogue (320 MB) and OpenStreetMap's extract of Italy (2.3 GB). The results are in `build/`:

| File | Content |
|---|---|
| `bimap.db` | The database, about 150 MB |
| `bimap.db.gz` | The same, compressed for the release |
| `report.json` | Coverage by region, record types, completeness and issues |

The backend's tests use a small sample of the same file. After a change to the schema, build it again:

```bash
uv run bimap-data --only Palmanova Pennabilli Aosta
cp build/sample.db ../backend/src/test/resources/bimap.db
```

A second run downloads the catalogue again only if the publisher changed it. OpenStreetMap changes every day, so the copy already there is kept until `--refresh-map` asks for a new one.

## Source

[Dati selezionati e georiferiti dei beni immobili del Catalogo generale dei beni culturali](https://www.dati.gov.it/view-dataset/dataset?id=644a8797-56b6-485f-826a-37a5c7a2ee1a), by the Istituto centrale per il catalogo e la documentazione (ICCD), Ministero della Cultura, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Regions and municipalities come from [ISTAT's boundaries](../frontend/public/boundaries/). Photographs are not included: they have a stricter licence.

The buildings come from [OpenStreetMap](https://www.openstreetmap.org/copyright), under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), through Geofabrik's extract of Italy. They have their own table, `building`.

## Steps

1. `source.py` downloads the catalogue, resumes a dropped connection and records the file's date and SHA-256.
2. `records.py` lets in only sound features, see [What is refused](#what-is-refused), and `merge.py` leaves one record for each thing.
3. `places.py` finds the region and municipality each record lies in.
4. `buildings.py` finds the building around each exact point, in OpenStreetMap.
5. `report.py` sums up the data and stops if the file is partial, if more than one feature in a thousand was refused, or if a field is suddenly almost empty.
6. `database.py` writes the SQLite file, with an R*Tree for areas and FTS5 for text.

## The `asset` table

The publisher's values are never corrected. These columns are worked out here:

| Column | Meaning |
|---|---|
| `lon`, `lat` | The point, or one inside the shape of an area or a line |
| `istat_region`, `istat_province`, `istat_municipality` | Where that point lies, within about 3 km of a boundary |
| `sharing` | How many records have exactly the same point |
| `issue` | `outside-boundaries`, `other-region` or `other-town`: worth telling the reader, not always a mistake |

`record_type` is ICCD's record standard, the best way to tell buildings from objects:

| Type | Content |
|---|---|
| `A`, `CF` | Buildings |
| `SI`, `MA`, `CA` | Archaeological sites, monuments and complexes |
| `PG` | Parks and gardens |
| `OA` | Works of art and objects, mostly plaques, tombs and memorials |
| `SCAN`, `MODI` | Short records: historic centres, drawings, memorial parks |
| `BDI` | Intangible heritage |

## What is refused

Everything that comes from outside is checked with [Pydantic](https://docs.pydantic.dev/) before it is used:

- **Refused, with the reason in `report.json`:** a missing field, a wrong type, a text too long, an impossible date, a link that does not lead to the catalogue's own site, a shape that is empty, too detailed or not on the Earth.
- **Written in one way:** invisible characters are dropped and accented letters take one form (Unicode NFC), so a search finds them. The words never change.
- **Downloads:** only over HTTPS, only from the publisher's own site, and never longer than announced.

## Checks

```bash
uv run ruff format --check . && uv run ruff check . && uv run mypy && uv run pytest --cov
```
