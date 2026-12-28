"""Zoomed crops of the floor plans, for reading furniture, seat rows and parking bays. Output: previews/rooms/work/."""
import os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
SRC = os.path.join(ROOT, 'refs', 'plans')
OUT = os.path.join(ROOT, 'blender', 'previews', 'rooms', 'work')
os.makedirs(OUT, exist_ok=True)

CROPS = {
    'tf_hall': ('THIRD-FLOOR.jpg', (290, 140, 660, 480)),
    'tf_raised': ('THIRD-FLOOR.jpg', (290, 440, 660, 720)),
    'tf_cine_s': ('THIRD-FLOOR.jpg', (750, 420, 1060, 840)),
    'tf_cine_n': ('THIRD-FLOOR.jpg', (750, 140, 1060, 480)),
    '4f_cine_n': ('FOURTH-FLOOR.jpg', (740, 150, 1060, 480)),
    '4f_cine_s': ('FOURTH-FLOOR.jpg', (740, 440, 1060, 840)),
    'tf_park': ('THIRD-FLOOR.jpg', (90, 100, 430, 480)),
    'lg_park': ('LOWER-GROUND-FLOOR.jpg', (90, 140, 430, 500)),
    '4f_book': ('FOURTH-FLOOR.jpg', (230, 480, 560, 680)),
}
for name, (f, b) in CROPS.items():
    im = Image.open(os.path.join(SRC, f)).convert('RGB').crop(b)
    im.resize((im.width * 3, im.height * 3), Image.LANCZOS).save(os.path.join(OUT, name + '.png'))
    print(name)
