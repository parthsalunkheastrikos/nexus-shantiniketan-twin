"""Build and preview the signature rooms.

   bash blender/run.sh blender/rooms/build.py foodcourt cinepolis        build these rooms, render all their views
   bash blender/run.sh blender/rooms/build.py foodcourt:int22,top        only these views
   bash blender/run.sh blender/rooms/build.py foodcourt:none             no render
   bash blender/run.sh blender/rooms/build.py all:none                   every room

Writes raw GLBs to kit.RAW (a path without spaces); blender/rooms/pack.sh compresses them into app/public/models."""
import importlib
import json
import os
import sys
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
from rooms import kit                     # noqa: E402
from rooms import preview                 # noqa: E402

ROOMS = ('foodcourt', 'cinepolis', 'fox', 'timezone', 'spar', 'anchors', 'playnlearn', 'crossword', 'carpark')


def main(args):
    jobs = []
    for a in args or ['all']:
        n, _, v = a.partition(':')
        jobs += [(r, v) for r in (ROOMS if n == 'all' else (n,))]
    bad = 0
    for name, views in jobs:
        t = time.time()
        try:
            mod = importlib.import_module('rooms.' + name)
            kit._cache.clear()
            room = mod.build()
            glb = room.write()
            tr, dr, rows = room.stats()
            meta = dict(name=room.name, tris=tr, draws=dr, nodes=[dict(name=r[0], tris=r[1], materials=r[2], instances=r[3]) for r in rows])
            json.dump(meta, open(os.path.join(kit.RAW, room.name + '.json'), 'w'), indent=1)
            print(f'== built {name} in {time.time() - t:.1f}s')
            if views != 'none':
                preview.render(name, glb, mod.VIEWS, [q for q in views.split(',') if q])
        except Exception:
            traceback.print_exc()
            bad += 1
    print('DONE', len(jobs) - bad, 'ok', bad, 'failed')
    return bad


if __name__ == '__main__':
    sys.exit(main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []))
