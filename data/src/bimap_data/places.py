"""Finds which ISTAT region and municipality each record really lies in, and what looks wrong."""

import json
import unicodedata
from collections import Counter, defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from enum import StrEnum
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree
from shapely.geometry.base import BaseGeometry

from bimap_data.records import Record

TOLERANCE = 0.03
"""Degrees, about 3 km: the boundaries are simplified, and harbours and bridges lie past the coast."""


class Issue(StrEnum):
    """Worth telling the reader, not always a mistake: a wreck really is at sea."""

    OUTSIDE = "outside-boundaries"
    OTHER_REGION = "other-region"
    """Well inside a region other than the declared one: some municipalities changed region."""
    OTHER_TOWN = "other-town"


@dataclass(frozen=True, slots=True)
class Place:
    lon: float
    lat: float
    region: str | None
    province: str | None
    municipality: str | None
    sharing: int
    """How many records have exactly this point, itself included."""
    issue: Issue | None


class Areas:
    """Named polygons that can be searched by point."""

    def __init__(self, files: Iterable[Path]) -> None:
        features = [feature for file in files for feature in json.loads(file.read_text("utf-8"))["features"]]
        self.names: list[str] = [feature["properties"]["name"] for feature in features]
        self.shapes = shapely.from_geojson([json.dumps(feature["geometry"]) for feature in features])
        self.tree = STRtree(self.shapes)
        self.by_key: dict[str, list[BaseGeometry]] = defaultdict(list)
        for name, shape in zip(self.names, self.shapes, strict=True):
            self.by_key[_key(name)].append(shape)

    def at(self, points: np.ndarray) -> list[str | None]:
        """The area each point lies in, or the nearest one within the tolerance."""
        found: list[str | None] = [None] * len(points)
        near, areas = self.tree.query_nearest(points, max_distance=TOLERANCE, all_matches=False)
        for point, area in zip(near, areas, strict=True):
            found[point] = self.names[area]
        return found

    def far(self, point: shapely.Point, names: str | None) -> bool:
        """Whether a point is clearly away from every area with these names; unknown names say nothing."""
        shapes = [shape for name in (names or "").split(";") for shape in self.by_key.get(_key(name), [])]
        return bool(shapes) and all(shape.distance(point) > TOLERANCE for shape in shapes)


def locate(records: Sequence[Record], boundaries: Path) -> list[Place]:
    regions = Areas([boundaries / "regions.geojson"])
    provinces = Areas([boundaries / "provinces.geojson"])
    municipalities = Areas(sorted((boundaries / "municipalities").glob("*.geojson")))
    points = shapely.point_on_surface([record.geometry for record in records])
    lons, lats = shapely.get_x(points), shapely.get_y(points)
    sharing = Counter(zip(lons, lats, strict=True))
    return [
        Place(
            lon=float(lon),
            lat=float(lat),
            region=region,
            province=province,
            municipality=town,
            sharing=sharing[lon, lat],
            issue=_issue(record, point, region, regions, municipalities),
        )
        for record, point, lon, lat, region, province, town in zip(
            records,
            points,
            lons,
            lats,
            regions.at(points),
            provinces.at(points),
            municipalities.at(points),
            strict=True,
        )
    ]


def _issue(
    record: Record, point: shapely.Point, found: str | None, regions: Areas, municipalities: Areas
) -> Issue | None:
    if found is None:
        return Issue.OUTSIDE
    if regions.far(point, record.region):
        return Issue.OTHER_REGION
    if municipalities.far(point, record.town):
        return Issue.OTHER_TOWN
    return None


def _key(name: str) -> str:
    """Names are written in several ways: "Valle d'Aosta/Vallée d'Aoste", "Valle Daosta"."""
    letters = unicodedata.normalize("NFD", name.split("/")[0]).lower()
    return "".join(letter for letter in letters if letter.isalpha())
