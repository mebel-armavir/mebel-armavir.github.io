#!/usr/bin/env bash
# Сборка офлайн-пакета «Юг России» на GitHub Actions.
# Карта: OpenStreetMap (© участники OSM, ODbL). Тайлы: Planetiler (OpenMapTiles).
set -euo pipefail

PACK=south
TOOLS="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$TOOLS/.." && pwd)"
OUT="$REPO/navigator/data/$PACK"
W="${RUNNER_TEMP:-/tmp}/navwork"
mkdir -p "$W" "$OUT.new"
cd "$W"

stamp() { echo "== $(date -u +%H:%M:%S) $*"; }

stamp "Скачиваю OpenStreetMap (Geofabrik)"
curl -fsSL --retry 3 -o sfd.pbf  https://download.geofabrik.de/russia/south-fed-district-latest.osm.pbf
curl -fsSL --retry 3 -o ncfd.pbf https://download.geofabrik.de/russia/north-caucasus-fed-district-latest.osm.pbf
ls -lh *.pbf

stamp "Границы регионов"
osmium merge sfd.pbf ncfd.pbf -o all.pbf --overwrite
osmium tags-filter all.pbf r/admin_level=4 -o bnd.pbf --overwrite
osmium export bnd.pbf -f geojsonseq --geometry-types=polygon -o bnd.geojsonseq --overwrite
python3 "$TOOLS/region.py" bnd.geojsonseq region.geojson bounds.txt
osmium extract -p region.geojson -s smart all.pbf -o pack.pbf --overwrite
ls -lh pack.pbf

stamp "Граф дорог"
osmium tags-filter pack.pbf w/highway=motorway,motorway_link,trunk,trunk_link,primary,primary_link,secondary,secondary_link,tertiary,tertiary_link,unclassified,residential,living_street,service,road,pedestrian -o roads.pbf --overwrite
osmium export roads.pbf -f geojsonseq --geometry-types=linestring -o roads.geojsonseq --overwrite
python3 "$TOOLS/build_graph.py" roads.geojsonseq graph.bin
gzip -9 -c graph.bin > graph.bin.gz
ls -lh graph.bin graph.bin.gz

stamp "Индекс поиска"
osmium tags-filter pack.pbf n/place nwr/addr:housenumber nwr/amenity nwr/shop nwr/tourism nwr/leisure n/railway=station nwr/aeroway=aerodrome -o objects.pbf --overwrite
osmium export objects.pbf -f geojsonseq -o objects.geojsonseq --overwrite
python3 "$TOOLS/build_search.py" objects.geojsonseq roads.geojsonseq search.tsv
gzip -9 -c search.tsv > search.tsv.gz
ls -lh search.tsv search.tsv.gz

stamp "Стиль, шрифты, значки"
python3 "$TOOLS/build_style.py" "$OUT.new" "$PACK"

stamp "Тайлы карты (Planetiler)"
curl -fsSL --retry 3 -o planetiler.jar https://github.com/onthegomap/planetiler/releases/latest/download/planetiler.jar
java -Xmx10g -jar planetiler.jar --osm-path=pack.pbf --output="$PACK.pmtiles" --download --force \
  --bounds="$(cat bounds.txt)" --maxzoom=14 --exclude-layers=building,housenumber
ls -lh "$PACK.pmtiles"

stamp "Нарезка на части по 90 МБ (ограничение GitHub — 100 МБ на файл)"
split -b 90m -d -a 2 "$PACK.pmtiles" "$OUT.new/$PACK.pmtiles.part"
split -b 90m -d -a 2 graph.bin.gz "$OUT.new/graph.bin.gz.part"
split -b 90m -d -a 2 search.tsv.gz "$OUT.new/search.tsv.gz.part"

stamp "Описание пакета"
python3 "$TOOLS/manifest.py" "$OUT.new" "$PACK" "$(cat bounds.txt)" "$REPO/navigator/data/packs.json"

rm -rf "$OUT" && mv "$OUT.new" "$OUT"
du -sh "$OUT"
stamp "Готово"
