"""Contact sheet of painted cells: python blender/rooms/tools/cells.py -> previews/rooms/work/cells.png"""
import os
import sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
import paint as P   # noqa: E402

L = [P.wood(256, 64), P.brick(256, 128), P.tiles(128, 128), P.cubes(256, 96), P.fascia(256, 96, '#f0641e', '#e04a12', 'sun'), P.fascia(256, 96, '#4a1f4f', '#33123a', 'petals'),
     P.menu(320, 80), P.menu(320, 80, '#efe9dc', '#c8352b', 3), P.fridge(128, 192), P.shelf(256, 192), P.shelf(256, 192, 'books', 5), P.shelf(256, 192, 'toys', 4),
     P.shelf(256, 192, 'bottles', 4), P.clothes(256, 128), P.clothes(256, 128, 5), P.folded(192, 192), P.poster(96, 144, '#1f3a5f', '#d9622f'), P.arcade(128, 96),
     P.arcade(128, 96, 2), P.plush(192, 128), P.fruit(128, 128, '#e2572b', '#f0a030'), P.carpet(192, 192), P.lattice(96, 192), P.ledwall(384, 96),
     P.counter_glow(384, 96), P.mosaic(256, 96), P.board(96, 144), P.equipment(256, 96), P.net(96, 96), P.balls(128, 128)]
for f in (P.img_gold_fringe, P.img_cinema):
    a, al = f()
    L.append((a * (1 if al is None else al[..., None]), 0))
W = 1300
x = y = r = 0
S = np.zeros((2400, W, 3))
for a, g in L:
    h, w = a.shape[:2]
    if x + w > W:
        x, y, r = 0, y + r + 4, 0
    S[y:y + h, x:x + w] = np.clip(a, 0, 1)
    x += w + 4
    r = max(r, h)
Image.fromarray((S[:y + r] * 255).astype(np.uint8)).save(os.path.join(HERE, '..', '..', 'previews', 'rooms', 'work', 'cells.png'))
