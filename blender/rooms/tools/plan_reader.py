"""Reads drawn furniture off the plans in mall metres. Results are frozen into blender/rooms/plan_data.json.
   python blender/rooms/tools/plan_reader.py            tables (TF, red diamonds) -> plan_data.json
   python blender/rooms/tools/plan_reader.py deck LG    rectified crop of a parking deck -> previews/rooms/work/deck_<L>.png"""
import json
import math
import os
import sys
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
WORK = os.path.join(ROOT, 'blender', 'previews', 'rooms', 'work')
SHEET = dict(LG='LOWER-GROUND', UG='UPPER-GROUND', FF='FIRST', SF='SECOND', TF='THIRD', **{'4F': 'FOURTH'})
REG = json.load(open(os.path.join(ROOT, 'docs', 'research', 'digitise-registration.json'), encoding='utf-8'))
# deck frame: origin at the south end of the west edge, V along the bays (north), W towards the mall (east)
O = np.array([-85.5, 3.21])
V = np.array([-75.43, 51.78]) - O
LEN = float(np.linalg.norm(V))
V = V / LEN
W = np.array([V[1], -V[0]])


def sheet(level):
    return np.array(Image.open(os.path.join(ROOT, 'refs', 'plans', SHEET[level] + '-FLOOR.jpg')).convert('RGB')).astype(float)


def to_m(level, x, y):
    r = REG[level]
    return (x - r['x0']) / r['scale'] - r['e0'], r['n0'] - (y - r['y0']) / r['scale']


def to_px(level, e, n):
    r = REG[level]
    return (e + r['e0']) * r['scale'] + r['x0'], (r['n0'] - n) * r['scale'] + r['y0']


def blobs(mask, least=12):
    seen, out = np.zeros_like(mask), []
    for y, x in zip(*np.nonzero(mask)):
        if seen[y, x]:
            continue
        seen[y, x] = True
        stack, pts = [(y, x)], []
        while stack:
            a, b = stack.pop()
            pts.append((b, a))
            for c in range(a - 1, a + 2):
                for d in range(b - 1, b + 2):
                    if 0 <= c < mask.shape[0] and 0 <= d < mask.shape[1] and mask[c, d] and not seen[c, d]:
                        seen[c, d] = True
                        stack.append((c, d))
        if len(pts) > least:
            out.append(np.mean(pts, axis=0))
    return out


def tables():
    im = sheet('TF')
    m = (im[..., 0] > 170) & (im[..., 1] < 60) & (im[..., 2] < 60)
    m[:470] = m[720:] = False
    m[:, :300] = m[:, 660:] = False
    return [[round(float(v), 2) for v in to_m('TF', x + .5, y + .5)] for x, y in blobs(m)]


def deck(level, k=14):
    im = sheet(level)
    w, h = int(38 * k), int(LEN * k)
    out = np.zeros((h, w, 3))
    q, t = np.meshgrid((np.arange(w) + .5) / k - 1, (np.arange(h) + .5) / k)
    P = O + V * t[..., None] + W * q[..., None]
    x, y = to_px(level, P[..., 0], P[..., 1])
    x, y = np.clip(x - .5, 0, im.shape[1] - 2), np.clip(y - .5, 0, im.shape[0] - 2)
    i, j = y.astype(int), x.astype(int)
    fy, fx = (y - i)[..., None], (x - j)[..., None]
    out = im[i, j] * (1 - fy) * (1 - fx) + im[i + 1, j] * fy * (1 - fx) + im[i, j + 1] * (1 - fy) * fx + im[i + 1, j + 1] * fy * fx
    return out[::-1], k                    # north at the top


if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == 'deck':
        a, k = deck(sys.argv[2])
        g = a.mean(2)
        g = np.clip(255 - (g.max() - g) * 2.2, 0, 255)
        for m in range(0, int(LEN), 5):
            g[max(0, g.shape[0] - 1 - m * k), :12] = 0
        for m in range(0, 38, 5):
            g[-10:, m * k] = 0
        Image.fromarray(g.astype(np.uint8)).save(os.path.join(WORK, f'deck_{sys.argv[2]}.png'))
        print('len', LEN, 'heading', math.degrees(math.atan2(V[1], V[0])))
    else:
        d = dict(note='Centres of the red table diamonds on the TF plan, [e, n] metres', tables_TF=tables())
        json.dump(d, open(os.path.join(ROOT, 'blender', 'rooms', 'plan_data.json'), 'w'), indent=0)
        print(len(d['tables_TF']), 'tables')
