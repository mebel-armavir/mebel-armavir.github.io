#!/usr/bin/env python3
"""Индекс офлайн-поиска: населённые пункты, улицы, адреса, заметные места.
Вход: objects.geojsonseq (места/адреса/POI) и roads.geojsonseq (улицы).
Выход: TSV (вид, ранг, название, уточнение, lon, lat), потом сжимается gzip."""
import json, math, sys

PLACE_RANK = {"city": 0, "town": 1, "suburb": 2, "village": 3, "hamlet": 4, "isolated_dwelling": 5, "locality": 5}
POI = {  # самые нужные в дороге категории
    ("amenity", "fuel"): "Заправка", ("amenity", "charging_station"): "Зарядка",
    ("amenity", "cafe"): "Кафе", ("amenity", "restaurant"): "Ресторан", ("amenity", "fast_food"): "Фастфуд",
    ("amenity", "pharmacy"): "Аптека", ("amenity", "hospital"): "Больница", ("amenity", "clinic"): "Поликлиника",
    ("amenity", "doctors"): "Врач", ("amenity", "dentist"): "Стоматология", ("amenity", "school"): "Школа",
    ("amenity", "kindergarten"): "Детский сад", ("amenity", "university"): "Вуз", ("amenity", "college"): "Колледж",
    ("amenity", "bank"): "Банк", ("amenity", "atm"): "Банкомат", ("amenity", "post_office"): "Почта",
    ("amenity", "police"): "Полиция", ("amenity", "place_of_worship"): "Храм", ("amenity", "theatre"): "Театр",
    ("amenity", "cinema"): "Кинотеатр", ("amenity", "marketplace"): "Рынок", ("amenity", "parking"): "Парковка",
    ("amenity", "car_wash"): "Автомойка", ("amenity", "townhall"): "Администрация", ("amenity", "bus_station"): "Автовокзал",
    ("shop", "supermarket"): "Супермаркет", ("shop", "mall"): "Торговый центр", ("shop", "convenience"): "Магазин",
    ("shop", "car_repair"): "Автосервис", ("shop", "car_parts"): "Автозапчасти", ("shop", "hardware"): "Хозтовары",
    ("shop", "furniture"): "Мебель", ("shop", "clothes"): "Одежда", ("shop", "doityourself"): "Стройматериалы",
    ("shop", "bakery"): "Пекарня", ("shop", "beauty"): "Салон красоты", ("shop", "hairdresser"): "Парикмахерская",
    ("tourism", "hotel"): "Гостиница", ("tourism", "guest_house"): "Гостевой дом", ("tourism", "museum"): "Музей",
    ("tourism", "attraction"): "Достопримечательность", ("leisure", "park"): "Парк", ("leisure", "stadium"): "Стадион",
    ("leisure", "sports_centre"): "Спорткомплекс", ("leisure", "fitness_centre"): "Фитнес",
    ("railway", "station"): "Вокзал", ("aeroway", "aerodrome"): "Аэропорт",
}
STREET_HW = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential",
             "living_street", "service", "road", "pedestrian"}

def lines(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip().lstrip("\x1e")
            if line:
                yield json.loads(line)

def center(g):
    t, c = g["type"], g["coordinates"]
    if t == "Point":
        return c
    if t == "LineString":
        return c[len(c) // 2]
    ring = c[0] if t == "Polygon" else c[0][0]
    xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
    return [(min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2]

clean = lambda s: " ".join(str(s or "").replace("\t", " ").split())

def main(objects, roads, out):
    places, rows = [], []
    for ft in lines(objects):  # проход 1: населённые пункты
        p = ft.get("properties") or {}
        if p.get("place") in PLACE_RANK and p.get("name"):
            x, y = center(ft["geometry"])
            places.append((x, y, clean(p["name"]), PLACE_RANK[p["place"]]))

    # Сетка населённых пунктов: ближайший город/село для улицы или адреса без addr:city
    grid = {}
    for pl in places:
        if pl[3] in (2, 5):
            continue
        grid.setdefault((int(pl[0] * 10), int(pl[1] * 10)), []).append(pl)

    def settlement(x, y):
        best, bd = "", 1e9
        cx, cy = int(x * 10), int(y * 10)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for px, py, nm, rk in grid.get((cx + dx, cy + dy), ()):
                    d = math.hypot((px - x) * math.cos(math.radians(y)), py - y) * (1 + rk * 0.15)
                    if d < bd:
                        bd, best = d, nm
        return best if bd < 0.15 else ""

    for x, y, nm, rk in places:
        rows.append(("p", rk, nm, "", x, y))

    for ft in lines(objects):  # проход 2: адреса и места
        p = ft.get("properties") or {}
        g = ft.get("geometry")
        if not g:
            continue
        hn = p.get("addr:housenumber")
        street = p.get("addr:street") or p.get("addr:place")
        if hn and street:
            x, y = center(g)
            city = clean(p.get("addr:city")) or settlement(x, y)
            rows.append(("a", 6, f"{clean(street)}, {clean(hn)}", city, x, y))
        if p.get("name"):
            for (k, v), label in POI.items():
                if p.get(k) == v:
                    x, y = center(g)
                    city = clean(p.get("addr:city")) or settlement(x, y)
                    rows.append(("o", 5, clean(p["name"]), f"{label} · {city}" if city else label, x, y))
                    break

    # Улицы: одна запись на (название, населённый пункт)
    streets = {}
    for ft in lines(roads):
        p = ft.get("properties") or {}
        nm = clean(p.get("name"))
        if not nm or p.get("highway") not in STREET_HW or ft["geometry"]["type"] != "LineString":
            continue
        c = ft["geometry"]["coordinates"]
        x, y = c[len(c) // 2]
        city = settlement(x, y)
        k = (nm, city)
        if k not in streets or len(c) > streets[k][2]:
            streets[k] = (x, y, len(c))
    for (nm, city), (x, y, _) in streets.items():
        rows.append(("s", 4, nm, city, x, y))

    rows.sort(key=lambda r: (r[1], r[2]))
    with open(out, "w", encoding="utf-8") as f:
        for kind, rk, nm, sub, x, y in rows:
            f.write(f"{kind}\t{rk}\t{nm}\t{sub}\t{x:.5f}\t{y:.5f}\n")
    kinds = {}
    for r in rows:
        kinds[r[0]] = kinds.get(r[0], 0) + 1
    print("Поиск:", kinds)

if __name__ == "__main__":
    main(*sys.argv[1:4])
