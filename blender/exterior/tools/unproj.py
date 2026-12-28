"""Pixel -> facade coordinates with the solved cameras.
python unproj.py VIEW PLANE d "x,y x,y ..." [VIEW PLANE d "..."]...
PLANE: S | E | N | W | Z<height> (horizontal plane) | X<e> | Y<n>
S prints (e, z), E (n, z), N (e, z), W (n on e=-67.7, z), Z (e, n)."""
import json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from solve import rot, S0, SN
R = json.load(open(os.path.join(os.path.dirname(HERE), 'solved.json')))


def ray(view, x, y):
    c = R['cams'][view]; W, H = c['size']
    q = np.array([(x - W / 2 - c['cx'] * W) / (c['f'] * W), -(y - H / 2 - c['cy'] * W) / (c['f'] * W)])
    r = q
    for _ in range(8):
        r = q / (1 + c['k1'] * (r @ r))
    M = rot(c['yaw'], c['pitch'], c['roll'])
    return np.array([c['x'], c['y'], c['z']]), r[0] * M[0] + r[1] * M[1] + M[2]


def hit(view, x, y, pl, d=0.0):
    o, v = ray(view, x, y); st = R['struct']
    if pl == 'S':
        n = np.array([SN[0], SN[1], 0]); p0 = np.array([0, S0, 0]) + n * d
    elif pl == 'E':
        n = np.array([1, 0, 0]); p0 = np.array([st['xE'] + d, 0, 0])
    elif pl == 'N':
        n = np.array([0, 1, 0]); p0 = np.array([0, st['yN'] + d, 0])
    elif pl == 'W':
        n = np.array([1, 0, 0]); p0 = np.array([-67.7 - d, 0, 0])
    elif pl[0] == 'Z':
        n = np.array([0, 0, 1]); p0 = np.array([0, 0, float(pl[1:])])
    elif pl[0] == 'X':
        n = np.array([1, 0, 0]); p0 = np.array([float(pl[1:]), 0, 0])
    elif pl[0] == 'Y':
        n = np.array([0, 1, 0]); p0 = np.array([0, float(pl[1:]), 0])
    t = n @ (p0 - o) / (n @ v)
    p = o + v * t
    if pl == 'S':
        return p[0] - SN[0] * d, p[2]
    return (p[1], p[2]) if pl[0] in 'EWX' else (p[0], p[2]) if pl[0] in 'NY' else (p[0], p[1])


if __name__ == '__main__':
    a = sys.argv[1:]
    i = 0
    while i < len(a):
        view, pl = a[i:i + 2]; i += 2
        d = '0'
        if ',' not in a[i]:
            d = a[i]; i += 1
        pts = a[i]; i += 1
        out = []
        for t in pts.split():
            x, y = map(float, t.split(','))
            u, w = hit(view, x, y, pl, float(d))
            out.append(f'({x:g},{y:g})->({u:.1f}, {w:.1f})')
        print(view, pl, d, '  '.join(out))
