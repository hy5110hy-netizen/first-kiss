# Front-face symmetry pass, measured from the rendered layers.
#
#   python symface.py in.xml sweep.json layers.png out.xml [preview.json]
#
# layers.png: lab/shot.mjs render of the rest pose, one 600x700 cell per layer group at 1 canvas px = 1 image px,
# focus (541, 420): Face, Whites, Eyes, Brows, Mouth, Cheek, Hair (cells_layers.json).
# The symmetry axis is the eye-white midpoint. The eyes, nose and mouth are already on it; this pass fixes the rest:
#   1. Jaw and chin: the skin silhouette is shifted toward screen right (slightly turned source art).
#      The lower outline is moved onto the axis while the mouth and nose stay where they are.
#      Face, Cheek follow the field; the ear jewellery (Pearl, Moon) moves rigidly with its attachment point.
#   2. Neck: its top follows the chin, fading out toward the collar.
#   3. Brows: each column is remapped so the top and bottom edges match the mirror average of both brows.
# Every keyform of an edited mesh gets the same per-vertex displacement (screen px converted to the mesh's
# local frame with an affine fit of its rest keyform to the rest pose).
import json, sys, os, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cmo3xml import Doc

CELL_W, CELL_H, X0, Y0 = 600, 700, 541 - 300, 420 - 350
PREVIEW = {}
GROUPS = ['Face', 'Whites', 'Eyes', 'Brows', 'Mouth', 'Cheek', 'Hair']


def smooth(t):
    t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)


def load(layers):
    im = np.array(Image.open(layers).convert('RGBA')).astype(float)
    return {g: im[:, i * CELL_W:(i + 1) * CELL_W] for i, g in enumerate(GROUPS)}


def skin_rows(face, ax):
    r, g, b, a = [face[:, :, i] for i in range(4)]
    skin = (a > 200) & (r > 170) & (r > g) & (g > b - 5) & ((r + g + b) / 3 > 150)
    c = int(round(ax - X0)); rows = {}
    for y in range(CELL_H):
        row = skin[y]
        if not row[c]: continue
        def edge(step):
            x = c; gap = 0; last = c
            while 0 < x < CELL_W - 1:
                x += step
                if row[x]: last = x; gap = 0
                else:
                    gap += 1
                    if gap > 6: break
            return last
        rows[y + Y0] = (edge(-1) + X0 - ax, edge(1) + X0 - ax)
    return rows


def column_profile(alpha, ax, side, ds):
    out = []
    for d in ds:
        x = int(round(ax + side * d)) - X0
        ys = np.nonzero(alpha[:, x] > 100)[0]
        out.append((ys.min() + Y0, ys.max() + Y0) if len(ys) else (np.nan, np.nan))
    return np.array(out, float)


def fit_affine(local, screen):
    A = np.hstack([local, np.ones((len(local), 1))])
    M, *_ = np.linalg.lstsq(A, screen, rcond=None)
    return M, np.abs(A @ M - screen).max()


def apply(doc, name, rest_screen, disp, log):
    forms = doc.positions('CArtMeshSource', name)
    rest = next(v for o, v in forms if all(x == 0 for x in o.values()))
    loc = np.array(rest).reshape(-1, 2)
    M, err = fit_affine(loc, rest_screen)
    Jinv = np.linalg.inv(M[:2])          # screen = local @ M[:2] + M[2]
    dl = disp @ Jinv
    doc.set_positions('CArtMeshSource', name, [(np.array(v).reshape(-1, 2) + dl).ravel().tolist() for o, v in forms])
    PREVIEW[name] = rest_screen + disp
    log[name] = dict(keyforms=len(forms), fit_px=round(float(err), 2), max_move_px=round(float(np.abs(disp).max()), 1))


def main():
    src, sweepf, layers, dst = sys.argv[1:5]
    sw = json.load(open(sweepf)); R = {d['id']: np.array(d['v']['rest']).reshape(-1, 2) for d in sw['drawables']}
    ax = (R['WhiteL'].mean(0)[0] + R['WhiteR'].mean(0)[0]) / 2
    L = load(layers); doc = Doc(src); log = {'axis': round(float(ax), 1)}

    # 1. jaw / chin ------------------------------------------------------------------------------
    rows = skin_rows(L['Face'], ax)
    ys = np.array(sorted(y for y in rows if 470 <= y <= 600))
    cen = np.array([(rows[y][0] + rows[y][1]) / 2 for y in ys])
    shift = float(np.median(cen))                                     # px the lower outline sits right of the axis
    half = lambda y: np.interp(y, sorted(rows), [(rows[k][1] - rows[k][0]) / 2 for k in sorted(rows)])
    mouth = L['Mouth'][:, :, 3] > 100; my = np.nonzero(mouth.any(1))[0]; mx = np.nonzero(mouth.any(0))[0]
    mouth_bottom = my.max() + Y0; mouth_half = max(abs(mx.min() + X0 - ax), abs(mx.max() + X0 - ax))
    chin = max(rows) ; log.update(jaw_shift=round(shift, 1), mouth_bottom=int(mouth_bottom), chin=int(chin))

    def jaw(p):
        x, y = p[:, 0] - ax, p[:, 1]
        c = shift * smooth((y - 380) / 100)                            # nothing moves at eye level and above
        inner = smooth((y - mouth_bottom) / max(chin - mouth_bottom, 8))  # below the lips the whole chin moves
        a = np.where(y < 470, 40.0, mouth_half + 8)                    # protect the nose wings / lip corners
        h = half(y)
        ramp = smooth((np.abs(x) - a) / np.maximum(h - a, 20))
        out = 1 - smooth((np.abs(x) - h) / 60)                          # fade out over the painted side hair
        s = inner + (1 - inner) * np.where(np.abs(x) <= h, ramp, out)
        s = np.where(np.abs(x) <= h, s, s * out)
        return np.stack([-c * s, 0 * c], 1)

    for name in ['Face', 'Cheek']: apply(doc, name, R[name], jaw(R[name]), log)
    for name, anchor in [('Pearl', lambda v: v[np.argmin(v[:, 1])]), ('Moon', lambda v: v.mean(0))]:
        d = jaw(anchor(R[name])[None])[0]
        apply(doc, name, R[name], np.tile(d, (len(R[name]), 1)), log)

    # 2. neck --------------------------------------------------------------------------------------
    n = R['Neck']
    dn = np.stack([-shift * (1 - smooth((n[:, 1] - chin) / 100)), 0 * n[:, 1]], 1)
    apply(doc, 'Neck', n, dn, log)

    # 3. brows -------------------------------------------------------------------------------------
    ds = np.arange(20, 150, 2.0); a = L['Brows'][:, :, 3]
    pl, pr = column_profile(a, ax, -1, ds), column_profile(a, ax, 1, ds)
    ok = ~np.isnan(pl[:, 0]) & ~np.isnan(pr[:, 0]); ds, pl, pr = ds[ok], pl[ok], pr[ok]
    tgt = (pl + pr) / 2
    log['brow_top_diff_px'] = round(float(np.abs(pl[:, 0] - pr[:, 0]).max()), 1)
    for mesh in ['BrowL', 'BrowR']:
        v = R[mesh]; side = -1 if v[:, 0].mean() < ax else 1; prof = pl if side < 0 else pr
        d = np.clip(np.abs(v[:, 0] - ax), ds[0], ds[-1])
        top, bot = np.interp(d, ds, prof[:, 0]), np.interp(d, ds, prof[:, 1])
        tt, tb = np.interp(d, ds, tgt[:, 0]), np.interp(d, ds, tgt[:, 1])
        t = np.clip((v[:, 1] - top) / np.maximum(bot - top, 3), -1, 2)
        ny = tt + t * (tb - tt)
        ny = np.where(v[:, 1] < top, v[:, 1] + (tt - top), np.where(v[:, 1] > bot, v[:, 1] + (tb - bot), ny))
        apply(doc, mesh, v, np.stack([0 * ny, ny - v[:, 1]], 1), log)

    doc.save(dst)
    print(json.dumps(log, ensure_ascii=False, indent=1))
    if len(sys.argv) > 5:
        c = sw['canvas']; ppu, ox, oy = c['PixelsPerUnit'], c['CanvasOriginX'], c['CanvasOriginY']
        rest = {k: np.stack([(v[:, 0] - ox) / ppu, (oy - v[:, 1]) / ppu], 1).ravel().round(6).tolist() for k, v in PREVIEW.items()}
        json.dump({'rest': rest, 'log': log}, open(sys.argv[5], 'w'))


if __name__ == '__main__':
    main()
