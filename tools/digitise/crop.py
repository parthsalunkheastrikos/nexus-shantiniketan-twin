"""Enlarged plan crop with pixel rulers: crop.py LEVEL x0 y0 x1 y1 [scale] [out.png]"""
import sys, cv2, numpy as np
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
PLAN = {'LG':'LOWER-GROUND','UG':'UPPER-GROUND','FF':'FIRST','SF':'SECOND','TF':'THIRD','4F':'FOURTH','RF':'TERRACE'}
def load(level):
    return cv2.imdecode(np.fromfile(str(ROOT/'refs'/'plans'/f'{PLAN[level]}-FLOOR.jpg'), np.uint8), cv2.IMREAD_COLOR)
def crop(level, x0, y0, x1, y1, s=5, img=None):
    im = load(level) if img is None else img
    c = cv2.resize(im[y0:y1, x0:x1], None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
    m = 34
    out = np.full((c.shape[0]+m, c.shape[1]+m, 3), 255, np.uint8); out[m:, m:] = c
    for x in range(-(-x0//10)*10, x1, 10):
        X = m+(x-x0)*s; big = x % 50 == 0
        ov = out[m:, X].astype(int); out[m:, X] = (ov*(.45 if big else .75)+np.array([200,120,0])*(.55 if big else .25)).astype(np.uint8)
        cv2.putText(out, str(x), (X-12, 24 if x % 20 else 12), 0, .38, (0,0,200), 1, cv2.LINE_AA)
    for y in range(-(-y0//10)*10, y1, 10):
        Y = m+(y-y0)*s; big = y % 50 == 0
        ov = out[Y, m:].astype(int); out[Y, m:] = (ov*(.45 if big else .75)+np.array([200,120,0])*(.55 if big else .25)).astype(np.uint8)
        cv2.putText(out, str(y), (2, Y+4), 0, .38, (0,0,200), 1, cv2.LINE_AA)
    return out
if __name__ == '__main__':
    lv, *r = sys.argv[1:]; b = list(map(int, r[:4])); s = int(r[4]) if len(r) > 4 else 5
    cv2.imwrite(r[5] if len(r) > 5 else f'crop_{lv}.png', crop(lv, *b, s))
