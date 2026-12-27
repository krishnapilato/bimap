"""Finds the building each record stands in, from OpenStreetMap: most records are only a point."""

import re
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from math import floor
from pathlib import Path

import osmium
import shapely
from osmium.filter import EntityFilter, KeyFilter
from shapely import STRtree
from shapely.geometry.base import BaseGeometry as Geometry

from bimap_data.merge import EXACT
from bimap_data.records import Record

BUILDINGS = {"A", "CF"}
"""Record types that describe a building: a plaque or a site is not the building around it."""
METRES = re.compile(r"(\d+(?:\.\d+)?)(?:\s*m)?")
CELL = 0.005
"""Degrees, about 400 m: buildings with no record this close are skipped before they are drawn."""


@dataclass(frozen=True, slots=True)
class Building:
    osm: str
    """Its OpenStreetMap element, such as `way/123`."""
    geometry: Geometry
    height: float | None
    """In metres, when the mappers gave it: Street View looks up at the middle of the façade."""


def find(path: Path, records: Sequence[Record]) -> dict[str, Building]:
    """The smallest building around each exact point, by the record's `ref`. Points worked out from an address are left
    out: they fall on the wrong building too often."""
    wanted = [record for record in records if record.record_type in BUILDINGS and record.positioned_by == EXACT]
    cells = {
        (column + x, row + y)
        for column, row in {_cell(*record.geometry.coords[0]) for record in wanted}
        for x in (-1, 0, 1)
        for y in (-1, 0, 1)
    }
    buildings = list(_near(path, cells))
    tree = STRtree([building.geometry for building in buildings])
    found: dict[str, Building] = {}
    for point, index in zip(*tree.query([record.geometry for record in wanted], predicate="within"), strict=True):
        ref, building = wanted[point].ref, buildings[index]
        if ref not in found or building.geometry.area < found[ref].geometry.area:
            found[ref] = building
    return found


def _near(path: Path, cells: set[tuple[int, int]]) -> Iterator[Building]:
    """Italy has too many nodes for the memory of a small machine: their places are kept in a temporary file."""
    draw = osmium.geom.WKBFactory()
    areas = (
        osmium.FileProcessor(path)
        .with_locations("sparse_file_array")
        .with_areas(KeyFilter("building"))
        .with_filter(EntityFilter(osmium.osm.AREA))
        .with_filter(KeyFilter("building"))
    )
    for area in areas:
        if not isinstance(area, osmium.osm.Area):
            continue
        # A building drawn wrong, with sides that cross, has no outline.
        outline = next(iter(area.outer_rings()), None)
        if outline is None:
            continue
        corner = next(iter(outline))
        if _cell(corner.lon, corner.lat) not in cells:
            continue
        shape = shapely.set_precision(shapely.from_wkb(draw.create_multipolygon(area)), 1e-6)
        if not shape.is_empty:
            element = f"{'way' if area.from_way() else 'relation'}/{area.orig_id()}"
            yield Building(element, shape, metres(area.tags.get("height")))


def metres(text: str | None) -> float | None:
    """OpenStreetMap's height, "12" or "12 m"; any other unit or form is left out rather than guessed."""
    match = METRES.fullmatch(text.strip()) if text else None
    return float(match[1]) if match else None


def _cell(lon: float, lat: float) -> tuple[int, int]:
    return floor(lon / CELL), floor(lat / CELL)
