"""Collect per-level node lists, triangle counts and anchors into app/public/models/manifest.json."""
import json, os, sys
raw, out = sys.argv[1:3]
order = ['LG', 'UG', 'FF', 'SF', 'TF', '4F', 'RF']
m = dict(notes=["Metres, y-up: x = east, y = height above UG floor, z = -north. Anchor points are plan [e, n] plus height h.",
                "Nodes: level_<ID>_floor | _ceiling | _structure | _glass, unit_<id>_shell, unit_<id>_front. Hide *_ceiling for top-down views.",
                "signs: clean fascia per unit; at = centre, w x size in metres, heading = degrees counter-clockwise from east of the fascia's left-to-right direction.",
                "Materials with extras.transparent are alpha blended (glass). light_* materials are emissive only; add real lights in the app."],
         levels={})
for i in order:
    p, g = os.path.join(raw, f'level_{i}.json'), os.path.join(out, f'level_{i}.glb')
    if os.path.exists(p) and os.path.exists(g):
        d = json.load(open(p, encoding='utf-8'))
        d['bytes'] = os.path.getsize(g)
        d['nodes'] = {k: v['tris'] for k, v in d['nodes'].items()}
        m['levels'][i] = d
k = os.path.join(raw, 'kit.json')
if os.path.exists(k):
    m['kit'] = dict(file='kit.glb', nodes=json.load(open(k)))
k = os.path.join(raw, 'lightmaps.json')
if os.path.exists(k):
    m['lightmaps'] = json.load(open(k))
    m['notes'].append('lightmaps: daytime, use with the second UV set (TEXCOORD_1), sRGB, flipY=false, lightMapIntensity as listed; no other ambient light needed.')
json.dump(m, open(os.path.join(out, 'manifest.json'), 'w', encoding='utf-8'), separators=(',', ':'))
print('manifest', {k: (v['tris'], v['draws'], v['bytes']) for k, v in m['levels'].items()})
