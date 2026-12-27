"""Says what the data covers and where it is weak, and refuses a file that is clearly broken."""

from collections import Counter
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import fields
from typing import Any

from bimap_data.buildings import Building
from bimap_data.merge import OUTLINE
from bimap_data.places import Issue, Place
from bimap_data.records import Record
from bimap_data.source import Download, Source

FEWEST = 100_000
"""The catalogue had 124,000 distinct records in December 2026: far fewer means a partial file."""
MOST_OUTSIDE = 0.01
MOST_REFUSED = 0.001
LEAST_FILLED = {
    "town": 80,
    "region": 80,
    "updated": 80,
    "positioned_by": 60,
    "period": 50,
    "year_from": 50,
    "address": 50,
}
"""Percent of the records with a value, well under today's: a field the publisher renames would otherwise vanish."""


def report(
    source: Source,
    file: Download,
    published: int,
    refused: Sequence[str],
    records: Sequence[Record],
    places: Sequence[Place],
    buildings: Mapping[str, Building],
) -> dict[str, Any]:
    total = len(records)
    values = [field.name for field in fields(Record) if field.name not in ("ref", "geometry")]
    return {
        "source": {"name": source.name, "licence": source.licence, "url": source.url, "modified": file.modified},
        "published": published,
        "refused": len(refused),
        "refused_first": refused[:20],
        "records": total,
        "outlines": sum(record.positioned_by == OUTLINE for record in records),
        "buildings": len(buildings),
        "regions": _count(place.region for place in places),
        "record_types": _count(record.record_type for record in records),
        "categories": _count(record.category for record in records),
        "positioned_by": _count(record.positioned_by for record in records),
        "issues": _count(place.issue for place in places if place.issue),
        "sharing_a_point": sum(place.sharing > 1 for place in places),
        "filled_percent": {
            name: round(100 * sum(getattr(record, name) is not None for record in records) / total, 1)
            for name in values
        },
    }


def check(summary: dict[str, Any], fewest: int = FEWEST) -> None:
    if summary["records"] < fewest:
        raise ValueError(f"Only {summary['records']} records: at least {fewest} were expected.")
    outside = summary["issues"].get(Issue.OUTSIDE, 0) / summary["records"]
    if outside > MOST_OUTSIDE:
        raise ValueError(f"{outside:.1%} of the records lie outside Italy's boundaries.")
    if summary["refused"] > MOST_REFUSED * summary["published"]:
        raise ValueError(f"{summary['refused']} features are not sound: {'; '.join(summary['refused_first'])}")
    empty = [name for name, least in LEAST_FILLED.items() if summary["filled_percent"][name] < least]
    if empty:
        raise ValueError(f"Too few records have a value for: {', '.join(empty)}.")


def _count(values: Iterable[object]) -> dict[str, int]:
    return {str(value or "unknown"): count for value, count in Counter(values).most_common()}
