# Widen the eyeball travel: scale the iris keyforms around their centre.
#   python gaze.py in.xml out.xml [kx ky]
# Seorin's IrisFullL/R meshes carry 4 corner keyforms (ParamEyeBallX/Y = +-1). Their mesh segment also ends
# with one extra "positions" array (the art placement), so the keyform arrays are the first four, not the last.
import re, sys, numpy as np
src, dst = sys.argv[1:3]; kx, ky = (float(sys.argv[3]), float(sys.argv[4])) if len(sys.argv) > 4 else (1.65, 1.43)
t = open(src, encoding='utf-8').read()
def segment(name):
    for m in re.finditer('<CArtMeshSource ', t):
        s = m.start(); e = t.index('</CArtMeshSource>', s)
        if f'<s xs.n="localName">{name}</s>' in t[s:e]: return s, e
for name in ['IrisFullL', 'IrisFullR']:
    s, e = segment(name); seg = t[s:e]
    arrs = list(re.finditer(r'(<float-array xs.n="positions" count="(\d+)">)([^<]*)(</float-array>)', seg))[:4]
    vals = [np.array(m.group(3).split(), float).reshape(-1, 2) for m in arrs]
    c = np.mean(vals, 0)
    out, last = [], 0
    for m, v in zip(arrs, vals):
        n = c + (v - c) * [kx, ky]
        out.append(seg[last:m.start(3)]); out.append(' '.join(f'{x:.8g}' for x in n.ravel())); last = m.end(3)
    out.append(seg[last:]); t = t[:s] + ''.join(out) + t[e:]
    print(name, 'travel u', round(float(np.ptp([v[:, 0].mean() for v in vals])), 4), '->', round(float(np.ptp([v[:, 0].mean() for v in vals])) * kx, 4))
open(dst, 'w', encoding='utf-8', newline='').write(t)
