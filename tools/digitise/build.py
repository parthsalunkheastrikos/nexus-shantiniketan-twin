"""geometry.py (plan pixels) + registration.py (pixel -> metre) -> data/mall.json.   Run: python tools/digitise/build.py
Then overlay.py and validate.py. Needs numpy, opencv-python-headless, shapely (Python 3.12+)."""
import json
from collections import Counter
import numpy as np
from shapely.geometry import LineString, MultiLineString, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, unary_union
import geometry as G
import registration
from crop import ROOT

LEVELS = [('LG', 'Lower Ground', -5.4, 5.4), ('UG', 'Upper Ground', 0.0, 4.5), ('FF', 'First Floor', 4.5, 4.5), ('SF', 'Second Floor', 9.0, 4.5),
          ('TF', 'Third Floor', 13.5, 4.5), ('4F', 'Fourth Floor', 18.0, 6.6), ('RF', 'Terrace', 24.6, 0.0)]
FRONT_KINDS = ('passage', 'bridge', 'lobby')
FRONT_TOL = 0.4      # m
FRONT_MIN = 1.25     # m, drops the stubs where a side wall merely ends at a passage
KEY = ['id', 'unitNo', 'name', 'category', 'level', 'polygon', 'areaSqft', 'frontage', 'kiosk', 'anchor', 'status', 'source', 'note']


class Frame:
    def __init__(self, t): self.s, self.x0, self.y0, self.e0, self.n0 = (t[k] for k in ('scale', 'x0', 'y0', 'e0', 'n0'))
    def m(self, p): return ((p[0]-self.x0)/self.s-self.e0, self.n0-(p[1]-self.y0)/self.s)
    def px(self, q): return ((q[0]+self.e0)*self.s+self.x0, (self.n0-q[1])*self.s+self.y0)


def ring(px):
    if isinstance(px, tuple): x0, y0, x1, y1 = px; return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    return px


def clean(pts):
    """round to 1 cm, counter-clockwise, no repeated or needlessly collinear points, not closed"""
    p = Polygon([(round(a, 2), round(b, 2)) for a, b in pts])
    c = [tuple(q) for q in orient(p).exterior.coords[:-1]]
    c = [q for i, q in enumerate(c) if q != c[i-1]]
    return [[q[0]+0.0, q[1]+0.0] for q in c]


def segs(line):
    if line.is_empty: return []
    g = linemerge(line) if isinstance(line, MultiLineString) else line
    return [x for x in getattr(g, 'geoms', [g]) if x.geom_type == 'LineString']


def frontage(unit, areas):
    poly = Polygon(unit['polygon'])
    near = [Polygon(a['polygon']) for a in areas if a['level'] == unit['level'] and a['id'].split('-', 1)[1] not in G.NO_FRONT and (a['kind'] in FRONT_KINDS or (a['kind'] == 'seating' and a['level'] == 'TF'))]
    near = [q for q in near if q.distance(poly) < FRONT_TOL and (unit['kiosk'] or q.intersection(poly).area < 1)]
    if not near: return []
    zone = unary_union(near); c = unit['polygon']; out = []
    for a, b in zip(c, c[1:]+c[:1]):       # circulation within FRONT_TOL either side of the edge, projected square onto it
        e = LineString([a, b]); hit = e.buffer(FRONT_TOL, cap_style='flat').intersection(zone)
        spans = sorted((min(d), max(d)) for g in getattr(hit, 'geoms', [hit]) if g.geom_type == 'Polygon' and g.area > .05 for d in [[e.project(Point(q)) for q in g.exterior.coords]])
        merged = []
        for lo, hi in spans:
            if merged and lo <= merged[-1][1]+.05: merged[-1][1] = max(hi, merged[-1][1])
            else: merged.append([lo, hi])
        for lo, hi in merged:
            if hi-lo >= FRONT_MIN: out.append([[round(v, 2)+0.0 for v in e.interpolate(d).coords[0]] for d in (lo, hi)])
    return out


def build():
    reg = registration.run(); F = {k: Frame(v) for k, v in reg.items()}
    conv = lambda lv, px: clean([F[lv].m(p) for p in ring(px)])
    levels, units, areas = [], [], []
    for lv, name, floor, h in LEVELS:
        for u in G.UNITS[lv]:
            u = {**dict(level=lv, kiosk=False, anchor=False, status='operational', source='plan-feb24'), **u}; u['polygon'] = conv(lv, u.pop('px')); units.append(u)
        for a in G.AREAS[lv]:
            areas.append({k: v for k, v in dict(id=a['id'], level=lv, kind=a['kind'], polygon=conv(lv, a['px']), label=a['label'], bearing=a['bearing']).items() if v is not None})
        for k in G.SHARED_ON[lv]:
            kind, px, label = G.SHARED[k]; areas.append(dict(id=f'{lv}-{k}', level=lv, kind=kind, polygon=conv('FF', px), label=label))
        if lv == 'UG': areas.append(dict(id='UG-CANOPY-S', level=lv, kind='outdoor', polygon=conv('FF', G.SOUTH_CANOPY), label='South entrance drop-off canopy (dashed on the FF plan)'))
        # outline = building + car park deck + helical ramp; walls = building ring minus glazed / open lengths
        main = Polygon([F[lv].m(p) for p in G.OUTLINE[lv]]).buffer(0)
        parts = [main]+[Polygon(a['polygon']) for a in areas if a['level'] == lv and a['kind'] in ('parking',) or a['id'] == f'{lv}-RAMP']
        o = unary_union([p.buffer(.05, join_style='mitre') for p in parts]).buffer(-.05, join_style='mitre')
        if o.geom_type != 'Polygon': o = max(o.geoms, key=lambda g: g.area)
        gaps = unary_union([LineString([F[lv].m(p), F[lv].m(q)]).buffer(.5, cap_style='flat') for p, q in G.OPENINGS[lv]]) if G.OPENINGS[lv] else Point(999, 999)
        walls = [[[round(a, 2), round(b, 2)] for a, b in s.simplify(.01).coords] for s in segs(LineString(list(main.exterior.coords)).difference(gaps)) if s.length > .3]
        # columns: see COLS_* in geometry.py; car-park columns share one tilted grid on every level
        t = reg[lv]; node = lambda i, j: (8.4*i-t['e0'], t['n0']-10.8*j)
        if lv in G.COLS_READ: cols = [F[lv].m(p) for p in G.COLS_READ[lv]]
        else:
            votes = Counter(tuple(n) for k in ('LG', 'UG', 'FF', 'SF') for n in reg[k]['nodes'])
            here = {n for n, c in votes.items() if c >= 2 and n[0] != 8} - G.COLS_DROP | G.COLS_ADD | (G.COLS_LG if lv == 'LG' else set())
            cols = [node(*n) for n in sorted(here)]+[node(i, .04) for i in G.COLS_NORTH]+[F['FF'].m(p) for p in G.COLS_OFFGRID[:-2 if lv == 'LG' else None]]
        if lv != 'RF': cols += [F['TF'].m(p) for i, p in enumerate(G.DECK_COLS[1]) if not (lv == 'LG' and i in G.DECK_COLS_LG_DROP)]
        cols = [[round(a, 2), round(b, 2)] for a, b in cols if o.buffer(.6).contains(Point(a, b))]
        levels.append(dict(id=lv, name=name, floor=floor, height=h, outline=clean(o.simplify(.03).exterior.coords[:-1]),
                           voids=[conv(lv, p) for _, p in G.VOIDS[lv]], columns=cols, walls=walls))
    for u in units: u['frontage'] = frontage(u, areas)
    units = [{k: u[k] for k in KEY if k in u} for u in units]
    stores = json.load(open(ROOT/'docs/research/stores.json', encoding='utf-8'))
    norm = lambda s: ''.join(c for c in s.lower().replace('&', 'and') if c.isalnum())
    have = {(u['level'], norm(u['name'])) for u in units}; names = {n for _, n in have}
    unplaced = sorted({f"{s['name']} ({s['level'] or 'level unknown'}{', '+s['unit'] if s['unit'] else ''})" for s in stores
                       if (s['level'], norm(s['name'])) not in have and not (s['level'] is None and norm(s['name']) in names)})
    r = reg
    notes = [
        'Geometry traced from the published Feb-24 operational plans (1200x933 px). Smallest detail that can be trusted is about 0.15 m.',
        f"Registration: least-squares fit of the drawn columns to the 8.4 m x 10.8 m structural grid, one scale and offset per sheet. RMS residual {min(v['rmsM'] for v in r.values()):.2f} to {max(v['rmsM'] for v in r.values()):.2f} m.",
        'Each sheet has its own scale (see scalePxPerM); none of them is 6.35.',
        'Origin: north-south atrium axis x east-west passage axis on the First Floor plan.',
        f"Helical car ramp: centre {np.round(r['FF']['rampCentre'], 2).tolist()}, outer radius 10.6 m, inner radius 5.4 m, all levels.",
        'Area.bearing: compass degrees of the direction of travel UP (0 = north, 90 = east). Escalators are listed once, on their lower level.',
        '18 escalators and travelators outside tenant stores are drawn, matching the published count; 6 more are inside Lifestyle and Westside.',
        'LG-ESC-3 and LG-TRAV-1 are listed on LG although they serve the basement below it.',
        'Cores repeated on every floor are traced once on the First Floor plan and placed on the other levels through the registration.',
        'Areas may overlap: escalators cross voids and passages, auditoriums lie inside the Cinepolis units, TF-SEAT-HALL is the Pixels unit.',
        'areaSqft is the figure printed on the plan. Kiosk figures often do not match the drawn box.',
        'Printed unit numbers that repeat on one plan (UK 02, KF 02, TF 006, TF KT-14 & 15) get distinct ids.',
        'Tenants with no unit on any plan, location unknown: ' + '; '.join(unplaced) + '.',
    ]
    mall = dict(meta=dict(name='Nexus Shantiniketan', units='m', planRevision='Feb-24', scalePxPerM={k: round(v['scale'], 4) for k, v in r.items()}, notes=notes),
                levels=levels, units=units, areas=areas, assets=[])
    dump = lambda o: json.dumps(o, ensure_ascii=False)
    body = ',\n'.join(f'{dump(k)}: ' + (dump(v) if not isinstance(v, list) else '[\n' + ',\n'.join('  '+dump(x) for x in v) + '\n]') for k, v in mall.items())
    (ROOT/'data/mall.json').write_text('{\n'+body+'\n}\n', encoding='utf-8', newline='\n')
    return mall, F


if __name__ == '__main__':
    m, _ = build()
    print({lv['id']: (sum(u['level'] == lv['id'] for u in m['units']), sum(a['level'] == lv['id'] for a in m['areas']), len(lv['columns'])) for lv in m['levels']})
    print(m['meta']['notes'][-1])
