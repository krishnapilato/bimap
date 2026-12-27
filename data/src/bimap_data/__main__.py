"""Command line: `uv run bimap-data` leaves the database and its report in `build/`."""

import argparse
import gzip
import json
import shutil
from pathlib import Path

from bimap_data import buildings, database, places, records, report
from bimap_data.merge import merge
from bimap_data.source import CATALOGUE, MAP, download

ROOT = Path(__file__).resolve().parents[3]


def main() -> None:
    parser = argparse.ArgumentParser(description="Builds BiMap's read-only database from Italian open data.")
    parser.add_argument("--out", type=Path, default=ROOT / "data/build")
    parser.add_argument("--boundaries", type=Path, default=ROOT / "frontend/public/boundaries")
    parser.add_argument(
        "--only", nargs="+", metavar="TOWN", help="keep these ISTAT municipalities, for a small test file"
    )
    parser.add_argument("--refresh-map", action="store_true", help="download OpenStreetMap again: it is 2 GB")
    options = parser.parse_args()

    file = download(CATALOGUE, options.out / "catalogue.geojson")
    print(f"Catalogue of {file.modified}, sha256 {file.sha256[:12]}")
    published, refused = records.read(file.path)
    found = merge(published)
    located = places.locate(found, options.boundaries)
    if options.only:
        pairs = [pair for pair in zip(found, located, strict=True) if pair[1].municipality in options.only]
        found, located = map(list, zip(*pairs, strict=True))

    # The map changes every day: the copy already here will do.
    map_file = options.out / "italy.osm.pbf"
    if options.refresh_map or not map_file.exists():
        download(MAP, map_file)
    built = buildings.find(map_file, found)
    if options.only:
        database.write(options.out / "sample.db", CATALOGUE, file, found, located, built)
        return
    summary = report.report(CATALOGUE, file, len(published), refused, found, located, built)
    report.check(summary)

    target = options.out / "bimap.db"
    database.write(target, CATALOGUE, file, found, located, built)
    (options.out / "report.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", "utf-8")
    with target.open("rb") as plain, gzip.open(options.out / "bimap.db.gz", "wb", compresslevel=6) as packed:
        shutil.copyfileobj(plain, packed)
    print(f"{summary['records']} records, {target.stat().st_size / 1e6:.0f} MB, issues: {summary['issues']}")


if __name__ == "__main__":
    main()
