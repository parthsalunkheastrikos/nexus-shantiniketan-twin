"""Draw data/mall.json back over the plans: docs/research/digitise-<level>.png (2x) and digitise-stack.png."""
import json, sys
import cv2
import numpy as np
from shapely.geometry import Polygon
from build import Frame
from crop import ROOT, load

KIND = dict(passage=(60, 110, 170), bridge=(0, 140, 255), atriumVoid=(255, 255, 0), steps=(80, 170, 60), toilet=(200, 120, 60), service=(130, 130, 130), liftCore=(0, 0, 220),
            stair=(200, 0, 200), escalator=(0, 200, 255), lobby=(180, 130, 0), parking=(200, 200, 90), ramp=(150, 200, 60), outdoor=(60, 200, 120), seating=(80, 220, 80),
            auditorium=(140, 60, 160), pool=(255, 120, 0), garden=(40, 160, 40), office=(160, 90, 90))
UNIT = dict(operational=(60, 200, 250), termination=(40, 40, 255), vacant=(255, 170, 90), fitout=(220, 90, 160), handover=(0, 230, 230))
Z = 2


def main(only=None, z=Z, crop=None, out=None, fill=.33):
    m = json.load(open(ROOT/'data/mall.json', encoding='utf-8')); reg = json.load(open(ROOT/'docs/research/digitise-registration.json'))
    for lv in m['levels']:
        L = lv['id']
        if only and L not in only: continue
        F = Frame(reg[L]); im = cv2.resize(load(L), None, fx=z, fy=z, interpolation=cv2.INTER_CUBIC)
        P = lambda c: np.round((np.array([F.px(q) for q in c])*z+z/2)*16).astype(np.int32)     # 1/16 px precision
        ov = im.copy(); us = [u for u in m['units'] if u['level'] == L]; ars = [a for a in m['areas'] if a['level'] == L]
        for a in ars: cv2.fillPoly(ov, [P(a['polygon'])], KIND[a['kind']], cv2.LINE_AA, 4)
        for u in us: cv2.fillPoly(ov, [P(u['polygon'])], UNIT[u['status']], cv2.LINE_AA, 4)
        im = cv2.addWeighted(ov, fill, im, 1-fill, 0)
        for a in ars: cv2.polylines(im, [P(a['polygon'])], True, tuple(int(c*.7) for c in KIND[a['kind']]), 1, cv2.LINE_AA, 4)
        for u in us: cv2.polylines(im, [P(u['polygon'])], True, (200, 0, 0), 1, cv2.LINE_AA, 4)
        for u in us:
            for s in u['frontage']: cv2.polylines(im, [P(s)], False, (0, 150, 0), 3, cv2.LINE_AA, 4)
        for w in lv['walls']: cv2.polylines(im, [P(w)], False, (0, 0, 0), 2, cv2.LINE_AA, 4)
        cv2.polylines(im, [P(lv['outline'])], True, (0, 0, 255), 1, cv2.LINE_AA, 4)
        for v in lv['voids']: cv2.polylines(im, [P(v)], True, (255, 0, 255), 2, cv2.LINE_AA, 4)
        for c in lv['columns']:
            h = .45; cv2.polylines(im, [P([(c[0]-h, c[1]-h), (c[0]+h, c[1]-h), (c[0]+h, c[1]+h), (c[0]-h, c[1]+h)])], True, (0, 90, 0), 1, cv2.LINE_AA, 4)
        for x, big in [(a, 0) for a in ars]+[(u, 1) for u in us]:
            q = Polygon(x['polygon']).representative_point(); X, Y = (np.array(F.px((q.x, q.y)))*z).astype(int); t = x['id'].split('-', 1)[1]; s = (.42 if big else .3)*z/2
            w = cv2.getTextSize(t, 0, s, 1)[0][0]
            cv2.putText(im, t, (X-w//2, Y), 0, s, (255, 255, 255), 3, cv2.LINE_AA); cv2.putText(im, t, (X-w//2, Y), 0, s, (120, 0, 0) if big else (60, 60, 60), 1, cv2.LINE_AA)
        x0, y0, x1, y1 = crop or (80, 95, 1120, 845)
        cv2.imwrite(str(out or ROOT/f'docs/research/digitise-{L}.png'), im[y0*z:y1*z, x0*z:x1*z])


def stack():
    m = json.load(open(ROOT/'data/mall.json', encoding='utf-8')); s = 11
    col = dict(LG=(120, 120, 120), UG=(0, 0, 220), FF=(0, 150, 0), SF=(220, 0, 0), TF=(0, 140, 255), **{'4F': (200, 0, 200), 'RF': (150, 150, 0)})
    im = np.full((112*s, 158*s, 3), 255, np.uint8); P = lambda c: np.round((np.array(c)*[1, -1]+[90, 53])*s*16).astype(np.int32)
    for k, lv in enumerate(m['levels']):
        c = col[lv['id']]
        cv2.polylines(im, [P(lv['outline'])], True, c, 2, cv2.LINE_AA, 4)
        for v in lv['voids']: cv2.polylines(im, [P(v)], True, c, 2, cv2.LINE_AA, 4)
        for q in lv['columns']: x, y = P([q])[0]; cv2.circle(im, (x, y), (3+k)*16, c, 1, cv2.LINE_AA, 4)
        cv2.putText(im, lv['id'], (20, 40+34*k), 0, 1, c, 2, cv2.LINE_AA)
    x, y = P([(0, 0)])[0]//16; cv2.drawMarker(im, (int(x), int(y)), (0, 0, 0), cv2.MARKER_CROSS, 30, 2)
    cv2.line(im, (20, 1200), (20+10*s, 1200), (0, 0, 0), 3); cv2.putText(im, '10 m', (20, 1190), 0, .7, (0, 0, 0), 2)
    cv2.imwrite(str(ROOT/'docs/research/digitise-stack.png'), im)


if __name__ == '__main__':
    main(sys.argv[1:] or None); stack()
