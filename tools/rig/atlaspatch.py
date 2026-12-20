# Preview a PSD edit without Cubism: repaint the edited layers inside the exported texture atlas.
#
#   python atlaspatch.py new.psd uv.json texture_in.png texture_out.png Face Neck BrowL BrowR
#
# uv.json comes from lab/uvdump.cjs (rest vertices in canvas px, UVs, indices). For each mesh the map
# atlas px -> art px is fitted from its vertices (art = inverse of the rig's art->screen map, as in psdsym.py),
# and every atlas pixel covered by the mesh triangles is resampled from the new layer.
import json, sys, os, numpy as np
from PIL import Image
from psd_tools import PSDImage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

psdf, uvf, tin, tout, *names = sys.argv[1:]
psd = PSDImage.open(psdf); W, H = psd.size; lay = {l.name: l for l in psd.descendants()}
U = json.load(open(uvf)); tex = np.array(Image.open(tin).convert('RGBA')).astype(np.float32); TS = tex.shape[0]

# art -> screen at rest for each mesh (same maps as psdsym.py)
import importlib.util
FX0, FW, FY0, FH = 269.20, 501.6, 63.66, 579.537
MAP = np.array(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'work', 'map.json')))['faceTurnToScreen'])
def affine(fn):
    P = np.array([[0., 0.], [1., 0.], [0., 1.]]); Q = fn(P)
    A = np.eye(3); A[:2, :2] = np.stack([Q[1] - Q[0], Q[2] - Q[0]], 1); A[:2, 2] = Q[0]; return A
A2FT = affine(lambda p: np.c_[(p[:, 0] - FX0) / FW, (p[:, 1] - FY0) / FH]); FT2S = affine(lambda uv: np.c_[uv, np.ones(len(uv))] @ MAP)
MID, TH, AXIS = (499.2, 349.7), np.radians(15.27), -2.0
BROW_INNER, BROW_OUTER, BROW_SRC = 24.0, 128.0, {-1: (33.3, 116.8), 1: (14.6, 138.6)}
cu, su = np.cos(TH), np.sin(TH)
A2L = affine(lambda p: np.c_[(p[:, 0] - MID[0]) * cu - (p[:, 1] - MID[1]) * su, (p[:, 0] - MID[0]) * su + (p[:, 1] - MID[1]) * cu])
def brow_level(side):
    i0, o0 = BROW_SRC[side]; k = (BROW_OUTER - BROW_INNER) / (o0 - i0)
    return affine(lambda q: np.c_[AXIS + side * (BROW_INNER + (side * (q[:, 0] - AXIS) - i0) * k), q[:, 1]])
HEAD = FT2S @ A2FT
A2S = {'Face': HEAD, 'BrowL': FT2S @ A2FT @ np.linalg.inv(A2L) @ brow_level(-1) @ A2L,
       'BrowR': FT2S @ A2FT @ np.linalg.inv(A2L) @ brow_level(1) @ A2L, 'Neck': np.eye(3)}
A2S['CoatAndKnit'] = np.eye(3)   # body layers sit at their art position
def ap(A, p): return p @ A[:2, :2].T + A[:2, 2]


def canvas(name):
    l = lay[name]; a = np.zeros((H, W, 4), np.float32); x0, y0, x1, y1 = l.bbox
    a[y0:y1, x0:x1] = np.asarray(l.topil().convert('RGBA'), np.float32); return a


def sample(img, x, y):
    x = np.clip(x, 0, W - 1.001); y = np.clip(y, 0, H - 1.001); x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int)
    fx = (x - x0)[:, None]; fy = (y - y0)[:, None]
    pm = img.copy(); pm[..., :3] *= pm[..., 3:4] / 255.0
    v = pm[y0, x0] * (1 - fx) * (1 - fy) + pm[y0, x0 + 1] * fx * (1 - fy) + pm[y0 + 1, x0] * (1 - fx) * fy + pm[y0 + 1, x0 + 1] * fx * fy
    a = v[:, 3:4]; v[:, :3] = np.where(a > 0, v[:, :3] * 255.0 / np.maximum(a, 1e-6), 0); return v


for name in names:
    d = U[name]; v = np.array(d['v']).reshape(-1, 2); uv = np.array(d['uv']).reshape(-1, 2)
    art = ap(np.linalg.inv(A2S[name]), v)
    apx = np.c_[uv[:, 0] * TS, (1 - uv[:, 1]) * TS]                 # atlas pixel (y down)
    A = np.c_[apx, np.ones(len(apx))]; Mx, *_ = np.linalg.lstsq(A, art, rcond=None)
    for _ in range(3):                                              # vertices moved by rig edits are outliers
        r = np.abs(A @ Mx - art).max(1); keep = r < max(1.0, np.percentile(r, 70))
        Mx, *_ = np.linalg.lstsq(A[keep], art[keep], rcond=None)
    err = np.median(np.abs(A @ Mx - art).max(1))
    # rasterize mesh triangles in atlas space
    idx = np.array(d['idx']).reshape(-1, 3); mask = np.zeros((TS, TS), bool)
    for t in idx:
        p = apx[t]; x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int) + 1
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, TS), min(y1, TS)
        yy, xx = np.mgrid[y0:y1, x0:x1] + 0.5
        def e(a, b): return (b[0] - a[0]) * (yy - a[1]) - (b[1] - a[1]) * (xx - a[0])
        w0, w1, w2 = e(p[1], p[2]), e(p[2], p[0]), e(p[0], p[1])
        inside = ((w0 >= -0.5) & (w1 >= -0.5) & (w2 >= -0.5)) | ((w0 <= 0.5) & (w1 <= 0.5) & (w2 <= 0.5))
        mask[y0:y1, x0:x1] |= inside
    ys, xs = np.nonzero(mask)
    src = np.c_[xs + 0.5, ys + 0.5, np.ones(len(xs))] @ Mx - 0.5
    tex[ys, xs] = sample(canvas(name), src[:, 0], src[:, 1])
    print(f'{name}: atlas->art fit median {err:.2f} px, {len(xs)} atlas px repainted')
Image.fromarray(np.clip(np.round(tex), 0, 255).astype(np.uint8)).save(tout)
