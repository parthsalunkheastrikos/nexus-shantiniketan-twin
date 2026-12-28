"""Car park decks: bay markings, wheel stops, arrows, column guards, row signs, and two car shapes for the app.

Bays are read from rectified crops of the plans (tools/plan_reader.py deck <LEVEL>): four rows, bays of 2.5 m in groups of four
between the columns, 54 per full deck and 31 on LG. The real decks climb about 1.5 m along each aisle; the shell draws them flat.
Bay list for the app: extras.bays on every asset_deck_<LEVEL> node and blender/rooms/carpark_bays.json: [id, e, n, rz], where rz turns
a car (nose towards +y in Blender, -z in three.js) nose-in; in three.js rotation.y = rz."""
import json
import os
from .kit import *            # noqa: F401,F403

O_ = np.array([-85.5, 3.21])
V_ = np.array([-75.43, 51.78]) - O_
V_ = V_ / np.linalg.norm(V_)                                      # along the bays, north
W_ = np.array([V_[1], -V_[0]])                                    # towards the mall
RZ = math.atan2(V_[1], V_[0]) - PI / 2                            # turns local (x, y) into (W, V)
COL_T = (8.43, 19.27, 30.07, 40.86)                               # column lines
WHITE_, YEL, INK = '#e6e4dc', '#e3b21f', '#17181a'
# row letter: (wall side q, aisle side q, sign q, sign t, direction the sign faces)
ROWS = {'A': (.10, 5.15, 6.35, 39.6, 1), 'B': (16.05, 11.05, 9.85, 39.6, 1), 'C': (16.35, 21.35, 22.55, 9.6, -1), 'D': (32.40, 27.40, 26.2, 9.6, -1)}


def at(q, t):
    p = O_ + W_ * q + V_ * t
    return float(p[0]), float(p[1])


def starts(level, row):
    """South edge t of every bay."""
    g = [c + .42 + i * 2.5 for c in COL_T[:3] for i in range(4)]
    if row == 'A':
        g = [.45 + i * 2.5 for i in range(3)] + g + [41.32 + i * 2.5 for i in range(3)]
    if level == 'LG' and row in 'AB':
        g = [t for t in g if t > 35.0]
    return sorted(g)


def deck(level):
    m = RB()
    z = FLOOR[level] + .006
    soffit = FLOOR[level] + LEVEL[level]['height'] - .36
    bays, signs = [], []

    def strip(q0, q1, t0, t1, c=WHITE_, dz=0.0):
        a = [at(q0, t0), at(q1, t0), at(q1, t1), at(q0, t1)]
        m.add([(*p, z + dz) for p in a], [(0, 1, 2, 3)], 'paint', color=c)

    for row, (qw, qa, qs, ts, face) in ROWS.items():
        lo, hi = min(qw, qa), max(qw, qa)
        T = starts(level, row)
        n = 0
        for i, t in enumerate(T):
            n += 1
            if i == 0 or t - T[i - 1] > 2.6:
                strip(lo, hi, t - .05, t + .05)
            strip(lo, hi, t + 2.45, t + 2.55)
            b = qw + (.08 if qw < qa else -.08)
            strip(min(b, b - .05), max(b, b + .05), t + .05, t + 2.45)
            # wheel stop, black with yellow ends
            s = 1 if qa > qw else -1
            c = at(qw + s * .62, t + 1.25)
            m.box(*c, z, .14, 1.0, .10, 'paint', color=INK, rz=RZ, skip='B')
            for e in (-.62, .62):
                m.box(*at(qw + s * .62, t + 1.25 + e), z, .14, .24, .10, 'paint', color=YEL, rz=RZ, skip='B')
            p = at((qw + qa) / 2 + s * .12, t + 1.25)
            rz = RZ + (PI / 2 if qw < qa else -PI / 2)
            bays.append([f'{level}-{row}{n:02d}', round(p[0], 2), round(p[1], 2), round(math.atan2(math.sin(rz), math.cos(rz)), 4)])
        # row sign: black board with a yellow letter block, as in int27, on two rods; lamps are separate instances
        k = RB()
        zs = 2.45
        k.box(0, 0, zs, 1.55, .09, .40, 'paint', color=INK)
        k.box(-.575, -.004 * 1, zs + .02, .36, .10, .36, 'paint', color=YEL)
        for f in (0, PI):
            t = RB()
            t.text(row, .34, 'paint', depth=.004, x=-.575 if not f else .575, y=-.056, z=zs + .08, color=INK, res=2, bold=.004)
            a = RB()                                               # arrow, straight ahead
            a.add([(.02, -.05, zs + .08), (.10, -.05, zs + .08), (.10, -.05, zs + .22), (.02, -.05, zs + .22)], [(0, 1, 2, 3)], 'paint', color=WHITE_)
            a.add([(-.06, -.05, zs + .21), (.18, -.05, zs + .21), (.06, -.05, zs + .33)], [(0, 1, 2)], 'paint', color=WHITE_)
            t.stamp(a)
            k.stamp(t, 0, 0, 0, f)
        for x in (-.6, .6):
            k.box(x, 0, zs + .40, .025, .025, soffit - FLOOR[level] - zs - .42, 'paint', color='#5b5f63', skip='TB')
        c = at(qs, ts)
        m.stamp(k, c[0], c[1], FLOOR[level], RZ + (PI if face > 0 else 0))
        signs.append((level, row, c, RZ + (PI if face > 0 else 0)))
    # arrows on the aisles: east aisle climbs north, west aisle runs south (plan: 'ramp up to upper level')
    for q, d, T in ((24.35, 1, (5.6, 16.5, 27.5, 38.5)), (8.1, -1, (43.0, 32.0, 21.0, 10.0))):
        for t in T:
            if level == 'LG' and q < 10 and t < 36:
                continue
            strip(q - .09, q + .09, t - 1.1, t + 1.1)
            tip = t + d * 1.9
            p = [at(q - .38, t + d * 1.05), at(q + .38, t + d * 1.05), at(q, tip)]
            m.add([(*v, z) for v in (p if d > 0 else p[::-1])], [(0, 1, 2)], 'paint', color=WHITE_)
    if level != 'LG':
        for i in range(6):                                         # crossing to the lift lobby
            m.box(-51.15, 37.65 + i * .48, z, 2.3, .26, .001, 'paint', color=WHITE_, skip='BNSEW')
    poly = AREA[f'{level}-DECK']['polygon']
    for x, y in LEVEL[level]['columns']:                           # column guards: grey with a yellow band (int27)
        if in_poly((x, y), poly):
            m.box(x, y, FLOOR[level] + .005, .816, .816, .98, 'paint', color='#7f8488', skip='TB')
            m.box(x, y, FLOOR[level] + .985, .822, .822, .13, 'paint', color=YEL, skip='TB')
    return m, bays, signs


# ------------------------------------------------------------------ cars
def car(kind='a'):
    """a: hatchback 3.9 m, b: compact SUV 4.35 m. White body (tint per instance), centred, wheels on z = 0, nose +y."""
    m = RB('car')
    P, body, glass, dark = 'paint_gloss', '#ffffff', '#0d1215', '#101113'
    if kind == 'a':     # y, half width, sill, belt, top, roof half width
        S = [(1.95, .62, .34, .56, .60, .50), (1.80, .78, .24, .66, .72, .62), (1.25, .84, .21, .76, .88, .70), (.86, .855, .20, .85, .96, .72),
             (.10, .86, .20, .89, 1.45, .575), (-.65, .86, .20, .91, 1.50, .585), (-1.38, .85, .21, .94, 1.43, .555), (-1.80, .80, .26, .93, .99, .66), (-1.94, .74, .36, .74, .78, .60)]
        cab, wy, wr = (3, 7), (1.22, -1.22), .305
    else:
        S = [(2.17, .66, .42, .68, .73, .55), (2.02, .82, .33, .80, .87, .68), (1.40, .89, .30, .92, 1.03, .76), (1.00, .90, .29, .98, 1.10, .78),
             (.35, .90, .29, 1.01, 1.62, .63), (-.70, .90, .29, 1.03, 1.67, .645), (-1.72, .89, .31, 1.05, 1.60, .625), (-2.02, .86, .38, 1.02, 1.08, .74), (-2.17, .82, .48, .84, .88, .68)]
        cab, wy, wr = (3, 7), (1.36, -1.36), .35
    ring = []
    for y, w, s, b, t, r in S:
        ring.append([(w * .90, y, s), (w, y, s + (b - s) * .35), (w * 1.0, y, s + (b - s) * .75), (w * .965, y, b), (r, y, t - .045), (r * .80, y, t), (0, y, t + .012)])
    for side in (1, -1):
        for i in range(len(S) - 1):
            for j in range(6):
                q = [ring[i][j], ring[i][j + 1], ring[i + 1][j + 1], ring[i + 1][j]]
                q = [(x * side, y, z) for x, y, z in q]
                inside = cab[0] <= i < cab[1]
                screen = i in (cab[0], cab[1] - 1)
                g = (inside and j == 3) or (screen and j in (4, 5))
                if side < 0:
                    q = q[::-1]
                m.add(q, [(0, 1, 2, 3)], P, color=glass if g else body, smooth=not g)
    for i, f in ((0, 1), (-1, -1)):                                # nose and tail caps, underside
        r = ring[i]
        loop = [(x, y, z) for x, y, z in r] + [(-x, y, z) for x, y, z in r[:-1][::-1]]
        m.poly(loop if f > 0 else loop[::-1], P, color=body)
    n = len(S)
    m.poly([(ring[i][0][0], S[i][0], S[i][2]) for i in range(n)] + [(-ring[i][0][0], S[i][0], S[i][2]) for i in range(n)][::-1], P, color=dark)
    for s in (1, -1):                                              # pillars
        for i, o in ((4, .0), (5, .0), (6, .0)):
            a, b = ring[i][3], ring[i][4]
            w = .05 if i != 6 else .11
            q = [(a[0] + .006, a[1] + w, a[2]), (a[0] + .006, a[1] - w, a[2]), (b[0] + .012, b[1] - w, b[2]), (b[0] + .012, b[1] + w, b[2])]
            q = [(x * s, y, z) for x, y, z in q]
            m.add(q[::-1] if s > 0 else q, [(0, 1, 2, 3)], P, color=body if i != 5 else dark)
        wx = max(q[1] for q in S)
        for y in wy:
            arch = [(s * (wx + .004), y + (wr + .07) * math.cos(a), wr + (wr + .07) * math.sin(a)) for a in np.linspace(-.35, PI + .35, 10)]
            m.poly(arch if s > 0 else arch[::-1], P, color=dark)
            R = roty(PI / 2) if s > 0 else roty(-PI / 2)
            m.cyl(s * (wx - .16), y, wr, wr, .185, P, n=14, caps='', color='#141517', R=R)
            m.cyl(s * (wx + .02), y, wr, wr, .004, P, n=14, caps='T', color='#141517', R=R)
            m.cyl(s * (wx + .022), y, wr, wr * .64, .010, P, n=10, caps='T', color='#a9adb1', R=R)
        # lamps, mirrors
        a, b = ring[0][3], ring[1][3]
        hy = (a[1] + b[1]) / 2
        m.box(s * (S[1][1] - .16), hy + .035, S[1][3] - .10, .26, .13, .10, P, color='#e9eef2', rz=-s * .5)
        k = S[-1]
        m.box(s * (k[1] - .10), k[0] + .05, k[3] - .10, .22, .14, .20, P, color='#a01216', rz=s * .25)
        m.box(s * (S[4][1] + .06), S[4][0] + .46, S[4][3] + .02, .16, .09, .12, P, color=body)
        m.box(s * (wx + .003), 0, S[4][2] + .02, .012, 1.9, .09, P, color=dark)
    f, r = S[0], S[-1]
    m.box(0, f[0] + .005, f[2] + .02, .95, .03, .15, P, color=dark)
    m.box(0, f[0] + .02, f[2] + .20, .46, .02, .10, P, color='#e8e6dc')
    m.box(0, r[0] - .005, r[2] + .02, 1.05, .03, .12, P, color=dark)
    m.box(0, r[0] - .02, r[3] - .14, .46, .02, .10, P, color='#e8e6dc')
    return m


def lamp(mat):
    m = RB('lamp')
    m.box(0, 0, 0, .24, .13, .10, mat)
    return m


def build():
    R = Room('room_carpark')
    every, signs = {}, []
    for lv in ('LG', 'UG', 'FF', 'SF', 'TF', '4F'):
        m, bays, sg = deck(lv)
        every[lv] = bays
        signs += sg
        R.node(f'asset_deck_{lv}', m, dict(level=lv, area=f'{lv}-DECK', bays=bays))
    json.dump(every, open(os.path.join(HERE, 'carpark_bays.json'), 'w'), separators=(',', ':'))
    ids = [f'{lv}-{r}' for lv, r, _, _ in signs]
    for name, mat, x in (('inst_sign_green', 'em_sign_green', -.38), ('inst_sign_red', 'em_sign_red', .38)):
        pl = []
        for lv, r, c, rz in signs:
            o = rotz(rz) @ np.array([x, 0, 0])
            pl.append((c[0] + float(o[0]), c[1] + float(o[1]), FLOOR[lv] + 2.87, rz))
        R.inst(name, lamp(mat), pl, dict(rows=ids))
    R.node('car_a', car('a'), dict(template=True, length=3.9))
    R.node('car_b', car('b'), dict(template=True, length=4.35))
    print('bays', {k: len(v) for k, v in every.items()}, sum(len(v) for v in every.values()), 'signs', len(signs))
    return R


def _view_cars(objs):
    """Preview only: fill two thirds of the bays with the templates."""
    import bpy
    t = {k: bpy.data.objects.get(k) for k in ('car_a', 'car_b')}
    r = rnd('fill')
    tint = [(.80, .80, .80), (.62, .62, .64), (.05, .05, .06), (.35, .04, .04), (.05, .10, .25), (.55, .53, .48)]
    for lv, bays in json.load(open(os.path.join(HERE, 'carpark_bays.json'))).items():
        for _, e, n, rz in bays:
            if r.random() < .66:
                k = r.choice(('car_a', 'car_b'))
                o = t[k].copy()
                o.rotation_mode = 'XYZ'
                o.location, o.rotation_euler = (e, n, FLOOR[lv]), (0, 0, rz + (PI if r.random() < .2 else 0))
                bpy.context.scene.collection.objects.link(o)
    for o in t.values():
        o.hide_render = True


FILL = [(-66, 24, FLOOR['UG'] + 3.9, 30, 44, 2600)]
VIEWS = {
    'aisle': dict(eye=(*at(24.35, 3.5), FLOOR['UG'] + 1.65), at=(*at(23.6, 30), FLOOR['UG'] + 1.4), lens=22, size=(1000, 620), samples=40, levels=('UG',), lamps=FILL, exposure=.5, setup=_view_cars),
    'top': dict(eye=(-66, -26, FLOOR['4F'] + 52), at=(-66, 22, FLOOR['4F']), lens=34, size=(1000, 900), samples=32, levels=('4F',), hide=('ceiling',), sun=3, setup=_view_cars),
    'cars': dict(eye=(4.2, 6.4, 2.3), at=(1.3, 0, .6), lens=35, size=(900, 500), samples=48, levels=(), sun=3, sky=.8, exposure=.2, setup=lambda o: _pair()),
}


def _pair():
    import bpy
    b = bpy.data.objects['car_b']
    b.location = (2.7, 0, 0)
    bpy.ops.mesh.primitive_plane_add(size=60)
