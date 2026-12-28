"""Contact-sheet renders of the parts kit. blender -b --factory-startup -P preview_kit.py -- [sheet ...]"""
import os, sys, math, time
import bpy
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib.mb import MB
from lib import kit_interior as I, kit_exterior as X, render as R

OUT = os.path.join(HERE, 'previews')
want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def reset():
    from lib import materials as M, textures as T
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M._mats.clear(); M._fonts.clear(); T._cache.clear()


def floor(m, s=60, mat='floor_stone'):
    m.quad((-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0), mat)


def put(name, mb, x, y, z=0, rz=0, s=1):
    k = MB(name); k.stamp(mb, x, y, z, rz, s); k.to_object(name)
    print(f'TRIS {name:22s} {mb.tris()}')


def shops():
    m = MB('f'); floor(m); m.to_object()
    x = 0
    for i, (v, w) in enumerate((('portal', 7), ('open', 6), ('timber', 7), ('glass', 6), ('heritage', 6), ('shutter', 4))):
        s, g, sg = I.shopfront(w, 3.6, v, i)
        s.stamp(g); put('front_' + v, s, x, 0)
        b = MB(); b.box(x + w / 2, 5, 0, w, .1, 3.6, 'wall_white'); b.to_object()
        put('shelf', I.shelf_wall(w * .8), x + w / 2, 4.9); put('rack', I.rack(), x + w * .35, 2.4, rz=.3); put('display', I.table_display(), x + w * .65, 2.6)
        t = MB(); t.box(x + w / 2, 2.5, 3.5, w * .6, .3, .03, 'light_cool'); t.to_object()
        x += w + .02
    R.shot(f'{OUT}/kit_shopfronts.jpg', (18, -17, 2.2), (18, 0, 1.8), 24)


def moving():
    m = MB('f'); floor(m); m.to_object()
    put('escalator', I.escalator(), 0, 0); put('escalator5.4', I.escalator(5.4), 2.6, 0)
    put('lift_shaft', I.lift_shaft(9, floors=(0, 4.5)), 7, 6); put('lift_cab', I.lift_cab(), 7, 6, 1.2)
    put('balustrade', I.balustrade_segment(6), -4.5, 3, 0, math.pi / 2); put('balustrade_t', I.balustrade_segment(6, True), -4.5, 9.2, 0, math.pi / 2)
    c = MB('col'); I.column(c, 5, 2, 4.5, black='SW'); c.to_object()
    R.shot(f'{OUT}/kit_moving.jpg', (-9, -7, 3.4), (1.5, 6, 2.2), 26)
    R.shot(f'{OUT}/kit_escalator_close.jpg', (-1.8, -2.6, 1.9), (.4, 3, 1.0), 26)


def props():
    m = MB('f'); floor(m); m.to_object()
    put('kiosk', I.kiosk(), -5, 3); put('food_table', I.food_table(), -2, 1); put('food_table2', I.food_table(2, '#1d1e20'), -.4, 1.2)
    put('planter', I.planter(), 1.4, 1); put('planter2', I.planter(seed=2), 3.1, 1); put('gate', I.walkthrough_gate(), 5, 1); put('scanner', I.baggage_scanner(), 6.8, 1)
    put('totem', I.totem(), 8.6, 1.5); put('queue', I.queue_barrier(), 5.8, 3.5); put('desk', I.reception_desk(), 1.5, 4)
    put('led', I.led_screen(), 6, 6, 1.5); put('fringe', I.fringe_ring(), -1, 6, 4.2); put('bandcol', I.banded_column(), -4.2, 7)
    for i, p in enumerate(('stand', 'walk', 'sit')):
        for j in range(4):
            if p == 'sit' and j > 1: continue
            put(f'person_{p}{j}', X.person(p, j), -6.5 + i * 3 + j * .75, -1.5)
    put('cam', I.dome_camera(), 0, -2.2, 1.8, 0, 4); put('camb', I.bullet_camera(), 1.2, -2.2, 1.6, 0, 3); put('cube', I.amphitheatre(4, .45, 1, cubes=False), 40, 40)
    R.shot(f'{OUT}/kit_props.jpg', (0, -9.5, 2.6), (.6, 2, 1.3), 24)
    R.shot(f'{OUT}/kit_people.jpg', (-3.2, -5.6, 1.5), (-3.2, -1.5, .95), 30)


def plant():
    m = MB('f'); floor(m, mat='roof'); m.to_object()
    put('cooling_tower', X.cooling_tower(), -7, 2); put('chiller', X.chiller(), -2, 0); put('ahu', X.ahu(), 4, 0); put('generator', X.generator(), 4, 5)
    put('tank', X.water_tank(), -3, 7); put('cond', X.condenser(), 7.4, 0); d = MB('duct'); X.blue_duct(d, [(8, 4, .8), (12, 4, .8), (12, 9, .8)]); d.to_object()
    s = MB('solar'); X.solar_array(s, 11, 0, 0); s.to_object()
    R.shot(f'{OUT}/kit_plant.jpg', (1, -13, 7), (1, 2, 1.2), 26)


def site():
    m = MB('f'); floor(m, mat='asphalt'); m.to_object()
    for i, c in enumerate(('hatch', 'suv')): put('car_' + c, X.car(c), -6 + i * 3, 0, rz=.6)
    put('auto', X.auto_rickshaw(), 0, 0, rz=.6); put('scooter', X.scooter(), 2.2, 0, rz=.6); put('barrier', X.boom_barrier(), 4, 0)
    put('tree', X.tree(0), -6, 9); put('tree2', X.tree(1), 2, 11); put('palm', X.palm(), 8, 8); put('shrub', X.shrub(), 5.5, 4); put('light', X.street_light(), 10, 6); put('bollard', X.bollard(), 3, 3); put('umb', X.cafe_umbrella(), 10, 1)
    R.shot(f'{OUT}/kit_site.jpg', (0, -11, 3.6), (1, 4, 2.6), 24)


def facade():
    m = MB('f'); floor(m, mat='paving'); m.to_object()
    put('facade', X.facade_sample(), 0, 0)
    d = MB(); f = X.Face(d, (0, 0), (18, 0)); [f.disc(12.5 + i * 2, 6.6, d=.5) for i in range(3)]; d.to_object()
    put('plant_drum', X.plant_drum(), 30, 0); put('ct', X.cooling_tower(), 28, 0); put('ct2', X.cooling_tower(), 32, 1); put('ramp', X.ramp_drum(), -16, 8)
    R.shot(f'{OUT}/kit_facade.jpg', (36, -30, 26), (10, 2, 11), 32)
    R.shot(f'{OUT}/kit_ramp_drum.jpg', (-20, -32, 2), (-14, 6, 13), 26)
    k = MB(); X.Face(k, (0, -6), (18, -6)).logo(2, 3, 1.5, 0, True); k.to_object(); R.shot(f'{OUT}/kit_facade_close.jpg', (6, -18, 8), (10, 0, 9), 26)


def entrance():
    m = MB('f'); floor(m, mat='paving'); m.to_object()
    s, L, H = X.entrance_stairs(); put('stairs', s, 0, 0, H)
    b = MB(); f = X.Face(b, (-26, 5), (26, 5))
    b.prism([(-26, 5), (26, 5), (26, 30), (-26, 30)], 0, 24, 'roof', side='facade_dark', caps='T'); b.box(0, 0, H - .02, 52, 10, .02, 'paving')
    f.purple(0, 17, H + 3.6, H + 8.4, .6, 1, 3); f.purple(35, 52, H + 3.6, H + 8.4, .6, 2, 3); f.windows(17.5, 34.5, H, H + 8.5)
    b.to_object(); put('canopy', X.entrance_canopy(), 0, 4.9, H + 8.6)
    for i in (-1, 1): put('sh', X.shrub(1, 1.1), i * 11.5, -3, 1.2)
    R.shot(f'{OUT}/kit_entrance.jpg', (-5, -17, 2.0), (1, 2, 6.2), 20)


SHEETS = dict(shops=dict(sun=2, sky=1.0), moving=dict(sun=2.5, sky=1.0), props=dict(sun=2, sky=1.1), plant=dict(sun=3.5), site=dict(sun=3.5), facade=dict(sun=3.5), entrance=dict(sun=.0, sky=.35, exposure=.6))
for n, k in SHEETS.items():
    if want and n not in want:
        continue
    t = time.time(); reset(); R.setup(1200, 600, 40, **k); globals()[n](); print(f'== {n} {time.time()-t:.1f}s')
