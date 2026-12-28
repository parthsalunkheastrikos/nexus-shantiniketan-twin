"""Measuring aid: enlarged crop of a reference with a labelled grid.
plan:  python crop.py plan UG e0 n0 e1 n1 scale out [grid]     grid in metres (world e,n)
photo: python crop.py photo path x0 y0 x1 y1 scale out [grid]  grid in source pixels"""
import json, os, sys
import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
OUT = os.path.join(ROOT, 'blender', 'previews', 'exterior', 'work')
PLAN = dict(LG='LOWER-GROUND', UG='UPPER-GROUND', FF='FIRST', SF='SECOND', TF='THIRD', RF='TERRACE')
PLAN['4F'] = 'FOURTH'


def imread(p):
    return cv2.imdecode(np.fromfile(p, np.uint8), cv2.IMREAD_COLOR)


def imwrite(p, im):
    cv2.imencode(os.path.splitext(p)[1], im)[1].tofile(p)


def grid(im, xs, ys, fx, fy, col=(255, 0, 255)):
    for v in xs:
        x = int(round(fx(v))); cv2.line(im, (x, 0), (x, im.shape[0]), col, 1)
        cv2.putText(im, f'{v:g}', (x + 2, 12), 0, .42, (0, 0, 255), 1, cv2.LINE_AA)
    for v in ys:
        y = int(round(fy(v))); cv2.line(im, (0, y), (im.shape[1], y), col, 1)
        cv2.putText(im, f'{v:g}', (2, y - 3), 0, .42, (0, 0, 255), 1, cv2.LINE_AA)


def main(a):
    if a[0] == 'plan':
        r = json.load(open(os.path.join(ROOT, 'docs/research/digitise-registration.json')))[a[1]]
        im = imread(os.path.join(ROOT, 'refs/plans', PLAN[a[1]] + '-FLOOR.jpg'))
        e0, n0, e1, n1, sc = map(float, a[2:7]); g = float(a[8]) if len(a) > 8 else 5
        X = lambda e: (e + r['e0']) * r['scale'] + r['x0']
        Y = lambda n: (r['n0'] - n) * r['scale'] + r['y0']
        x0, x1, y0, y1 = int(X(e0)), int(X(e1)), int(Y(n1)), int(Y(n0))
        x0, y0 = max(0, x0), max(0, y0)
        c = cv2.resize(im[y0:y1, x0:x1], None, fx=sc, fy=sc, interpolation=cv2.INTER_CUBIC)
        grid(c, np.arange(np.ceil(e0 / g) * g, e1, g), np.arange(np.ceil(n0 / g) * g, n1, g),
             lambda e: (X(e) - x0) * sc, lambda n: (Y(n) - y0) * sc)
    else:
        im = imread(os.path.join(ROOT, a[1]))
        x0, y0, x1, y1 = map(int, a[2:6]); sc = float(a[6]); g = float(a[8]) if len(a) > 8 else 20
        c = cv2.resize(im[y0:y1, x0:x1], None, fx=sc, fy=sc, interpolation=cv2.INTER_CUBIC)
        grid(c, np.arange(np.ceil(x0 / g) * g, x1, g), np.arange(np.ceil(y0 / g) * g, y1, g),
             lambda v: (v - x0) * sc, lambda v: (v - y0) * sc, (200, 200, 0))
    imwrite(os.path.join(OUT, a[7]), c)
    print(c.shape)


main(sys.argv[1:])
