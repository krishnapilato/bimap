import json
import sqlite3
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace

import pytest

from bimap_data import buildings, database, places, records, report, source
from bimap_data.merge import merge
from bimap_data.places import Issue
from bimap_data.source import CATALOGUE, Download

BOUNDARIES = Path(__file__).parents[2] / "frontend/public/boundaries"


def feature(ref: str, lon: float, lat: float, **fields) -> dict:
    values = {
        "codice": ref,
        "type": ["CatalogueRecordA"],
        "nome": "Palazzo Ducale",
        "tipologia": "case e palazzi",
        "tipologia_rdf": "palazzo",
        "scheda": f"https://catalogo.beniculturali.it/detail/{ref}",
    }
    return {
        "type": "Feature",
        "id": ref,
        "geometry": {"type": "Point", "coordinates": [lon, lat]},
        "properties": values | fields,
    }


@pytest.fixture
def catalogue(tmp_path: Path) -> Path:
    """The publisher's layout: one feature per line, inside a collection."""
    features = [
        feature(
            "genova",
            8.934,
            44.407,
            comune="Genova",
            regione="Liguria",
            anno="1500/1600",
            denominazioni=["Palazzo Ducale", "Palazzo del Capitano"],
        ),
        feature("genova-2", 8.934, 44.407, comune="Genova", regione="Liguria", anno="1298"),
        feature("pennabilli", 12.265, 43.818, nome="Chiesa di S. Agostino", comune="Pennabilli", regione="Marche"),
        feature("naples-at-sea", 14.5, 40.51, comune="Napoli", regione="Campania"),
        feature("wrong-town", 11.256, 43.769, comune="Siena", regione="Toscana"),
        feature("area", 0, 0, comune="Aosta", regione="Valle Daosta")
        | {
            "geometry": {
                "type": "Polygon",
                "coordinates": [[[7.31, 45.73], [7.33, 45.73], [7.33, 45.74], [7.31, 45.73]]],
            }
        },
    ]
    path = tmp_path / "catalogue.geojson"
    lines = ",\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in features)
    path.write_text(f'{{"type": "FeatureCollection", "features": [\n{lines}\n]}}', "utf-8")
    return path


def test_reads_values_as_they_are(catalogue: Path) -> None:
    (first, *rest), refused = records.read(catalogue)
    assert (first.name, first.other_names) == ("Palazzo Ducale", "Palazzo del Capitano")
    assert (first.year_from, first.year_to) == (1500, 1600)
    assert first.record_type == "A"
    assert first.updated is None
    assert (len(rest), refused) == (5, [])


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("1868", (1868, 1868)),
        ("1700/1800", (1700, 1800)),
        ("-8000/-3500", (-8000, -3500)),
        ("ignoto", (None, None)),
        (None, (None, None)),
    ],
)
def test_reads_years(text: str | None, expected: tuple) -> None:
    assert records.years(text) == expected


def test_writes_text_in_one_way_and_drops_what_nobody_can_see() -> None:
    record = records.parse(
        feature("a", 9, 45, nome=" Citta\u0300 \u200balta\x00", ca="\u200b", descrizione="una\nriga\xad")
    )
    assert (record.name, record.agency, record.description) == ("Citt\u00e0 alta", None, "una\nriga")


@pytest.mark.parametrize(
    "wrong",
    [
        feature("a", 9, 45, scheda="javascript:alert(1)"),
        feature("a", 9, 45, scheda="https://catalogo.beniculturali.it.example.org/1"),
        feature("a", 9, 45, nome="\u200b"),
        feature("a", 9, 45, nome=7),
        feature("a", 9, 45, nome="x" * 2_001),
        feature("a", 9, 45, type=[]),
        feature("a", 9, 45, data_upd="2026-13-01"),
        feature("../a", 9, 45),
        feature("a", 9, 450),
        feature("a", float("nan"), 45),
        feature("a", 9, 45) | {"geometry": None},
        feature("a", 9, 45) | {"geometry": {"type": "Polygon", "coordinates": []}},
        feature("a", 9, 45) | {"geometry": {"type": "GeometryCollection", "geometries": []}},
        {key: value for key, value in feature("a", 9, 45).items() if key != "properties"},
        [],
    ],
)
def test_refuses_what_is_not_sound(wrong: object) -> None:
    with pytest.raises(ValueError):
        records.parse(wrong)


def test_goes_on_after_a_refused_feature_and_says_why(tmp_path: Path) -> None:
    path = tmp_path / "catalogue.geojson"
    path.write_text(
        "\n".join([json.dumps(feature("a", 9, 45)), '{"type": "Feature", "id"', json.dumps(feature("b", 9, 450))]),
        "utf-8",
    )
    found, refused = records.read(path)
    assert [record.ref for record in found] == ["a"]
    assert refused[0].startswith("line 2: ")
    assert refused[1] == "line 3: geometry: Value error, not on the Earth"


@pytest.mark.parametrize("final", ["http://dati.cultura.gov.it/a", "https://example.org/a"])
def test_does_not_follow_a_source_elsewhere(final: str, monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr("urllib.request.urlopen", lambda *_, **__: SimpleNamespace(url=final, close=lambda: None))
    with pytest.raises(ValueError, match="leads to"):
        source.download(CATALOGUE, tmp_path / "a")


class Answer(BytesIO):
    """What a publisher sends: `size` bytes announced, `content` given."""

    def __init__(self, content: bytes, size: int) -> None:
        super().__init__(content)
        self.url, self.status = CATALOGUE.url, 200
        self.headers = {"Content-Length": str(size), "Last-Modified": "Sun, 13 Dec 2026 10:00:00 GMT"}


def test_reads_no_more_than_the_publisher_announced(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr("urllib.request.urlopen", lambda *_, **__: Answer(b"12345 and more", 5))
    file = source.download(CATALOGUE, tmp_path / "a")
    assert (file.path.read_bytes(), file.modified) == (b"12345", "2026-12-13")
    monkeypatch.setattr("urllib.request.urlopen", lambda *_, **__: Answer(b"", source.LARGEST + 1))
    with pytest.raises(ValueError, match="bytes long"):
        source.download(CATALOGUE, tmp_path / "b")


def test_points_out_what_looks_wrong_without_changing_it(catalogue: Path) -> None:
    found, _ = records.read(catalogue)
    located = {record.ref: place for record, place in zip(found, places.locate(found, BOUNDARIES), strict=True)}

    assert (located["genova"].region, located["genova"].municipality) == ("Liguria", "Genova")
    assert located["genova"].province == "Genova"
    assert (located["genova"].sharing, located["genova"].issue) == (2, None)
    assert located["pennabilli"].region == "Emilia-Romagna"
    assert located["pennabilli"].issue == Issue.OTHER_REGION
    assert located["naples-at-sea"].issue == Issue.OUTSIDE
    assert located["wrong-town"].issue == Issue.OTHER_TOWN
    assert located["area"].issue is None
    assert next(record for record in found if record.ref == "pennabilli").region == "Marche"


def test_leaves_one_record_for_each_thing(tmp_path: Path) -> None:
    square = {"type": "Polygon", "coordinates": [[[9, 45], [9.001, 45], [9.001, 45.001], [9, 45]]]}
    other = {"type": "Polygon", "coordinates": [[[9.002, 45], [9.003, 45], [9.003, 45.001], [9.002, 45]]]}
    exact, rough = {"method": "georeferencing"}, {"method": "geocoding"}
    features = [
        feature("castle-point", 9, 45, codice="castle", **rough),
        feature("castle-1", 0, 0, codice="castle") | {"geometry": square},
        feature("castle-2", 0, 0, codice="castle") | {"geometry": other},
        feature("church-a", 10, 45, protectiveMeasure="DM 1950", **exact),
        feature("church-cf", 10, 45, type=["CatalogueRecordCF"], **exact),
        feature("house-1", 11, 45, nome="Casa a schiera", **rough),
        feature("house-2", 11, 45, nome="Casa a schiera", **rough),
        feature("route-1", 12, 45, codice="route", **exact),
        feature("route-2", 12.1, 45, codice="route", **exact),
        feature("route-3", 12, 45, codice="route", **exact),
    ]
    found = {record.ref: record for record in merge([records.parse(item) for item in features])}
    assert found.keys() == {"castle-1", "church-a", "house-1", "house-2", "route-1", "route-2"}
    assert (found["castle-1"].geometry.geom_type, found["castle-1"].positioned_by) == ("MultiPolygon", "outline")


def test_finds_the_building_around_an_exact_point(tmp_path: Path) -> None:
    corners = [
        (9, 45),
        (9.001, 45),
        (9.001, 45.001),
        (9, 45.001),
        (9.0004, 45.0004),
        (9.0006, 45.0004),
        (9.0006, 45.0006),
        (9.0004, 45.0006),
    ]
    nodes = "".join(f'<node id="{i}" version="1" lon="{x}" lat="{y}"/>' for i, (x, y) in enumerate(corners, start=1))
    ways = "".join(
        f'<way id="{way}" version="1">{"".join(f'<nd ref="{i}"/>' for i in ring)}<tag k="{key}" v="yes"/>{tags}</way>'
        for way, ring, key, tags in (
            (10, (1, 2, 3, 4, 1), "building", '<tag k="height" v="21 m"/>'),
            (11, (5, 6, 7, 8, 5), "building", '<tag k="height" v="3 storeys"/>'),
            (12, (5, 6, 7, 8, 5), "garden", ""),
            # Its sides cross, so it has no outline: some are drawn like this.
            (13, (1, 3, 2, 4, 1), "building", ""),
        )
    )
    path = tmp_path / "map.osm"
    path.write_text(f'<osm version="0.6" generator="test">{nodes}{ways}</osm>', "utf-8")
    exact = {"method": "georeferencing"}
    features = [
        feature("chapel", 9.0005, 45.0005, **exact),
        feature("palace", 9.0001, 45.0001, **exact),
        feature("square", 9.002, 45.002, **exact),
        feature("guessed", 9.0005, 45.0005, method="geocoding"),
        feature("plaque", 9.0005, 45.0005, type=["CatalogueRecordOA"], **exact),
    ]
    found = buildings.find(path, [records.parse(item) for item in features])
    assert {ref: building.osm for ref, building in found.items()} == {"chapel": "way/11", "palace": "way/10"}
    assert (found["palace"].height, found["chapel"].height) == (21, None)


def test_writes_a_database_that_can_be_searched(catalogue: Path, tmp_path: Path) -> None:
    found, _ = records.read(catalogue)
    located = places.locate(found, BOUNDARIES)
    target = tmp_path / "bimap.db"
    database.write(target, CATALOGUE, Download(catalogue, "0" * 64, "2026-12-13"), found, located, {})

    with sqlite3.connect(f"{target.as_uri()}?mode=ro", uri=True) as opened:
        assert opened.execute("SELECT licence, records FROM source").fetchone() == ("CC BY 4.0", 6)
        near = "SELECT ref FROM asset_box JOIN asset USING (id)"
        near += " WHERE east >= ? AND west <= ? AND north >= ? AND south <= ?"
        assert {ref for (ref,) in opened.execute(near, (8.9, 9, 44.4, 44.5))} == {"genova", "genova-2"}
        text = "SELECT ref FROM asset_text JOIN asset ON asset.id = asset_text.rowid WHERE asset_text MATCH 'capitano'"
        assert opened.execute(text).fetchall() == [("genova",)]
        assert (
            json.loads(opened.execute("SELECT shape FROM asset WHERE ref = 'area'").fetchone()[0])["type"] == "Polygon"
        )
        with pytest.raises(sqlite3.OperationalError, match="readonly"):
            opened.execute("DELETE FROM asset")
    opened.close()


def test_the_backend_is_tested_on_the_current_schema() -> None:
    sample = Path(__file__).parents[2] / "backend/src/test/resources/bimap.db"
    expected = sqlite3.connect(":memory:")
    expected.executescript(database.SCHEMA)
    actual = sqlite3.connect(f"{sample.as_uri()}?mode=ro", uri=True)
    tables = "SELECT name, sql FROM sqlite_schema WHERE type = 'table' AND name IN ('source', 'asset') ORDER BY name"
    assert actual.execute(tables).fetchall() == expected.execute(tables).fetchall()


def test_refuses_a_partial_file(catalogue: Path) -> None:
    found, _ = records.read(catalogue)
    located = places.locate(found, BOUNDARIES)
    summary = report.report(CATALOGUE, Download(catalogue, "", "2026-12-13"), len(found), [], found, located, {})
    assert summary["regions"]["Liguria"] == 2
    assert summary["sharing_a_point"] == 2
    with pytest.raises(ValueError, match="Only 6 records"):
        report.check(summary)
    sound = summary | {"issues": {}, "filled_percent": dict.fromkeys(report.LEAST_FILLED, 100)}
    report.check(sound, fewest=6)
    with pytest.raises(ValueError, match="line 9: name"):
        report.check(sound | {"refused": 1, "refused_first": ["line 9: name"]}, fewest=6)
    with pytest.raises(ValueError, match="value for: town"):
        report.check(sound | {"filled_percent": sound["filled_percent"] | {"town": 10}}, fewest=6)
