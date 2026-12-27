"""Writes the SQLite file the API opens read-only."""

import sqlite3
from collections.abc import Mapping, Sequence
from dataclasses import astuple, fields
from pathlib import Path

import shapely

from bimap_data.buildings import Building
from bimap_data.places import Place
from bimap_data.records import Record
from bimap_data.source import Download, Source

SCHEMA = """
CREATE TABLE source (
    name TEXT NOT NULL, holder TEXT NOT NULL, licence TEXT NOT NULL, licence_url TEXT NOT NULL, page TEXT NOT NULL,
    url TEXT NOT NULL, modified TEXT NOT NULL, sha256 TEXT NOT NULL, records INTEGER NOT NULL
) STRICT;

-- The long texts come last: SQLite then reads the short columns without them.
-- lon, lat, the istat_ columns, sharing and issue are worked out here; the rest is the publisher's.
-- positioned_by is the publisher's too, or 'outline' for what the publisher drew as an area or a line.
CREATE TABLE asset (
    id INTEGER PRIMARY KEY,
    ref TEXT NOT NULL UNIQUE, code TEXT NOT NULL, record_type TEXT NOT NULL, name TEXT NOT NULL, other_names TEXT,
    category TEXT NOT NULL, kind TEXT NOT NULL, period TEXT, year_from INTEGER, year_to INTEGER,
    address TEXT, town TEXT, province TEXT, region TEXT, protection TEXT, agency TEXT, positioned_by TEXT,
    updated TEXT, url TEXT NOT NULL, lon REAL NOT NULL, lat REAL NOT NULL, istat_region TEXT,
    istat_province TEXT, istat_municipality TEXT, sharing INTEGER NOT NULL, issue TEXT,
    description TEXT, history TEXT, shape TEXT
) STRICT;

-- Buildings from OpenStreetMap, ODbL: kept apart from the publisher's data, which has another licence.
CREATE TABLE building (
    id INTEGER PRIMARY KEY REFERENCES asset (id), osm TEXT NOT NULL, shape TEXT NOT NULL, height REAL
) STRICT;

CREATE VIRTUAL TABLE asset_box USING rtree(id, west, east, south, north);
CREATE VIRTUAL TABLE asset_text USING fts5(
    name, other_names, kind, town, address,
    content='asset', content_rowid='id', tokenize='unicode61 remove_diacritics 2'
);
"""

INDEXES = """
CREATE INDEX asset_by_place ON asset (istat_region, istat_municipality);
CREATE INDEX asset_by_province ON asset (istat_province);
CREATE INDEX asset_by_category ON asset (category, istat_region);
INSERT INTO asset_text (asset_text) VALUES ('rebuild');
INSERT INTO asset_text (asset_text) VALUES ('optimize');
"""

RECORD = [field.name for field in fields(Record) if field.name != "geometry"]
PLACE = [field.name for field in fields(Place)]
COLUMNS = [
    "id",
    *RECORD,
    "shape",
    *(
        {"region": "istat_region", "province": "istat_province", "municipality": "istat_municipality"}.get(n, n)
        for n in PLACE
    ),
]


def write(
    path: Path,
    source: Source,
    file: Download,
    records: Sequence[Record],
    places: Sequence[Place],
    buildings: Mapping[str, Building],
) -> None:
    """Builds the database beside `path` and moves it there only when it is complete."""
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_suffix(".part")
    partial.unlink(missing_ok=True)
    database = sqlite3.connect(partial)
    try:
        database.executescript("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;" + SCHEMA)
        with database:
            database.execute(
                "INSERT INTO source VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (*astuple(source), file.modified, file.sha256, len(records)),
            )
            database.executemany(
                f"INSERT INTO asset ({', '.join(COLUMNS)}) VALUES ({', '.join('?' * len(COLUMNS))})",
                (_row(number, *pair) for number, pair in enumerate(zip(records, places, strict=True), start=1)),
            )
            database.executemany(
                "INSERT INTO asset_box VALUES (?, ?, ?, ?, ?)",
                (_box(number, record) for number, record in enumerate(records, start=1)),
            )
            database.executemany(
                "INSERT INTO building VALUES (?, ?, ?, ?)",
                (
                    (number, (b := buildings[record.ref]).osm, shapely.to_geojson(b.geometry), b.height)
                    for number, record in enumerate(records, start=1)
                    if record.ref in buildings
                ),
            )
        database.executescript(INDEXES + "ANALYZE; VACUUM;")
        if database.execute("PRAGMA integrity_check").fetchone() != ("ok",):
            raise RuntimeError("The database did not pass its integrity check.")
    finally:
        database.close()
    partial.replace(path)


def _row(number: int, record: Record, place: Place) -> tuple[object, ...]:
    point = record.geometry.geom_type == "Point"
    shape = None if point else shapely.to_geojson(record.geometry)
    return (number, *(getattr(record, name) for name in RECORD), shape, *(getattr(place, name) for name in PLACE))


def _box(number: int, record: Record) -> tuple[object, ...]:
    west, south, east, north = record.geometry.bounds
    return number, west, east, south, north
