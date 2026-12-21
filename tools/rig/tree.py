# usage: tree.py main.xml -- prints the deformer/art-mesh hierarchy and each object's keyed parameters
import sys, xml.etree.ElementTree as ET
r = ET.parse(sys.argv[1]).getroot()
ids = {e.get('xs.id'): e for e in r.iter() if e.get('xs.id')}
R = lambda e: ids.get(e.get('xs.ref'), e) if e is not None and e.get('xs.ref') else e
def child(e, n): return next((R(c) for c in e if c.get('xs.n') == n), None)
pmap = {}
for p in r.iter('CParameterSource'):
    if p.get('xs.ref'): continue
    pmap[child(p, 'guid').get('uuid')] = child(p, 'id').get('idstr')
def params(obj):
    kg = next((R(c) for c in obj.iter('KeyformGridSource')), None)
    if kg is None: return []
    out = []
    for b in kg.iter('KeyformBindingSource'):
        b = R(b); g = child(b, 'parameterGuid')
        if g is not None and g.get('uuid') in pmap:
            keys = child(b, 'keys'); out.append(pmap[g.get('uuid')] + str([float(k.text) for k in keys] if keys is not None else ''))
    return sorted(set(out))
nodes = {}
for tag in ('CWarpDeformerSource', 'CRotationDeformerSource', 'CArtMeshSource'):
    for e in r.iter(tag):
        if e.get('xs.ref'): continue
        name = next((c.text for c in e.iter('s') if c.get('xs.n') == 'localName'), '?')
        guid = next((R(c) for c in e.iter('CDeformerGuid') if c.get('xs.n') == 'guid'), None)
        tgt = next((R(c) for c in e.iter('CDeformerGuid') if c.get('xs.n') == 'targetDeformerGuid'), None)
        if tag == 'CArtMeshSource': guid = None
        nodes[guid.get('uuid') if guid is not None else 'm'+name] = (tag[1:-12], name, tgt.get('uuid') if tgt is not None else None, params(e))
kids = {}
for g, (t, n, p, ps) in nodes.items(): kids.setdefault(p, []).append(g)
def show(g, depth):
    t, n, p, ps = nodes[g]; print('  ' * depth + f'{t}: {n}  ' + ' '.join(ps))
    for k in kids.get(g, []): show(k, depth + 1)
roots = [g for g, v in nodes.items() if v[2] not in nodes]
for g in roots: show(g, 0)
