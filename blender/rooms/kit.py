"""Shared kit of the signature rooms: mesh builder, one atlas material per room, GLB writer with GPU instancing.

Why one atlas material: every clickable node must be its own draw call, and a room may use fewer than 20. Colour lives in
COLOR_0, detail and glow in a small painted atlas, so a whole fit-out with lit signs is one primitive.
Coordinates are mall metres (x = e, y = n, z = height); the writer turns them into glTF Y-up."""
import json
import math
import os
import random
import struct
import sys
import tempfile
import zlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'blender'))
from lib import materials as M                                   # noqa: E402
from lib.mb import MB, ccw, area2, tess, rotz, rotx, roty, srgb, arc_pts   # noqa: E402,F401

PI = math.pi
RAW = os.path.join('C:\\dev', 'tmp', 'nexus-rooms') if os.path.isdir('C:\\dev') else os.path.join(tempfile.gettempdir(), 'nexus-rooms')
MALL = json.load(open(os.path.join(ROOT, 'data', 'mall.json'), encoding='utf-8'))
UNIT = {u['id']: u for u in MALL['units']}
AREA = {a['id']: a for a in MALL['areas']}
LEVEL = {l['id']: l for l in MALL['levels']}
FLOOR = {k: l['floor'] for k, l in LEVEL.items()}
UP = .017                                                        # clear of the shell's unit floors (they lie at +12 mm)

# ------------------------------------------------------------------ materials
# same keys as lib/materials.py, plus atlas: name of the room atlas (base colour x COLOR_0, emissive map)
OWN = {
    'paint':          dict(vcol=1, r=.6),
    'paint_gloss':    dict(vcol=1, r=.22),
    'gloss_black':    dict(c='#0e0e0f', r=.08),
    'copper':         dict(c='#c98a5c', r=.28, m=1),
    'em_gold_fringe': dict(img='gold_fringe', t=(1.6, 1), r=.45, m=.2, e=1.5, mask=1, ds=1),
    'em_screen_cinema': dict(img='cinema', t=(1, 1), r=.8, e=1.2),
    'em_sign_green':  dict(c='#2fd05a', e=3.0),
    'em_sign_red':    dict(c='#ff3a30', e=3.0),
}


def register(name, **spec):
    """Add or replace a material in the library's registry for this process only."""
    if name not in M.SPEC:
        M._names.append(name)
        M._idx[name] = len(M._names) - 1
    M.SPEC[name] = spec
    return name


for _n, _s in OWN.items():
    register(_n, **_s)
register('A')                                                    # alias: the atlas of the current room


# ------------------------------------------------------------------ atlas
def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


class Atlas:
    """Cells painted by functions from paint.py, shelf-packed. Every atlas has plain 'white' and glow cells."""

    def __init__(s, name, cells, size=1024, strength=1.6, rough=.55):
        from . import paint as P
        s.name, s.size, s.cell = name, size, {}
        base = np.ones((size, size, 3)) * .5
        glow = np.zeros((size, size, 3))
        todo = {'white': (P.flat, 16, 16, '#ffffff', 0), 'warm': (P.flat, 16, 16, '#ffca7a', 1), 'cool': (P.flat, 16, 16, '#eef4ff', 1),
                'shop': (P.flat, 16, 16, '#fff0da', 1), **cells}
        x = y = row = 0
        for k, (fn, w, h, *arg) in sorted(todo.items(), key=lambda q: (-q[1][2], -q[1][1])):
            if x + w > size:
                x, y, row = 0, y + row, 0
            if y + h > size:
                raise ValueError(f'atlas {name} is full at {k}')
            rgb, g = fn(w, h, *arg)
            base[y:y + h, x:x + w] = np.clip(rgb, 0, 1)
            g = np.asarray(g, float)
            glow[y:y + h, x:x + w] = np.clip(rgb, 0, 1) * (g[..., None] if g.ndim == 2 else g)
            s.cell[k] = (x, y, w, h)
            x += w
            row = max(row, h)
        s.base, s.glow = base, glow
        register(name, atlas=s, vcol=1, r=rough, e=strength)

    def uv(s, cell, u, v):
        """u, v in 0..1 inside the cell, v up. Half a texel is kept clear of the neighbours."""
        x, y, w, h = s.cell[cell]
        i = .75
        return ((x + i + u * (w - 2 * i)) / s.size, 1 - (y + h - i - v * (h - 2 * i)) / s.size)


# ------------------------------------------------------------------ mesh builder
class RB(MB):
    """MB that knows the room atlas. `mat` defaults to the atlas material, faces without a cell use its white texel."""
    atlas = None                                                 # set per room by Room()

    def __init__(s, name='mesh'):
        super().__init__(name)

    def add(s, verts, faces, mat=None, uvs=None, raw=False, **k):
        """raw: uvs are atlas coordinates. Otherwise atlas faces take the white texel, whatever a primitive passed."""
        mat = s.atlas.name if mat in (None, 'A') else mat
        at = M.SPEC[mat].get('atlas')
        if at is not None and not raw:
            uvs = [at.uv('white', .5, .5)] * sum(len(f) for f in faces)
        return super().add(verts, faces, mat, uvs=uvs, **k)

    def ellipsoid(s, x, y, z, rx, ry, rz_, mat='A', n=8, m=5, color=None):
        prof = [(math.sin(PI * i / m), -math.cos(PI * i / m)) for i in range(m + 1)]
        prof[0], prof[-1] = (0, -1), (0, 1)
        t = RB()
        t.lathe(prof, mat, n=n, color=color)
        return s.stamp(t, x, y, z, scale=(rx, ry, rz_))

    def b(s, x, y, z, w, d, h, color='#ffffff', skip='', rz=0.0, bevel=0.0, mat='A'):
        """Painted box: centre x,y, bottom z."""
        return s.box(x, y, z, w, d, h, mat, color=color, skip=skip, rz=rz, bevel=bevel)

    def cq(s, a, b, c, d, cell, color=None, u=(0, 1), v=(0, 1)):
        """Quad with an atlas cell; corners in the order bottom-left, bottom-right, top-right, top-left."""
        q = s.atlas.uv
        return s.add([a, b, c, d], [(0, 1, 2, 3)], 'A', uvs=[q(cell, u[0], v[0]), q(cell, u[1], v[0]), q(cell, u[1], v[1]), q(cell, u[0], v[1])], color=color, raw=True)

    def cb(s, x, y, z, w, d, h, cell, faces='S', color='#ffffff', side=None, skip='', rz=0.0, u=(0, 1), v=(0, 1)):
        """Box whose named faces carry an atlas cell; the others are painted `side` (or color)."""
        hw, hd = w / 2, d / 2
        P = {'S': ((-hw, -hd, 0), (hw, -hd, 0), (hw, -hd, h), (-hw, -hd, h)), 'N': ((hw, hd, 0), (-hw, hd, 0), (-hw, hd, h), (hw, hd, h)),
             'E': ((hw, -hd, 0), (hw, hd, 0), (hw, hd, h), (hw, -hd, h)), 'W': ((-hw, hd, 0), (-hw, -hd, 0), (-hw, -hd, h), (-hw, hd, h)),
             'T': ((-hw, -hd, h), (hw, -hd, h), (hw, hd, h), (-hw, hd, h)), 'B': ((-hw, hd, 0), (hw, hd, 0), (hw, -hd, 0), (-hw, -hd, 0))}
        R = rotz(rz)
        for f, q in P.items():
            if f in skip:
                continue
            q = [tuple(R @ np.array(p) + (x, y, z)) for p in q]
            if f in faces:
                s.cq(*q, cell, color=color, u=u, v=v)
            else:
                s.add(q, [(0, 1, 2, 3)], 'A', color=side or color)
        return s

    def glow(s, x, y, z, w, d, h, cell='warm', skip='', rz=0.0):
        return s.cb(x, y, z, w, d, h, cell, faces='SNEWTB', skip=skip, rz=rz, u=(.5, .5), v=(.5, .5))

    def rod(s, a, b, t=.02, color='#b9bcc0', mat='A', ends=False):
        """Three-sided bar: the cheapest thing that still reads as a tube."""
        a, b = np.array(a, float), np.array(b, float)
        d = b - a
        d /= np.linalg.norm(d)
        up = np.array([0, 0, 1.0]) if abs(d[2]) < .9 else np.array([1.0, 0, 0])
        p = np.cross(d, up)
        p /= np.linalg.norm(p)
        q = np.cross(p, d)
        ring = [p * math.cos(t_) * t / 1.7 + q * math.sin(t_) * t / 1.7 for t_ in (PI / 2, PI / 2 + 2 * PI / 3, PI / 2 + 4 * PI / 3)]
        V = [a + r for r in ring] + [b + r for r in ring]
        F = [(0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
        n = np.cross(V[3] - V[0], V[4] - V[0])
        if n.dot((V[0] + V[4]) / 2 - (a + b) / 2) < 0:
            F = [f[::-1] for f in F]
        return s.add(V, F, mat, color=color)

    def floorpoly(s, poly, z, color, cell=None, tile=1.0, down=False):
        pts, tri = tess([ccw(poly)])
        tri = [t[::-1] for t in tri] if down else tri
        return s.add([(p[0], p[1], z) for p in pts], tri, 'A', color=color)


def in_poly(p, poly):
    x, y, c = p[0], p[1], False
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % len(poly)]
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            c = not c
    return c


def edge_dist(p, poly):
    best = 1e9
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        vx, vy = b[0] - a[0], b[1] - a[1]
        l2 = vx * vx + vy * vy or 1e-9
        t = max(0, min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2))
        best = min(best, math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy))
    return best


def fits(x, y, w, d, rz, poly, clear=.05, avoid=(), gap=0.0):
    """True when a w x d footprint lies inside poly and off every avoid box (x0, y0, x1, y1) or disc (x, y, r)."""
    R = rotz(rz)[:2, :2]
    n, m = max(2, int(w / .6) + 1), max(2, int(d / .6) + 1)
    pts = [R @ np.array([-w / 2 + w * i / (n - 1), -d / 2 + d * j / (m - 1)]) + (x, y) for i in range(n) for j in range(m)]
    for p in pts:
        if not in_poly(p, poly) or edge_dist(p, poly) < clear:
            return False
        for a in avoid:
            if len(a) == 3 and math.hypot(p[0] - a[0], p[1] - a[1]) < a[2] + gap:
                return False
            if len(a) == 4 and a[0] - gap < p[0] < a[2] + gap and a[1] - gap < p[1] < a[3] + gap:
                return False
    return True


def columns_in(level, poly, half=.45):
    """Shell columns as avoid boxes."""
    return [(x - half, y - half, x + half, y + half) for x, y in LEVEL[level]['columns'] if in_poly((x, y), poly) or edge_dist((x, y), poly) < 1]


def frame(a, b, poly):
    """Local frame of a frontage edge: origin a, x along, y into the unit. Returns (origin, width, rz)."""
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    if not in_poly((a + b) / 2 + np.array([-d[1], d[0]]) * .3, poly):
        a, b, d = b, a, -d
    return a, float(np.linalg.norm(b - a)), math.atan2(d[1], d[0])


# ------------------------------------------------------------------ room container and GLB writer
class Room:
    def __init__(s, name, cells=None, size=1024, strength=1.6, rough=.55):
        s.name = name
        s.nodes = []
        if cells is not None:
            RB.atlas = Atlas('em_' + name.split('_')[-1].lower().replace('-', ''), cells, size, strength, rough)

    def node(s, name, mb, extras=None, parent=None):
        if len(mb.freeze().S):
            s.nodes.append(dict(name=name, mb=mb, extras=extras, parent=parent))

    def inst(s, name, mb, places, extras=None, parent=None):
        """places: [(x, y, z, rz)] or [(x, y, z, rz, scale)]."""
        if places:
            s.nodes.append(dict(name=name, mb=mb, places=places, extras=extras, parent=parent))

    def stats(s):
        t = d = 0
        rows = []
        for n in s.nodes:
            k = n['mb'].tris() * len(n.get('places', (0,)))
            m = len(np.unique(n['mb'].freeze().M))
            rows.append((n['name'], k, m, len(n.get('places', ()))))
            t, d = t + k, d + m
        return t, d, rows

    def write(s):
        os.makedirs(RAW, exist_ok=True)
        fp = os.path.join(RAW, s.name + '.glb')
        size = write_glb(fp, s.nodes)
        t, d, rows = s.stats()
        print(f'ROOM {s.name}: {t} tris, {d} draws, {size / 1e6:.2f} MB raw')
        for r in rows:
            print(f'    {r[0]:34s} {r[1]:7d} tris  {r[2]} mat' + (f'  x{r[3]}' if r[3] else ''))
        return fp


def png(rgb, a=None):
    h, w = rgb.shape[:2]
    px = np.clip(np.rint(rgb * 255), 0, 255).astype(np.uint8)
    if a is not None:
        px = np.dstack([px, np.clip(np.rint(a * 255), 0, 255).astype(np.uint8)])
    raw = np.hstack([np.zeros((h, 1), np.uint8), px.reshape(h, -1)]).tobytes()
    ck = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + ck(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2 if a is None else 6, 0, 0, 0)) + ck(b'IDAT', zlib.compress(raw, 9)) + ck(b'IEND', b'')


def corner_arrays(b):
    """Block -> per-corner position, normal (smooth faces averaged by position), uv, colour, material; triangle list."""
    st = np.concatenate([[0], np.cumsum(b.S)[:-1]])
    fid = np.repeat(np.arange(len(b.S)), b.S)
    nxt = np.arange(len(b.L)) + 1
    nxt[st + b.S - 1] = st
    P = b.V[b.L]
    Q = P[nxt]
    cr = np.stack([(P[:, 1] - Q[:, 1]) * (P[:, 2] + Q[:, 2]), (P[:, 2] - Q[:, 2]) * (P[:, 0] + Q[:, 0]), (P[:, 0] - Q[:, 0]) * (P[:, 1] + Q[:, 1])], 1)
    fn = np.zeros((len(b.S), 3))
    np.add.at(fn, fid, cr)
    ln = np.linalg.norm(fn, axis=1, keepdims=True)
    unit = fn / np.where(ln < 1e-14, 1, ln)
    N = unit[fid].copy()
    sm = b.SM[fid]
    if sm.any():
        key = np.rint(P[sm] * 5000).astype(np.int64)
        _, inv = np.unique(key, axis=0, return_inverse=True)
        inv = inv.ravel()
        acc = np.zeros((inv.max() + 1, 3))
        np.add.at(acc, inv, fn[fid[sm]])
        avg = acc[inv]
        l = np.linalg.norm(avg, axis=1, keepdims=True)
        avg = avg / np.where(l < 1e-14, 1, l)
        ok = (avg * N[sm]).sum(1) > .3
        t = N[sm]
        t[ok] = avg[ok]
        N[sm] = t
    if b.N is not None:
        has = np.linalg.norm(b.N, axis=1) > .5
        N[has] = b.N[has]
    tri, tf = [], []
    for k in np.unique(b.S):
        f = np.nonzero(b.S == k)[0]
        for j in range(1, k - 1):
            tri.append(np.stack([st[f], st[f] + j, st[f] + j + 1], 1))
            tf.append(f)
    tri, tf = np.concatenate(tri), np.concatenate(tf)
    good = np.linalg.norm(np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]]), axis=1) > 1e-9
    return P, N, b.UV, b.C, tri[good], b.M[tf[good]]


def write_glb(path, nodes):
    from . import paint
    buf, views, acc, images, textures, mats, meshes, out = bytearray(), [], [], [], [], [], [], []
    midx, ext = {}, set()

    def view(data, target=None):
        while len(buf) % 4:
            buf.append(0)
        views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(data), **({'target': target} if target else {})))
        buf.extend(data)
        return len(views) - 1

    def accessor(a, typ, comp, target=None, norm=False, mm=False):
        d = dict(bufferView=view(a.tobytes(), target), componentType=comp, count=len(a), type=typ)
        if norm:
            d['normalized'] = True
        if mm:
            d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(d)
        return len(acc) - 1

    def image(data, name):
        images.append(dict(bufferView=view(data), mimeType='image/png', name=name))
        textures.append(dict(source=len(images) - 1, sampler=0))
        return dict(index=len(textures) - 1)

    def material(name):
        if name in midx:
            return midx[name]
        s = M.SPEC[name]
        pbr = dict(roughnessFactor=s.get('r', .6), metallicFactor=s.get('m', 0))
        m = dict(name=name, pbrMetallicRoughness=pbr)
        col = [*srgb(s['c'])] if 'c' in s else [1, 1, 1]
        pbr['baseColorFactor'] = [*col, s.get('a', 1)]
        if s.get('atlas') is not None:
            pbr['baseColorTexture'] = image(png(s['atlas'].base), name)
            m['emissiveTexture'] = image(png(s['atlas'].glow), name + '_glow')
            m['emissiveFactor'] = [1, 1, 1]
        elif 'img' in s:
            rgb, a = getattr(paint, 'img_' + s['img'])()
            pbr['baseColorTexture'] = image(png(rgb, a), name)
            if 'e' in s:
                m['emissiveTexture'], m['emissiveFactor'] = dict(pbr['baseColorTexture']), [1, 1, 1]
        elif 'e' in s:
            m['emissiveFactor'] = col
        if s.get('e', 1) > 1:
            m['extensions'] = dict(KHR_materials_emissive_strength=dict(emissiveStrength=s['e']))
            ext.add('KHR_materials_emissive_strength')
        if s.get('mask'):
            m['alphaMode'], m['alphaCutoff'] = 'MASK', .5
        elif s.get('a', 1) < 1:
            m['alphaMode'] = 'BLEND'
            m['extras'] = dict(transparent=True)
        if s.get('ds'):
            m['doubleSided'] = True
        mats.append(m)
        midx[name] = len(mats) - 1
        return midx[name]

    yup = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    for n in nodes:
        P, N, UV, C, tri, mt = corner_arrays(n['mb'].freeze())
        prims = []
        for mi in np.unique(mt):
            name = M.name_of(mi)
            s = M.SPEC[name]
            t = tri[mt == mi]
            k = t.ravel()
            cols = [yup(P[k]), yup(N[k])]
            tex = 'img' in s or s.get('atlas') is not None
            if tex:
                cols.append(np.stack([UV[k, 0], 1 - UV[k, 1]], 1))
            if s.get('vcol'):
                cols.append(np.clip(C[k], 0, 1))
            row = np.concatenate(cols, 1).astype(np.float32)
            row[np.abs(row) < 1e-7] = 0
            uq, inv = np.unique(np.round(row, 5), axis=0, return_inverse=True)
            inv = inv.ravel()
            at = dict(POSITION=accessor(uq[:, 0:3].astype(np.float32), 'VEC3', 5126, 34962, mm=True), NORMAL=accessor(uq[:, 3:6].astype(np.float32), 'VEC3', 5126, 34962))
            o = 6
            if tex:
                at['TEXCOORD_0'] = accessor(uq[:, 6:8].astype(np.float32), 'VEC2', 5126, 34962)
                o = 8
            if s.get('vcol'):
                c = np.ones((len(uq), 4), np.float32)
                c[:, :3] = uq[:, o:o + 3]
                at['COLOR_0'] = accessor(np.rint(c * 65535).astype(np.uint16), 'VEC4', 5123, 34962, norm=True)
            big = len(uq) > 65535
            prims.append(dict(attributes=at, indices=accessor(inv.astype(np.uint32 if big else np.uint16), 'SCALAR', 5125 if big else 5123, 34963), material=material(name)))
        meshes.append(dict(name=n['name'], primitives=prims))
        d = dict(name=n['name'], mesh=len(meshes) - 1)
        if n.get('extras'):
            d['extras'] = n['extras']
        if 'places' in n:
            pl = [(*p, 1.0)[:5] if len(p) == 4 else p for p in n['places']]
            a = np.array(pl, dtype=np.float32)
            T = np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
            R = np.stack([np.zeros(len(a)), np.sin(a[:, 3] / 2), np.zeros(len(a)), np.cos(a[:, 3] / 2)], 1).astype(np.float32)
            S = np.repeat(a[:, 4:5], 3, 1)
            d['extensions'] = dict(EXT_mesh_gpu_instancing=dict(attributes=dict(TRANSLATION=accessor(T, 'VEC3', 5126), ROTATION=accessor(R, 'VEC4', 5126), SCALE=accessor(S, 'VEC3', 5126))))
            ext.add('EXT_mesh_gpu_instancing')
        out.append((d, n.get('parent')))
    js_nodes = [d for d, _ in out]
    roots = list(range(len(js_nodes)))
    for i, (_, p) in enumerate(out):
        if not p:
            continue
        j = next((k for k, q in enumerate(js_nodes) if q['name'] == p), None)
        if j is None:
            js_nodes.append(dict(name=p))
            j = len(js_nodes) - 1
            roots.append(j)
        js_nodes[j].setdefault('children', []).append(i)
        roots.remove(i)
    g = dict(asset=dict(version='2.0', generator='nexus rooms kit'), scene=0, scenes=[dict(nodes=roots)], nodes=js_nodes, meshes=meshes, materials=mats,
             accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))])
    if images:
        g.update(images=images, textures=textures, samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)])
    if ext:
        g['extensionsUsed'] = sorted(ext)
        if 'EXT_mesh_gpu_instancing' in ext:
            g['extensionsRequired'] = ['EXT_mesh_gpu_instancing']
    js = json.dumps(g, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    buf.extend(b'\0' * (-len(buf) % 4))
    data = struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(buf)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(buf), b'BIN\0') + bytes(buf)
    with open(path, 'wb') as f:
        f.write(data)
    return len(data)


# ------------------------------------------------------------------ furniture used by several rooms
_cache = {}


def piece(key, fn):
    k = (RB.atlas.name if RB.atlas else '', key)
    if k not in _cache:
        _cache[k] = fn()
    return _cache[k]


def rnd(*key):
    return random.Random(zlib.crc32(repr(key).encode()))


def sled_chair(color='#f1f0ec', mat='paint', leg='#c3c6c9'):
    """Moulded shell on a wire sled frame, as in int22 and int24. Faces +y (the table), 76 triangles."""
    m = RB('chair')
    prof = [(.215, .435, .205, .0), (.05, .425, .215, .014), (-.13, .435, .205, .016), (-.205, .53, .20, .03), (-.235, .70, .20, .035), (-.25, .83, .165, .03)]
    n = len(prof)                                                  # y, z, half width, lift of the edges (dish)
    for side in (0, 1):                                            # front skin and back skin, 12 mm apart
        V = []
        for i, (y, z, w, l) in enumerate(prof):
            a, b = prof[max(0, i - 1)], prof[min(n - 1, i + 1)]
            t = np.array([b[0] - a[0], b[1] - a[1]])
            t = t / np.linalg.norm(t)
            nr = np.array([t[1], -t[0]])                           # towards the sitter
            for sx in (-1, 0, 1):
                q = np.array([y, z]) + nr * (l * abs(sx) - .012 * side)
                V.append((sx * w, q[0], q[1]))
        G = [(i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3) for i in range(n - 1) for j in (0, 1)]
        m.add(V, [f[::-1] for f in G] if side == 0 else G, mat, color=color, smooth=True)
    for sx in (-1, 1):
        x = sx * .20
        m.rod((x * .9, .15, .42), (x * 1.1, .21, .02), .02, leg, mat)
        m.rod((x * .9, -.10, .42), (x * 1.1, -.21, .02), .02, leg, mat)
        m.rod((x * 1.1, .21, .012), (x * 1.1, -.21, .012), .02, leg, mat)
    return m


def table_top(w=.8, d=.8, color='#dcc9ad', edge='#c7b08f', leg='#8d9196', mat='paint', h=.74):
    m = RB('table')
    m.box(0, 0, h - .03, w, d, .03, mat, color=color, skip='')
    m.cyl(0, 0, .02, .032, h - .05, mat, n=6, color=leg, caps='')
    m.cyl(0, 0, .0, .24, .02, mat, n=10, color=leg, caps='T')
    return m


def around(places, x, y, z, seats=4, d=.60, rot=0.0):
    """Chair placements round a table, facing it."""
    for i in range(seats):
        a = rot + i * 2 * PI / seats
        places.append((x + d * math.sin(a), y - d * math.cos(a), z, a))


def stool(color='#2b2a2a', h=.74, mat='paint', leg='#8d9196'):
    m = RB('stool')
    m.cyl(0, 0, h - .06, .17, .06, mat, n=10, color=color, caps='T')
    m.cyl(0, 0, .02, .025, h - .08, mat, n=5, color=leg, caps='')
    m.cyl(0, 0, 0, .19, .02, mat, n=10, color=leg, caps='T')
    return m


def mannequin(color, legs='#33343c', skin='#ece8e1', dress=False):
    """Abstract shop mannequin on a round base, about 210 triangles."""
    m = RB('mannequin')

    def loft(rs, col, x=0.0, n=7):
        V = [(x + rx * math.cos(a) + ox, ry * math.sin(a), z) for z, rx, ry, ox in rs for a in np.linspace(0, 2 * PI, n + 1)[:-1]]
        F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rs) - 1) for j in range(n)]
        m.add(V, F, 'A', color=col, smooth=True)
    if dress:
        loft([(.50, .27, .22, 0), (.98, .15, .11, 0), (1.20, .17, .11, 0), (1.42, .18, .08, 0), (1.47, .05, .05, 0)], color, n=8)
        for sx in (-1, 1):
            loft([(.03, .035, .05, 0), (.52, .05, .055, 0)], skin, sx * .08, n=5)
    else:
        for sx in (-1, 1):
            loft([(.03, .05, .07, sx * .03), (.45, .06, .065, sx * .01), (.90, .09, .09, 0)], legs, sx * .085, n=5)
        loft([(.84, .165, .11, 0), (1.05, .15, .10, 0), (1.24, .18, .115, 0), (1.42, .185, .08, 0), (1.47, .05, .05, 0)], color, n=8)
    for sx in (-1, 1):
        loft([(.86, .028, .03, sx * .07), (1.12, .038, .04, sx * .055), (1.41, .05, .05, 0)], skin if dress else color, sx * .20, n=5)
    loft([(1.45, .045, .045, 0), (1.55, .05, .05, 0)], skin, n=6)
    m.ellipsoid(0, 0, 1.65, .075, .09, .115, 'A', n=7, m=4, color=skin)
    m.cyl(0, 0, 0, .17, .015, 'A', n=8, color='#b9bcc0', caps='T')
    return m
