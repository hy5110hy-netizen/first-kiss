# Widen the mouth movement: scale each mouth keyform's offset from the rest keyform.
#   python mouthamp.py in.xml out.xml [open pucker smile]
# ParamMouthOpenY lives on the LowerLip and Face meshes (keyforms 0 and 1). Those mesh segments end with one
# extra "positions" array (the art placement), so the keyforms are the FIRST two arrays, not the last.
# ParamMouthForm lives on the "Mouth Form" warp (keyforms -1, 0, +1; no extra array).
import re, sys, numpy as np
src, dst = sys.argv[1:3]
k_open, k_pucker, k_smile = map(float, sys.argv[3:6]) if len(sys.argv) > 5 else (1.8, 2.0, 1.3)
t = open(src, encoding='utf-8').read()
def segment(tag, name):
    for m in re.finditer(f'<{tag} ', t):
        s = m.start(); e = t.index(f'</{tag}>', s)
        if f'<s xs.n="localName">{name}</s>' in t[s:e]: return s, e
    raise KeyError(name)
def scale(tag, name, n_kf, rest, gains):
    global t
    s, e = segment(tag, name); seg = t[s:e]
    arrs = list(re.finditer(r'<float-array xs.n="positions" count="\d+">([^<]*)</float-array>', seg))[:n_kf]
    vals = [np.array(m.group(1).split(), float) for m in arrs]
    out, last = [], 0
    for i, (m, v) in enumerate(zip(arrs, vals)):
        n = vals[rest] + (v - vals[rest]) * gains[i]
        out += [seg[last:m.start(1)], ' '.join(f'{x:.8g}' for x in n)]; last = m.end(1)
    out.append(seg[last:]); t = t[:s] + ''.join(out) + t[e:]
    print(name, 'max offset', [round(float(np.abs(v - vals[rest]).max()), 4) for v in vals], 'x', gains)
scale('CArtMeshSource', 'LowerLip', 2, 0, [1, k_open])
scale('CArtMeshSource', 'Face', 2, 0, [1, k_open])
scale('CWarpDeformerSource', 'Mouth Form', 3, 1, [k_pucker, 1, k_smile])
open(dst, 'w', encoding='utf-8', newline='').write(t)
