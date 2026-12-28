"""Builds one mall level from data/mall.json. Site coordinates (e, n, height); see docs/ARCHITECTURE.md.

Nodes per level:  level_<ID>_floor, _ceiling, _structure, _glass   static, merged per material
                  unit_<id>_shell, unit_<id>_front                 one material each ('paint')"""
import json
import math
import os
import random
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from . import kit_interior as I, kit_exterior as X, atrium as A, shops as S, materials as M
from .mb import MB, ccw, area2, tess, rotz

PI = math.pi
ORDER = ['LG', 'UG', 'FF', 'SF', 'TF', '4F', 'RF']
DROP = 1.5                              # finished ceiling below the floor above (gallery fascia ends 1.54 below)
GLASS = {n for n, s in M.SPEC.items() if 'a' in s}
ROOMS = ('toilet', 'service', 'stair', 'liftCore', 'office')
RAISED = {'TF-SEAT-W': 1.65, **{f'TF-KT{k}': 1.65 for k in (12, 13, 14, 15, 16, 17)},
          'LG-LOB-WEST': 1.2, 'LG-LOB-CP': 1.2, 'LG-K1': 1.2, 'LG-K2': 1.2, 'LG-K3': 1.2, 'LG-K4': 1.2, 'LG-K5': .6}


def load(path=None):
    path = path or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'mall.json')
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def bbox(p):
    return min(q[0] for q in p), min(q[1] for q in p), max(q[0] for q in p), max(q[1] for q in p)


def centroid(p):
    a = area2(p)
    if abs(a) < 1e-9:
        return tuple(np.mean(p, axis=0))
    cx = sum((p[i][0] + p[(i + 1) % len(p)][0]) * (p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1]) for i in range(len(p)))
    cy = sum((p[i][1] + p[(i + 1) % len(p)][1]) * (p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1]) for i in range(len(p)))
    return cx / (3 * a), cy / (3 * a)


def partition(polys):
    """Constrained triangulation of overlapping polygons: [(tri points ccw, set of polygon indices)]."""
    V, F = [], []
    for p in polys:
        k = len(V)
        p = ccw(p)
        V += [Vector((q[0], q[1])) for q in p]
        F.append(list(range(k, k + len(p))))
    v, _, f, _, _, of = delaunay_2d_cdt(V, [], F, 1, 1e-4, True)
    out = []
    for t, o in zip(f, of):
        if not o:
            continue
        pts = [(v[i].x, v[i].y) for i in t]
        a = area2(pts)
        if abs(a) < 1e-5:
            continue
        out.append((pts if a > 0 else pts[::-1], set(o)))
    return out


class Level:
    def __init__(s, mall, lid):
        s.mall, s.id = mall, lid
        s.L = {l['id']: l for l in mall['levels']}
        s.lv = s.L[lid]
        s.z = s.lv['floor']
        k = ORDER.index(lid)
        s.up = ORDER[k + 1] if k + 1 < len(ORDER) else None
        s.H = s.lv['height'] or 3.0
        s.h = s.H - DROP if s.up != 'RF' else s.H - 1.3
        s.units = [u for u in mall['units'] if u['level'] == lid]
        s.areas = [a for a in mall['areas'] if a['level'] == lid]
        if lid in ('TF', '4F'):                # the south wall face is at n = -23.52 (photos), not -23.2: move the units behind it
            mv = lambda p: [p[0], -23.80] if -23.4 < p[1] < -23.0 else p
            s.units = [dict(u, polygon=[mv(p) for p in u['polygon']], frontage=[[mv(p) for p in f] for f in u['frontage']]) if u['id'] in ('TF-007', '4F-404') else u for u in s.units]
        s.outline = ccw(s.lv['outline'])
        s.columns = s.lv['columns']
        s.floor, s.ceil, s.str = MB(f'level_{lid}_floor'), MB(f'level_{lid}_ceiling'), MB(f'level_{lid}_structure')
        s.nodes = {}
        s.anchors = dict(signs={}, escalators=[], lifts=[], displays={})
        s.esc = s.escalators(lid)
        s.esc_below = s.escalators(ORDER[k - 1]) if k else []
        s.voids = [s.photo_override(ccw(v)) for v in s.lv['voids']] + s.stairwells(s.esc_below)
        s.voids_up = ([s.photo_override(ccw(v), s.up) for v in s.L[s.up]['voids']] + s.stairwells(s.esc)) if s.up else []
        s.shops = [u for u in s.units if not u['kiosk'] and u['id'] not in ('TF-006',)]

    @staticmethod
    def snap_n(n):
        """Plan n -> photo-solved face (interior-match.md section 4). The plans are good to 0.15 m, the photos closer."""
        for lo, hi, v in ((25.2, 25.6, A.N0), (19.9, 20.3, 19.9), (16.4, 16.75, 16.4), (4.4, 5.2, A.N1), (-4.4, -3.7, A.S0),
                          (-16.45, -15.6, -16.2), (-20.1, -19.9, -20.7), (-23.35, -23.0, A.S1)):
            if lo <= n <= hi:
                return v
        return n

    def photo_override(s, v, lid=None):
        """Snap atrium outlines to the measured faces, and follow the photos where they contradict the Feb-24 plan:
        SF has no east landing block in the north void (int05, int59, int62, int68), and the UG slab edge north of the
        seating is at n = 29.4 (int05, int30), not under the FF edge."""
        lid = lid or s.id
        x0, y0, x1, y1 = bbox(v)
        if x0 < -13 or x1 > 13 or y1 > 30 or y0 < -24:
            return v
        if lid == 'SF' and y1 > 10:
            v = [p for p in v if not (p[0] > 5 and 16 < p[1] < 21)]
        out = []
        for x, y in v:
            if lid == 'UG':
                if y > 25.3 and abs(x) < 8.5:
                    y = 29.4
                x = math.copysign(A.HW, x) if 7.6 < abs(x) < 8.4 else x
            else:
                x = math.copysign(A.HW, x) if 7.6 < abs(x) < 8.4 else math.copysign(A.LB, x) if 5.3 < abs(x) < 5.8 else x
                y = y if lid == '4F' and 5.0 < y < 5.2 else s.snap_n(y)
            if not out or math.dist(out[-1], (x, y)) > .02:
                out.append((x, y))
        if math.dist(out[0], out[-1]) < .02:
            out.pop()
        if lid == 'UG':                    # step from the escalator shafts (n 28.58) to the slab edge
            q = []
            for i, p in enumerate(out):
                q.append(p)
            out = q
        return [p for i, p in enumerate(out) if abs((p[0] - out[i - 1][0]) * (out[(i + 1) % len(out)][1] - p[1]) - (p[1] - out[i - 1][1]) * (out[(i + 1) % len(out)][0] - p[0])) > 1e-4]

    # ------------------------------------------------------------ escalators
    def escalators(s, lid):
        out = []
        z = s.L[lid]['floor']
        for a in s.mall['areas']:
            if a['level'] != lid or a['kind'] != 'escalator':
                continue
            x0, y0, x1, y1 = bbox(a['polygon'])
            rise = s.L[lid]['height']
            base = z
            if a['id'] in ('LG-ESC-3', 'LG-TRAV-1'):
                rise, base = 4.0, z - 4.0
            elif a['id'] == 'LG-TRAV-2':
                rise = 1.2
            elif a['id'] == 'TF-ESC-3':
                rise, base = s.L[lid]['height'] - 1.65, z + 1.65
            b = math.radians(a['bearing'])
            d = np.array([math.sin(b), math.cos(b)])
            L = abs((x1 - x0) * d[0]) + abs((y1 - y0) * d[1])
            c = np.array([(x0 + x1) / 2, (y0 + y1) / 2])
            a_, b_ = s.snap_n(float((c - d * L / 2)[1])), s.snap_n(float((c + d * L / 2)[1]))
            if abs(d[1]) > .9 and abs(c[0]) < 12 and lid != 'LG':
                c[1], L = (a_ + b_) / 2, abs(a_ - b_)
            out.append(dict(id=a['id'], start=c - d * L / 2, end=c + d * L / 2, d=d, L=L, z=base, rise=rise,
                            rz=math.atan2(d[1], d[0]) - PI / 2, inner='-T' in a['id'] and 'TRAV' not in a['id']))
        return out

    @staticmethod
    def stairwells(esc):
        """Openings in the slab above for the escalators inside anchor stores, which the plans do not draw as voids."""
        out = []
        for e in esc:
            if e['inner']:
                n = np.array([-e['d'][1], e['d'][0]]) * .95
                a, b = e['start'] + e['d'] * 2.6, e['end'] - e['d'] * 1.5
                out.append(ccw([tuple(a - n), tuple(b - n), tuple(b + n), tuple(a + n)]))
        # merge side-by-side pairs into one opening
        merged = []
        for p in out:
            for q in merged:
                if math.dist(centroid(p), centroid(q)) < 2.6:
                    x0, y0, x1, y1 = bbox(p + q)
                    q[:] = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
                    break
            else:
                merged.append(p)
        return merged

    def build_escalators(s):
        for e in s.esc:
            l = 1.5 if e['L'] < 11.9 or e['rise'] > 5 else 2.1
            run = e['L'] - 2 * l
            m = I.escalator(e['rise'], math.degrees(math.atan2(e['rise'], run)), l, l)
            s.str.stamp(m, e['start'][0], e['start'][1], e['z'], e['rz'])
            s.anchors['escalators'].append(dict(id=e['id'], start=[*map(lambda v: round(float(v), 3), e['start']), round(e['z'], 3)],
                                                end=[*map(lambda v: round(float(v), 3), e['end']), round(e['z'] + e['rise'], 3)], width=1.0))

    def rail_gaps(s):
        g = [(e['start'][0], e['start'][1], .86) for e in s.esc]
        g += [(e['end'][0], e['end'][1], .86) for e in s.esc_below]
        return g

    # ------------------------------------------------------------ floors, ceilings
    def floor_mat(s, a):
        k, i = a['kind'], a['id']
        if i in ('UG-P1', 'UG-P3', 'UG-P4', 'UG-BR-N', 'FF-BR-S', 'TF-SEAT-E', 'TF-P2', 'TF-P3', 'TF-BR-C'):
            return 'floor_wood'
        if i in ('UG-P5', 'UG-LOB-S'):
            return 'granite_black'
        if i in ('LG-LOB-N', 'LG-INCUBE', 'LG-P1', 'LG-P2', 'LG-P3', 'LG-P4'):
            return 'floor_lg'
        if i == 'TF-SEAT-W':
            return 'chequer'
        if i in ('RF-DECK', 'RF-GARDEN'):
            return 'floor_wood' if i == 'RF-DECK' else 'turf'
        return dict(toilet='tile_white', service='concrete', stair='concrete', liftCore='concrete', parking='concrete', office='carpet_dark',
                    pool='water', garden='turf', outdoor='roof' if s.id == 'RF' else 'paving', auditorium='carpet_dark', seating='floor_stone',
                    ramp='concrete').get(k, 'floor_stone')

    def height(s, x, y, a):
        """Local level changes (LG west lobby and ramp, raised food court)."""
        if a is None:
            return 0.0
        if a['id'] == 'LG-P5':
            return 1.2 * max(0.0, min(1.0, (-30.8 - x) / 20.0))
        if a['id'] == 'TF-RAMP-ACC':
            return 1.65 * max(0.0, min(1.0, (-20.5 - y) / 7.0))
        return RAISED.get(a['id'], 0.0)

    def build_floor(s):
        skip = ('escalator', 'atriumVoid', 'auditorium')
        ar = [a for a in s.areas if a['kind'] not in skip and a['id'] != 'TF-SEAT-HALL' and S.inside(centroid(a['polygon']), s.outline)]
        prio = dict(passage=1, seating=2, lobby=2, bridge=3, parking=1, outdoor=2, garden=3, pool=4, steps=3, office=3, service=4, toilet=4, stair=5, liftCore=6, ramp=5)
        shops = s.shops if s.id != 'RF' else []
        holes = [ccw(v) for v in s.voids]
        polys = [s.outline] + holes + [u['polygon'] for u in shops] + [a['polygon'] for a in ar]
        nh, nu = len(holes), len(shops)
        flat = {}
        for tri, o in partition(polys):
            if 0 not in o or any(1 <= i <= nh for i in o) or any(nh < i <= nh + nu for i in o):
                continue
            cand = [ar[i - nh - nu - 1] for i in o if i > nh + nu]
            a = max(cand, key=lambda q: prio.get(q['kind'], 0)) if cand else None
            if a and (a['id'].endswith(('-RAMP', 'RAMP-CORE')) and s.id != 'RF' or a['kind'] == 'pool' or (a['kind'] == 'stair' and 'STEPS' in a['id'])):
                continue
            mat = s.floor_mat(a) if a else dict(RF='roof', TF='floor_wood', LG='floor_lg').get(s.id, 'floor_stone')
            flat.setdefault((mat, a['id'] if a and (a['id'] in RAISED or a['id'] in ('LG-P5', 'TF-RAMP-ACC')) else None), []).append((tri, a))
        for (mat, _), T in flat.items():
            V, F = [], []
            for tri, a in T:
                if a and a['id'] == 'LG-P5':           # keep the slope planar: split at the foot of the ramp
                    pass
                k = len(V)
                V += [(x, y, s.z + s.height(x, y, a)) for x, y in tri]
                F.append((k, k + 1, k + 2))
            s.floor.add(V, F, mat)
        s.floor.wall(s.outline, s.z - .55, s.z, 'concrete', closed=True)
        # risers round the raised zones
        for a in ar:
            if a['id'] in RAISED:
                s.floor.wall(ccw(a['polygon']), s.z, s.z + RAISED[a['id']], 'stone_dark', closed=True)

    def build_ceiling(s):
        if not s.up:
            return
        z = s.z + s.h
        polys = [ccw(s.L[s.up]['outline'])] + s.voids_up + [u['polygon'] for u in s.shops] + [s.outline]
        polys += [a['polygon'] for a in s.areas if a['kind'] in ('ramp', 'parking')]
        nv, nu = len(s.voids_up), len(s.shops)
        T, V, F = [], [], []
        for tri, o in partition(polys):
            if 0 not in o or nv + nu + 1 not in o or any(1 <= i <= nv + nu for i in o) or any(i > nv + nu + 1 for i in o):
                continue
            k = len(V)
            V += [(x, y, z) for x, y in tri]
            F.append((k + 2, k + 1, k))
        s.ceil.add(V, F, 'ceiling_white')
        # soffit of the car park decks, with rows of batten lights
        for a in s.areas:
            if a['kind'] == 'parking':
                pts, tri = tess([ccw(a['polygon'])])
                s.ceil.add([(p[0], p[1], s.z + s.H - .35) for p in pts], [t[::-1] for t in tri], 'concrete')
                for c, i, j in S.grid_points(ccw(a['polygon']), 6.0, 6.0, 1.0, 60):
                    s.ceil.box(c[0], c[1], s.z + s.H - .42, .16, 1.5, .06, 'light_cool', skip='T')
        for a in s.areas:
            if a['kind'] in ('passage', 'bridge') and S.inside(centroid(a['polygon']), s.outline):
                if a['id'] in ('UG-P1', 'UG-P4'):
                    s.bronze(a['polygon'], z - .04)
                else:
                    s.slots(a['polygon'], z - .006)
        if s.id == 'UG':
            s.bronze([a for a in s.areas if a['id'] == 'UG-LOB-S'][0]['polygon'], z - .04, True)
        if s.id == 'FF':
            v = [a for a in s.areas if a['id'] == 'FF-VOID-LOBBY'][0]['polygon']
            s.bronze(v, z - .04, True)

    def covered(s, x, y):
        return S.inside((x, y), ccw(s.L[s.up]['outline'])) and not any(S.inside((x, y), v) for v in s.voids_up)

    def bronze(s, poly, z, panels=False):
        x0, y0, x1, y1 = bbox(poly)
        r = random.Random(11)
        t = 1.2
        for i in range(int((x1 - x0) / t)):
            for j in range(int((y1 - y0) / t)):
                cx, cy = x0 + (i + .5) * t, y0 + (j + .5) * t
                if not S.inside((cx, cy), poly) or S.edge_dist((cx, cy), poly) < .5 or not s.covered(cx, cy):
                    continue
                o = r.choice((0, 0, 0, .10, .18, .26))
                s.ceil.box(cx, cy, z - o - .03, t * .985, t * .985, .03, 'gold_mesh', skip='T')
                k = (i * 3 + j * 5) % 7
                if k == 0:
                    s.ceil.box(cx, cy, z - o - .042, .20, .20, .01, 'light_warm', skip='T')
                elif panels and k == 3:
                    s.ceil.box(cx, cy, z - o - .05, 1.1, 1.1, .02, 'light_shop', skip='T')

    def slots(s, poly, z):
        """Long black recessed slots with small square lights, running along the passage."""
        x0, y0, x1, y1 = bbox(poly)
        ax = 0 if x1 - x0 >= y1 - y0 else 1
        lo, hi = ((x0, x1), (y0, y1))[ax]
        c0, c1 = ((y0, y1), (x0, x1))[ax]
        for f in ((.28, .72) if c1 - c0 > 3 else (.5,)):
            c = c0 + (c1 - c0) * f
            run = None
            t = lo + .6
            while t <= hi + .01:
                p = (t, c) if ax == 0 else (c, t)
                block = abs(p[0]) < 8.3 and 16 < abs(p[1]) < 21.5      # landing blocks carry lettering, no slots
                ok = t < hi - .5 and not block and S.inside(p, poly) and S.edge_dist(p, poly) > .35 and s.covered(*p)
                if ok and run is None:
                    run = p
                if not ok and run is not None:
                    q = (t - .5, c) if ax == 0 else (c, t - .5)
                    if math.dist(run, q) > 1.5:
                        I.ceiling_slot(s.ceil, run, q, z)
                    run = None
                t += .5

    # ------------------------------------------------------------ voids
    def owner(s, p):
        for u in s.shops:
            if S.inside(p, u['polygon']):
                return ('unit', u)
        for a in s.areas:
            if a['kind'] in ROOMS and S.inside(p, a['polygon']):
                return ('room', a)
        if not S.inside(p, s.outline):
            return ('out', None)
        return ('open', None)

    def build_voids(s):
        gaps = s.rail_gaps()
        drop = 1.54
        for vi, v in enumerate(s.voids):
            n = len(v)
            own = []
            for i in range(n):
                a, b = np.array(v[i]), np.array(v[(i + 1) % n])
                d = (b - a) / max(1e-9, np.linalg.norm(b - a))
                q = (a + b) / 2 + np.array([d[1], -d[0]]) * .55
                k, u = s.owner(tuple(q))
                if s.id == 'UG' and abs(a[1] - 11.12) < .1 and abs(b[1] - 11.12) < .1:
                    k = 'steps'                    # head of the In-Cube steps stays open
                if s.id == 'LG' and k == 'unit':
                    k = 'open'
                own.append((k, u))
            t = MB()
            open_ = [k == 'open' for k, _ in own]
            tim = [s.id in ('FF', 'SF', 'TF') and max(abs(v[i][1]), abs(v[(i + 1) % n][1])) < 4.6 and abs(v[i][0]) < 12 for i in range(n)]
            st = next((i for i in range(n) if not open_[i] or tim[i] != tim[i - 1]), None)
            runs = []
            if st is None:
                runs = [(list(range(n)), True)]
            else:
                cur = []
                for j in range(n + 1):
                    i = (st + j) % n
                    if cur and (j == n or not open_[i] or tim[i] != tim[cur[-1]]):
                        runs.append((cur, False))
                        cur = []
                    if j < n and open_[i]:
                        cur.append(i)
            for idx, cl in runs:
                path = [v[i] for i in idx] + ([] if cl else [v[(idx[-1] + 1) % n]])
                b = tim[idx[0]]
                up_, dn_ = A.BRIDGE if b else (A.GALLERY if s.id != 'UG' else (.12, 1.85 if abs(v[idx[0]][0]) < 9 and max(v[i][1] for i in idx) < 19 else 1.2))
                I.void_edge(t, path, closed=cl, drop=dn_, up=up_, face='timber_dark' if b else 'panel_pale', gaps=gaps)
            s.str.stamp(t, 0, 0, s.z)
            for i, (k, u) in enumerate(own):       # closed sides: concrete-look wall down over the slab edge
                if k in ('unit', 'room'):
                    a, b = v[i], v[(i + 1) % n]
                    if math.dist(a, b) < .3 or (abs(a[1]) < 30 and max(abs(a[0]), abs(b[0])) < 8.1 and (s.id == '4F' or s.id == 'TF' and (a[0] + b[0]) / 2 > -7)):
                        continue                       # north, east and south walls come from atrium.py
                    if k == 'unit' and any(S.cut_edge(a, b, [f], .6)[1] for f in u['frontage']):
                        s.str.wall([b, a], s.z - drop, s.z + .02, 'panel_pale')
                    elif not (s.id == 'TF' and u.get('name', '').startswith('Fox')) and not (s.id == '4F' and u.get('name', '').startswith('Fox')):
                        s.str.wall([b, a], s.z - drop, s.z + s.H - (0 if s.up == 'RF' else 1.4), 'panel_pale')

    # ------------------------------------------------------------ rooms, walls, columns
    def build_walls(s):
        m = s.str
        h = s.h
        for a in s.areas:
            if a['kind'] not in ROOMS or a['id'].endswith('RAMP-CORE') or 'STEPS' in a['id'] or not S.inside(centroid(a['polygon']), s.outline):
                continue
            p = ccw(a['polygon'])
            mat = {'toilet': 'tile_white', 'office': 'wall_white'}.get(a['kind'], 'wall_white')
            if a['kind'] == 'liftCore':
                mat = 'stone_dark'
            c = centroid(p)
            s.ceil.box(c[0], c[1], s.z + h - .03, 1.2, .3, .02, 'light_cool', skip='TNSEW')
            s.room(p, s.z, h, mat, 'panel_pale' if a['kind'] in ('liftCore', 'toilet') else 'wall_white')
            if a['kind'] == 'stair':
                s.stair(p)
            elif a['kind'] == 'liftCore':
                s.lifts(a, p)
            elif a['kind'] == 'toilet':
                s.toilet(p)
        for u in s.shops:                          # outer skins and wall caps of units
            z = s.z + RAISED.get(u['id'], 0)
            p = ccw(u['polygon'])
            for i in range(len(p)):
                for a, b in S.cut_edge(p[i], p[(i + 1) % len(p)], u['frontage'])[0]:
                    c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                    if s.id in ('TF', '4F') and abs(c[0]) < 8.4 and -23.6 < c[1] < 25.6:
                        continue
                    m.wall([a, b], s.z, z + h - (z - s.z), 'wall_white')
                    s.cap(a, b, s.z + h)
        if s.id != 'RF':
            # inner lining of the envelope, open where the entrances and glazed walls are
            o = [((-8.2, -39.4), (8.2, -39.4))] if s.id in ('UG', 'FF') else []
            o += [((-8.2, 47.4), (8.2, 47.4))] if s.id in ('LG', 'UG', 'TF', '4F') else []
            o += [((56.6, -3.6), (56.6, 3.7))] if s.id == 'UG' else [((-67.7, -24.7), (-50.8, -24.7)), ((-67.7, -28.6), (-50.8, -28.6))] if s.id == 'LG' else []
            for i in range(len(s.outline)):
                for a, b in S.cut_edge(s.outline[i], s.outline[(i + 1) % len(s.outline)], o, 1.2)[0]:
                    m.wall([a, b], s.z, s.z + h, 'wall_white', flip=True)

    def cap(s, a, b, z, t=.08):
        a, b = np.array(a), np.array(b)
        d = (b - a) / max(1e-9, np.linalg.norm(b - a))
        n = np.array([-d[1], d[0]]) * t
        s.str.quad((*a, z), (*b, z), (*(b + n), z), (*(a + n), z), 'stone_dark')

    def room(s, p, z, h, inner, outer):
        s.str.wall(p, z, z + h, outer, closed=True)
        c = [np.array(q) for q in p]
        for i in range(len(p)):
            a, b = c[i], c[(i + 1) % len(p)]
            l = np.linalg.norm(b - a)
            if l < .05:
                continue
            d = (b - a) / l
            n = np.array([-d[1], d[0]]) * .07
            s.str.wall([tuple(b + n), tuple(a + n)], z + .003, z + h, inner)
            s.cap(a, b, z + h)

    def stair(s, p):
        x0, y0, x1, y1 = bbox(p)
        w, d = x1 - x0 - .3, y1 - y0 - .3
        k = MB()
        lx, ly = (w, d) if w >= d else (d, w)
        if ly < 1.6 or lx < 3:
            return
        n = 13
        run = min(.30, (lx - 2.4) / n)
        rise = s.H / (2 * n)
        fw = min(2.4, ly / 2 - .06)
        for f in (0, 1):
            y = (ly / 2 - fw / 2) * (1 if f else -1)
            for i in range(n):
                if (i + f * n + 1) * rise > s.h:
                    break
                x = -lx / 2 + 1.2 + (i + .5) * run if f == 0 else -lx / 2 + 1.2 + (n - i - .5) * run
                k.box(x, y, (i + f * n) * rise, run, fw, rise, 'concrete', skip='BNS')
        k.box(-lx / 2 + 1.2 + n * run + .6, 0, n * rise - .15, 1.2, ly, .15, 'concrete')
        t = min(1.0, (s.h - 1.0) / (n * rise))
        k.tube([(-lx / 2 + 1.2, 0, .95), (-lx / 2 + 1.2 + n * run * t, 0, n * rise * t + .95)], .025, 'steel', n=5)
        s.str.stamp(k, (x0 + x1) / 2, (y0 + y1) / 2, s.z, 0 if w >= d else PI / 2)

    def lifts(s, a, p):
        """Steel doors on the side that faces a lobby or passage, plus the cab outline for the app."""
        walk = [q for q in s.areas if q['kind'] in ('lobby', 'passage', 'bridge') or 'LOB' in q['id']]
        best = None
        for i in range(len(p)):
            u, v = np.array(p[i]), np.array(p[(i + 1) % len(p)])
            l = np.linalg.norm(v - u)
            if l < 1.5:
                continue
            d = (v - u) / l
            o = (u + v) / 2 + np.array([d[1], -d[0]]) * .7
            sc = l + (100 if any(S.inside(tuple(o), q['polygon']) for q in walk) else 0)
            if best is None or sc > best[0]:
                best = (sc, u, d, l)
        if not best:
            return
        _, u, d, l = best
        n = max(1, round(l / 2.7))
        rz = math.atan2(d[1], d[0])
        out = np.array([d[1], -d[0]])
        for i in range(n):
            c = u + d * l * (i + .5) / n + out * .03
            k = MB()
            k.box(0, 0, 0, 1.5, .06, 2.35, 'metal_dark', skip='N')
            for sx in (-1, 1):
                k.box(sx * .30, -.04, .02, .59, .03, 2.18, 'steel', skip='N')
            k.box(0, -.04, 2.24, .34, .02, .08, 'light_warm', skip='N')
            k.box(.95, -.01, 1.05, .10, .02, .24, 'steel', skip='N')
            s.str.stamp(k, c[0], c[1], s.z, rz)
            q = c - out * 1.1
            s.anchors['lifts'].append(dict(id=f"{a['id']}-{i + 1}", at=[round(float(q[0]), 2), round(float(q[1]), 2)], h=s.z, heading=round(math.degrees(rz) % 360, 1)))

    def toilet(s, p):
        m = s.str
        r = 0
        E = sorted(range(len(p)), key=lambda i: -math.dist(p[i], p[(i + 1) % len(p)]))[:3]
        for j, i in enumerate(E):
            a, b = np.array(p[i]), np.array(p[(i + 1) % len(p)])
            l = np.linalg.norm(b - a)
            d = (b - a) / l
            n = np.array([-d[1], d[0]])
            rz = math.atan2(d[1], d[0])
            if j < 2:
                k = int((l - 1.2) / .95)
                for q in range(k):
                    c = a + d * (.6 + (q + .5) * .95) + n * .85
                    if S.edge_dist(tuple(c), p) < .75:
                        continue
                    m.box(*(c + n * .72), s.z + .12, .72, .04, 1.95, 'paint', color='#5a4a63', rz=rz)
                    m.box(*(c + d * .475), s.z + .12, .04, 1.45, 1.95, 'paint', color='#d8d5cf', rz=rz)
                    m.box(*(c - n * .45), s.z, .38, .55, .42, 'paint', color='#f4f4f2', rz=rz, skip='B')
            elif l > 2.5:
                c = a + d * l / 2 + n * .35
                m.box(*c, s.z + .72, l * .7, .55, .14, 'stone_dark', rz=rz)
                m.box(*(c - n * .24), s.z + 1.05, l * .7, .03, .95, 'steel', rz=rz)

    def build_columns(s):
        for c in s.columns:
            x, y = c
            if not S.inside((x, y), s.outline) and s.id != 'RF' and S.edge_dist((x, y), s.outline) > 1:
                continue
            k, u = s.owner((x, y))
            deck = any(a['kind'] == 'parking' and S.inside((x, y), a['polygon']) for a in s.areas)
            hh = s.h
            if deck:
                s.str.box(x, y, s.z, .8, .8, s.H - .35, 'concrete', skip='TB')
            elif s.id == 'RF' or (abs(x) < 9.6 and (s.id == '4F' or s.id == 'TF' and (x > 0 or y > 24))):
                continue                               # buried in the closed upper walls
            elif abs(x) < 9.6 and k != 'unit':
                hh = s.h + .05
                I.column(s.str, x, y, hh, .9, 'NS', s.z)
            elif k == 'unit' or s.id == 'TF':
                s.str.box(x, y, s.z, .9, .9, hh, 'wall_white', skip='TB')
            else:
                I.column(s.str, x, y, hh, .9, 'EW', s.z)

    # ------------------------------------------------------------ units
    def build_units(s):
        for u in s.units:
            uid = u['id']
            z = s.z + RAISED.get(uid, 0)
            h = s.h - RAISED.get(uid, 0)
            if s.id == 'RF':
                s.roof_unit(u)
                continue
            if uid == 'UG-TOASTINA':
                x0, y0, x1, y1 = bbox(u['polygon'])
                m = MB()
                m.box((x0 + x1) / 2, (y0 + y1) / 2, z, x1 - x0, y1 - y0, .012, 'granite_black', skip='B')
                s.nodes[f'unit_{uid}_shell'] = m
                continue
            if u['kiosk']:
                s.kiosk(u, z)
                continue
            if uid == 'TF-006':
                s.food_hall(u)
                continue
            S.D.LOG.update(mannequin=0, rack=0)
            holes = [v for v in s.voids if S.inside(centroid(v), u['polygon'])]
            inner = [o for o in s.units if o is not u and S.inside(centroid(o['polygon']), u['polygon'])]
            cols = [tuple(c) for c in s.columns if S.inside(c, u['polygon'])]
            cols += [tuple(p) for e in s.esc + s.esc_below if e['inner'] for p in (e['start'] + e['d'] * t for t in np.arange(0, e['L'], 1.0))]
            if 'CINEPOLIS' in uid or uid == '4F-003':
                m = s.cinema(u, holes)
            else:
                m = S.unit_shell(u, z, h, s.ceil, cols, inner)
                if holes:
                    m = s.cut_floor(m, holes, z)
            s.nodes[f'unit_{uid}_shell'] = m
            if u['frontage']:
                if s.id == 'TF' and ('-KT' in uid):
                    f, sg = s.stall_front(u, z, h)
                else:
                    f, sg = S.fronts(u, z, h, s.str)
                s.nodes[f'unit_{uid}_front'] = f
                s.anchors['signs'][uid] = sg
            s.anchors['displays'][uid] = dict(kind=S.D.kind_of(u), scheme=S.SCHEMES.get(u['category'], S.SCHEMES['fashion']).index(S.scheme(u)), room=S.is_room(u), **S.D.LOG)

    def cut_floor(s, m, holes, z):
        """Remove the slab openings of in-store escalators from a unit floor."""
        b = m.freeze()
        st = np.concatenate([[0], np.cumsum(b.S)[:-1]])
        F = [k for k in range(len(b.S)) if b.S[k] == 3 and np.allclose(b.V[b.L[st[k]:st[k] + 3], 2], z + .012, atol=1e-4)]
        if not F:
            return m
        col = b.C[st[F[0]]]
        polys = [[tuple(b.V[i, :2]) for i in b.L[st[k]:st[k] + 3]] for k in F]
        keep = np.ones(len(b.S), bool)
        keep[F] = False
        kl = np.repeat(keep, b.S)
        L = b.L[kl]
        used, inv = np.unique(L, return_inverse=True)
        out = MB()
        from .mb import Block
        out.blocks = [Block(b.V[used], inv.astype(np.int32), b.S[keep], b.M[keep], b.UV[kl], b.C[kl], b.SM[keep], None)]
        nh = len(holes)
        for tri, o in partition(list(holes) + polys):
            if any(i < nh for i in o):
                continue
            out.add([(x, y, z + .012) for x, y in tri], [(0, 1, 2)], 'paint', color=tuple(col))
        for h in holes:
            t = MB()
            I.void_edge(t, h, drop=.5, gaps=s.rail_gaps())
            s.str.stamp(t, 0, 0, z)
        return out

    def split_band(s, m, zc):
        """Kiosks: the canopy band becomes unit_<id>_front, the rest unit_<id>_shell."""
        b = m.freeze()
        st = np.concatenate([[0], np.cumsum(b.S)[:-1]])
        cz = np.add.reduceat(b.V[b.L, 2], st) / b.S
        return cz > zc

    def kiosk(s, u, z):
        x0, y0, x1, y1 = bbox(u['polygon'])
        w, d = x1 - x0, y1 - y0
        rz = 0.0 if w >= d else PI / 2
        w, d = max(w, d), min(w, d)
        _, tint, back, *_ = S.style(u)
        c = ((x0 + x1) / 2, (y0 + y1) / 2)
        name = f"unit_{u['id']}"
        r = random.Random(S.seed_of(u['id']))
        theme = tint or r.choice(('#24262a', '#3a2a22', '#1f3d38', '#e6e1d6', '#2b2430'))
        if u['id'] == 'UG-STARBUCKS':
            s.starbucks(u, z)
            return
        if False:
            k = MB()
            k.box(0, 0, 0, w, d, .02, 'paint', color='#8a6a4e', skip='B')
            k.box(0, .4, .02, 5.6, .7, 1.05, 'paint', color='#1c3b30', skip='B'); k.box(0, .4, 1.07, 5.8, .85, .05, 'paint', color='#efece5')
            k.box(0, 2.2, .02, 5.6, .5, 1.25, 'paint', color='#3a2a22', skip='B')
            for i in range(9):
                k.box(-2.4 + i * .6, 1.92, .3 + .45 * (i % 2), .42, .08, .34, 'paint', color=r.choice(I.TONES), skip='N')
            for i, (tx, ty) in enumerate(((-4.2, -2.2), (-2.1, -2.4), (0, -2.2), (2.1, -2.4), (4.2, -2.2), (-4.3, .6), (4.3, .6))):
                k.stamp(I.food_table(4 if i % 2 else 2, '#24211f', '#a47a52'), tx, ty, .02, .3 * i)
            f = MB()
            f.box(0, -.05, .30, 4.2, .20, .62, 'paint', color='#16302a')
            band, dd = .61, .16
        else:
            k0 = I.kiosk(w, d, theme, back)
            gl = k0.split_by(['glass_shop', 'light_warm'])
            s.str.stamp(gl, *c, z, rz)
            b = k0.freeze()
            up = s.split_band(k0, 2.40)
            k, f = MB(), MB()
            from .mb import Block
            for mb, sel in ((k, ~up), (f, up)):
                kl = np.repeat(sel, b.S)
                used, inv = np.unique(b.L[kl], return_inverse=True)
                mb.blocks = [Block(b.V[used], inv.astype(np.int32), b.S[sel], b.M[sel], b.UV[kl], b.C[kl], b.SM[sel], None)]
            band, dd = 1.02 + 1.42 + .21, d / 2
        sh, fr = MB(), MB()
        sh.stamp(k, *c, z, rz)
        fr.stamp(f, *c, z, rz)
        s.nodes[name + '_shell'], s.nodes[name + '_front'] = sh, fr
        sg = []
        for sd in (0, PI):
            o = rotz(rz + sd) @ np.array([0, -(dd + .02) + (0 if u['id'] != 'UG-STARBUCKS' else (-.45 if sd == 0 else .35) * -1 * 0), 0])
            sg.append(dict(at=[round(c[0] + float(o[0]), 3), round(c[1] + float(o[1]), 3)], h=round(z + band, 3), w=round(min(w * .85, 4.0), 2), size=.30,
                           heading=round(math.degrees(rz + sd) % 360, 2), main=sd == 0))
        s.anchors['signs'][u['id']] = sg

    def starbucks(s, u, z):
        """Timber pergola behind the striped screen at the head of the seating (int40, int45): 7.6 m front, top at 2.6 m,
        mesh roof, grey ribbed band for the name, plain green disc lying on the roof (artwork is the app's business)."""
        k, f, br, dk = MB(), MB(), '#6b4630', '#2a211c'
        n0, n1, w = 4.9, 10.3, 7.6
        cy, d = (n0 + n1) / 2, n1 - n0
        k.box(0, cy, z, w, d, .02, 'paint', color='#8a6a4e', skip='B')
        for i in range(4):
            for y in (n0, cy, n1):
                k.box(-w / 2 + i * w / 3, y, z, .12, .12, 2.6, 'paint', color=br, skip='BT')
        for y in (n0, cy, n1):
            k.box(0, y, z + 2.46, w + .12, .12, .16, 'paint', color=br)
        for i in range(4):
            k.box(-w / 2 + i * w / 3, cy, z + 2.47, .12, d, .14, 'paint', color=br)
        for i in range(24):
            k.box(-w / 2 + (i + .5) * w / 24, cy, z + 2.50, .012, d, .012, 'paint', color=dk, skip='NS')
        for i in range(16):
            k.box(0, n0 + (i + .5) * d / 16, z + 2.51, w, .012, .012, 'paint', color=dk, skip='EW')
        k.box(0, n1 - .55, z + .02, 6.4, .7, 1.05, 'paint', color=dk, skip='B')
        k.box(0, n1 - .55, z + 1.07, 6.6, .85, .05, 'paint', color='#e9e3d8')
        k.box(.4, n0 + 1.1, z + .02, 5.6, .6, 1.0, 'paint', color='#1c3b30', skip='B')
        k.box(.4, n0 + 1.1, z + 1.02, 5.7, .7, .05, 'paint', color='#e9e3d8')
        r = random.Random(3)
        for i in range(10):
            k.box(-2.9 + i * .64, n1 - .55, z + 1.12, .30, .34, r.uniform(.18, .5), 'paint', color=r.choice(('#8d9196', '#2a2b2e', '#c9ccce', '#1c3b30')), skip='B')
        k.lathe([(1.25, 0), (1.25, .07), (0, .07)], 'paint', n=28, x=-1.9, y=n1 - 1.5, z=z + 2.64, color='#1b6b47')
        k.lathe([(.98, .075), (0, .075)], 'paint', n=28, x=-1.9, y=n1 - 1.5, z=z + 2.64, color='#e6efe9')
        k.lathe([(.62, .08), (0, .08)], 'paint', n=20, x=-1.9, y=n1 - 1.5, z=z + 2.64, color='#1b6b47')
        for i, (x, y) in enumerate(((-5.4, 5.6), (-5.4, 8.2), (5.4, 5.6), (5.4, 8.2))):
            k.stamp(S.piece(('sb', i % 2), lambda: I.food_table(4 if i % 2 else 2, '#24211f', '#8a5a36')), x, y, z, .4 * i)
        k.box(0, n1 + .10, z + .05, w, .06, .55, 'living_wall', skip='SB')
        # ribbed grey band above the planting, facing the seating
        f.box(0, n1 + .12, z + .62, w, .06, .74, 'paint', color='#8b9092')
        for i in range(48):
            f.box(-w / 2 + (i + .5) * w / 48, n1 + .16, z + .62, .05, .04, .74, 'paint', color='#a3a8aa', skip='SB')
        s.nodes['unit_UG-STARBUCKS_shell'], s.nodes['unit_UG-STARBUCKS_front'] = k, f
        s.anchors['signs'][u['id']] = [dict(at=[0, n1 + .20], h=round(z + 1.0, 3), w=6.6, size=.5, heading=180.0, main=True)]

    def stall_front(s, u, z, h):
        """Food-court counter: till line, glass sneeze guard, lit fascia for the name."""
        _, tint, back, *_ = S.style(u)
        poly = ccw(u['polygon'])
        m, sg = MB(), []
        for k, (a, b) in enumerate(sorted(u['frontage'], key=lambda q: -math.dist(*q))[:1]):
            a, b = np.array(a, float), np.array(b, float)
            d = (b - a) / np.linalg.norm(b - a)
            if not S.inside(tuple((a + b) / 2 + np.array([-d[1], d[0]]) * .3), poly):
                a, b, d = b, a, -d
            w = float(np.linalg.norm(b - a))
            rz = math.atan2(d[1], d[0])
            t = MB()
            hh = max(h, 2.9)
            t.box(w / 2, .1, hh - .85, w, .3, .85, 'paint', color=tint or '#24262a', skip='N')
            if u['status'] in S.CLOSED:
                t.box(w / 2, .1, 0, w, .05, hh - .85, 'paint', color='#9a9ea2', skip='BN')
            else:
                t.box(w * .5, .35, 0, w - .2, .7, 1.05, 'paint', color=back, skip='B')
                t.box(w * .5, .33, 1.05, w - .1, .8, .05, 'paint', color='#e9e6df')
                for i in range(max(1, int(w / 1.8))):
                    t.box((i + .5) * w / max(1, int(w / 1.8)), .45, 1.10, .32, .08, .30, 'paint', color='#17181a', skip='B')
            for x in (.12, w - .12):
                t.box(x, .1, 0, .24, .34, hh - .85, 'paint', color='#1b1c1f', skip='BT')
            m.stamp(t, a[0], a[1], z, rz)
            g = MB()
            g.box(w / 2, -.06, hh - .88, w - .1, .04, .03, 'light_warm')
            if u['status'] not in S.CLOSED:
                g.quad((.3, .02, 1.1), (w - .3, .02, 1.1), (w - .3, .10, 1.45), (.3, .10, 1.45), 'glass_shop')
            s.str.stamp(g, a[0], a[1], z, rz)
            o = a + d * w / 2 + np.array([d[1], -d[0]]) * .06
            sg.append(dict(at=[round(float(o[0]), 3), round(float(o[1]), 3)], h=round(z + hh - .42, 3), w=round(w * .85, 2), size=.6, heading=round(math.degrees(rz) % 360, 2), main=True))
        return m, sg

    def food_hall(s, u):
        """Pixels: open dining hall, timber floor, dark exposed ceiling, white tables; no walls to the passage."""
        poly = ccw(u['polygon'])
        pts, tri = tess([poly])
        m = MB()
        m.add([(p[0], p[1], s.z + .012) for p in pts], tri, 'floor_wood')
        s.nodes['unit_TF-006_shell'] = m
        z = s.z + s.h
        s.dark_ceiling(poly, z + .7)
        f = MB()
        for a, b in u['frontage']:
            if math.dist(a, b) < 3:
                continue
            c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            f.box(c[0], c[1], s.z + s.h - .42, math.dist(a, b), .18, .42, 'paint', color='#1d1f22', rz=math.atan2(b[1] - a[1], b[0] - a[0]))
        s.nodes['unit_TF-006_front'] = f
        a, b = max(u['frontage'], key=lambda q: math.dist(*q))
        s.anchors['signs']['TF-006'] = []
        for a, b in sorted(u['frontage'], key=lambda q: -math.dist(*q))[:2]:
            d = np.array(b) - np.array(a)
            d = d / np.linalg.norm(d)
            c = (np.array(a) + np.array(b)) / 2
            if not S.inside(tuple(c + np.array([-d[1], d[0]]) * .3), poly):
                d = -d
            o = c + np.array([d[1], -d[0]]) * .12
            s.anchors['signs']['TF-006'].append(dict(at=[round(float(o[0]), 3), round(float(o[1]), 3)], h=round(s.z + s.h - .21, 3), w=4.0, size=.3, heading=round(math.degrees(math.atan2(d[1], d[0])) % 360, 2), main=True))

    def dark_ceiling(s, poly, z):
        """Exposed dark ceiling: black soffit, ducts, red sprinkler pipe, small pendants."""
        pts, tri = tess([ccw(poly)])
        s.ceil.add([(p[0], p[1], z) for p in pts], [t[::-1] for t in tri], 'ceiling_dark')
        x0, y0, x1, y1 = bbox(poly)
        clip = lambda y: [x for x in np.arange(x0, x1, .5) if S.inside((x, y), poly) and S.edge_dist((x, y), poly) > .4]
        for i, y in enumerate(np.arange(y0 + 2, y1 - 1, 3.6)):
            xs = clip(y)
            if len(xs) < 6:
                continue
            a, b = (xs[0], y, z - .30), (xs[-1], y, z - .30)
            if i % 2:
                s.ceil.beam(a, b, .55, .32, 'ceiling_dark')
            else:
                s.ceil.tube([a, b], .045, 'paint', n=6, color='#a5201c')
            for x in xs[4::8]:
                s.ceil.box(x, y + .9, z - .9, .02, .02, .9, 'metal_dark', skip='TB')
                s.ceil.cyl(x, y + .9, z - 1.15, .20, .25, 'metal_dark', n=10, r2=.05, caps='')
                s.ceil.cyl(x, y + .9, z - 1.14, .16, .02, 'light_warm', n=10, caps='B')

    # ------------------------------------------------------------ cinema
    def cinema(s, u, holes):
        m = MB()
        poly = ccw(u['polygon'])
        audis = [a for a in s.areas if a['kind'] == 'auditorium']
        ps = [a['polygon'] for a in audis]
        foyer = [a['polygon'] for a in s.areas if a['id'] == 'TF-CINE-FOYER']
        allp = [poly] + holes + ps + foyer
        nh = len(holes)
        z = s.z + .012
        for tri, o in partition(allp):
            if 0 not in o or any(1 <= i <= nh for i in o):
                continue
            if foyer and max(o) == len(allp) - 1:
                s.floor.add([(x, y, z) for x, y in tri], [(0, 1, 2)], 'marble')
                continue
            m.add([(x, y, z) for x, y in tri], [(0, 1, 2)], 'paint', color='#1b1820' if max(o) > nh else '#3a2f36')
        front = u['frontage']
        for i in range(len(poly)):
            for a, b in S.cut_edge(poly[i], poly[(i + 1) % len(poly)], front)[0]:
                m.wall([b, a], s.z, s.z + s.h, 'paint', color='#232327')
        # ceiling over corridors, open over the foyer
        for tri, o in partition([poly] + s.voids_up + ps):
            nv = len(s.voids_up)
            if 0 in o and not any(1 <= i <= nv for i in o):
                m.add([(x, y, s.z + s.h) for x, y in tri[::-1]], [(0, 1, 2)], 'paint', color='#17171a')
        for a in audis:
            s.audi(m, a, u)
        if s.id == '4F':
            for v in holes:
                s.str.wall(ccw(v), s.z - 1.5, s.z + 1.1, 'gloss_black', closed=True, flip=True)
                s.str.wall(ccw(v), s.z, s.z + 1.1, 'gloss_black', closed=True)
        return m

    def audi(s, m, a, u):
        p = ccw(a['polygon'])
        for i in range(len(p)):
            q = (p[i], p[(i + 1) % len(p)])
            m.wall(list(q), s.z, s.z + s.h, 'paint', color='#2b2a30')
            m.wall(list(q)[::-1], s.z, s.z + s.h, 'paint', color='#3b1c26')

    # ------------------------------------------------------------ car park
    def build_parking(s):
        d = [a for a in s.areas if a['kind'] == 'parking']
        if not d:
            return
        p = ccw(d[0]['polygon'])
        # parapet and helical ramp
        s.str.wall(p, s.z, s.z + 1.05, 'concrete', closed=True, flip=True)
        s.helix()

    def helix(s, c=(-77.19, -9.85), r0=5.4, r1=10.4, n=48):
        a0 = math.radians(62)
        rise = s.H if s.id != '4F' else 0.0
        V, F = [], []
        for i in range(n + 1):
            t = a0 - 2 * PI * i / n
            z = s.z + rise * i / n
            for r in (r0, r1):
                V.append((c[0] + r * math.cos(t), c[1] + r * math.sin(t), z))
        for i in range(n):
            k = i * 2
            F.append((k, k + 2, k + 3, k + 1))
        s.floor.add(V, F, 'concrete', smooth=True)
        s.floor.add([(x, y, z - .3) for x, y, z in V], [f[::-1] for f in F], 'concrete')
        for j in (0, 1):
            for i in range(n):
                p, q = V[i * 2 + j], V[i * 2 + 2 + j]
                f = [(p[0], p[1], p[2] - .3), (q[0], q[1], q[2] - .3), (q[0], q[1], q[2] + 1.0), (p[0], p[1], p[2] + 1.0)]
                s.floor.quad(*(f if j == 0 else f[::-1]), 'concrete')
                s.floor.quad(*(f[::-1] if j == 0 else f), 'concrete')

    # ------------------------------------------------------------ dressing
    def dress(s):
        getattr(s, 'dress_' + s.id.lower().replace('4f', 'l4'), lambda: None)()

    def props_along(s, poly, step, seed, z=None):
        """Benches, planters and a directory down the middle of a passage."""
        x0, y0, x1, y1 = bbox(poly)
        ax = 0 if x1 - x0 >= y1 - y0 else 1
        lo, hi = ((x0, x1), (y0, y1))[ax]
        c = ((y0 + y1) / 2, (x0 + x1) / 2)[ax]
        busy = [bbox(u['polygon']) for u in s.units if u['kiosk']]
        t, i = lo + step * .5, 0
        while t < hi - 2:
            p = (t, c) if ax == 0 else (c, t)
            if S.inside(p, poly) and not any(b[0] - 1.6 < p[0] < b[2] + 1.6 and b[1] - 1.6 < p[1] < b[3] + 1.6 for b in busy) and abs(p[0]) > 9:
                rz = 0 if ax == 0 else PI / 2
                if i % 3 == 0:
                    s.str.stamp(I.planter(1.8, .7, .55, seed=seed + i), *p, s.z, rz)
                    q = (p[0] + (1.9 if ax == 0 else 0), p[1] + (0 if ax == 0 else 1.9))
                    s.str.box(*q, s.z + .36, 1.7, .5, .08, 'wood_panel', rz=rz)
                    s.str.box(*q, s.z, 1.3, .4, .36, 'stone_dark', rz=rz, skip='BT')
                elif i % 3 == 1:
                    s.str.stamp(I.totem(), *p, s.z, rz + PI / 2)
                else:
                    s.str.stamp(I.planter(1.8, .7, .55, seed=seed + i), *p, s.z, rz)
            t += step
            i += 1

    def doors(s, x0, x1, n, z, face=1, h=2.9, rz=0.0):
        """Row of glazed entrance doors."""
        w = x1 - x0
        k = MB()
        q = max(1, round(w / 1.1))
        k.quad((0, 0, .02), (w, 0, .02), (w, 0, h), (0, 0, h), 'glass_clear')
        for i in range(q + 1):
            k.box(w * i / q, 0, 0, .06, .09, h, 'metal_dark', skip='BT')
        k.box(w / 2, 0, h, w, .14, .16, 'metal_dark')
        k.box(w / 2, 0, 2.25, w, .07, .06, 'metal_dark')
        for i in range(q):
            k.box(w * (i + (.86 if i % 2 == 0 else .14)) / q, -.07, .9, .03, .05, .8, 'steel')
        s.str.stamp(k, x0, n, z, rz)

    def security(s, x, y, rz=0.0):
        g, b = I.walkthrough_gate(), I.baggage_scanner()
        k = MB()
        for i in (-1.2, 1.2):
            k.stamp(g, i, 0)
        k.stamp(b, 3.6, 0)
        k.stamp(I.queue_barrier(3, 1.5), -3.6, 0, 0, PI / 2)
        s.str.stamp(k, x, y, s.z, rz)

    def dress_lg(s):
        A.incube(s.str)
        A.mural(s.str, -8.02, 36.6, 46.6, s.z, 1, True, 4)
        A.mural(s.str, 7.98, 36.6, 46.6, s.z, -1, False, 9)
        s.doors(-7.8, 7.8, 47.1, s.z)
        s.security(-1.0, 43.6)
        for x in (-6.9, 6.9):
            s.str.stamp(I.totem(), x, 34.6, s.z)
        for a in s.areas:
            if a['id'] in ('LG-P1', 'LG-P2', 'LG-P4'):
                s.props_along(a['polygon'], 9, 40)
        # basement opening: dark lining below the floor
        for v in s.voids:
            s.str.wall(v, s.z - 4.0, s.z - 1.3, 'wall_white', closed=True, flip=True)
            s.str.poly([(x, y, s.z - 4.0) for x, y in v], 'concrete')
        s.doors(-66.5, -51.5, -24.4, s.z + 1.2)

    def dress_ug(s):
        # entrance lobby: security line, desk, planting (int21)
        s.security(-2.0, -35.6, PI)
        s.str.stamp(I.reception_desk(2.8), 5.0, -31.0, s.z, PI)
        for i, x in enumerate((-6.6, 6.6)):
            s.str.stamp(I.planter(2.2, .8, .6, seed=60 + i, palms=1, fh=1.0), x, -33.5, s.z, PI / 2)
        s.doors(-7.6, 7.6, -39.0, s.z)
        for a in s.areas:
            if a['id'] in ('UG-P2',):
                s.props_along(a['polygon'], 8.4, 50)
        for x in (-10.6, 10.6):
            s.str.stamp(I.totem(), x, -25.4, s.z, PI)
        # tables on the bridge over the north lobby (Qmin)
        for i in range(7):
            for j in range(3):
                s.str.stamp(S.piece(('qm', j % 2), lambda: I.food_table(4, '#6b2a22' if j % 2 else '#c98a4a', '#a47a52')), -6.3 + i * 2.1, 30.6 + j * 1.55, s.z, .4 * i)
        s.str.stamp(I.led_screen(6.2, 3.15, 0), -.3, 29.28, -2.8)      # hangs from the UG slab edge over the LG hall
        A.fit_text(s.str, 'WELCOME TO NEXUS SHANTINIKETAN', -4.6, -39.12, 2.93, 7.4, .20, 'sign_white', depth=.03, res=2)
        s.str.box(4.6, -39.13, 2.90, 1.3, .04, .28, 'paint', color='#5a0a5c')
        A.fit_text(s.str, 'EXIT', 4.25, -39.15, 2.96, .7, .16, 'sign_white', depth=.02, res=2)
        for x, n_ in ((-24, 0), (24, 0), (-10.8, -10), (10.8, -10)):
            I.hanging_sign(s.str, x, n_, s.z + s.h, PI / 2 if abs(x) > 20 else 0)

    def dress_ff(s):
        s.lettering()
        A.bridge_soffit(s.str, s.z)
        A.nozzles(s.str)
        # Excelia counter at the rail, black benches on the north gallery (int05, int30)
        s.str.box(-.95, 26.2, s.z, 5.0, .7, 1.10, 'paint', color='#1f4a58', skip='B')
        s.str.box(-.95, 26.2, s.z + 1.10, 5.1, .8, .05, 'paint', color='#d9d5cc')
        for x in (-5.4, 4.6):
            s.str.box(x, 26.6, s.z + .40, 2.6, .45, .06, 'gloss_black')
            for q in (-1.1, 1.1):
                s.str.box(x + q, 26.6, s.z, .06, .4, .40, 'metal_dark', skip='TB')
        for x in (-4.65, -1.55, 1.55, 4.65):       # black square frames of the window lounge
            for a, b, w_, h_ in ((-1.0, 0, .09, 2.35), (1.0, 0, .09, 2.35)):
                s.str.box(x + a, -28.35, s.z, w_, .12, h_, 'metal_dark')
            s.str.box(x, -28.35, s.z + 2.26, 2.09, .12, .09, 'metal_dark')
        for x, rz in ((-24, PI / 2), (24, PI / 2)):
            I.hanging_sign(s.str, x, 0, s.z + s.h, rz)
        # window seats over the entrance lobby (int08): dark booths, planters and high tables
        for i, x in enumerate((-6.0, -2.0, 2.0, 6.0)):
            s.str.box(x, -28.0, s.z, 2.6, .55, .75, 'stone_dark', skip='B')
            s.str.stamp(I.food_table(2, '#6b2a22', '#a47a52'), x, -26.9, s.z, PI / 2)
            s.str.stamp(I.planter(.9, .45, .55, seed=70 + i, palms=1), x + 2.0, -27.9, s.z)
        for a in s.areas:
            if a['id'] in ('FF-P3', 'FF-P4'):
                s.props_along(a['polygon'], 8.4, 80)

    def dress_sf(s):
        s.lettering()
        A.bridge_soffit(s.str, s.z)
        s.str.stamp(I.led_screen(4.9, 2.65, 0), 0, A.S0 - .14, 7.3)      # south face of the bridge
        for x, rz in ((-24, PI / 2), (24, PI / 2)):
            I.hanging_sign(s.str, x, 0, s.z + s.h, rz)
        for a in s.areas:
            if a['id'] in ('SF-P3', 'SF-P4') or (a['kind'] == 'passage' and bbox(a['polygon'])[2] - bbox(a['polygon'])[0] > 20):
                s.props_along(a['polygon'], 8.4, 90)

    def lettering(s):
        A.lettering(s.str, s.id)

    def dress_tf(s):
        s.lettering()
        A.bridge_soffit(s.str, s.z)
        A.north_wall(s.str, 'TF')
        A.east_wall(s.str, 'TF')
        A.south_wall(s.str, 'TF')
        s.anchors['signs'].setdefault('TF-007', []).append(dict(at=[0, A.S1], h=15.05, w=3.0, size=1.5, heading=180.0, main=False))
        by = {a['id']: a for a in s.areas}
        # wide steps, planting and rails between the two parts
        for a in s.areas:
            if 'STEPS' in a['id']:
                x0, y0, x1, y1 = bbox(a['polygon'])
                n = 10
                west = a['id'] == 'TF-STEPS-3'
                for i in range(n):
                    zz = s.z + 1.65 * (i + 1) / n
                    if west:
                        w = (x1 - x0) / n
                        s.str.box(x1 - (i + .5) * w, (y0 + y1) / 2, s.z, w, y1 - y0, zz - s.z, 'steps_stone', skip='BW')
                    else:
                        w = (y1 - y0) / n
                        s.str.box((x0 + x1) / 2, y1 - (i + .5) * w, s.z, x1 - x0, w, zz - s.z, 'steps_stone', skip='BS')
        p = ccw(by['TF-SEAT-W']['polygon'])
        t = MB()
        for i in range(len(p)):
            a, b = np.array(p[i]), np.array(p[(i + 1) % len(p)])
            l = np.linalg.norm(b - a)
            if l < .5:
                continue
            d = (b - a) / l
            q = (a + b) / 2 + np.array([d[1], -d[0]]) * .5
            if s.owner(tuple(q))[0] == 'open' and not any('STEPS' in o['id'] and S.edge_dist(tuple(q), o['polygon']) < 1.0 for o in s.areas):
                I.rail_run(t, [tuple(a), tuple(b)], False, 1.65, rail=2.75, off=-.1)
        s.str.stamp(t, 0, 0, s.z)
        g = by['TF-PLANTER']['polygon']
        s.str.prism(g, s.z, s.z + .55, 'soil', side='stone_dark', caps='T')
        x0, y0, x1, y1 = bbox(g)
        for i in range(4):
            I.foliage_row(s.str, x0 + .4, y0 + .4 + i * .7, x1 - .5, y0 + .4 + i * .7, s.z + .5, h=1.1, depth=.6, seed=i, palms=.9)

    def dress_l4(s):
        A.north_wall(s.str, '4F')
        A.east_wall(s.str, '4F')
        A.south_wall(s.str, '4F')
        A.west_wall(s.str)
        for a in s.areas:
            if a['id'] == '4F-P1':
                s.props_along(a['polygon'], 9, 95)

    # ------------------------------------------------------------ roof
    def roof_unit(s, u):
        m = MB()
        p = ccw(u['polygon'])
        if u['id'] == 'RF-SHOP-TERRACE':
            pts, tri = tess([p])
            m.add([(q[0], q[1], s.z + .015) for q in pts], tri, 'turf')
        else:
            x0, y0, x1, y1 = bbox(p)
            m.prism(p, s.z, s.z + 3.2, 'paint', caps='T', color='#d9d8d4')
            m.box((x0 + x1) / 2, y0 - .02, s.z + .3, (x1 - x0) * .8, .04, 2.3, 'paint', color='#26343c', skip='N')
        s.nodes[f"unit_{u['id']}_shell"] = m

    def dress_rf(s):
        m = s.str
        A.roof(m)
        z = s.z
        p = s.outline
        m.sweep([(-.25, 0), (0, 0), (0, 1.2), (-.25, 1.2), (-.25, 0)], p, 'panel_plain', closed=True, caps=False, z=z)
        for a in s.areas:
            q = ccw(a['polygon'])
            if a['kind'] in ('stair', 'service', 'liftCore', 'lobby') and not a['id'].endswith('RAMP-CORE') and a['id'] != 'RF-ROOF-E' and abs(area2(q)) > 6:
                m.prism(q, z, z + (3.6 if a['kind'] != 'liftCore' else 4.6), 'roof', side='wall_white', caps='T')
            elif a['kind'] == 'pool':
                cx, cy = centroid(q)
                r = [(cx + (x - cx) * 1.03, cy + (y - cy) * 1.02) for x, y in q]
                m.wall(q, z - 1.2, z + .02, 'tile_white', closed=True, flip=True)
                m.poly([(x, y, z - .12) for x, y in q], 'water')
            elif a['id'] == 'RF-GARDEN':
                x0, y0, x1, y1 = bbox(q)
                for i in range(5):
                    m.stamp(I.planter(2.4, .9, .6, seed=100 + i, palms=.6, fh=1.1), x0 + 1.8 + i * 3.0, y1 - 1.4, z)
                    m.stamp(X.shrub(i, .7), x0 + 2.0 + i * 3.0, y0 + 2.0, z)
        # plant on the east half, clear of the skylight
        ahu, cond = X.ahu(), X.condenser()
        for i in range(5):
            m.stamp(ahu, 17.0, 34 - i * 8.6, z, PI / 2 if i % 2 else 0)
            m.stamp(ahu, 41.0, 38 - i * 9.4, z, 0)
        for i in range(10):
            m.stamp(cond, 24.0 + i * 1.35, 44.6, z)
            m.stamp(cond, -38 + i * 1.35, 45.0, z + 3.6)
        for a in ([(17, 36, z + 1.4), (17, 18, z + 1.4), (28, 18, z + 1.4)], [(41, 40, z + 1.6), (30, 40, z + 1.6), (30, 24, z + 1.6)], [(20, -6, z + 1.4), (34, -6, z + 1.4), (34, -20, z + 1.4)], [(-14, 40, z + 5), (-34, 40, z + 5)]):
            X.blue_duct(m, a)
        m.stamp(X.water_tank(8, 4), 33, 34, z)
        for i in range(5):
            X.solar_array(m, 26.0 + (i % 2) * 12, -12 - (i // 2) * 7.5, z, nx=9, ny=2)
        for i in range(3):
            X.solar_array(m, -26, 12 + i * 7.5, z + 3.6, nx=16, ny=2)

    # ------------------------------------------------------------ run
    def build(s):
        s.build_floor()
        s.build_ceiling()
        if s.id != 'RF':
            s.build_voids()
            s.build_walls()
            s.build_columns()
            s.build_escalators()
            s.build_parking()
        s.build_units()
        s.dress()
        gl = MB()
        for m in (s.floor, s.ceil, s.str):
            gl.stamp(m.split_by(GLASS))
        out = {f'level_{s.id}_floor': s.floor, f'level_{s.id}_ceiling': s.ceil, f'level_{s.id}_structure': s.str, f'level_{s.id}_glass': gl}
        for k, m in s.nodes.items():
            out[k] = m
        return {k: m for k, m in out.items() if m.freeze().S.size}
