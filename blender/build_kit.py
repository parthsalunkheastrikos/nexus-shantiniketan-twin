"""Things the app instances: one node per asset at the origin, z up / y-up in the GLB. -> raw/kit.glb, kit.json
bash blender/run.sh blender/build_kit.py"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from lib import kit_interior as I, kit_exterior as X, export as E
E.reset()
K = dict(camera_dome=I.dome_camera(), camera_bullet=I.bullet_camera(), securityLane_gate=I.walkthrough_gate(), securityLane_scanner=I.baggage_scanner(),
         signage_totem=I.totem(), signage_led=I.led_screen(), ahu=X.ahu(), chiller=X.chiller(), coolingTower=X.cooling_tower(), dg=X.generator(),
         lift_cab=I.lift_cab(), gate_barrier=X.boom_barrier(), car_hatch=X.car('hatch'), car_suv=X.car('suv'), auto=X.auto_rickshaw(), scooter=X.scooter(),
         planter=I.planter(), table=I.food_table(), kiosk=I.kiosk())
for p in ('stand', 'walk', 'sit'):
    for i in range(4):
        K[f'person_{p}_{i}'] = X.person(p, i)
info = {}
for k, m in K.items():
    ob = m.to_object('asset_' + k)
    info['asset_' + k] = dict(tris=m.tris(), materials=[a.name for a in ob.data.materials], size=[round(v, 2) for v in ob.dimensions])
    print('KIT', k, info['asset_' + k])
E.glb(os.path.join(E.RAW, 'kit.glb'))
json.dump(info, open(os.path.join(E.RAW, 'kit.json'), 'w'))
