"""Joint solve ("structured bundle adjustment") of photo cameras and the facade schedule.

Unknowns: every camera (position, yaw, pitch, roll, focal, principal point, k1), shared band heights, panel edges along
each facade, panel projections and the two eastern corners. Anchors: plan geometry (data/mall.json).
Facade planes: S = diagonal n = S0 + S1*e (from the plan), E: e = xE, N: n = yN. World = metres (e, n, z).
Writes blender/exterior/solved.json."""
import json, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import picks

S1 = -15.44 / 77.16
S0 = -36.56 + 26.5 * S1
sl = math.hypot(1, S1)
SN = np.array([S1 / sl, -1 / sl])          # outward normal of the south face
SN = SN if SN[1] < 0 else -SN


class Vars:
    def __init__(s):
        s.n, s.v, s.p, s.w = [], [], [], []

    def add(s, name, val, sig):
        if name not in s.n:
            s.n.append(name); s.v.append(val); s.p.append(val); s.w.append(1 / sig)

    def idx(s):
        return {k: i for i, k in enumerate(s.n)}


def world(ob, g):
    """ob = (plane, along, z, d)"""
    pl, a, z, d = ob
    q = lambda k: g(k) if isinstance(k, str) else k
    z = q(z)
    if pl == 'P':
        return (a[0], a[1], z)
    d = q(d)
    if pl == 'S':
        e = q(a)
        return (e + SN[0] * d, S0 + S1 * e + SN[1] * d, z)
    if pl == 'E':
        return (q('xE') + d, q(a), z)
    if pl == 'N':
        return (q(a), q('yN') + d, z)
    if pl == 'SE':                      # both faces offset by d
        e = q('xSE') + d
        # line offset by d: n = S0 + S1*e - d*sl
        return (e, S0 + S1 * e - d * sl, z)
    if pl == 'NE':
        return (q('xE') + d, q('yN') + d, z)
    raise KeyError(pl)


def rot(yaw, pitch, roll):
    """camera axes (right, up, forward) in world; yaw clockwise from north, pitch up positive."""
    cy, sy, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch)
    f = np.array([sy * cp, cy * cp, sp])
    r = np.array([cy, -sy, 0.0])
    u = np.cross(r, f)
    cr, sr = math.cos(roll), math.sin(roll)
    return np.stack([r * cr + u * sr, -r * sr + u * cr, f])


def project(P, c, W, H):
    x, y, z, yaw, pitch, roll, f, cx, cy, k1 = c
    R = rot(yaw, pitch, roll)
    q = (np.asarray(P) - np.array([x, y, z])) @ R.T
    zz = np.where(q[:, 2] > .1, q[:, 2], .1)
    a, b = q[:, 0] / zz, q[:, 1] / zz
    r2 = a * a + b * b
    s = 1 + k1 * r2
    F = f * W
    return np.stack([W / 2 + cx * W + F * a * s, H / 2 + cy * W - F * b * s], 1), q[:, 2]


CN = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'f', 'cx', 'cy', 'k1']


def pnp(name):
    """Initial camera from the structure priors: best of a few focal lengths."""
    import cv2
    W, H = picks.CAMS[name]['size']
    g = lambda k: picks.STRUCT[k][0]
    oo = [o for o in picks.OBS[name] if o[0] is not None and o[1] is not None]
    P = np.array([world(o[2:], g) for o in oo]); m = np.array([o[:2] for o in oo], float)
    best = None
    for f in picks.CAMS[name]['f']:
        K = np.array([[f * W, 0, W / 2], [0, f * W, H / 2], [0, 0, 1.0]])
        for fl in (cv2.SOLVEPNP_SQPNP, cv2.SOLVEPNP_EPNP):
            ok, rv, tv = cv2.solvePnP(P, m, K, None, flags=fl)
            if not ok:
                continue
            rv, tv = cv2.solvePnPRefineLM(P, m, K, None, rv, tv)
            q = cv2.projectPoints(P, rv, tv, K, None)[0][:, 0]
            R = cv2.Rodrigues(rv)[0]
            if ((P @ R.T + tv.T)[:, 2] < 0).any():
                continue
            e = np.median(np.linalg.norm(q - m, axis=1))
            if best is None or e < best[0]:
                C = (-R.T @ tv)[:, 0]
                r, u, fw = R[0], -R[1], R[2]
                yaw, pitch = math.atan2(fw[0], fw[1]), math.asin(fw[2])
                b = rot(yaw, pitch, 0)
                best = (e, [*C, yaw, pitch, math.atan2(r @ b[1], r @ b[0]), f, 0, 0, 0])
    print(name, 'init', round(best[0], 1), 'px', [round(float(x), 2) for x in best[1]])
    return best[1]


def run(views, iters=60, verbose=True):
    V = Vars()
    for k, (v, s) in picks.STRUCT.items():
        V.add(k, v, s)
    for name in views:
        c = picks.CAMS[name]
        sig = c.get('sig', {})
        dflt = dict(x=60, y=60, z=30, yaw=.6, pitch=.4, roll=.05, f=.12, cx=.01, cy=.04, k1=.02)
        for k, v in zip(CN, pnp(name)):
            V.add(f'{name}.{k}', v, sig.get(k, dflt[k]))
    ix = V.idx()
    obs = []
    for name in views:
        for o in picks.OBS[name]:
            obs.append((name, o))
            for k in o[2:]:
                if isinstance(k, str) and k not in ('S', 'E', 'N', 'P', 'SE', 'NE') and k not in ix:
                    raise SystemExit(f'{name}: unknown variable {k}')
    v = np.array(V.v, float); p = np.array(V.p, float); w = np.array(V.w, float)

    byview = {n: [o for m_, o in obs if m_ == n] for n in views}
    span, uses, k0 = {}, {}, 0
    for n in views:
        span[n] = (k0, k0 + 2 * len(byview[n])); k0 = span[n][1]
        nm = {t for o in byview[n] for t in o[2:] if isinstance(t, str) and t in ix}
        nm |= {{'E': 'xE', 'N': 'yN', 'SE': 'xSE'}.get(o[2]) for o in byview[n]} - {None}
        if any(o[2] == 'NE' for o in byview[n]):
            nm |= {'xE', 'yN'}
        uses[n] = [ix[t] for t in nm] + [ix[f'{n}.{t}'] for t in CN]

    def view_eval(name, v):
        g = lambda k: v[ix[k]]
        W, H = picks.CAMS[name]['size']
        oo = byview[name]
        P = np.array([world(o[2:], g) for o in oo])
        c = [g(f'{name}.{k}') for k in CN]
        q, dep = project(P, c, W, H)
        m = np.array([[np.nan if t is None else t for t in o[:2]] for o in oo], float)
        r = (q - m) / (picks.CAMS[name].get('px', 1.0))
        return np.where(np.isnan(r), 0, r).ravel(), (name, oo, P, q, m, dep, c)

    view_resid = lambda name, v: view_eval(name, v)[0]

    def resid(v, full=False):
        ev = [view_eval(n, v) for n in views]
        r = np.concatenate([e[0] for e in ev])
        return (r, [e[1] for e in ev]) if full else r

    lam = 1e-2
    def cost(v):
        r = resid(v); c = 3.0
        return float((c * c * np.log1p((r / c) ** 2)).sum() + (((v - p) * w) ** 2).sum())
    C = cost(v)
    for it in range(iters):
        r = resid(v)
        J = np.zeros((len(r), len(v)))
        for name in views:                         # each variable only touches the views (and rows) that use it
            a0, a1 = span[name]
            r0 = r[a0:a1]
            for i in uses[name]:
                h = 1e-5 * max(1, abs(v[i])); vv = v.copy(); vv[i] += h
                J[a0:a1, i] = (view_resid(name, vv) - r0) / h
        iw = 1 / (1 + (r / 3.0) ** 2)
        A = J.T @ (J * iw[:, None]) + np.diag(w ** 2)
        b = J.T @ (iw * r) + w ** 2 * (v - p)
        ok = False
        for _ in range(12):
            dv = -np.linalg.solve(A + lam * np.diag(np.diag(A)), b)
            Cn = cost(v + dv)
            if Cn < C:
                v = v + dv; ok = True; lam = max(lam / 5, 1e-9); break
            lam *= 4
        if not ok or C - Cn < 1e-5 * C:
            C = min(C, Cn); break
        C = Cn
    r, info = resid(v, True)
    g = lambda k: v[ix[k]]
    cov = np.linalg.inv(A + 1e-12 * np.eye(len(v)))
    sd = np.sqrt(np.diag(cov))
    res = dict(struct={k: round(float(g(k)), 3) for k in picks.STRUCT}, sd={k: round(float(sd[ix[k]]), 3) for k in picks.STRUCT}, cams={}, S0=S0, S1=S1)
    for name, oo, P, q, m, dep, c in info:
        W, H = picks.CAMS[name]['size']
        e = np.where(np.isnan(m), 0, q - m)
        d = np.linalg.norm(e, axis=1)
        em = d * dep / (c[6] * W)          # metres in a plane facing the camera
        res['cams'][name] = dict(zip(CN, map(float, c)), size=[W, H], n=len(oo), rms_px=round(float(np.sqrt((d ** 2).mean())), 2),
                                 rms_m=round(float(np.sqrt((em ** 2).mean())), 3), median_m=round(float(np.median(em)), 3), max_m=round(float(em.max()), 2))
        if verbose:
            cc = dict(zip(CN, c))
            print(f"\n== {name}: pos ({c[0]:.1f},{c[1]:.1f},{c[2]:.1f}) yaw {math.degrees(c[3]):.1f} pitch {math.degrees(c[4]):.1f} roll {math.degrees(c[5]):.1f} f {c[6]:.3f} cx {c[7]:.3f} cy {c[8]:.3f} k1 {c[9]:.3f}"
                  f" | rms {res['cams'][name]['rms_px']}px {res['cams'][name]['rms_m']}m max {res['cams'][name]['max_m']}m")
            for o, ei, mi in sorted(zip(oo, e, em), key=lambda t: -t[2])[:4]:
                print(f'   {mi:5.2f} m  dx {ei[0]:6.1f} dy {ei[1]:6.1f}  {o}')
    if verbose:
        print()
        for k in picks.STRUCT:
            print(f"{k:10s} {g(k):8.2f} +-{sd[ix[k]]:.2f}   (prior {picks.STRUCT[k][0]})")
    return res


if __name__ == '__main__':
    views = sys.argv[1].split(',') if len(sys.argv) > 1 else list(picks.CAMS)
    res = run(views)
    json.dump(res, open(os.path.join(os.path.dirname(HERE), 'solved.json'), 'w'), indent=1)
