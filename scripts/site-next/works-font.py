"""Subset Source Han Serif SC Bold from a font and an official content JSON snapshot."""
import json
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

source, snapshot = sys.argv[1:]
cases = json.loads(Path(snapshot).read_text())["cases"]
chars = "作品索引" + "".join(c["brandName"] for c in cases if c["published"])
font = TTFont(source)
options = subset.Options()
cut = subset.Subsetter(options=options)
cut.populate(text=chars)
cut.subset(font)
for record in font["name"].names:
    name = {1:"Index Han", 2:"Bold", 3:"IndexHan-Bold", 4:"Index Han Bold", 6:"IndexHan-Bold", 16:"Index Han", 17:"Bold"}.get(record.nameID)
    if name:
        record.string = name.encode(record.getEncoding())
cff = font["CFF "].cff
cff.fontNames[0] = "IndexHan-Bold"
cff.topDictIndex[0].FamilyName = "Index Han"
cff.topDictIndex[0].FullName = "Index Han Bold"
font.flavor = "woff2"
output = Path(__file__).resolve().parents[2] / "public/fonts/site-next"
font.save(output / "works.woff2")
ranges = ",".join(f"U+{c:04X}" for c in sorted(font.getBestCmap()))
(output / "works.css").write_text('@font-face { font-family:"Index Han"; src:url("./works.woff2") format("woff2"); font-weight:700; font-display:swap; unicode-range:' + ranges + '; }\n')
