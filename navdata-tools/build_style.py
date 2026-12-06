#!/usr/bin/env python3
"""Офлайн-стиль карты: стиль Liberty (OpenFreeMap) + шрифты + значки, всё рядом с пакетом.
Источник тайлов меняется на pmtiles://<пакет>.pmtiles, адреса шрифтов и значков приложение
подставляет само при запуске."""
import json, os, sys, urllib.request, urllib.parse

STYLE = "https://tiles.openfreemap.org/styles/liberty"
RANGES = ["0-255", "256-511", "512-767", "768-1023", "1024-1279", "1280-1535", "8192-8447", "8448-8703"]

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "navigator-offline-build"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()

def main(out_dir, pack_id):
    style = json.loads(get(STYLE))
    vec = [k for k, s in style["sources"].items() if s.get("type") == "vector"]
    keep = vec[0]
    style["sources"] = {keep: {"type": "vector", "url": f"pmtiles://{pack_id}.pmtiles",
                              "attribution": "© OpenStreetMap contributors · OpenMapTiles"}}
    style["layers"] = [l for l in style["layers"] if l.get("source") in (None, keep)]

    fonts = set()
    for l in style["layers"]:
        tf = (l.get("layout") or {}).get("text-font")
        if isinstance(tf, list) and all(isinstance(x, str) for x in tf):
            fonts.add(",".join(tf))
    font_files = []
    glyphs = style["glyphs"]
    for fs in sorted(fonts):
        os.makedirs(os.path.join(out_dir, "fonts", fs), exist_ok=True)
        for rg in RANGES:
            url = glyphs.replace("{fontstack}", urllib.parse.quote(fs)).replace("{range}", rg)
            try:
                data = get(url)
            except Exception as e:  # редкий диапазон может отсутствовать
                print("нет шрифта", fs, rg, e)
                continue
            rel = f"fonts/{fs}/{rg}.pbf"
            with open(os.path.join(out_dir, rel), "wb") as f:
                f.write(data)
            font_files.append(rel)

    sprite = style["sprite"] if isinstance(style["sprite"], str) else style["sprite"][0]["url"]
    sprite_files = []
    for suf in ("", "@2x"):
        for ext in ("json", "png"):
            data = get(f"{sprite}{suf}.{ext}")
            rel = f"sprite{suf}.{ext}"
            with open(os.path.join(out_dir, rel), "wb") as f:
                f.write(data)
            sprite_files.append(rel)

    style["glyphs"] = "{base}fonts/{fontstack}/{range}.pbf"   # приложение заменит {base}
    style["sprite"] = "{base}sprite"
    with open(os.path.join(out_dir, "style.json"), "w", encoding="utf-8") as f:
        json.dump(style, f, ensure_ascii=False)
    with open(os.path.join(out_dir, "assets.json"), "w", encoding="utf-8") as f:
        json.dump(["style.json"] + sprite_files + font_files, f, ensure_ascii=False)
    print("Стиль: шрифтов", len(fonts), "файлов шрифтов", len(font_files))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
