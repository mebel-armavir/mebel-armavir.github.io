#!/usr/bin/env python3
"""Собирает границу пакета из административных границ OSM (admin_level=4).
Вход: geojsonseq с полигонами границ. Выход: region.geojson (MultiPolygon) и bounds.txt."""
import json, sys

REGIONS = [
    "Краснодарский край",
    "Республика Адыгея",
    "Ставропольский край",
    "Ростовская область",
    "Карачаево-Черкесская Республика",
]

src, out_geo, out_bounds = sys.argv[1:4]
polys, found = [], set()
with open(src, encoding="utf-8") as f:
    for line in f:
        line = line.strip().lstrip("\x1e")
        if not line:
            continue
        ft = json.loads(line)
        p = ft.get("properties") or {}
        if str(p.get("admin_level")) != "4":
            continue
        name = p.get("name") or p.get("name:ru")
        if name not in REGIONS:
            continue
        g = ft["geometry"]
        if g["type"] == "Polygon":
            polys.append(g["coordinates"])
        elif g["type"] == "MultiPolygon":
            polys.extend(g["coordinates"])
        found.add(name)

missing = [r for r in REGIONS if r not in found]
if missing:
    sys.exit("Не нашёл границы: " + ", ".join(missing))

xs = [c[0] for poly in polys for ring in poly for c in ring]
ys = [c[1] for poly in polys for ring in poly for c in ring]
bbox = [min(xs), min(ys), max(xs), max(ys)]
with open(out_geo, "w", encoding="utf-8") as f:
    json.dump({"type": "Feature", "properties": {}, "geometry": {"type": "MultiPolygon", "coordinates": polys}}, f)
with open(out_bounds, "w") as f:
    f.write(",".join(f"{v:.4f}" for v in bbox))
print("Регионы:", ", ".join(sorted(found)), "bbox:", bbox)
