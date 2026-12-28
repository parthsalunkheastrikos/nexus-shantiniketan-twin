"""Shape Kannada sign text with ImageMagick (HarfBuzz) and trace it to polygons, since Blender text does not form conjuncts.
python blender/trace_kannada.py -> blender/lib/kannada.json {key: [[outer, hole...], ...]} in em units, y up."""
import json, os, subprocess, tempfile
import cv2
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
T = tempfile.gettempdir()
S, out, prev = 500, {}, []
for k, t in (('fox', 'ಫಾಕ್ಸ್ ಇನ್ ದ ಫೀಲ್ಡ್'), ('cinepolis', 'ಸಿನೆಪೊಲಿಸ್')):
    txt, png = os.path.join(T, k + '.txt'), os.path.join(T, k + '.png')
    open(txt, 'w', encoding='utf-8', newline='').write(t)
    subprocess.run(['magick', '-background', 'black', '-fill', 'white', '-stroke', 'white', '-strokewidth', '8', '-font', 'C:/Windows/Fonts/Nirmala.ttc',
                    '-pointsize', str(S), '-bordercolor', 'black', 'label:@' + txt, '-border', '40', '-colorspace', 'Gray', '-depth', '8', png], check=True)
    im = cv2.imdecode(np.fromfile(png, np.uint8), cv2.IMREAD_GRAYSCALE)
    prev.append(cv2.resize(im, (1200, 260)))
    cs, h = cv2.findContours((im > 127).astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    x0, x1 = min(c[:, 0, 0].min() for c in cs), max(c[:, 0, 0].max() for c in cs)
    y0, y1 = min(c[:, 0, 1].min() for c in cs), max(c[:, 0, 1].max() for c in cs)
    fix = lambda c: [[round((float(p[0]) - x0) / S, 4), round((y1 - float(p[1])) / S, 4)] for p in cv2.approxPolyDP(c, 2.2, True)[:, 0]]
    polys = []
    for i, c in enumerate(cs):
        if h[0][i][3] >= 0 or cv2.contourArea(c) < 60:
            continue
        g, j = [fix(c)], h[0][i][2]
        while j >= 0:
            if cv2.contourArea(cs[j]) > 60:
                g.append(fix(cs[j]))
            j = h[0][j][0]
        polys.append(g)
    out[k] = polys
    print(k, len(polys), 'shapes', sum(len(l) for g in polys for l in g), 'pts, em size', round((x1 - x0) / S, 2), round((y1 - y0) / S, 2))
json.dump(out, open(os.path.join(HERE, 'lib', 'kannada.json'), 'w'))
cv2.imencode('.png', np.vstack(prev))[1].tofile(os.path.join(T, 'kn_prev.png'))
print(T)
