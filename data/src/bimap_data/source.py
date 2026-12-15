"""Where the data comes from, and how it is downloaded."""

import hashlib
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from email.utils import parsedate_to_datetime
from pathlib import Path

CHUNK = 1 << 20
ATTEMPTS = 5


@dataclass(frozen=True)
class Source:
    name: str
    holder: str
    licence: str
    licence_url: str
    page: str
    url: str


CATALOGUE = Source(
    name="Dati selezionati e georiferiti dei beni immobili del Catalogo generale dei beni culturali",
    holder="Istituto centrale per il catalogo e la documentazione (ICCD), Ministero della Cultura",
    licence="CC BY 4.0",
    licence_url="https://creativecommons.org/licenses/by/4.0/",
    page="https://www.dati.gov.it/view-dataset/dataset?id=644a8797-56b6-485f-826a-37a5c7a2ee1a",
    url="https://dati.cultura.gov.it/dataset/itinerari_digitali_completo.geojson",
)


MAP = Source(
    name="OpenStreetMap, extract of Italy",
    holder="OpenStreetMap contributors",
    licence="ODbL 1.0",
    licence_url="https://opendatacommons.org/licenses/odbl/1-0/",
    page="https://www.openstreetmap.org/copyright",
    url="https://download.geofabrik.de/europe/italy-latest.osm.pbf",
)


@dataclass(frozen=True)
class Download:
    path: Path
    sha256: str
    modified: str
    """The day the publisher last changed the file."""


def download(source: Source, path: Path) -> Download:
    """Fetches the file unless the copy at `path` is as new and as long as the published one."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(urllib.request.Request(source.url, method="HEAD"), timeout=60) as head:
        size = int(head.headers["Content-Length"])
        modified = parsedate_to_datetime(head.headers["Last-Modified"])
    current = path.exists() and path.stat().st_size == size and path.stat().st_mtime >= modified.timestamp()
    if not current:
        _fetch(source.url, path, size)
    with path.open("rb") as file:
        digest = hashlib.file_digest(file, "sha256").hexdigest()
    return Download(path, digest, modified.date().isoformat())


def _fetch(url: str, path: Path, size: int) -> None:
    """Writes to a temporary file and resumes it when the connection drops."""
    partial = path.with_suffix(".part")
    partial.unlink(missing_ok=True)
    for attempt in range(1, ATTEMPTS + 1):
        done = partial.stat().st_size if partial.exists() else 0
        request = urllib.request.Request(url, headers={"Range": f"bytes={done}-"} if done else {})
        try:
            # A server that ignores the range starts again from the beginning.
            with (
                urllib.request.urlopen(request, timeout=60) as response,
                partial.open("ab" if response.status == 206 else "wb") as file,
            ):
                while chunk := response.read(CHUNK):
                    file.write(chunk)
        except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
            print(f"Attempt {attempt} of {ATTEMPTS} stopped: {error}")
        if partial.exists() and partial.stat().st_size == size:
            partial.replace(path)
            return
        time.sleep(5 * attempt)
    raise RuntimeError(f"{url} could not be downloaded whole.")
