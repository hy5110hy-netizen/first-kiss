# Front-face symmetry, applied to the illustration (PSD) instead of the mesh.
#
#   python psdsym.py in.psd layers.png neck.png sweep.json out.psd preview.png
#
# layers.png / neck.png: lab/shot.mjs renders of the rest pose (cells_layers.json, cells_neck.json),
# 600x700 cells at 1 canvas px per image px, focus (541, 420).
# The symmetry axis is the eye-white midpoint; eyes, nose and mouth already sit on it. Moved here:
#   Face  - jaw and chin outline onto the axis (the source art is slightly turned); mouth, nose, ear stay put.
#   Neck  - its top follows the chin, fading out toward the collar.
#   BrowL / BrowR - every column remapped so top and bottom edges match the mirror average of both brows.
# Pixels are resampled through a smooth field, so the result does not depend on mesh density.
# Re-import the PSD in Cubism afterwards (UVs and meshes are kept).
import json, sys, os, numpy as np
from PIL import Image
from psd_tools import PSDImage
from psd_tools.api.layers import PixelLayer
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from symface import load, skin_rows, column_profile, smooth, X0, Y0, CELL_H

src, layers, neckf, sweepf, dst, prev = sys.argv[1:7]
psd = PSDImage.open(src); W, H = psd.size
L = load(layers)
neck_r = np.array(Image.open(neckf).convert('RGBA')).astype(float)[:, :600, 3]
sw = json.load(open(sweepf)); R = {d['id']: np.array(d['v']['rest']).reshape(-1, 2) for d in sw['drawables']}
ax = (R['WhiteL'].mean(0)[0] + R['WhiteR'].mean(0)[0]) / 2
layer = {l.name: l for l in psd.descendants()}


def canvas(name):
    l = layer[name]; a = np.zeros((H, W, 4), np.float32); x0, y0, x1, y1 = l.bbox
    a[y0:y1, x0:x1] = np.asarray(l.topil().convert('RGBA'), np.float32)
    return a


def centroid(alpha):
    ys, xs = np.nonzero(alpha > 128); return np.array([xs.mean(), ys.mean()])


# --- art -> screen maps (exact, from the rig) --------------------------------------------------------
# Face Turn normalized <-> art px, and Face Turn -> screen at rest (characters/<name>/map.json).
FX0, FW, FY0, FH = 269.20, 501.6, 63.66, 579.537
MAP = np.array(json.load(open(os.path.join(os.path.dirname(os.path.abspath(sweepf)), 'map.json')
               if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(sweepf)), 'map.json'))
               else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'work', 'map.json')))['faceTurnToScreen'])
def affine(fn):
    """3x3 matrix of an affine point map given as fn((N,2)) -> (N,2)."""
    P = np.array([[0., 0.], [1., 0.], [0., 1.]]); Q = fn(P)
    A = np.eye(3); A[:2, :2] = np.stack([Q[1] - Q[0], Q[2] - Q[0]], 1); A[:2, 2] = Q[0]; return A
A2FT = affine(lambda p: np.c_[(p[:, 0] - FX0) / FW, (p[:, 1] - FY0) / FH])
FT2S = affine(lambda uv: np.c_[uv, np.ones(len(uv))] @ MAP)
# Brow warps were remapped by symmetry.py (pass 4): distance from the axis, linear, in the level frame.
MID, TH, AXIS = (499.2, 349.7), np.radians(15.27), -2.0
BROW_INNER, BROW_OUTER, BROW_SRC = 24.0, 128.0, {-1: (33.3, 116.8), 1: (14.6, 138.6)}
cu, su = np.cos(TH), np.sin(TH)
A2L = affine(lambda p: np.c_[(p[:, 0] - MID[0]) * cu - (p[:, 1] - MID[1]) * su, (p[:, 0] - MID[0]) * su + (p[:, 1] - MID[1]) * cu])
def brow_level(side):
    i0, o0 = BROW_SRC[side]; k = (BROW_OUTER - BROW_INNER) / (o0 - i0)
    return affine(lambda q: np.c_[AXIS + side * (BROW_INNER + (side * (q[:, 0] - AXIS) - i0) * k), q[:, 1]])
HEAD = FT2S @ A2FT
BROW = {sd: FT2S @ A2FT @ np.linalg.inv(A2L) @ brow_level(sd) @ A2L for sd in (-1, 1)}
def apply_h(A, p): return p @ A[:2, :2].T + A[:2, 2]
ang = np.arctan2(HEAD[1, 0], HEAD[0, 0]); pc = np.array(MID)
for nm, A in [('WhiteL', HEAD), ('BrowL', BROW[-1]), ('BrowR', BROW[1])]:
    side = -1 if nm.endswith('L') else 1; grp = 'Whites' if nm.startswith('White') else 'Brows'
    a = L[grp][:, :, 3].copy(); c = int(round(ax - X0))
    if side < 0: a[:, c:] = 0
    else: a[:, :c] = 0
    print(f'{nm}: mapped centroid error', (apply_h(A, centroid(canvas(nm)[:, :, 3])) - centroid(a) - [X0, Y0]).round(2))
neck_off = centroid(neck_r) + [X0, Y0] - centroid(canvas('Neck')[:, :, 3])
print('neck art->screen offset', neck_off.round(2))

# --- measurements (screen) --------------------------------------------------------------------------
rows = skin_rows(L['Face'], ax)
ys = np.array(sorted(y for y in rows if 470 <= y <= 600))
shift = float(np.median([(rows[y][0] + rows[y][1]) / 2 for y in ys]))
rk = sorted(rows)
# smooth half-width of the skin (hair strands crossing the cheek make the raw trace jumpy)
hy = np.array([y for y in rk if 400 <= y <= chin_guess]) if (chin_guess := max(rk)) else None
hw = np.array([(rows[y][1] - rows[y][0]) / 2 for y in hy])
coef = np.polyfit(hy, hw, 3); half = lambda y: np.polyval(coef, np.clip(y, hy[0], hy[-1]))
# Where the Face layer is cut through painted hair, its edge must stay put (the field fades to 0 there).
# Edges next to skin are the face outline itself and may move.
fc = L['Face']; fa = fc[:, :, 3] > 8
r_, g_, b_ = fc[:, :, 0], fc[:, :, 1], fc[:, :, 2]
skin_px = (r_ > 170) & (r_ > g_) & ((r_ + g_ + b_) / 3 > 150)
def shifts(m):
    p = np.pad(m, 1); return [p[1 + dy:1 + dy + m.shape[0], 1 + dx:1 + dx + m.shape[1]] for dy in (-1, 0, 1) for dx in (-1, 0, 1)]
near_clear = np.logical_or.reduce([~v for v in shifts(fa)])
near_skin = np.logical_or.reduce(shifts(skin_px & fa))
for _ in range(3): near_skin = np.logical_or.reduce(shifts(near_skin))
fixed = fa & near_clear & ~near_skin
FIX_R = 40
dist = np.full(fa.shape, FIX_R, float); cover = fixed.copy(); dist[cover] = 0
for k in range(1, FIX_R):
    cover = np.logical_or.reduce(shifts(cover)); dist[cover & (dist == FIX_R)] = k
def fixed_weight(sx, sy):
    i = np.clip(np.round(sy - Y0).astype(int), 0, dist.shape[0] - 1); j = np.clip(np.round(sx - X0).astype(int), 0, dist.shape[1] - 1)
    return smooth(dist[i, j] / FIX_R)
mouth = L['Mouth'][:, :, 3] > 100; my = np.nonzero(mouth.any(1))[0]; mx = np.nonzero(mouth.any(0))[0]
mouth_bottom = my.max() + Y0; mouth_half = max(abs(mx.min() + X0 - ax), abs(mx.max() + X0 - ax))
chin = max(rk)
print(f'axis {ax:.1f}  jaw shift {shift:.1f}  mouth bottom {mouth_bottom}  half {mouth_half:.0f}  chin {chin}')


# per-side outline (smoothed) and per-row mouth extent, so each side's outline moves as a whole
ey = np.array([y for y in rk if 470 <= y <= chin - 4])
cl = np.polyfit(ey, [-rows[y][0] for y in ey], 3); cr = np.polyfit(ey, [rows[y][1] for y in ey], 3)
def edge(y, side): return np.polyval(cl if side < 0 else cr, np.clip(y, ey[0], ey[-1]))
mrow = np.zeros((CELL_H, 2)); mm = mouth.copy()
for _ in range(6): mm = np.logical_or.reduce(shifts(mm))
for i in range(CELL_H):
    xs = np.nonzero(mm[i])[0]
    if len(xs): mrow[i] = [ax - (xs.min() + X0), xs.max() + X0 - ax]
def protect(y, side):
    i = np.clip(np.round(y - Y0).astype(int), 0, CELL_H - 1); m = mrow[i, 0 if side < 0 else 1]
    return np.where(m > 0, m, np.where(y < 470, 40.0, 0.0))


def jaw(s):
    x, y = s[..., 0] - ax, s[..., 1]
    c = shift * smooth((y - 440) / 90)                          # the ear and cheekbones stay put
    inner = smooth((y - mouth_bottom + 5) / max(chin - mouth_bottom, 8))   # below the lips the whole chin moves
    side = np.where(x < 0, -1, 1); d = np.abs(x)
    e = np.where(side < 0, edge(y, -1), edge(y, 1)); a = np.where(side < 0, protect(y, -1), protect(y, 1))
    ramp = smooth((d - a) / np.maximum(e - a, 12))
    # Moving outward (screen-left side): painted hair beyond the outline fades out and hair-cut layer edges stay.
    # Moving inward (screen-right side): the thin hair wedge between the jaw and the layer's cut edge moves
    # with the jaw as one piece; squeezing it between a moving outline and a fixed edge makes it ripple.
    inward = side * np.sign(shift) > 0
    beyond = np.where(inward, 1.0, 1 - smooth((d - e) / 70))
    s_ = inner + (1 - inner) * np.where(d <= e, ramp, beyond)
    s_ = np.where((d <= e) | inward, s_, np.minimum(s_, beyond))
    s_ = s_ * np.where(inward, 1.0, fixed_weight(s[..., 0], y))
    return np.stack([-c * s_, 0 * c], -1)


def neck(s):
    # Only the part under the chin follows it (the chin shadow); the neck's edge on the inward side stays.
    x, y = s[..., 0] - ax, s[..., 1]
    c = shift * (1 - smooth((y - chin) / 110))
    w = np.where(x * np.sign(shift) > 0, 1 - smooth((np.abs(x) - 30) / 50), 1.0)
    # behind the jaw on that side, stretch the neck's upper edge outward so it fills the gap the face leaves
    return np.stack([-c * w, 0 * c], -1)


ds = np.arange(20, 150, 1.0); ba = L['Brows'][:, :, 3]
pl, pr = column_profile(ba, ax, -1, ds), column_profile(ba, ax, 1, ds)
ok = ~np.isnan(pl[:, 0]) & ~np.isnan(pr[:, 0]); ds, pl, pr = ds[ok], pl[ok], pr[ok]
tgt = (pl + pr) / 2


def brow_src(s, side):
    """Inverse column map: screen output position -> screen source position."""
    x, y = s[..., 0], s[..., 1]; prof = pl if side < 0 else pr
    d = np.clip(np.abs(x - ax), ds[0], ds[-1])
    top, bot = np.interp(d, ds, prof[:, 0]), np.interp(d, ds, prof[:, 1])
    tt, tb = np.interp(d, ds, tgt[:, 0]), np.interp(d, ds, tgt[:, 1])
    ysrc = top + (y - tt) / np.maximum(tb - tt, 3) * (bot - top)
    ysrc = np.where(y < tt, y - (tt - top), np.where(y > tb, y - (tb - bot), ysrc))
    return np.stack([x, ysrc], -1)


def sample(img, pts):
    """Bilinear sampling of premultiplied RGBA at art positions pts (..., 2)."""
    pm = img.copy(); pm[..., :3] *= pm[..., 3:4] / 255.0
    x = np.clip(pts[..., 0], 0, W - 1.001); y = np.clip(pts[..., 1], 0, H - 1.001)
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = (x - x0)[..., None]; fy = (y - y0)[..., None]
    v = (pm[y0, x0] * (1 - fx) * (1 - fy) + pm[y0, x0 + 1] * fx * (1 - fy) +
         pm[y0 + 1, x0] * (1 - fx) * fy + pm[y0 + 1, x0 + 1] * fx * fy)
    a = v[..., 3:4]; v[..., :3] = np.where(a > 0, v[..., :3] * 255.0 / np.maximum(a, 1e-6), 0)
    return v


yy, xx = np.mgrid[0:H, 0:W].astype(np.float64); art = np.stack([xx, yy], -1)
out = {}
scr = apply_h(HEAD, art)
# On the side where the outline moves inward, split the Face layer at the raw outline (+ the ink line):
# the face moves and the hair painted beyond it stays (stretched over the gap below).
side_in = 1 if shift > 0 else -1
ry = np.array([y for y in rk if 440 <= y <= chin + 5])
raw = np.array([rows[y][1] if side_in > 0 else -rows[y][0] for y in ry], float)
raw = np.array([np.median(raw[max(0, i - 4):i + 5]) for i in range(len(raw))])
def outline(y): return np.interp(y, ry, raw)
face_img = canvas('Face')
beyond = (side_in * (scr[..., 0] - ax) > outline(scr[..., 1]) + 3) & (scr[..., 1] >= 440) & (scr[..., 1] <= chin + 5)
inner_img = face_img.copy(); inner_img[beyond] = 0
wedge = face_img.copy(); wedge[~beyond] = 0
moved_face = sample(inner_img, apply_h(np.linalg.inv(HEAD), scr - jaw(scr)))
# The hair painted beyond the outline is stretched, row by row and linearly, from its fixed cut edge to the
# new outline. The gap is then hair, as in the source art, rather than the neck showing as extra skin.
cut = np.full(CELL_H, np.nan)
for i in range(CELL_H):
    xs = np.nonzero(L['Face'][i, :, 3] > 8)[0]
    if len(xs): cut[i] = side_in * ((xs.max() if side_in > 0 else xs.min()) + X0 - ax)
cy = np.arange(CELL_H) + Y0; ok = ~np.isnan(cut)
cut_s = np.array([np.nanmedian(cut[max(0, i - 8):i + 9]) for i in range(CELL_H)])
def cut_edge(y): return np.interp(y, cy[ok], cut_s[ok])
yy_ = scr[..., 1]; o_ = outline(yy_)
edge_pt = np.stack([ax + side_in * o_, yy_], -1)
n_ = o_ - np.abs(jaw(edge_pt)[..., 0])                    # where the outline went
r_ = cut_edge(yy_); dd = side_in * (scr[..., 0] - ax)
band = (dd >= n_) & (dd <= r_) & (r_ > o_ + 2) & (yy_ >= 440) & (yy_ <= chin + 5)
src_dd = np.where(band, o_ + (dd - n_) * (r_ - o_) / np.maximum(r_ - n_, 1e-3), dd)
src_pt = np.stack([ax + side_in * src_dd, yy_], -1)
wedge = np.where(band[..., None], sample(wedge, apply_h(np.linalg.inv(HEAD), src_pt)), wedge)
print('hair stretched over the gap:', int(band.sum()), 'px')
a_f = moved_face[..., 3:4] / 255.0; a_w = wedge[..., 3:4] / 255.0
a_o = a_f + a_w * (1 - a_f)
rgb = (moved_face[..., :3] * a_f + wedge[..., :3] * a_w * (1 - a_f)) / np.maximum(a_o, 1e-6)
out['Face'] = np.concatenate([rgb, a_o * 255.0], -1)
print('hair kept in place beyond the inward outline:', int((beyond & (face_img[..., 3] > 0)).sum()), 'px')
ns = art + neck_off
out['Neck'] = sample(canvas('Neck'), ns - neck(ns) - neck_off)
for nm, sd in [('BrowL', -1), ('BrowR', 1)]:
    sb = apply_h(BROW[sd], art)
    out[nm] = sample(canvas(nm), apply_h(np.linalg.inv(BROW[sd]), brow_src(sb, sd)))
# The source art has a few stray magenta and black pixels on the coat collar's upper edge (row 604); each is
# refilled with the alpha-weighted mean colour of its non-magenta neighbours.
for nm in ['CoatAndKnit']:
    c = canvas(nm)
    magenta = (np.abs(c[..., 0] - c[..., 2]) < 12) & ((c[..., 0] + c[..., 2]) / 2 - c[..., 1] > 50)
    near = magenta.copy()                                              # pure black specks right beside them
    for dy in range(-3, 4):
        for dx in range(-3, 4): near |= np.roll(np.roll(magenta, dy, 0), dx, 1)
    black = (c[..., :3].sum(-1) == 0) & near
    spot = (c[..., 3] > 0) & (magenta | black)
    for y, x in np.argwhere(spot):
        win = c[y - 2:y + 3, x - 3:x + 4].reshape(-1, 4)
        w = (~spot[y - 2:y + 3, x - 3:x + 4].reshape(-1)) * win[:, 3]   # nearly clear pixels carry no colour
        c[y, x, :3] = (win[:, :3] * w[:, None]).sum(0) / max(w.sum(), 1e-6)   # the pixel keeps its own alpha
    if spot.any(): out[nm] = c; print(f'{nm}: refilled {int(spot.sum())} stray px at', np.argwhere(spot)[:, ::-1].tolist()[:12])

moved = {}
for name, img in out.items():
    before = canvas(name)
    moved[name] = float(np.abs(img[..., 3] - before[..., 3]).mean())
    img = np.clip(np.round(img), 0, 255).astype(np.uint8); img[img[..., 3] == 0] = 0
    ys_, xs_ = np.nonzero(img[..., 3] > 0); x0, x1, y0, y1 = xs_.min(), xs_.max() + 1, ys_.min(), ys_.max() + 1
    old = layer[name]; ob = old.bbox
    if x0 < ob[0] - 2 or y0 < ob[1] - 2 or x1 > ob[2] + 2 or y1 > ob[3] + 2:
        print(f'  note: {name} grows from {ob} to {(x0, y0, x1, y1)}')
    new = PixelLayer.frompil(Image.fromarray(img[y0:y1, x0:x1], 'RGBA'), psd, name, int(y0), int(x0))
    new.visible = old.visible
    parent = old.parent; i = list(parent).index(old); parent.remove(old); parent.insert(i, new)
print('mean alpha change per layer', {k: round(v, 3) for k, v in moved.items()})
psd.save(dst)
chk = PSDImage.open(dst)
assert [l.name for l in chk.descendants()] == [l.name for l in psd.descendants()]
print('layers', len(list(chk.descendants())), 'order preserved')
# preview: before / after composite, rotated so the eye line is level
def level(p):
    im = p.composite(force=True).convert('RGBA')
    return im.rotate(-np.degrees(ang), resample=Image.BICUBIC, center=tuple(pc)).crop((300, 180, 760, 640))
a_, b_ = level(PSDImage.open(src)), level(chk)
side = Image.new('RGBA', (920, 460), (29, 27, 46, 255)); side.alpha_composite(a_, (0, 0)); side.alpha_composite(b_, (460, 0))
side.convert('RGB').save(prev); print('preview', prev)
