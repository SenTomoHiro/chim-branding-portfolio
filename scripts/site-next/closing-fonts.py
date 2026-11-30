"""Build the ending's scoped WOFF2 subsets from Source Han Serif Bold and Sans Regular."""
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

target = Path(__file__).resolve().parents[2] / "app/(portfolio)/closing"
copy = (target / "copy.ts").read_text()
layout = (target / "closing.tsx").read_text()
titles = "".join(re.findall(r'\["([^"]+)", \[', copy) + re.findall(r"<h[23][^>]*>([^<]+)</h[23]>", layout))
for source, family, style, chars in [
    (sys.argv[1], "Closing Serif", "Bold", titles),
    (sys.argv[2], "Closing Sans", "Regular", copy + layout),
]:
    font = TTFont(source)
    cut = subset.Subsetter()
    cut.populate(text="".join(c for c in chars if ord(c) > 127) + " 0123456789–/+.")
    cut.subset(font)
    if "fvar" in font:
        font = instantiateVariableFont(font, {"wght": 400}, inplace=True)
    ps = family.replace(" ", "") + "-" + style
    for record in font["name"].names:
        name = {1: family, 2: style, 3: ps, 4: family + " " + style, 6: ps, 16: family, 17: style}.get(record.nameID)
        if name:
            record.string = name.encode(record.getEncoding())
    if "CFF " in font:
        cff = font["CFF "].cff
        cff.fontNames[0] = ps
        cff.topDictIndex[0].FamilyName = family
        cff.topDictIndex[0].FullName = family + " " + style
    font.flavor = "woff2"
    font.save(target / (family.lower().replace(" ", "-") + ".woff2"))
