"""Build level GLBs from data/mall.json.
   bash blender/run.sh blender/build_levels.py UG FF ...      -> build/raw/level_<ID>.glb and build/<ID>.json
Then: node/npx step in blender/pack.sh compresses into app/public/models."""
import json
import os
import sys
import time
import bpy
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import levels as LV, lightmap as LM, export as E

fast = "--fast" in sys.argv          # skip the lightmap packing while iterating
ids = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ids = [i for i in ids if i != "--fast"] or LV.ORDER
mall = LV.load()
raw = E.RAW
os.makedirs(raw, exist_ok=True)
for lid in ids:
    t = time.time()
    E.reset()
    lv = LV.Level(mall, lid)
    nodes = lv.build()
    names = list(nodes)
    uv2, dens, nch = ([None] * len(names), 0, 0) if fast else LM.assign([nodes[k] for k in names])
    uv2 = dict(zip(names, uv2))
    info = dict(level=lid, nodes={}, anchors=lv.anchors)
    draws = tris = 0
    for name, mb in nodes.items():
        ob = mb.to_object(name, uv2=uv2[name])
        n = mb.tris()
        info['nodes'][name] = dict(tris=n, materials=[m.name for m in ob.data.materials])
        draws += len(ob.data.materials)
        tris += n
    info.update(tris=tris, draws=draws, lightmap=dict(texelsPerMetre=round(dens, 2), charts=nch))
    E.glb(os.path.join(raw, f'level_{lid}.glb'))
    with open(os.path.join(raw, f'level_{lid}.json'), 'w', encoding='utf-8') as f:
        json.dump(info, f)
    un = sum(1 for k in nodes if k.startswith('unit_'))
    print(f'LEVEL {lid}: {tris} tris, {draws} draws ({un} unit nodes), lightmap {dens:.1f} px/m, {nch} charts, {time.time() - t:.1f}s')
    for k in ('floor', 'ceiling', 'structure', 'glass'):
        q = info['nodes'].get(f'level_{lid}_{k}')
        if q:
            print('   ', k, q['tris'], len(q['materials']))
