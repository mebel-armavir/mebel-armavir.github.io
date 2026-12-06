#!/usr/bin/env python3
"""Граф автомобильных дорог для офлайн-маршрутов в телефоне.

Вход: geojsonseq дорог (osmium export, теги в properties).
Выход: graph.bin — заголовок JSON + типизированные массивы (little-endian):
  узлы-перекрёстки, рёбра с геометрией, смежность (CSR), сетка для привязки точки к дороге.
Общие точки дорог находятся по совпадению координат (osmium пишет 7 знаков)."""
import json, math, struct, sys
from array import array

SPEED = {  # км/ч по умолчанию
    "motorway": 110, "motorway_link": 60, "trunk": 90, "trunk_link": 50,
    "primary": 70, "primary_link": 45, "secondary": 60, "secondary_link": 40,
    "tertiary": 50, "tertiary_link": 35, "unclassified": 40, "residential": 30,
    "living_street": 10, "service": 15, "road": 30,
}
RU_SPEED = {"ru:urban": 60, "ru:rural": 90, "ru:motorway": 110, "ru:living_street": 20}
NO = {"no", "private", "agricultural", "forestry", "delivery", "destination_no"}
CELL = 100  # сетка 0.01°

def q(c):  # координата -> целое (1e-7 градуса)
    return int(round(c * 1e7))

def key(lon7, lat7):
    return (lon7 << 32) | (lat7 & 0xFFFFFFFF)

def dist(lon1, lat1, lon2, lat2):  # метры, в градусах
    r = math.pi / 180
    x = (lon2 - lon1) * r * math.cos((lat1 + lat2) / 2 * r)
    y = (lat2 - lat1) * r
    return math.hypot(x, y) * 6371008.8

def usable(p):
    hw = p.get("highway")
    if hw not in SPEED or p.get("area") == "yes":
        return False
    if p.get("service") in ("parking_aisle", "emergency_access"):
        return False
    mv = p.get("motor_vehicle") or p.get("motorcar")
    if mv in NO:
        return False
    if p.get("access") in NO and mv not in ("yes", "designated", "permissive", "destination"):
        return False
    return True

def speed_of(p):
    base = SPEED[p["highway"]]
    ms = str(p.get("maxspeed", "")).strip().lower()
    if ms in RU_SPEED:
        v = RU_SPEED[ms]
    else:
        try:
            v = float(ms.split()[0])
            if "mph" in ms:
                v *= 1.609
        except (ValueError, IndexError):
            v = None
    if v and v > 4:
        return max(5.0, min(v * 0.9, base * 1.4))
    return float(base)

def direction(p):  # (вперёд, назад)
    ow = str(p.get("oneway", "")).lower()
    rb = p.get("junction") in ("roundabout", "circular")
    if ow in ("yes", "true", "1"):
        return True, False
    if ow == "-1":
        return False, True
    if ow == "no":
        return True, True
    if rb or p.get("highway") in ("motorway",):
        return True, False
    return True, True

def read(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip().lstrip("\x1e")
            if not line:
                continue
            ft = json.loads(line)
            g = ft.get("geometry") or {}
            p = ft.get("properties") or {}
            if g.get("type") != "LineString" or not usable(p):
                continue
            pts = [(q(c[0]), q(c[1])) for c in g["coordinates"]]
            # убираем подряд идущие дубли
            clean = [pts[0]]
            for pt in pts[1:]:
                if pt != clean[-1]:
                    clean.append(pt)
            if len(clean) >= 2:
                yield p, clean

def main(src, out):
    # Проход 1: сколько дорог проходит через каждую точку
    count = {}
    for _, pts in read(src):
        for i, (x, y) in enumerate(pts):
            k = key(x, y)
            count[k] = count.get(k, 0) + (2 if i in (0, len(pts) - 1) else 1)
    junction = {k for k, c in count.items() if c >= 2}
    del count

    names, name_idx = [""], {"": 0}
    node_id = {}
    nlon, nlat = array("i"), array("i")
    eu, ev, elen, etime, ename, eflag = array("I"), array("I"), array("I"), array("I"), array("I"), array("B")
    shape_off, shapes = array("I", [0]), array("i")

    def nid(pt):
        k = key(*pt)
        i = node_id.get(k)
        if i is None:
            i = node_id[k] = len(nlon)
            nlon.append(pt[0]); nlat.append(pt[1])
        return i

    # Проход 2: режем дороги на рёбра между перекрёстками
    for p, pts in read(src):
        fwd, bwd = direction(p)
        flags = (1 if fwd else 0) | (2 if bwd else 0)
        if p.get("junction") in ("roundabout", "circular"):
            flags |= 4
        if p["highway"].endswith("_link"):
            flags |= 8
        nm = (p.get("name") or p.get("ref") or "").strip()
        if nm not in name_idx:
            name_idx[nm] = len(names); names.append(nm)
        n_i = name_idx[nm]
        v = speed_of(p) / 3.6  # м/с
        start = 0
        for i in range(1, len(pts)):
            if i == len(pts) - 1 or key(*pts[i]) in junction:
                seg = pts[start:i + 1]
                start = i
                a, b = seg[0], seg[-1]
                if a == b and len(seg) < 3:
                    continue
                length = sum(dist(seg[j][0] / 1e7, seg[j][1] / 1e7, seg[j + 1][0] / 1e7, seg[j + 1][1] / 1e7)
                             for j in range(len(seg) - 1))
                if a == b:
                    continue  # петля без перекрёстков — не нужна для маршрута
                eu.append(nid(a)); ev.append(nid(b))
                elen.append(max(1, int(round(length * 10))))            # дециметры
                etime.append(max(1, int(round(length / v * 10))))         # децисекунды
                ename.append(n_i); eflag.append(flags)
                for x, y in seg[1:-1]:
                    shapes.append(x); shapes.append(y)
                shape_off.append(len(shapes) // 2)

    N, E = len(nlon), len(eu)

    # Смежность: из каждого узла — разрешённые направления рёбер (id<<1 | обратное)
    deg = [0] * (N + 1)
    for e in range(E):
        f = eflag[e]
        if f & 1: deg[eu[e]] += 1
        if f & 2: deg[ev[e]] += 1
    adj_start = array("I", [0] * (N + 1))
    acc = 0
    for i in range(N):
        adj_start[i] = acc; acc += deg[i]
    adj_start[N] = acc
    fill = list(adj_start[:N])
    adj = array("I", [0] * acc)
    for e in range(E):
        f = eflag[e]
        if f & 1:
            adj[fill[eu[e]]] = e << 1; fill[eu[e]] += 1
        if f & 2:
            adj[fill[ev[e]]] = (e << 1) | 1; fill[ev[e]] += 1

    # Сетка: ячейка 0.01° -> список рёбер (для привязки GPS-точки к дороге)
    cells = {}
    def add_cell(x7, y7, e):
        c = (int(math.floor(x7 / 1e7 * CELL)) << 16) | (int(math.floor(y7 / 1e7 * CELL)) & 0xFFFF)
        lst = cells.setdefault(c, [])
        if not lst or lst[-1] != e:
            lst.append(e)
    for e in range(E):
        pts = [(nlon[eu[e]], nlat[eu[e]])]
        for s in range(shape_off[e], shape_off[e + 1]):
            pts.append((shapes[2 * s], shapes[2 * s + 1]))
        pts.append((nlon[ev[e]], nlat[ev[e]]))
        for j in range(len(pts)):
            add_cell(pts[j][0], pts[j][1], e)
            if j:
                (x1, y1), (x2, y2) = pts[j - 1], pts[j]
                steps = int(max(abs(x2 - x1), abs(y2 - y1)) / 1e7 * CELL * 2)
                for k in range(1, steps):
                    t = k / steps
                    add_cell(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, e)
    ckeys = sorted(cells)
    cell_key, cell_start, cell_edges = array("i"), array("I"), array("I")
    for c in ckeys:
        cell_key.append(c if c < 2 ** 31 else c - 2 ** 32)
        cell_start.append(len(cell_edges))
        # одно ребро могло попасть в ячейку несколько раз не подряд
        seen = set()
        for e in cells[c]:
            if e not in seen:
                seen.add(e); cell_edges.append(e)
    cell_start.append(len(cell_edges))

    arrays = [
        ("nodeLon", "i32", nlon), ("nodeLat", "i32", nlat),
        ("edgeU", "u32", eu), ("edgeV", "u32", ev), ("edgeLen", "u32", elen), ("edgeTime", "u32", etime),
        ("edgeName", "u32", ename), ("shapeOff", "u32", shape_off), ("shapes", "i32", shapes),
        ("adjStart", "u32", adj_start), ("adj", "u32", adj),
        ("cellKey", "i32", cell_key), ("cellStart", "u32", cell_start), ("cellEdges", "u32", cell_edges),
        ("edgeFlag", "u8", eflag),  # последним: длина не кратна 4
    ]
    header = {"version": 1, "cell": CELL, "nodes": N, "edges": E, "names": names, "arrays": []}
    off = 0
    for name, typ, arr in arrays:
        header["arrays"].append({"name": name, "type": typ, "offset": off, "length": len(arr)})
        off += len(arr) * arr.itemsize
    hj = json.dumps(header, ensure_ascii=False).encode("utf-8")
    hj += b" " * ((-len(hj)) % 4)
    with open(out, "wb") as f:
        f.write(b"NAVG")
        f.write(struct.pack("<I", len(hj)))
        f.write(hj)
        for _, _, arr in arrays:
            if sys.byteorder != "little":
                arr = array(arr.typecode, arr); arr.byteswap()
            arr.tofile(f)
    print(f"Граф: узлов {N}, рёбер {E}, названий {len(names)}, ячеек {len(ckeys)}, точек формы {len(shapes)//2}")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
