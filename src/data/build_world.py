"""Generate the on-demand atlas. See README.md for inputs and binary layout."""

from collections import Counter, defaultdict
import gzip
import hashlib
import io
import json
from pathlib import Path
import struct
import sys
import zipfile

from refresh import DISPLAY

EXCLUDED = {"PPLQ", "PPLH", "PPLW"}


def labels(path, column):
    table = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if line and not line.startswith("#"):
            fields = line.split("\t")
            table[fields[0]] = fields[column].strip()
    return table


def zone_aliases(path, zones):
    """Use only named zones linked by IANA, never guesses from UTC offsets."""
    aliases = defaultdict(list)
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("Link"):
            target, old = line.split()[1:3]
            if "/" in target and "/" in old:
                if old in zones:
                    aliases[old].append(target)
                if target in zones:
                    aliases[target].append(old)
    return aliases


def locations(directory, countries):
    admin1 = labels(directory / "admin1CodesASCII.txt", 1)
    admin2 = labels(directory / "admin2Codes.txt", 1)
    if len(admin1) < 3000 or len(admin2) < 40000:
        raise ValueError("Incomplete administrative divisions")

    with zipfile.ZipFile(directory / "cities500.zip") as source:
        for raw in source.open("cities500.txt"):
            row = raw.decode("utf-8").split("\t")
            gid, original = row[:2]
            code, zone, population = row[8], row[17], int(row[14])
            if row[7] in EXCLUDED or (row[7] == "PPLCH" and not population):
                continue
            lat, lng = float(row[4]), float(row[5])
            name = DISPLAY.get(gid, original).strip()
            if not (name and countries.get(code) and zone and -90 <= lat <= 90 and -180 <= lng <= 180):
                raise ValueError(f"Bad GeoNames record {gid}")
            area = f"{code}.{row[10]}"
            region = admin1.get(area, "")
            district = admin2.get(f"{area}.{row[11]}", "")
            yield population, gid, name, code, zone, lat, lng, region, district


def disambiguate(places):
    """Use county/district only for places that would otherwise look alike."""
    counts = Counter((code, name, area) for _, _, name, code, _, _, _, area, _ in places)
    labels = []
    for _, _, name, code, _, _, _, area, district in places:
        if counts[code, name, area] > 1 and district and district != area:
            area = f"{area}, {district}" if area else district
        labels.append((code, name, area))

    counts = Counter(labels)
    for i, (code, name, area) in enumerate(labels):
        if counts[code, name, area] > 1:
            lat, lng = places[i][5:7]
            area = f"{area} ({lat:.3f}, {lng:.3f})".strip()
        yield area


def build(directory):
    countries = labels(directory / "countryInfo.txt", 4)
    places = sorted(locations(directory, countries), key=lambda row: (-row[0], row[1]))
    codes = sorted({r[3] for r in places})
    zones = {r[4] for r in places}
    if len(places) < 200_000 or len(codes) < 240 or len(zones) < 350:
        raise ValueError("Incomplete world atlas")
    if len({r[1] for r in places}) != len(places):
        raise ValueError("Duplicate GeoNames IDs")

    groups = {}
    records = bytearray()
    names = []
    for row, region in zip(places, disambiguate(places), strict=True):
        _, gid, name, code, zone, lat, lng, _, _ = row
        index = groups.setdefault((code, zone, region), len(groups))
        records.extend(struct.pack("<IiiH", int(gid), round(lat * 1e5), round(lng * 1e5), index))
        names.append(name)

    metadata = {
        "countries": {code: countries[code] for code in codes},
        "groups": list(groups),
        "aliases": zone_aliases(directory / "backward", zones),
    }
    header = json.dumps(metadata, ensure_ascii=False, separators=(",", ":")).encode()
    output = io.BytesIO()
    with gzip.GzipFile(fileobj=output, mode="wb", mtime=0, compresslevel=9) as archive:
        archive.write(struct.pack("<I", len(header)))
        archive.write(header)
        archive.write(records)
        archive.write("\n".join(names).encode())
    content = output.getvalue()
    fingerprint = hashlib.sha256(content).hexdigest()[:12]
    dest = Path(__file__).resolve().parents[2] / "public" / "data"
    dest.mkdir(parents=True, exist_ok=True)
    path = dest / f"world-{fingerprint}.bin"
    path.write_bytes(content)
    print(f"{path.name} ({len(content):,} bytes)")
    print(f"{len(places):,} places, {len(codes)} country codes, {len(zones)} zone names")
    print("Update world.ts and README.md with the new filename and counts.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 src/data/build_world.py <directory containing exports>")
    build(Path(sys.argv[1]))
