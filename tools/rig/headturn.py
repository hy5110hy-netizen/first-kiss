# Haru-style head turn for any character rigged on the Seorin template.
#
#   python headturn.py characters/<name>/landmarks.json profiles/haru.json in.xml out.xml [sweep.json preview.json]
#
# characters/<name>/map.json (from fitmap.py) must sit next to landmarks.json.
#
# The profile gives (optionally per direction, see xLeft/xRight), for every facial landmark, how far it travels (in eye spans) at AngleX/AngleY = +-30.
# Those anchors are blended into a smooth displacement field over the head. The broad part of the field
# goes into the "Head XY" warp (it moves hair, face and accessories alike); the fine remainder goes into
# "Face Turn", which only carries the face layers. Corner keyforms (both angles at once) are the sum.
import json, sys, numpy as np
sys.path.insert(0, __file__.rsplit('\\', 1)[0].rsplit('/', 1)[0])
from cmo3xml import Doc

SIGMA = 0.32      # blending radius in eye spans
BACKGROUND = 0.02  # weight of the implicit zero far from every anchor


def anchors(lm, prof, direction):
    """direction: ('x', +1|-1) or ('y', +1|-1). Returns positions (px) and displacements (eye spans, screen)."""
    eL, eR = np.array(lm['eyes']['L'], float), np.array(lm['eyes']['R'], float)
    E = np.linalg.norm(eR - eL)
    P, V = [], []
    axis, s = direction
    if axis == 'x':
        # Optional per-direction tweaks: "xLeft" (turning to screen left) / "xRight" override keys of "x".
        pr = dict(prof['x']); pr.update(prof.get('xRight' if s > 0 else 'xLeft', {})); near = 'L' if s > 0 else 'R'
        role = lambda side: 'near' if side == near else 'far'
        val = lambda v: (s * v, 0.0)
    else:
        pr = prof['up'] if s > 0 else prof['down']
        role = lambda side: None
        val = lambda v: (0.0, v)
    def get(key, side=None, sub=None):
        v = pr[key]
        if sub is not None: v = v[sub]
        if isinstance(v, dict) and side is not None and axis == 'x': v = v[role(side)]
        return v
    def add(p, dxy): P.append(np.array(p, float)); V.append(dxy)
    # Eyes and brows: centre plus both ends, so the width change of the near/far side is reproduced.
    for side, c, xr in (('L', eL, lm['eyes']['Lx']), ('R', eR, lm['eyes']['Rx'])):
        outer, inner = (xr[0], xr[1]) if side == 'L' else (xr[1], xr[0]); out = -1 if side == 'L' else 1
        if axis == 'x':
            v = pr['eye'][role(side)]; d = (pr['eye'][role(side) + 'W'] - 1) * abs(xr[1] - xr[0]) / 2 / E
            add(c, val(v)); add((outer, c[1]), val(v + out * d * s)); add((inner, c[1]), val(v - out * d * s))
        else:
            for p in (c, (outer, c[1]), (inner, c[1])): add(p, val(pr['eye']))
    for side in ('L', 'R'):
        a, b = lm['brows'][side]; c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        outer, inner = (a, b) if side == 'L' else (b, a); out = -1 if side == 'L' else 1
        if axis == 'x':
            v = pr['brow'][role(side)]; d = (pr['brow'][role(side) + 'W'] - 1) * abs(b[0] - a[0]) / 2 / E
            add(c, val(v)); add(outer, val(v + out * d * s)); add(inner, val(v - out * d * s))
        else:
            for p in (c, outer, inner): add(p, val(pr['brow']))
    for k in ('top', 'tip', 'base'): add(lm['nose'][k], val(pr['nose'][k]))
    m = lm['mouth']
    if axis == 'x':
        d = (pr['mouthW'] - 1) * (m['R'][0] - m['L'][0]) / 2 / E
        add(m['C'], val(pr['mouth'])); add(m['L'], val(pr['mouth'] - d * s)); add(m['R'], val(pr['mouth'] + d * s))
    else:
        for k in ('C', 'L', 'R'): add(m[k], val(pr['mouth']))
    add(lm['chin'], val(pr['chin']))
    for side in ('L', 'R'):
        cy = (lm['eyes'][side][1] + m['C'][1]) / 2
        add((lm['eyes'][side][0], cy), val(pr['cheek']))
        pts = lm['outline'][side]
        ov = pr['outline'][role(side)] if axis == 'x' else pr['outline']
        for p, v in zip(pts, ov): add(p, val(v))
        add(lm['ears'][side], val(get('ear', side)))
        out = -1 if side == 'L' else 1
        for p in (pts[1], pts[3]): add((p[0] + out * 0.35 * E, p[1]), val(get('hairSide', side)))
    add(lm['hairline'], val(pr['hairline'])); add(lm['crown'], val(pr['crown']))
    for p in lm['hairEdge']: add(p, val(pr['hairEdge']))
    return np.array(P), np.array(V, float), E


class Field:
    def __init__(self, lm, prof):
        self.lm, self.prof = lm, prof
        eL, eR = np.array(lm['eyes']['L'], float), np.array(lm['eyes']['R'], float)
        self.E = np.linalg.norm(eR - eL); self.mid = (eL + eR) / 2
        self.sets = {d: anchors(lm, prof, d)[:2] for d in (('x', 1), ('x', -1), ('y', 1), ('y', -1))}
    def __call__(self, pts, ax, ay):
        """Screen displacement in pixels at pts (N,2) for AngleX=30*ax, AngleY=30*ay, ax, ay in {-1,0,1}."""
        out = np.zeros((len(pts), 2))
        for d, a in ((('x', int(np.sign(ax))), ax), (('y', int(np.sign(ay))), ay)):
            if a == 0: continue
            P, V = self.sets[d]
            r2 = (((pts[:, None, :] - P[None]) / self.E) ** 2).sum(-1)
            w = np.exp(-r2 / SIGMA ** 2)
            out += abs(a) * (w @ V) / (BACKGROUND + w.sum(1))[:, None] * self.E
        return out


def grid_shape(pos):
    """Columns+1 of a warp grid from its rest positions (x increases along a row)."""
    p = np.array(pos).reshape(-1, 2); n = len(p)
    for c in range(2, n):
        if n % c == 0 and p[c, 0] < p[c - 1, 0] - 1e-9: return c, n // c
    raise ValueError('grid')


class Rig:
    """Coordinate maps of the Seorin template: Head XY (rotation-local px) -> Face Turn space -> screen."""
    def __init__(self, doc, mapjson):
        self.M = np.array(json.load(open(mapjson))['faceTurnToScreen'])
        self.hxy = self._rest(doc, 'Head XY'); self.ft = self._rest(doc, 'Face Turn')
        h = self.hxy; self.h0 = h.min(0); self.hs = h.max(0) - h.min(0)
        f = self.ft; self.f0 = f.min(0); self.fs = f.max(0) - f.min(0)   # Face Turn box in Head XY normalized
        self.hc, self.hr = grid_shape(self.hxy.ravel()); self.fc, self.fr = grid_shape(self.ft.ravel())
    @staticmethod
    def _rest(doc, name):
        return np.array(next(v for o, v in doc.positions('CWarpDeformerSource', name) if all(x == 0 for x in o.values()))).reshape(-1, 2)
    def hn_to_screen(self, hn): return np.hstack([(hn - self.f0) / self.fs, np.ones((len(hn), 1))]) @ self.M
    def screen_to_hn(self, s):
        ftn = np.linalg.solve(self.M[:2].T, (s - self.M[2]).T).T
        return ftn * self.fs + self.f0
    def d_screen_to_hn(self, d): return np.linalg.solve(self.M[:2].T, d.T).T * self.fs
    def hxy_screen(self): return self.hn_to_screen((self.hxy - self.h0) / self.hs)
    def ft_screen(self): return self.hn_to_screen(self.ft)


def bilinear(grid_pts, cols, rows, values, q):
    """Interpolates values given on a (rows x cols) grid whose rest points are grid_pts, at query points q
    expressed in the same space. Assumes the rest grid is close to axis-aligned and regular."""
    g = grid_pts.reshape(rows, cols, 2); x = g[0, :, 0]; y = g[:, 0, 1]
    fx = np.clip(np.interp(q[:, 0], x, np.arange(cols)), 0, cols - 1 - 1e-9)
    fy = np.clip(np.interp(q[:, 1], y, np.arange(rows)), 0, rows - 1 - 1e-9)
    i, j = fx.astype(int), fy.astype(int); tx, ty = (fx - i)[:, None], (fy - j)[:, None]
    v = values.reshape(rows, cols, -1)
    return (v[j, i] * (1 - tx) * (1 - ty) + v[j, i + 1] * tx * (1 - ty) + v[j + 1, i] * (1 - tx) * ty + v[j + 1, i + 1] * tx * ty)


def solve(lm, prof, doc, mapjson):
    rig = Rig(doc, mapjson); F = Field(lm, prof)
    hs, fs = rig.hxy_screen(), rig.ft_screen()
    hn_hxy = (rig.hxy - rig.h0) / rig.hs
    out = {}
    for name in ('Head XY', 'Face Turn'):
        forms = doc.positions('CWarpDeformerSource', name); new = []
        for o, v in forms:
            ax, ay = o.get('ParamAngleX', 0) / 30, o.get('ParamAngleY', 0) / 30
            dh = F(hs, ax, ay)                              # field at Head XY nodes (screen px)
            if name == 'Head XY':
                d = rig.d_screen_to_hn(dh) * rig.hs         # -> Head XY local px
                new.append((rig.hxy + d).ravel().tolist())
            else:
                coarse = bilinear(hn_hxy, rig.hc, rig.hr, dh, rig.ft)   # what Head XY already gives here
                d = rig.d_screen_to_hn(F(fs, ax, ay) - coarse)
                new.append((rig.ft + d).ravel().tolist())
        out[name] = new
    return rig, F, out


def preview(rig, F, sweep, poses):
    """Vertex positions (model units) every drawable would get, approximating the warp chain."""
    hair = {'FringeL', 'FringeR', 'WispL', 'WispR', 'BackHair', 'Smile', 'IrisR', 'IrisL'}
    body = {'CoatAndKnit', 'Neck'}
    c = sweep['canvas']; ppu, ox, oy = c['PixelsPerUnit'], c['CanvasOriginX'], c['CanvasOriginY']
    hs, fs = rig.hxy_screen(), rig.ft_screen(); hn_hxy = (rig.hxy - rig.h0) / rig.hs
    res = {}
    for name, (ax, ay) in poses.items():
        dh = F(hs, ax, ay); df = F(fs, ax, ay) - bilinear(hn_hxy, rig.hc, rig.hr, dh, rig.ft)
        res[name] = {}
        for dr in sweep['drawables']:
            p = np.array(dr['v']['rest'], float).reshape(-1, 2)
            if dr['id'] in body: q = p
            else:
                hn = rig.screen_to_hn(p)
                q = p + bilinear(hn_hxy, rig.hc, rig.hr, dh, hn)
                if dr['id'] not in hair: q = q + bilinear(rig.ft, rig.fc, rig.fr, df, hn)
            m = np.stack([(q[:, 0] - ox) / ppu, (oy - q[:, 1]) / ppu], 1)
            res[name][dr['id']] = [round(x, 6) for x in m.ravel().tolist()]
    return res


if __name__ == '__main__':
    lmf, proff, src, dst = sys.argv[1:5]
    lm, prof = json.load(open(lmf, encoding='utf-8')), json.load(open(proff, encoding='utf-8'))
    doc = Doc(src)
    import os
    rig, F, out = solve(lm, prof, doc, os.path.join(os.path.dirname(lmf), 'map.json'))
    for name, forms in out.items(): doc.set_positions('CWarpDeformerSource', name, forms)
    doc.save(dst); print('wrote', dst, 'eye span', round(F.E, 1))
    if len(sys.argv) > 6:
        sweep = json.load(open(sys.argv[5]))
        poses = {'x30': (1, 0), 'x-30': (-1, 0), 'y30': (0, 1), 'y-30': (0, -1), 'x30y30': (1, 1), 'x-30y-30': (-1, -1), 'x15': (.5, 0)}
        json.dump(preview(rig, F, sweep, poses), open(sys.argv[6], 'w')); print('preview', sys.argv[6])
