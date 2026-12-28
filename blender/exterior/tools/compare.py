"""Photo | render side by side plus a 50% overlay, made with ImageMagick.
python compare.py round view [view...]  -> blender/previews/exterior/<view>_r<round>.jpg"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import picks
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
OUT = os.path.join(ROOT, 'blender', 'previews', 'exterior')


def one(v):
    c = picks.CAMS[v]; W, H = c['size']
    r = f'C:/dev/tmp/nx/r_{v}.png'
    w = max(900, min(W, 1125)); h = round(w * H / W)
    src = os.path.join(ROOT, c['path'])
    crop = ['-gravity', 'center', '-crop', f'{W}x{H}+0+0', '+repage'] if v == 'ext02' else []
    dst = os.path.join(OUT, f'{v}_r{sys.argv[1]}.jpg')
    ph, re_ = f'C:/dev/tmp/nx/c_{v}_p.png', f'C:/dev/tmp/nx/c_{v}_r.png'
    subprocess.run(['magick', src, *crop, '-resize', f'{w}x{h}!', ph], check=True)
    subprocess.run(['magick', r, '-resize', f'{w}x{h}!', re_], check=True)
    ov = f'C:/dev/tmp/nx/c_{v}_o.png'
    subprocess.run(['magick', ph, re_, '-compose', 'blend', '-define', 'compose:args=50', '-composite', ov], check=True)
    ap = ['+append'] if H >= W else ['-append']
    subprocess.run(['magick', ph, re_, ov, *ap, '-quality', '88', dst], check=True)
    return dst


with ThreadPoolExecutor(4) as ex:
    for d in ex.map(one, sys.argv[2:]):
        print(d)
