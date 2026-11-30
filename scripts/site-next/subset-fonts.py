"""Run with fonttools and brotli. Pass the four original font paths in display order."""
import json
import re
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parents[2]
target = root / "public/fonts/site-next"
copy = (root / "app/(portfolio)/content.ts").read_text()
title = "".join(re.findall(r'"([^"]+)"', re.search(r"title: \[([^\]]+)\]", copy)[1]))
body = "".join(re.findall(r"[\u3000-\u9fff\uff00-\uffef]", copy.split("intro:", 1)[1]))
latin = "".join(chr(n) for n in range(32, 127))
families = [
    ("title", "Next Han Serif", title, "900"),
    ("text", "Next Han Sans", body, "400 500"),
    ("display", "Next Instrument", latin, "400"),
    ("latin", "Next Space", latin, "400 500"),
]
catalog = json.loads((root / "data/corridor.json").read_text())
# Include both pending 2021 candidates so enabling either takes only a catalog edit.
gallery = "历年作品后谷咖啡骄慕" + "".join(group["brandCn"] for year in catalog["years"] for group in year["groups"])
sources = sys.argv[1:]
if len(sources) != 4:
    raise SystemExit("Supply Source Han Serif, Source Han Sans, Instrument Serif and Space Grotesk.")
families.append(("corridor", "Next Han Serif", "".join(sorted(set(gallery) - set(title))), "900"))
sources.append(sources[0])
rules = []
for source, (name, family, characters, weight) in zip(sources, families, strict=True):
    font = TTFont(source)
    options = subset.Options()
    options.flavor = "woff2"
    cut = subset.Subsetter(options=options)
    cut.populate(text=characters)
    cut.subset(font)
    if "fvar" in font:
        font = instantiateVariableFont(font, {"wght": (400, 500)}, inplace=True)
    # Use our subset family name in the binaries too, including for OFL reserved names.
    style = "Heavy" if name in ("title", "corridor") else "Regular"
    postscript = family.replace(" ", "") + "-" + style
    for record in font["name"].names:
        value = {1: family, 2: style, 3: postscript, 4: family + " " + style,
                 6: postscript, 16: family, 17: style, 25: family.replace(" ", "")}.get(record.nameID)
        if value:
            record.string = value.encode(record.getEncoding())
    if "CFF " in font:
        cff = font["CFF "].cff
        cff.fontNames[0] = postscript
        cff.topDictIndex[0].FamilyName = family
        cff.topDictIndex[0].FullName = family + " " + style
    font.flavor = "woff2"
    font.save(target / f"{name}.woff2")
    codepoints = sorted(set(font.getBestCmap()))
    ranges = "U+0020-007E" if characters == latin else ", ".join(f"U+{n:04X}" for n in codepoints)
    rules.append(f'''@font-face {{
  font-family: "{family}";
  src: url("./{name}.woff2") format("woff2");
  font-weight: {weight};
  font-display: swap;
  unicode-range: {ranges};
}}''')
(target / "faces.css").write_text("\n\n".join(rules) + "\n")
