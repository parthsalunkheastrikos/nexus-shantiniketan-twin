"""Prove that window displays and fit-out match data/mall.json: python blender/check_displays.py (after build_levels.py)."""
import json, os, sys
from collections import defaultdict
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = sys.argv[1] if len(sys.argv) > 1 else 'C:/dev/tmp/nexus-raw'
units = {u['id']: u for u in json.load(open(os.path.join(HERE, '..', 'data', 'mall.json'), encoding='utf-8'))['units']}
bad, seen, sch, clothes = [], 0, defaultdict(lambda: defaultdict(int)), 0
for l in ('LG', 'UG', 'FF', 'SF', 'TF', '4F'):
    for uid, d in json.load(open(f'{RAW}/level_{l}.json', encoding='utf-8'))['anchors']['displays'].items():
        c = units[uid]['category']; seen += 1
        n = d['mannequin'] + d['rack']
        clothes += n > 0
        if n and c not in ('fashion', 'anchor'):
            bad.append((uid, units[uid]['name'], c, d))
        if not d['room'] and units[uid]['status'] == 'operational':
            sch[c][d['scheme']] += 1
inline = [u for u in units.values() if not u['kiosk'] and u['level'] != 'RF' and u['id'] != 'TF-006']
print('checked', seen, 'of', len(inline), 'units;', clothes, 'show clothes; wrong:', bad)
for c, v in sch.items():
    print(f'  {c:12s} {sum(v.values()):3d} shops, {len(v)} schemes', dict(v))
sys.exit(1 if bad or seen != len(inline) else 0)
