"""Generate Arabic labels for both atlases. See README.md for sources and formats."""

from pathlib import Path
import re
import sys
import unicodedata
import zipfile

from build_world import EXCLUDED

HERE = Path(__file__).resolve().parent
ARABIC = re.compile("[ا-ي]")


def clean(text):
    text = unicodedata.normalize("NFKC", text).translate(str.maketrans("ٱکی", "اكي"))
    text = "".join(c for c in text if unicodedata.category(c) not in {"Cf", "Mn"} and c != "ـ")
    return " ".join(text.split())


def translated(directory, ids):
    # GeoNames marks preferred, short, colloquial and historical alternatives.
    # Skip historical and expired names. Favor a preferred formal name.
    choices = {}
    with zipfile.ZipFile(directory / "alternateNamesV2.zip") as archive:
        for raw in archive.open("alternateNamesV2.txt"):
            if b"\tar\t" not in raw:
                continue
            _, gid, lang, name, preferred, short, colloquial, historic, _, until = (
                raw.decode().rstrip("\r\n").split("\t")
            )
            if gid not in ids or lang != "ar" or historic or until:
                continue
            name = clean(name)
            if not ARABIC.search(name) or re.search("[a-zA-Z]", name):
                continue
            score = (preferred != "1", bool(colloquial), bool(short), name)
            if gid not in choices or score < choices[gid]:
                choices[gid] = score
    names = {key: entry[-1] for key, entry in choices.items()}
    edits = (HERE / "arabic-edits.txt").read_text(encoding="utf-8").splitlines()
    for line in edits:
        key, label = line.split("\t")
        names[key] = label
    return names


def write(filename, labels):
    data = "".join(f"{key}\t{label}\n" for key, label in sorted(labels.items()))
    (HERE / filename).write_text(data, encoding="utf-8")
    print(f"{filename} — {len(labels):,} labels, {len(data.encode()):,} bytes")


def build(directory):
    starter = set(re.findall(r'\["(\d+)",', (HERE / "atlas.ts").read_text(encoding="utf-8")))
    ids = set()
    with zipfile.ZipFile(directory / "cities500.zip") as archive:
        for raw in archive.open("cities500.txt"):
            row = raw.decode().split("\t")
            if row[7] not in EXCLUDED:
                ids.add(row[0])
    divisions = {}
    for line in (directory / "admin1CodesASCII.txt").read_text(encoding="utf-8").splitlines():
        key, region, _, gid = line.split("\t")
        divisions[gid] = key.split(".")[0] + ":" + region
    names = translated(directory, ids | starter | divisions.keys())
    missing = starter - names.keys()
    if len(starter) < 2500 or missing:
        sys.exit(f"Check the starter snapshot and add Arabic names for {sorted(missing)}")
    write("arabic-starter.txt", {gid: names[gid] for gid in starter})
    extra = {gid: names[gid] for gid in ids - starter if gid in names}
    regions = {name: names[gid] for gid, name in divisions.items() if gid in names}
    # Keep regions separate from city IDs. A region is scoped to a country.
    for line in (HERE / "arabic-regions.txt").read_text(encoding="utf-8").splitlines():
        key, label = line.split("\t")
        regions[key] = label
    print(f"World additions — {len(extra):,} places and {len(regions):,} regions")
    write("arabic-world.txt", extra | regions)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 src/data/build_arabic.py <directory containing exports>")
    build(Path(sys.argv[1]))
