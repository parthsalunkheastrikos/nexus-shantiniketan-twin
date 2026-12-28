"""Shape the Kannada wordmark with ImageMagick (raqm/HarfBuzz) and trace it to polygons, because Blender text does not
form Kannada conjuncts. Writes blender/exterior/kannada.json: {line: [[outer, hole...], ...]} in em units, y up."""
import json, os, subprocess
import cv2
import numpy as np

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.join(HERE, '..', 'previews', 'exterior', 'work')
S = 600
out, rows = {}, []
for k, t in (('nexus', 'ನೆಕ್ಸಸ್'), ('shantiniketan', 'ಶಾಂತಿನಿಕೇತನ್')):
    txt, png = os.path.join(WORK, f'kn_{k}.txt'), os.path.join(WORK, f'kn_{k}.png')
    open(txt, 'w', encoding='utf-8', newline='').write(t)
    subprocess.run(['magick', '-background', 'black', '-fill', 'white', '-stroke', 'white', '-strokewidth', '14', '-font', 'C:/Windows/Fonts/Nirmala.ttc',
                    '-define', 'type:features=', '-pointsize', str(S), '-bordercolor', 'black', 'label:@' + txt, '-border', '40', '-colorspace', 'Gray', '-depth', '8', png], check=True)
    im = cv2.imdecode(np.fromfile(png, np.uint8), cv2.IMREAD_GRAYSCALE)
    cs, h = cv2.findContours((im > 127).astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    x0 = min(c[:, 0, 0].min() for c in cs)
    # baseline: the bottom of the first letter (both words start with a letter that sits on the baseline)
    first = min(cs, key=lambda c: c[:, 0, 0].min())
    base = first[:, 0, 1].max()
    fix = lambda c: [((float(p[0]) - x0) / S, (base - float(p[1])) / S) for p in cv2.approxPolyDP(c, 2.0, True)[:, 0]]
    polys = []
    for i, c in enumerate(cs):
        if h[0][i][3] >= 0 or cv2.contourArea(c) < 80:
            continue
        g, j = [fix(c)], h[0][i][2]
        while j >= 0:
            if cv2.contourArea(cs[j]) > 80:
                g.append(fix(cs[j]))
            j = h[0][j][0]
        polys.append(g)
    out[k] = polys
    print(k, im.shape, len(polys), 'shapes', sum(len(l) for g in polys for l in g), 'points, width', round(max(p[0] for g in polys for p in g[0]), 2))
    r = np.zeros((260, 1100), np.uint8); q = cv2.resize(im, None, fx=260 / im.shape[0], fy=260 / im.shape[0])[:, :1100]; r[:, :q.shape[1]] = q
    rows.append(r)
json.dump(out, open(os.path.join(HERE, 'kannada.json'), 'w'))
cv2.imencode('.png', np.vstack(rows))[1].tofile(os.path.join(WORK, 'kn.png'))
