"""Reads the catalogue and lets in only sound features. A value is never corrected: its feature is taken as it is, or
refused with the reason."""

import json
import re
import unicodedata
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Annotated

import shapely
from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, PlainValidator, ValidationError
from shapely.errors import ShapelyError
from shapely.geometry.base import BaseGeometry as Geometry

YEARS = re.compile(r"(-?\d{1,7})(?:/(-?\d{1,7}))?")
INVISIBLE = re.compile(r"[\x00-\x08\x0b-\x1f\x7f-\x9f\xad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ud800-\udfff]")
SHAPES = {"Point", "MultiPoint", "LineString", "MultiLineString", "Polygon", "MultiPolygon"}
MOST_CORNERS = 100_000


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


def clean(value: object) -> object:
    """Drops the characters nobody can see and writes each accented letter in one way: the text reads the same, and a
    search finds it."""
    return INVISIBLE.sub("", unicodedata.normalize("NFC", value)).strip() if isinstance(value, str) else value


def _values(value: object) -> list[object]:
    """The publisher gives one value or several."""
    values = value if isinstance(value, list) else [value]
    return [kept for item in values if (kept := clean(item)) not in (None, "")]


def _drawn(value: object) -> Geometry:
    try:
        geometry = shapely.from_geojson(json.dumps(value))
    except ShapelyError as error:
        raise ValueError("not a geometry") from error
    if geometry.geom_type not in SHAPES or shapely.get_num_coordinates(geometry) > MOST_CORNERS:
        raise ValueError("not a point, a line or an area BiMap can draw")
    west, south, east, north = geometry.bounds
    # An empty geometry has no bounds, and fails this too.
    if not (-180 <= west <= east <= 180 and -90 <= south <= north <= 90):
        raise ValueError("not on the Earth")
    return geometry


def _day(value: str) -> str:
    return date.fromisoformat(value).isoformat()


Words = Annotated[list[Annotated[str, Field(max_length=2_000)]], Field(max_length=200), BeforeValidator(_values)]
Prose = Annotated[list[Annotated[str, Field(max_length=100_000)]], Field(max_length=200), BeforeValidator(_values)]


class _Properties(BaseModel):
    """The properties BiMap uses, under the publisher's names; the others are ignored."""

    model_config = ConfigDict(strict=True)

    codice: Annotated[str, Field(min_length=1, max_length=100), BeforeValidator(clean)]
    nome: Annotated[str, Field(min_length=1, max_length=2_000), BeforeValidator(clean)]
    type: Annotated[Words, Field(min_length=1)]
    tipologia: Words
    tipologia_rdf: Words
    # It becomes a link on the site: only the catalogue's own pages.
    scheda: Annotated[
        str,
        Field(max_length=500, pattern=r"^https://(www\.)?catalogo\.beniculturali\.it/[\w./%-]+$"),
        BeforeValidator(clean),
    ]
    denominazioni: Words = []
    anno: Words = []
    cronologia: Words = []
    indirizzo: Words = []
    comune: Words = []
    provincia: Words = []
    regione: Words = []
    protectiveMeasure: Words = []
    ca: Words = []
    method: Words = []
    data_upd: Annotated[str, AfterValidator(_day)] | None = None
    descrizione: Prose = []
    informazioniStoriche: Prose = []


class _Feature(BaseModel):
    model_config = ConfigDict(strict=True)

    id: Annotated[str, Field(pattern=r"^[\w.-]{1,200}$")]
    geometry: Annotated[Geometry, PlainValidator(_drawn)]
    properties: _Properties


def read(path: Path) -> tuple[list[Record], list[str]]:
    """The records, and why each other feature was refused. The publisher writes one feature per line, so the file never
    has to fit in memory."""
    found, refused = [], []
    with path.open(encoding="utf-8") as file:
        for number, line in enumerate(file, start=1):
            if '"Feature"' in line:
                try:
                    found.append(parse(json.loads(line.strip().rstrip(","))))
                except ValueError as error:
                    refused.append(f"line {number}: {_reason(error)}")
    return found, refused


def parse(feature: object) -> Record:
    valid = _Feature.model_validate(feature)
    fields = valid.properties
    year_from, year_to = years(_text(fields.anno))
    return Record(
        ref=valid.id,
        code=fields.codice,
        record_type="; ".join(kind.removeprefix("CatalogueRecord") for kind in fields.type),
        name=fields.nome,
        other_names=_text([other for other in fields.denominazioni if other != fields.nome]),
        category=_text(fields.tipologia) or "altro",
        kind=_text(fields.tipologia_rdf) or "",
        period=_text(fields.cronologia),
        year_from=year_from,
        year_to=year_to,
        address=_text(fields.indirizzo),
        town=_text(fields.comune),
        province=_text(fields.provincia),
        region=_text(fields.regione),
        description=_text(fields.descrizione),
        history=_text(fields.informazioniStoriche),
        protection=_text(fields.protectiveMeasure),
        agency=_text(fields.ca),
        positioned_by=_text(fields.method),
        updated=fields.data_upd,
        url=fields.scheda,
        geometry=valid.geometry,
    )


def years(text: str | None) -> tuple[int | None, int | None]:
    """ "1868" or "1700/1800" as a first and a last year."""
    match = YEARS.fullmatch(text) if text else None
    if not match:
        return None, None
    first = int(match[1])
    return first, int(match[2]) if match[2] else first


def _text(values: list[str]) -> str | None:
    return "; ".join(values) or None


def _reason(error: ValueError) -> str:
    """Which fields are wrong and how, without the values: they come from outside."""
    if not isinstance(error, ValidationError):
        return str(error)
    return ", ".join(f"{'.'.join(map(str, wrong['loc']))}: {wrong['msg']}" for wrong in error.errors())
