"""Register every plan to one metric frame with the structural column grid.

The mall stands on a regular 8.4 m (E-W) x 10.8 m (N-S) column grid. For each sheet we locate the drawn column
squares near a first-guess grid and solve  px = s*8.4*i + x0,  py = s*10.8*j + y0  by least squares.
One scale per sheet (isotropic); sx and sy are also fitted separately as a check.
"""
import json, cv2, numpy as np
from crop import load, PLAN, ROOT
BAY_E, BAY_N = 8.4, 10.8
# first guess read off ruled crops: x of column line i=0, y of row j=0, column pitch (px)
GUESS = {'LG': (252, 187, 54.4), 'UG': (237.5, 157.4, 53.9), 'FF': (255.3, 166, 56.2), 'SF': (236.6, 142, 57.86),
         'TF': (239.3, 146, 58.0), '4F': (246, 156, 56.75), 'RF': (246, 156, 56.75)}
# independent check: centre of the round car ramp, read by hand (not used in the fit)
RAMP = {'LG': (187, 557), 'UG': (172.7, 523.5), 'FF': (188.7, 549), 'SF': (167.5, 535.5), 'TF': (169.5, 540.5), '4F': (177.5, 542.5), 'RF': (178, 541.5)}
ORIGIN_FF_PX = (706.0, 483.0)   # atrium N-S axis x E-W passage axis on the First Floor plan
U = 8                           # supersampling for sub-pixel search

def detect(lv):
    im = cv2.GaussianBlur(load(lv), (0, 0), .6)
    lab = cv2.cvtColor(cv2.resize(im, None, fx=U, fy=U, interpolation=cv2.INTER_CUBIC), cv2.COLOR_BGR2LAB).astype(np.float32)
    x0, y0, p = GUESS[lv]; q = p*BAY_N/BAY_E; H = round(p/BAY_E*.9*U/2); R = 5*U; out = []
    for i in range(15):
        for j in range(1, 9):
            X, Y = int((x0+i*p)*U+U/2), int((y0+j*q)*U+U/2)
            if Y > 830*U: continue
            w = lab[Y-R-3*H:Y+R+3*H, X-R-3*H:X+R+3*H]
            gx = np.abs(cv2.Sobel(w, cv2.CV_32F, 1, 0, ksize=5)).sum(2); gy = np.abs(cv2.Sobel(w, cv2.CV_32F, 0, 1, ksize=5)).sum(2)
            gx = np.minimum(gx, np.percentile(gx, 98)); gy = np.minimum(gy, np.percentile(gy, 98)); best = (-1,)
            for h in range(H-5, H+6):           # score = weakest of the four sides of a (2h+1) square
                cs, rs = cv2.boxFilter(gx, -1, (1, 2*h+1)), cv2.boxFilter(gy, -1, (2*h+1, 1))
                s = np.minimum.reduce([np.roll(cs, -h, 1), np.roll(cs, h, 1), np.roll(rs, -h, 0), np.roll(rs, h, 0)])
                c = s[3*H:3*H+2*R, 3*H:3*H+2*R]; iy, ix = np.unravel_index(c.argmax(), c.shape)
                if c.max() > best[0]: best = (c.max(), (X+ix-R-U/2+.5)/U, (Y+iy-R-U/2+.5)/U, 2*h/U)
            out.append((i, j, best[1], best[2], best[0], best[3]))
    return np.array(out)

def solve(r):
    ok = r[:, 4] > np.percentile(r[:, 4], 35)
    for _ in range(12):
        a = r[ok]; n = len(a); A = np.zeros((2*n, 3)); b = np.r_[a[:, 2], a[:, 3]]
        A[:n, 0], A[:n, 1], A[n:, 0], A[n:, 2] = BAY_E*a[:, 0], 1, BAY_N*a[:, 1], 1
        s = np.linalg.lstsq(A, b, rcond=None)[0]
        ex, ey = r[:, 2]-(s[0]*BAY_E*r[:, 0]+s[1]), r[:, 3]-(s[0]*BAY_N*r[:, 1]+s[2])
        ok = (np.hypot(ex, ey) < 1.2) & (r[:, 4] > np.percentile(r[:, 4], 25))
    return s, ok, ex, ey

def run():
    res = {}
    for lv in PLAN:
        r = detect(lv); s, ok, ex, ey = solve(r)
        res[lv] = dict(scale=float(s[0]), x0=float(s[1]), y0=float(s[2]), n=int(ok.sum()),
            rmsPx=float(np.sqrt((ex[ok]**2+ey[ok]**2).mean())), maxPx=float(np.hypot(ex, ey)[ok].max()),
            scaleX=float(np.polyfit(r[ok, 0]*BAY_E, r[ok, 2], 1)[0]), scaleY=float(np.polyfit(r[ok, 1]*BAY_N, r[ok, 3], 1)[0]),
            nodes=[[int(a), int(b)] for a, b in r[ok][:, :2]])
        res[lv]['rmsM'] = res[lv]['rmsPx']/res[lv]['scale']
    f = res['FF']; E0, N0 = (ORIGIN_FF_PX[0]-f['x0'])/f['scale'], (ORIGIN_FF_PX[1]-f['y0'])/f['scale']
    for lv, t in res.items():
        t['e0'], t['n0'] = E0, N0
        x, y = RAMP[lv]; t['rampCentre'] = [(x-t['x0'])/t['scale']-E0, N0-(y-t['y0'])/t['scale']]
    json.dump(res, open(ROOT/'docs/research/digitise-registration.json', 'w'), indent=1)
    return res
if __name__ == '__main__':
    for lv, t in run().items():
        print(lv, *(f'{k}={t[k]:.4f}' for k in ('scale', 'scaleX', 'scaleY', 'rmsPx', 'rmsM', 'maxPx')), 'n', t['n'], 'ramp', np.round(t['rampCentre'], 2))
