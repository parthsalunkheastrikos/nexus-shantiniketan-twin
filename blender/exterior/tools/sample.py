"""Median colour of small patches: python sample.py image "x,y x,y ..." [radius]"""
import os, sys
import cv2
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
im = cv2.imdecode(np.fromfile(os.path.join(ROOT, sys.argv[1]), np.uint8), cv2.IMREAD_COLOR)
r = int(sys.argv[3]) if len(sys.argv) > 3 else 3
for t in sys.argv[2].split():
    x, y = (int(float(v)) for v in t.split(','))
    b, g, rr = np.median(im[max(0, y - r):y + r + 1, max(0, x - r):x + r + 1].reshape(-1, 3), axis=0).astype(int)
    print(f'({x},{y}) #{rr:02x}{g:02x}{b:02x}')
