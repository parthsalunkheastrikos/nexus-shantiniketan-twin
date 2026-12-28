"""Second UV set and lightmap helpers.
Charts are connected sets of coplanar faces, projected flat (so they cannot overlap), packed with a skyline packer."""
import math
import numpy as np
from . import materials as M

SIZE = 2048
PAD = 1
# no lightmap: glass, lamps, screens, foliage cards and metals. They all point at one reserved neutral texel.
SKIP = {n for n, s in M.SPEC.items() if 'a' in s or 'e' in s or s.get('mask')} | {'steel', 'rubber', 'metal_dark', 'truss_dark', 'step_metal', 'gloss_black', 'paint_gloss', 'solar', 'water', 'gold'}


class _UF:
    def __init__(s, n):
        s.p = list(range(n))

    def find(s, a):
        while s.p[a] != a:
            s.p[a] = s.p[s.p[a]]
            a = s.p[a]
        return a


def charts(mbs):
    """[(node index, face indices)], per chart: 2D coords per corner and size in metres."""
    skip = np.array([M.name_of(i) in SKIP for i in range(len(M.SPEC))])
    out = []
    for ni, mb in enumerate(mbs):
        b = mb.freeze()
        nf = len(b.S)
        st = np.concatenate([[0], np.cumsum(b.S)[:-1]])
        fid = np.repeat(np.arange(nf), b.S)
        nx = np.arange(len(b.L)) + 1
        nx[st + b.S - 1] = st
        P, Q = b.V[b.L], b.V[b.L[nx]]
        n = np.zeros((nf, 3))
        np.add.at(n, fid, np.cross(P - P[st][fid], Q - P[st][fid]))
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        d = (P[st] * n).sum(1)
        use = ~skip[b.M]
        key = {}
        qn = np.round(n * 200).astype(int)
        qd = np.round(d * 100).astype(int)
        for f in np.nonzero(use)[0]:
            key.setdefault((*qn[f], qd[f], b.M[f]), []).append(int(f))      # split by material too: keeps the deck off the mall floor chart
        qv = np.round(b.V * 200).astype(np.int64)
        vk = (qv[:, 0] + 40000) * 80001 * 20001 + (qv[:, 1] + 40000) * 20001 + (qv[:, 2] + 5000)
        for fs in key.values():
            if len(fs) == 1:
                groups = [fs]
            else:
                uf, seen = _UF(len(fs)), {}
                for i, f in enumerate(fs):
                    for v in vk[b.L[st[f]:st[f] + b.S[f]]]:
                        j = seen.setdefault(int(v), i)
                        if j != i:
                            uf.p[uf.find(i)] = uf.find(j)
                g = {}
                for i, f in enumerate(fs):
                    g.setdefault(uf.find(i), []).append(f)
                groups = list(g.values())
            for g in groups:
                loops = np.concatenate([np.arange(st[f], st[f] + b.S[f]) for f in g])
                nn = n[g[0]]
                if abs(nn[2]) > .75:
                    t = np.array([1.0, 0, 0])
                else:
                    t = np.array([-nn[1], nn[0], 0])
                    t /= max(np.linalg.norm(t), 1e-9)
                s = np.cross(nn, t)
                s /= max(np.linalg.norm(s), 1e-9)
                X = b.V[b.L[loops]]
                uv = np.stack([X @ t, X @ s], 1)
                uv -= uv.min(0)
                w, h = uv.max(0)
                if h > w:
                    uv = uv[:, ::-1]
                    w, h = h, w
                out.append((ni, loops, uv, w, h))
    return out


def pack(ch, size=SIZE):
    """Largest common texel density that fits; returns density and pixel positions."""
    W = np.array([c[3] for c in ch])
    H = np.array([c[4] for c in ch])
    order = np.lexsort((-W, -H))

    def attempt(dn):
        w = np.maximum(np.ceil(W * dn).astype(int), 1) + 1 + 2 * PAD
        h = np.maximum(np.ceil(H * dn).astype(int), 1) + 1 + 2 * PAD
        if w.max() > size - 6 or (w * h).sum() > size * size * .97:
            return None
        sky = np.zeros(size, int)
        sky[:8] = 8                     # neutral texel block in the corner
        pos = np.zeros((len(ch), 2), int)
        x_hint = 0
        for i in order:
            wi, hi = w[i], h[i]
            if wi <= 24:                # small charts: fill along a moving cursor, fast and tight enough
                best = None
                for k in range(0, size - wi, max(4, wi // 2)):
                    x = (x_hint + k) % (size - wi)
                    y = sky[x:x + wi].max()
                    if best is None or y < best[0]:
                        best = (y, x)
                    if k > 700 and best:
                        break
                y, x = best
                x_hint = x + wi
            else:
                v = np.lib.stride_tricks.sliding_window_view(sky, wi)
                m = v[::4].max(1) if wi > 200 else v.max(1)
                x = int(m.argmin()) * (4 if wi > 200 else 1)
                y = sky[x:x + wi].max()
            if y + hi > size:
                return None
            sky[x:x + wi] = y + hi
            pos[i] = x, y
        return pos
    lo, hi, best = 2.0, 40.0, None
    for _ in range(9):
        mid = (lo + hi) / 2
        p = attempt(mid)
        if p is None:
            hi = mid
        else:
            lo, best = mid, (mid, p)
    if best is None:
        raise RuntimeError('lightmap charts do not fit')
    return best


def assign(mbs, size=SIZE):
    """Returns (per node UV2 arrays, texels per metre)."""
    ch = charts(mbs)
    dn, pos = pack(ch, size)
    uv2 = [np.full((len(mb.freeze().L), 2), 3.5 / size) for mb in mbs]
    for (ni, loops, uv, w, h), (x, y) in zip(ch, pos):
        px = uv * dn + (x + PAD + .5, y + PAD + .5)
        uv2[ni][loops] = px / size
    return uv2, dn, len(ch)
