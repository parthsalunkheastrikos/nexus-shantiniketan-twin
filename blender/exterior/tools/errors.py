"""Reprojection error of the model AS BUILT, per photo, in pixels and metres.

Takes the landmark picks, replaces the solved wall planes and projections by the constants used in building.py, projects
them with the solved cameras and compares with the picked pixels. Metres = pixel error x distance / focal length, i.e. in a
plane facing the camera. 'main' = building corners, roof line at corners, portal, canopy outline; 'panel' = the rest.
Landmarks whose variable was only seen in ONE photo fit by construction, so they are left out of the 'shared' column.
Writes blender/exterior/errors.json."""
import json, os, re, sys
from collections import Counter, defaultdict
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import picks
from solve import project, world, CN
EXT = os.path.dirname(HERE)
R = json.load(open(os.path.join(EXT, 'solved.json')))
src = open(os.path.join(EXT, 'building.py'), encoding='utf-8').read()
m = re.search(r'^dA, dL, dB, dC, dD, dK, dBox, dP = (.+)$', src, re.M)
dA, dL, dB, dC, dD, dK, dBox, dP = (float(x) for x in m.group(1).split(','))
xe, yn = (float(x) for x in re.search(r'^XE, YN = ([\d.]+), ([\d.]+)', src, re.M).groups())
B = dict(R['struct'], xE=xe, xSE=xe, yN=yn, dA=dA, dL=dL, dB=dB, dC=dC, dD=dD, dK=dK, dA1=dBox, dA2=dA + .16, dP=dP)
B['Aw'] = -67.72
seen = defaultdict(set)
for v, O in picks.OBS.items():
    for o in O:
        if isinstance(o[3], str):
            seen[o[3]].add(v)
MAIN = {'Aw', 'Pw', 'Pe', 'M5', 'M6', 'M7'}
out = {}
print(f"{'view':7s} {'n':>3s} | {'main rms':>8s} {'max':>5s} | {'panel rms':>9s} {'median':>6s} {'max':>5s} {'<1 m':>5s} | {'shared rms':>10s} | {'px rms':>6s}")
for v in ('ext01', 'ext02', 'ext03', 'ext04', 'ext05', 'ext06', 'ext08', 'ext10', 'ext12', 'ext13'):
    c = [R['cams'][v][k] for k in CN]; W, H = R['cams'][v]['size']
    O = [o for o in picks.OBS[v] if not (o[2] == 'P' and o[3][1] > 80) and o[3] not in ('sa', 'sb')]
    P = np.array([world(o[2:], lambda k: B[k]) for o in O])
    q, dep = project(P, c, W, H)
    t = np.array([[np.nan if x is None else x for x in o[:2]] for o in O], float)
    e = np.where(np.isnan(t), 0, q - t); d = np.linalg.norm(e, axis=1); em = d * dep / (c[6] * W)
    main = np.array([o[2] in ('SE', 'NE', 'P') or o[3] in MAIN for o in O])
    shared = np.array([o[2] in ('SE', 'NE', 'P') or (isinstance(o[3], str) and len(seen[o[3]]) > 1) for o in O])
    rms = lambda a: float((a ** 2).mean() ** .5) if len(a) else float('nan')
    r = dict(n=len(O), main_rms=rms(em[main]), main_max=float(em[main].max()), panel_rms=rms(em[~main]), panel_median=float(np.median(em[~main])), panel_max=float(em[~main].max()),
             panel_within_1m=float((em[~main] < 1).mean()), shared_rms=rms(em[shared]), px_rms=rms(d))
    r['worst'] = [[round(float(em[i]), 2), str(O[i][2:])] for i in np.argsort(-em)[:4]]
    out[v] = {k: round(x, 3) if isinstance(x, float) else x for k, x in r.items()}
    print(f"{v:7s} {len(O):3d} | {r['main_rms']:8.2f} {r['main_max']:5.2f} | {r['panel_rms']:9.2f} {r['panel_median']:6.2f} {r['panel_max']:5.2f} {r['panel_within_1m'] * 100:4.0f}% | {r['shared_rms']:10.2f} | {r['px_rms']:6.1f}")
    print('        worst:', r['worst'][:3])
json.dump(out, open(os.path.join(EXT, 'errors.json'), 'w'), indent=1)
