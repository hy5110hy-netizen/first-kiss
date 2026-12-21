# Usage: python fitmap.py main.xml sweep.json characters/<name>/map.json
# Fits the affine map from the Face mesh's own coordinates (Face Turn normalized) to screen pixels at rest.
import json, sys, numpy as np
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cmo3xml import Doc
src, sweepf, outf = sys.argv[1:4]
doc = Doc(src)
forms = doc.positions('CArtMeshSource', 'Face')
rest = next(v for o, v in forms if all(x == 0 for x in o.values()))
p = np.array(rest).reshape(-1, 2)
sw = json.load(open(sweepf)); face = next(x for x in sw['drawables'] if x['id'] == 'Face')
s = np.array(face['v']['rest']).reshape(-1, 2)
print('vertices xml', len(p), 'core', len(s))
A = np.hstack([p, np.ones((len(p), 1))]); M, res, *_ = np.linalg.lstsq(A, s, rcond=None)
err = np.abs(A @ M - s).max(); print('affine screen = [u v 1] @ M\n', M.round(4), '\nmax error px', round(err, 3))
json.dump({'faceTurnToScreen': M.tolist()}, open(outf, 'w'))
