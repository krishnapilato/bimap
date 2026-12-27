"""Leaves one record for each thing: the catalogue publishes some entries several times."""

from collections import defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import fields, replace

import shapely

from bimap_data.records import Record

EXACT = "georeferencing"
OUTLINE = "outline"


def merge(records: Sequence[Record]) -> list[Record]:
    """One record per entry, then one per thing catalogued under two standards."""
    entries: dict[str, list[Record]] = defaultdict(list)
    for record in records:
        entries[record.code].append(record)
    return _without_twins([record for parts in entries.values() for record in _entry(parts)])


def _entry(parts: list[Record]) -> Iterable[Record]:
    """The best geometry an entry has: its outline, else its exact points, else the points found from an address.

    An entry with several distinct places keeps them all."""
    outlines = [part for part in parts if part.geometry.geom_type != "Point"]
    if outlines:
        shapes = [part.geometry for part in outlines]
        whole = shapes[0] if len(shapes) == 1 else shapely.union_all(shapely.make_valid(shapes))
        return [replace(outlines[0], geometry=whole, positioned_by=OUTLINE)]
    exact = [part for part in parts if part.positioned_by == EXACT]
    return {part.geometry.coords[0]: part for part in reversed(exact or parts)}.values()


def _without_twins(records: list[Record]) -> list[Record]:
    """A building on its own exact point, with the same name in two record standards, is one building: the fuller
    record stays. Records of one standard are never twins, nor are points worked out from an address: a whole
    street of houses can share those."""
    groups: dict[tuple[object, ...], list[Record]] = defaultdict(list)
    for record in records:
        if record.positioned_by == EXACT:
            groups[record.name.lower(), record.geometry.coords[0]].append(record)
    hidden: set[str] = set()
    for group in groups.values():
        kept = max(group, key=lambda record: (record.protection is not None, _filled(record))).record_type
        hidden.update(record.ref for record in group if record.record_type != kept)
    return [record for record in records if record.ref not in hidden]


def _filled(record: Record) -> int:
    return sum(getattr(record, field.name) is not None for field in fields(record))
