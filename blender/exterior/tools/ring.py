"""Fit the cooling-tower enclosure (horizontal circle) to its rim in ext04."""
import numpy as np
from unproj import hit
# rim points; the last four are the extremes seen in refs/official/exterior4.jpg (same photo, taller crop)
P = [(757, 378), (795, 367), (833, 367), (878, 374), (922, 388), (968, 404), (1010, 421), (1047, 437), (662, 438), (1070, 470), (804.6, 356 + 8), (940, 524)]
for z in (-1, 0, 1, 1.5, 2, 2.5, 3, 4):
    q = np.array([hit('ext04', x, y, f'Z{z}') for x, y in P])
    A = np.c_[2 * q, np.ones(len(q))]
    s = np.linalg.lstsq(A, (q ** 2).sum(1), rcond=None)[0]
    r = (s[2] + s[0] ** 2 + s[1] ** 2) ** .5
    e = np.hypot(*(q - s[:2]).T) - r
    print(z, 'centre', s[:2].round(1), 'r', round(r, 2), 'rms', round(float((e ** 2).mean() ** .5), 2), e.round(1))
