"""Reads the catalogue's features as they are: values are carried over, never corrected."""

import json
import re
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

import shapely
from shapely import Geometry

YEARS = re.compile(r"(-?\d+)(?:/(-?\d+))?")


@dataclass(frozen=True, slots=True)
class Record:
    ref: str
    """The feature's own identifier; one catalogue entry (`code`) can have several places."""
    code: str
    record_type: str
    """ICCD's record standard: A for architecture, SI for archaeological sites, OA for works of art and objects..."""
    name: str
    other_names: str | None
    category: str
    kind: str
    period: str | None
    year_from: int | None
    year_to: int | None
    address: str | None
    town: str | None
    province: str | None
    region: str | None
    description: str | None
    history: str | None
    protection: str | None
    agency: str | None
    positioned_by: str | None
    updated: str | None
    url: str
    geometry: Geometry


def read(path: Path) -> Iterator[Record]:
    """The publisher writes one feature per line, so the file never has to fit in memory."""
    with path.open(encoding="utf-8") as file:
        for line in file:
            line = line.strip().rstrip(",")
            if line.startswith('{"type":"Feature",'):
                yield parse(json.loads(line))


def parse(feature: dict) -> Record:
    fields = feature["properties"]
    name = fields["nome"].strip()
    others = [other for other in _list(fields.get("denominazioni")) if other != name]
    year_from, year_to = years(fields.get("anno"))
    return Record(
        ref=feature["id"],
        code=fields["codice"],
        record_type=_text([kind.removeprefix("CatalogueRecord") for kind in _list(fields["type"])]) or "",
        name=name,
        other_names=_text(others),
        category=_text(fields["tipologia"]) or "altro",
        kind=_text(fields["tipologia_rdf"]) or "",
        period=_text(fields.get("cronologia")),
        year_from=year_from,
        year_to=year_to,
        address=_text(fields.get("indirizzo")),
        town=_text(fields.get("comune")),
        province=_text(fields.get("provincia")),
        region=_text(fields.get("regione")),
        description=_text(fields.get("descrizione")),
        history=_text(fields.get("informazioniStoriche")),
        protection=_text(fields.get("protectiveMeasure")),
        agency=_text(fields.get("ca")),
        positioned_by=_text(fields.get("method")),
        updated=_text(fields.get("data_upd")),
        url=fields["scheda"],
        geometry=shapely.from_geojson(json.dumps(feature["geometry"])),
    )


def years(text: str | None) -> tuple[int | None, int | None]:
    """ "1868" or "1700/1800" as a first and a last year."""
    match = YEARS.fullmatch(text.strip()) if text else None
    if not match:
        return None, None
    first = int(match[1])
    return first, int(match[2]) if match[2] else first


def _list(value: str | list | None) -> list[str]:
    values = value if isinstance(value, list) else [value]
    return [item.strip() for item in values if item and item.strip()]


def _text(value: str | list | None) -> str | None:
    return "; ".join(_list(value)) or None
