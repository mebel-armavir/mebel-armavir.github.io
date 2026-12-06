#!/usr/bin/env python3
"""packs.json — список офлайн-пакетов для приложения."""
import json, os, sys, datetime

out_dir, pack_id, bounds, manifest = sys.argv[1:5]
files = sorted(os.listdir(out_dir))

def parts(prefix):
    return [{"path": f"{pack_id}/{f}", "size": os.path.getsize(os.path.join(out_dir, f))}
            for f in files if f.startswith(prefix + ".part")]

assets = json.load(open(os.path.join(out_dir, "assets.json"), encoding="utf-8"))
asset_list = [{"path": f"{pack_id}/{a}", "size": os.path.getsize(os.path.join(out_dir, a))} for a in assets]
pack = {
    "id": pack_id,
    "name": "Юг России",
    "regions": ["Краснодарский край", "Адыгея", "Ставропольский край", "Ростовская область", "Карачаево-Черкесия"],
    "version": datetime.date.today().isoformat(),
    "bbox": [float(v) for v in bounds.split(",")],
    "tiles": parts(f"{pack_id}.pmtiles"),
    "graph": parts("graph.bin.gz"),
    "search": parts("search.tsv.gz"),
    "assets": asset_list,
}
pack["size"] = sum(f["size"] for k in ("tiles", "graph", "search", "assets") for f in pack[k])

data = {"packs": []}
if os.path.exists(manifest):
    data = json.load(open(manifest, encoding="utf-8"))
data["packs"] = [p for p in data.get("packs", []) if p["id"] != pack_id] + [pack]
json.dump(data, open(manifest, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"Пакет {pack_id}: {pack['size'] / 1e6:.0f} МБ, тайлов {len(pack['tiles'])} ч., граф {len(pack['graph'])} ч., поиск {len(pack['search'])} ч.")
