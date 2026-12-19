"""서린 아틀라스 → Live2D 리깅용 PSD
- 머리 파츠는 눈높이가 수평이 되도록 목(548,531) 기준으로 회전해 굽는다 (게임의 bindAngle과 같음)
- 입·턱 비대칭 보정(rig.ts의 symShift)을 그림에 미리 굽는다
- 대체 그림(감은 눈, 미소 입)은 숨김 레이어로 넣는다
실행: python3 tools/make_live2d_psd.py  →  live2d/Seorin_rig.psd, live2d/Seorin_rig_preview.png
"""
import json, math, sys
import numpy as np, cv2
from PIL import Image
from psd_tools import PSDImage
from psd_tools.api.layers import PixelLayer

ROOT = sys.path[0] + '/..'
R = json.load(open(f'{ROOT}/src/seorin/regions.json'))
atlas = Image.open(f'{ROOT}/src/seorin/atlas.webp').convert('RGBA')
W, H = 1024, 1536
NECK = (548, 531)
c = lambda r: (r[4] + r[6] / 2, r[5] + r[7] / 2)
(lx, ly), (rx, ry) = c(R['IrisL']), c(R['IrisR'])
BIND = math.degrees(math.atan2(ly - ry, rx - lx))          # 약 14.4°

def smooth(x):
    u = np.clip(x, 0, 1); return u * u * (3 - 2 * u)

def sym_shift(X, Y):
    """rig.ts symShift 와 같은 식 (rest 좌표, 음수 = 왼쪽)"""
    amount = np.where(Y < 525, 11.5 * smooth((Y - 428) / 34), 11.5 + 2.5 * smooth((Y - 525) / 55))
    across = 1 - smooth((np.abs(X - 556) - 70) / 55)
    below = 1 - smooth((Y - 640) / 40)
    return -amount * across * below

JAW = [(495,118,0),(515,99,-4),(530,84,-7),(545,69,-10),(560,52,-12),(572,34,-10),(585,12,-6),(598,4,0)]
def jaw_shift(X, Y):
    """rig.ts jawShift 와 같은 식: 오른쪽 턱선을 왼쪽 V라인에 맞춰 안쪽으로"""
    ys = np.array([j[0] for j in JAW], float)
    half = np.interp(Y, ys, [j[1] for j in JAW]); pull = np.interp(Y, ys, [j[2] for j in JAW])
    t = (X - 546) / half
    out = np.where(t <= 1, pull * t, pull * (1 - smooth((X - 546 - half) / 60)))
    return np.where((X > 546) & (Y > ys[0]) & (Y < ys[-1]), out, 0)

YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)
DX = sym_shift(XX, YY).astype(np.float32)
DXF = (DX + jaw_shift(XX, YY)).astype(np.float32)   # 얼굴: 하관 대칭 + 턱선

LM = json.load(open(f'{ROOT}/src/seorin/landmarks.json'))
def eye_mask(side, pad=1.5):
    pts = LM[side]
    poly = [(x, t - pad) for x, t, b in pts] + [(x, b + pad) for x, t, b in reversed(pts)]
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.array(poly, np.float32).round().astype(np.int32)], 255)
    return cv2.GaussianBlur(m, (3, 3), 0)

def part(name, head=True, fix=False, clip=None, jaw=False):
    ax, ay, w, h, px, py, _, _ = R[name]
    canvas = Image.new('RGBA', (W, H))
    canvas.alpha_composite(atlas.crop((ax, ay, ax + w, ay + h)), (px, py))
    if clip:   # 흰자·홍채는 눈 윤곽 안쪽만 (Live2D에서 클리핑 마스크로 쓰기 좋게)
        a = np.array(canvas); a[..., 3] = (a[..., 3].astype(np.uint16) * eye_mask(clip) // 255).astype(np.uint8)
        canvas = Image.fromarray(a)
    if head:   # PIL 양수 = 반시계 → 게임과 같은 시계 방향 회전
        canvas = canvas.rotate(-BIND, center=NECK, resample=Image.BICUBIC)
    a = np.array(canvas)
    if fix:    # 출력(x,y) = 입력(x - dx, y)
        a = cv2.remap(a, XX - (DXF if jaw else DX), YY, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    return Image.fromarray(a)

def blush():
    img = np.zeros((H, W, 4), np.uint8)
    for bx, by in [(434, 417), (607, 379)]:
        t = math.radians(BIND); cx = NECK[0] + (bx - NECK[0]) * math.cos(t) - (by - NECK[1]) * math.sin(t)
        cy = NECK[1] + (bx - NECK[0]) * math.sin(t) + (by - NECK[1]) * math.cos(t)
        d = np.sqrt(((XX - cx) / 57) ** 2 + ((YY - cy) / 31) ** 2)
        alpha = np.clip(1 - d, 0, 1) ** 1.6 * 150
        img[..., 0] = 239; img[..., 1] = 70; img[..., 2] = 94
        img[..., 3] = np.maximum(img[..., 3], alpha.astype(np.uint8))
    return Image.fromarray(img)

# 아래 → 위 순서 (게임 리그의 그리기 순서와 같음). (레이어 이름, 이미지, 보이기)
L = []
L += [('Body_Neck', part('Neck', head=False, fix=True), True), ('Body_Coat', part('CoatAndKnit', head=False), True)]
L += [('Hair_Back', part('BackHair'), True), ('Face', part('Face', fix=True, jaw=True), True), ('Cheek_Blush', blush(), False)]
for s in 'LR':
    L += [(f'Eye_{s}_White', part(f'White{s}', clip=s), True), (f'Eye_{s}_Iris', part(f'Iris{s}', clip=s), True),
          (f'Eye_{s}_Lid', part(f'Eye{s}'), True), (f'Eye_{s}_Closed', part(f'Closed{s}'), False),
          (f'Brow_{s}', part(f'Brow{s}'), True)]
L += [('Mouth_Inside', part('MouthInside', fix=True), False), ('Mouth_LipLower', part('LowerLip', fix=True), True),
      ('Mouth_LipUpper', part('UpperLip', fix=True), True), ('Mouth_Smile', part('Smile', fix=True), False)]
L += [('Hair_Fringe_L', part('FringeL'), True), ('Hair_Fringe_R', part('FringeR'), True),
      ('Hair_Wisp_L', part('WispL'), True), ('Hair_Wisp_R', part('WispR'), True),
      ('Acc_EarCuff', part('Moon'), True), ('Acc_Earring', part('Pearl'), True)]

psd = PSDImage.new(mode='RGBA', size=(W, H))
preview = Image.new('RGBA', (W, H), (36, 32, 56, 255))
for name, img, visible in L:
    box = img.getbbox()
    if not box: print('빈 레이어', name); continue
    crop = img.crop(box)
    layer = PixelLayer.frompil(crop, psd, name, top=box[1], left=box[0])
    layer.visible = visible
    psd.append(layer)
    if visible: preview.alpha_composite(img)
psd.save(f'{ROOT}/live2d/Seorin_rig.psd')
preview.save(f'{ROOT}/live2d/Seorin_rig_preview.png')
print('layers', len(psd), 'bind', round(BIND, 2))
