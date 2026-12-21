# Helpers for reading and writing keyform positions in a Cubism .cmo3 main.xml (text level, keeps formatting).
import re, xml.etree.ElementTree as ET

class Doc:
    def __init__(self, path):
        self.path = path; self.txt = open(path, encoding='utf-8').read(); self._parse()
    def _parse(self):
        self.root = ET.fromstring(self.txt.encode('utf-8'))
        self.ids = {e.get('xs.id'): e for e in self.root.iter() if e.get('xs.id')}
        self.pmap = {}
        for p in self.root.iter('CParameterSource'):
            if p.get('xs.ref'): continue
            g = self.child(p, 'guid'); i = self.child(p, 'id'); self.pmap[g.get('uuid')] = i.get('idstr')
    def R(self, e): return self.ids.get(e.get('xs.ref'), e) if e is not None and e.get('xs.ref') else e
    def child(self, e, n): return next((self.R(c) for c in e if c.get('xs.n') == n), None)
    def source(self, tag, name):
        for e in self.root.iter(tag):
            if e.get('xs.ref'): continue
            if any(c.get('xs.n') == 'localName' and c.text == name for c in e.iter('s')): return e
        raise KeyError(name)
    def keyforms(self, tag, name):
        """Parameter combination of each keyform, in the order the forms (and position arrays) appear."""
        e = self.source(tag, name)
        kg = next(self.R(c) for c in e.iter('KeyformGridSource')); fk = {}
        for kog in kg.iter('KeyformOnGrid'):
            acc = {}
            for kop in kog.iter('KeyOnParameter'):
                b = self.R(next(c for c in kop if c.tag == 'KeyformBindingSource'))
                pid = self.pmap[self.R(next(c for c in b if c.get('xs.n') == 'parameterGuid')).get('uuid')]
                keys = [float(c.text) for c in next(c for c in b if c.get('xs.n') == 'keys')]
                acc[pid] = keys[int(next(c for c in kop if c.get('xs.n') == 'keyIndex').text)]
            fk[self.R(next(c for c in kog if c.get('xs.n') == 'keyformGuid')).get('xs.id')] = acc
        form = {'CWarpDeformerSource': 'CWarpDeformerForm', 'CArtMeshSource': 'CArtMeshForm', 'CRotationDeformerSource': 'CRotationDeformerForm'}[tag]
        return [fk[next(c for c in f.iter('CFormGuid') if c.get('xs.n') == 'guid').get('xs.ref')] for f in e.iter(form)]
    def _segment(self, tag, name):
        end_tag = f'</{tag}>'
        for m in re.finditer(f'<{tag} ', self.txt):
            s = m.start(); e = self.txt.index(end_tag, s)
            if f'<s xs.n="localName">{name}</s>' in self.txt[s:e]: return s, e
        raise KeyError(name)
    def positions(self, tag, name, field='positions'):
        """Returns [(paramdict, [floats])] for every keyform."""
        s, e = self._segment(tag, name); seg = self.txt[s:e]; order = self.keyforms(tag, name)
        arrs = list(re.finditer(rf'<float-array xs.n="{field}" count="\d+">([^<]*)</float-array>', seg))[-len(order):]
        return [(o, list(map(float, m.group(1).split()))) for o, m in zip(order, arrs)]
    def set_positions(self, tag, name, values, field='positions'):
        """values: list of float lists in keyform order."""
        s, e = self._segment(tag, name); seg = self.txt[s:e]; order = self.keyforms(tag, name)
        arrs = list(re.finditer(rf'(<float-array xs.n="{field}" count="(\d+)">)([^<]*)(</float-array>)', seg))[-len(order):]
        assert len(values) == len(arrs)
        out = []; last = 0
        for m, v in zip(arrs, values):
            assert len(v) == int(m.group(2)), (name, len(v), m.group(2))
            out.append(seg[last:m.start(3)]); out.append(' '.join(f'{x:.6g}' for x in v)); last = m.end(3)
        out.append(seg[last:]); self.txt = self.txt[:s] + ''.join(out) + self.txt[e:]
    def save(self, path): open(path, 'w', encoding='utf-8', newline='').write(self.txt)
