"""Checks on data/mall.json. Exit code 1 on any failure.   Run: python tools/digitise/validate.py"""
import json, math, sys
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from crop import ROOT
SQFT = 10.7639
NO_FRONTAGE = {   # allowed exceptions, with the reason
    'LG-012': 'opens north to its own outdoor seating, no mall-side edge on the plan', 'LG-013': 'opens north to its own outdoor seating, no mall-side edge on the plan',
    '4F-002': 'upper floor of Fox in the Field; borders only the atrium void and its neighbours', '4F-003': 'upper cinema level; entered from the TF foyer',
    '4F-405': 'reached by escalator TF-ESC-3 from the food court', 'RF-F002': 'opens on the terrace deck'}
AREA_REASON = {   # units over 15 % from the median ratio that were re-measured
    'LG-CAFE-1': 'plan prints 235 sq ft on both cafes, box is larger', 'LG-CAFE-2': 'plan prints 235 sq ft on both cafes, box is larger',
    'UG-028': 'printed area includes the LG back of house',
    'TF-006': 'printed area covers hall, counters and kitchens', 'TF-CINEPOLIS': 'printed area excludes the auditoriums'}
m = json.load(open(ROOT/'data/mall.json', encoding='utf-8')); fails = []; P = {}
def check(name, bad):
    print(('PASS' if not bad else 'FAIL'), name, '' if not bad else bad); fails.extend(bad)
units, areas, levels = m['units'], m['areas'], {v['id']: v for v in m['levels']}
for o in units+areas: P[o['id']] = Polygon(o['polygon'])
rings = [(o['id'], o['polygon']) for o in units+areas]+[(k+' outline', v['outline']) for k, v in levels.items()]+[(f'{k} void {i}', q) for k, v in levels.items() for i, q in enumerate(v['voids'])]
check('polygons simple, valid, counter-clockwise, not closed', [n for n, r in rings if not (Polygon(r).is_valid and Polygon(r).exterior.is_ccw and r[0] != r[-1] and Polygon(r).area > .5)])
ids = [o['id'] for o in units+areas]; check('ids unique', sorted({i for i in ids if ids.count(i) > 1}))
enum = dict(category='fashion beauty jewellery electronics food anchor entertainment home services kids', status='operational vacant fitout handover termination', source='plan-feb24 later-source')
check('unit enums', [f"{u['id']} {k}" for u in units for k, v in enum.items() if u[k] not in v.split()])
kinds = 'passage bridge atriumVoid steps toilet service liftCore stair escalator lobby parking ramp outdoor seating auditorium pool garden office'.split()
check('area kinds', [a['id'] for a in areas if a['kind'] not in kinds])
check('escalators have a bearing', [a['id'] for a in areas if a['kind'] == 'escalator' and 'bearing' not in a])
bad = []; bv = []; bo = []; bc = []; bp = []
for lv, L in levels.items():
    us = [u for u in units if u['level'] == lv]; out = Polygon(L['outline'])
    for i, u in enumerate(us):
        for w in us[i+1:]:
            a = P[u['id']].intersection(P[w['id']]).area
            if a > .5: bad.append(f"{u['id']} x {w['id']} {a:.1f} m2")
        for k, v in enumerate(L['voids']):
            a = P[u['id']].intersection(Polygon(v)).area
            if a > .5: bv.append(f"{u['id']} x void {k} {a:.1f} m2")
        a = P[u['id']].difference(out).area
        if a > .5: bo.append(f"{u['id']} {a:.2f} m2 outside")
        if not u['kiosk']:
            for a in areas:
                if a['level'] == lv and a['kind'] in ('passage', 'bridge', 'lobby', 'toilet', 'service', 'stair', 'office') and not (u['id'].endswith('CINEPOLIS') and a['id'] == 'TF-CINE-FOYER'):
                    x = P[u['id']].intersection(P[a['id']]).area
                    if x > 1: bp.append(f"{u['id']} x {a['id']} {x:.1f} m2")
    for c in L['columns']:
        if any(Polygon(v).buffer(-.6).contains(Point(c)) for v in L['voids'][:]): bc.append(f'{lv} {c}')
check('no unit overlaps another by > 0.5 m2', bad); check('no unit overlaps a void by > 0.5 m2', bv); check('units inside the level outline', bo)
check('non-kiosk units do not overlap circulation, cores or service by > 1 m2', bp)
nf = [u['id'] for u in units if not u['frontage'] and not u['kiosk']]
check('non-kiosk units have frontage', [i for i in nf if i not in NO_FRONTAGE]); [print('   exception', i, '-', NO_FRONTAGE.get(i)) for i in nf]
check('kiosks have frontage', [u['id'] for u in units if u['kiosk'] and not u['frontage']])
check('frontage lies on the unit edge', [u['id'] for u in units if any(P[u['id']].exterior.distance(Point(p)) > .02 for s in u['frontage'] for p in s)])
print('NOTE columns drawn inside voids:', bc)
# atrium edges: rays at n=15.8 and n=-21, the bands where every level shows the plain atrium edge (no landing or escalator notch)
print('Atrium void edges (m): west/east on n=15.8 and n=-21, north/south on e=0'); table = {}
for lv in ('UG', 'FF', 'SF', 'TF', '4F', 'RF'):
    V = unary_union([Polygon(v) for v in levels[lv]['voids']]); row = {}
    for tag, ray in dict(N=((-12, 15.8), (12, 15.8)), S=((-12, -21), (12, -21))).items():
        x = LineString(ray).intersection(V)
        if not x.is_empty: row['W'+tag], row['E'+tag] = x.bounds[0], x.bounds[2]
    x = LineString([(0, 40 if lv != 'UG' else 30), (0, -35)]).intersection(V.buffer(0)); g = [q for q in getattr(x, 'geoms', [x]) if -26 < (q.bounds[1]+q.bounds[3])/2 < 26]
    row['top'] = max(q.bounds[3] for q in g)
    if lv != 'UG': row['bottom'] = min(q.bounds[1] for q in g)
    table[lv] = row; print('  ', lv, {k: round(v, 2) for k, v in row.items()})
bad = []
for k in ('WN', 'EN', 'WS', 'ES', 'top', 'bottom'):
    v = {lv: r[k] for lv, r in table.items() if k in r}; print(f'   {k}: spread {max(v.values())-min(v.values()):.2f} m')
    if max(v.values())-min(v.values()) > .5: bad.append(f'{k} {v}')
check('atrium edges aligned within 0.5 m', bad)
# areas
def stats(us):
    r = np.array([P[u['id']].area*SQFT/u['areaSqft'] for u in us]); return r
shops = [u for u in units if not u['kiosk']]; r = stats(shops); med = np.median(r); q = np.percentile(r, [10, 25, 75, 90])
print(f'Area ratio drawn/printed, {len(r)} non-kiosk units: median {med:.3f}, p10 {q[0]:.3f}, p25 {q[1]:.3f}, p75 {q[2]:.3f}, p90 {q[3]:.3f}, within 5 % of median {np.mean(abs(r/med-1)<.05):.0%}, within 15 % {np.mean(abs(r/med-1)<.15):.0%}')
for lv in levels:
    x = stats([u for u in shops if u['level'] == lv]); print('  ', lv, len(x), f'median {np.median(x):.3f}')
o = [(u['id'], round(float(x), 2)) for u, x in zip(shops, r) if abs(x/med-1) > .15]; print('   outliers > 15 %:', o)
for i, _ in o: print('     ', i, '-', AREA_REASON.get(i, 'NO REASON RECORDED'))
print('   kiosks:', [(u['id'], round(float(x), 2)) for u, x in zip([u for u in units if u['kiosk']], stats([u for u in units if u['kiosk']]))])
hm = (P['UG-028'].area+P['LG-HM-BOH'].area)*SQFT; print(f'H&M UG + LG back of house {hm:.0f} sq ft, printed 13691: ratio {hm/13691:.3f}')
# scale
t = np.ptp(np.array(P['UG-TOASTINA'].exterior.coords), axis=0); print(f'Toastina {t[0]:.2f} x {t[1]:.2f} m; printed 39\'8" x 42\'10" = 12.09 x 13.06 m')
osm = json.load(open(ROOT/'docs/research/osm.json'))['mall']['polygon']; la = np.array(osm); w = np.ptp(la[:, 1])*111320*math.cos(math.radians(la[:, 0].mean())); h = np.ptp(la[:, 0])*110574
for lv in ('UG', 'RF'): b = np.ptp(np.array(levels[lv]['outline']), axis=0); print(f'{lv} outline {b[0]:.1f} x {b[1]:.1f} m; OSM {w:.1f} x {h:.1f} m')
print('Counts', {lv: dict(units=sum(u['level'] == lv and not u['kiosk'] for u in units), kiosks=sum(u['level'] == lv and u['kiosk'] for u in units), areas=sum(a['level'] == lv for a in areas), columns=len(levels[lv]['columns']), voids=len(levels[lv]['voids'])) for lv in levels}, 'total units', len(units))
print('RESULT', 'FAIL' if fails else 'PASS'); sys.exit(bool(fails))
