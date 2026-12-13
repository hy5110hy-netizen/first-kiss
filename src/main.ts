import * as PIXI from 'pixi.js';
import { Live2DModel, Live2DLoader } from 'pixi-live2d-display/cubism4';
import mocURL from './assets/Haru.moc3?url';
// .moc3는 정적 호스팅에서 서빙되지 않을 수 있어 번들에 내장하고 로더에서 직접 공급
const mocBuf = (() => { const b64 = mocURL.split(',')[1]; const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; })();
(Live2DLoader as any).middlewares.unshift((ctx: any, next: any) => { if (String(ctx.url).endsWith('.moc3')) { ctx.result = mocBuf.slice(0); return Promise.resolve(); } return next(); });
import { Sound } from './audio';
import { cam } from './lipcam';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
const native = Capacitor.isNativePlatform();
// 진동: iPhone 앱에서는 Taptic Engine, 안드로이드 웹에서는 vibrate
function buzz(level: 0 | 1 | 2) {
  try {
    if (native) Haptics.impact({ style: level === 2 ? ImpactStyle.Heavy : level === 1 ? ImpactStyle.Medium : ImpactStyle.Light });
    else navigator.vibrate?.(level === 2 ? 30 : level === 1 ? 20 : 12);
  } catch { /* 지원 안 함 */ }
}
import { nightCanvas, bokehCanvas, softCanvas, vignetteCanvas, heartCanvas, handCanvas, ringCanvas } from './bg';

(window as any).PIXI = PIXI;
Live2DModel.registerTicker(PIXI.Ticker as any);

const $ = (id: string) => document.getElementById(id)!;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

// ───────────────── 렌더링 셋업 ─────────────────
const app = new PIXI.Application({ resizeTo: window, backgroundColor: 0x0b0a1e, antialias: true, resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true });
$('stage').appendChild(app.view as any);

const world = new PIXI.Container(); app.stage.addChild(world);
const bgSharpTex = PIXI.Texture.from(nightCanvas());
const blurCv = (() => { // 다운샘플 블러 (모든 브라우저 호환)
  const src = bgSharpTex.baseTexture.resource as any as { source: HTMLCanvasElement };
  const s = src.source, small = document.createElement('canvas'); small.width = s.width / 12; small.height = s.height / 12;
  const sc = small.getContext('2d')!; sc.imageSmoothingQuality = 'high'; sc.drawImage(s, 0, 0, small.width, small.height);
  const big = document.createElement('canvas'); big.width = s.width / 2; big.height = s.height / 2;
  const bc = big.getContext('2d')!; bc.imageSmoothingQuality = 'high'; bc.drawImage(small, 0, 0, big.width, big.height);
  return big;
})();
const bgSharp = new PIXI.Sprite(bgSharpTex), bgSoft = new PIXI.Sprite(PIXI.Texture.from(blurCv));
bgSharp.anchor.set(0.5); bgSoft.anchor.set(0.5);
world.addChild(bgSharp, bgSoft);

const bokehTex = PIXI.Texture.from(bokehCanvas()), softTex = PIXI.Texture.from(softCanvas()), heartTex = PIXI.Texture.from(heartCanvas());
const bokehs: { s: PIXI.Sprite; x: number; y: number; r: number; vx: number; vy: number; a: number; front: boolean }[] = [];
const bokehLayer = new PIXI.Container(); world.addChild(bokehLayer);
const COLS = [0xffc98a, 0xffa3b8, 0xff8fb0, 0x9fd8ff, 0xffe3b0, 0xc8a6ff];
for (let i = 0; i < 34; i++) {
  const s = new PIXI.Sprite(bokehTex); s.anchor.set(0.5); s.tint = pick(COLS); s.blendMode = PIXI.BLEND_MODES.ADD;
  bokehs.push({ s, x: Math.random(), y: 0.15 + Math.random() * 0.75, r: 14 + Math.random() * 46, vx: (Math.random() - 0.5) * 0.004, vy: -0.002 - Math.random() * 0.004, a: 0.08 + Math.random() * 0.22, front: false });
  bokehLayer.addChild(s);
}
const backGlow = new PIXI.Sprite(softTex); backGlow.anchor.set(0.5); backGlow.tint = 0xffb89a; backGlow.blendMode = PIXI.BLEND_MODES.ADD; backGlow.alpha = 0.35;
world.addChild(backGlow);
const handBackLayer = new PIXI.Container(); world.addChild(handBackLayer);
const charLayer = new PIXI.Container(); world.addChild(charLayer);
const grade = new PIXI.filters.ColorMatrixFilter(); charLayer.filters = [grade];
const handLayer = new PIXI.Container(); world.addChild(handLayer);
const handTex = PIXI.Texture.from(handCanvas()), ringTex = PIXI.Texture.from(ringCanvas());
const handSpr = new PIXI.Sprite(handTex); handSpr.anchor.set(0.5, 0.3); handSpr.alpha = 0; handLayer.addChild(handSpr);
const handShade = new PIXI.filters.ColorMatrixFilter(); handSpr.filters = [handShade];
const rings: PIXI.Sprite[] = [];
const frontLayer = new PIXI.Container(); world.addChild(frontLayer);
for (let i = 0; i < 5; i++) {
  const s = new PIXI.Sprite(bokehTex); s.anchor.set(0.5); s.tint = pick(COLS); s.blendMode = PIXI.BLEND_MODES.ADD;
  bokehs.push({ s, x: Math.random(), y: Math.random(), r: 90 + Math.random() * 90, vx: (Math.random() - 0.5) * 0.003, vy: -0.001, a: 0.05 + Math.random() * 0.06, front: true });
  frontLayer.addChild(s);
}
const keyLight = new PIXI.Sprite(softTex); keyLight.anchor.set(0.5); keyLight.tint = 0xffc7a0; keyLight.blendMode = PIXI.BLEND_MODES.ADD; keyLight.alpha = 0.16;
const rimCool = new PIXI.Sprite(softTex); rimCool.anchor.set(0.5); rimCool.tint = 0x7aa8ff; rimCool.blendMode = PIXI.BLEND_MODES.ADD; rimCool.alpha = 0.1;
const vig = new PIXI.Sprite(PIXI.Texture.from(vignetteCanvas()));
const edge = new PIXI.Sprite(PIXI.Texture.from(vignetteCanvas())); edge.blendMode = PIXI.BLEND_MODES.ADD; edge.alpha = 0;
const flash = new PIXI.Sprite(PIXI.Texture.WHITE); flash.tint = 0xffd6e4; flash.alpha = 0;
const hearts = new PIXI.Container();
const handGlow = new PIXI.Sprite(softTex); handGlow.anchor.set(0.5); handGlow.tint = 0xffc4a8; handGlow.blendMode = PIXI.BLEND_MODES.ADD; handGlow.alpha = 0;
// 내 입술 (반투명 오버레이)
const lipLayer = new PIXI.Container(); lipLayer.alpha = 0;
const myLipsGlow = new PIXI.Graphics(); myLipsGlow.filters = [new PIXI.filters.BlurFilter(12, 3)];
const myLips = new PIXI.Graphics(); myLips.filters = [new PIXI.filters.BlurFilter(2.5, 2)];
lipLayer.addChild(myLipsGlow, myLips);
app.stage.addChild(keyLight, rimCool, vig, edge, lipLayer, handGlow, hearts, flash);

// ───────────────── 상태 ─────────────────
type Her = 'LOOK' | 'SHY' | 'AWAY' | 'CLOSED';
const S = {
  phase: 'load' as 'load' | 'title' | 'intro' | 'play' | 'choice' | 'kiss' | 'end',
  dist: 0, mood: 0.42, tension: 0, holding: false, holdTime: 0,
  her: 'LOOK' as Her, herT: 0, herDur: 2.5, side: 1, waitT: 0, peak: 0, t: 0, playT: 0,
  choice2: false, lineCD: 0, misses: 0, ending: '' as '' | 'kiss' | 'push' | 'cold',
  shake: 0, leave: 0, rot: 0, talk: 0, blinkT: 2, blink: 0, breathPh: 0, glanceT: 0,
  moodShown: 0.42, lastTensionLine: 0, kb: 0, approach: 0,
};
(window as any).__S = S;
const sound = new Sound();
let model: any = null, core: any = null, face = { x: 0, y: 0, h: 1 };

// ───────────────── 키스 단계 상태 ─────────────────
type Hand = '' | 'cheek' | 'hair' | 'neck' | 'waist';
const HANDS: Record<string, { need: number; bonus: number; ok: string[]; early: string[]; pos: number[] }> = {
  cheek: { need: 0, bonus: 1.25, ok: ['(하루의 볼이 당신 손바닥에 살며시 기댄다)'], early: ['…아.'], pos: [-0.5, 0.2] },
  hair: { need: 0.15, bonus: 1.3, ok: ['(손끝이 그녀의 머리카락 사이로 스민다)'], early: ['…아, 잠깐.'], pos: [0.42, -0.42] },
  neck: { need: 0.35, bonus: 1.4, ok: ['(하루가 작게 숨을 들이쉰다)'], early: ['…간지러워요, 아직은.'], pos: [-0.42, 0.62] },
  waist: { need: 0.5, bonus: 1.5, ok: ['(하루가 당신 쪽으로 몸을 기댄다)'], early: ['어… 아직은요.'], pos: [0, 0] },
};
// 손 연출: 얼굴 기준 접촉점(얼굴 높이 배수), 회전, 진입 방향
const HV: Record<string, { pos: number[]; rot: number; flip: number; from: number[]; size: number }> = {
  cheek: { pos: [-0.21, 0.24], rot: 0.08, flip: 1, from: [-0.7, 0.8], size: 0.52 },
  hair: { pos: [0.1, -0.2], rot: -0.95, flip: -1, from: [0.7, -0.5], size: 0.5 },
  neck: { pos: [-0.25, 0.36], rot: 0.95, flip: 1, from: [-0.8, 0.3], size: 0.55 },    // 머리카락 뒤로
  waist: { pos: [0.48, 0.8], rot: -1.25, flip: 1, from: [0.6, 0.4], size: 0.95 },     // 몸 뒤로 감싸기
};
const hv = { loc: '' as string, t: 0, out: false, reject: false };
function showHand(loc: string, reject = false) { hv.loc = loc; hv.t = 0; hv.out = false; hv.reject = reject; }
function hideHand() { if (hv.loc) { hv.out = true; hv.t = Math.min(hv.t, 0.45); } }
function ring(x: number, y: number, r: number, tint = 0xffd0dc) {
  const g = new PIXI.Sprite(ringTex); g.anchor.set(0.5); g.position.set(x, y); g.width = g.height = r; g.tint = tint; g.blendMode = PIXI.BLEND_MODES.ADD; g.alpha = 0.9;
  (g as any).life = 0; (g as any).r0 = r; handLayer.addChild(g); rings.push(g);
}
const K0 = () => ({ touchFx: 0, flutter: 0, flutterT: 2, on: false, t: 0, lip: 0, prevLip: 0, lipV: 0, lipTarget: 0, drag: false, dragY0: 0, lip0: 0, herPh: 0, tempo: 0.5, her: 0, sync: 0, syncAvg: 0.6, amp: 0, bond: 0, comfort: 0.85, minComfort: 0.85, inten: 0, maxInten: 0, deep: false, hand: '' as Hand, breathT: 7, breathing: 0, breathBad: false, pull: 0, lastPeak: false, lastTrough: false, sumSync: 0, n: 0, used: new Set<string>(), keyU: false, keyD: false, pulse: 0, guideT: 0, myBreath: 0, glow: 0 });
let K = K0();
const herHist: [number, number][] = [];
(window as any).__K = () => K;

// 부드럽게 보간되는 파라미터
const P: Record<string, number> = {}, T: Record<string, number> = {};
const PARAMS = ['ParamAngleX', 'ParamAngleY', 'ParamAngleZ', 'ParamEyeBallX', 'ParamEyeBallY', 'ParamEyeOpen', 'ParamEyeSmile', 'ParamTere', 'ParamMouthForm', 'ParamBrowY', 'ParamBrowAngle', 'ParamBrowForm', 'ParamBodyAngleX', 'ParamBodyAngleZ', 'ParamTear', 'ParamBodyAngleY'];
PARAMS.forEach(k => { P[k] = 0; T[k] = 0; });
P.ParamEyeOpen = T.ParamEyeOpen = 1;

// ───────────────── 레이아웃 & 카메라 ─────────────────
function camera(dt: number) {
  const W = app.screen.width, H = app.screen.height, t = S.t;
  const d = S.dist, e = Math.pow(d, 1.25);
  // 배경: 커버 + 근접 시 줌 + 흐림
  const bs = Math.max(W / 2400, H / 1500) * (1.12 + e * 0.2);
  for (const b of [bgSharp, bgSoft]) { b.scale.set(b === bgSoft ? bs * 2 : bs); b.position.set(W / 2 + Math.sin(t * 0.13) * 10 - (P.ParamAngleX || 0) * 0.6, H * 0.5 + Math.sin(t * 0.17) * 6); }
  bgSoft.alpha = clamp(0.25 + e * 0.95);
  // 부케
  for (const b of bokehs) {
    b.x += b.vx * dt * 6; b.y += b.vy * dt * 6;
    if (b.y < -0.1) { b.y = 1.05; b.x = Math.random(); }
    if (b.x < -0.1) b.x = 1.1; if (b.x > 1.1) b.x = -0.1;
    const grow = b.front ? 1 + e * 0.8 : 1 + e * 1.4;
    b.s.position.set(b.x * W, b.y * H); b.s.width = b.s.height = b.r * grow * (Math.min(W, H) / 700);
    const tw = 0.85 + Math.sin(t * 1.3 + b.r) * 0.15;
    b.s.alpha = b.a * tw * (S.ending === 'push' ? 0.4 : 1) * (S.ending === 'kiss' ? 1.8 : 1);
  }
  if (!model) return;
  // 캐릭터: 얼굴이 기준점, 근접할수록 확대
  const ref = Math.min(H, W * 1.35);
  const f0 = (ref * 0.17) / face.h, f1 = (ref * 0.78) / face.h;
  let s = f0 * Math.pow(f1 / f0, e);
  s *= 1 - S.tension * 0.05 * (1 - e * 0.5);              // 긴장하면 살짝 물러남
  if (S.ending === 'kiss') s *= 1.06;
  const kb = S.kb;
  s *= 1 + kb * (0.3 - K.pull * 0.08 + K.pulse * 0.012 + K.inten * 0.07 + (K.hand === 'waist' ? -0.12 : 0));
  const fy = lerp(H * 0.34, H * 0.47, e) + kb * (H * 0.06 + K.lip * H * 0.012 - K.her * H * 0.006);
  let fx = W / 2 + Math.sin(t * 0.4) * (4 + e * 6) - S.side * S.tension * 18;
  const sh = S.shake > 0 ? (Math.random() - 0.5) * S.shake * 26 : 0;
  fx += S.leave * W * 0.5;
  const rotT = S.ending === 'push' ? S.side * 0.1 : S.her === 'AWAY' ? S.side * 0.07 : S.her === 'SHY' ? S.side * 0.035 : S.her === 'CLOSED' ? -0.05 : 0;
  S.rot += (rotT - S.rot) * (1 - Math.exp(-dt * 4));
  model.pivot.set(face.x, face.y + face.h * 0.24 * kb);
  model.scale.set(s); model.rotation = S.rot;
  model.position.set(fx + sh, fy + Math.sin(t * 0.55) * (3 + e * 4) + sh * 0.4);
  model.alpha = 1 - S.leave * 1.3;
  backGlow.position.set(fx, fy - face.h * s * 0.2); backGlow.width = backGlow.height = face.h * s * 4.2; backGlow.alpha = 0.22 + S.mood * 0.22;
  keyLight.position.set(W * 0.18, H * 0.12); keyLight.alpha = K.on ? 0.06 : 0.16; keyLight.width = keyLight.height = Math.max(W, H) * 1.1;
  rimCool.position.set(W * 0.95, H * 0.55); rimCool.width = rimCool.height = Math.max(W, H) * 0.9;
  vig.width = W; vig.height = H; edge.width = W; edge.height = H; flash.width = W; flash.height = H;
  // 분위기에 따른 테두리 색 (따뜻함 ↔ 차가움)
  const warm = S.her === 'AWAY' || S.tension > 0.4 ? 0x5a7cff : 0xff6a9a;
  edge.tint = K.on ? (K.pull > 0.4 || K.comfort < 0.35 ? 0x5a7cff : 0xff6a9a) : warm;
  edge.alpha = lerp(edge.alpha, K.on ? 0.3 + K.inten * 0.25 : S.phase === 'play' ? 0.1 + S.tension * 0.35 + (S.her === 'CLOSED' ? 0.25 : 0) : 0.05, 1 - Math.exp(-dt * 3));
  // 손: 실제로 닿는 위치에 그려지고 움직인다
  if (hv.loc && model) {
    hv.t += dt;
    const c = HV[hv.loc], fh = face.h * s;
    let ap = hv.reject ? (hv.t < 0.35 ? hv.t / 0.35 : Math.max(0, 1 - (hv.t - 0.45) / 0.3)) : hv.out ? Math.max(0, 1 - hv.t / 0.45) : Math.min(1, hv.t / 0.5);
    if (hv.out) { hv.t += 0; }
    const ease = 1 - Math.pow(1 - ap, 3);
    let bx: number, by: number;
    const back = hv.loc === 'neck';
    if (back && handSpr.parent !== handBackLayer) handBackLayer.addChild(handSpr);
    if (!back && handSpr.parent !== handLayer) handLayer.addChild(handSpr);
    { const pt = model.toGlobal(new PIXI.Point(face.x + c.pos[0] * face.h, face.y + c.pos[1] * face.h)); bx = pt.x; by = pt.y; }
    let ox = 0, oy = 0, rot = c.rot + S.rot, sc = 1;
    if (!hv.reject && !hv.out) {
      if (hv.loc === 'cheek') { ox = Math.sin(t * 1.5) * fh * 0.025; oy = Math.cos(t * 1.5) * fh * 0.018; rot += Math.sin(t * 1.5) * 0.05; }
      if (hv.loc === 'hair') { const ph = (t * 0.55) % 1; ox = ph * fh * 0.16; oy = ph * fh * 0.2; rot += ph * 0.15; }
      if (hv.loc === 'neck') { sc = 1 + Math.sin(t * 1.2) * 0.025; oy = Math.sin(t * 1.2) * fh * 0.01; }
      if (hv.loc === 'waist') { oy = Math.sin(t * 0.9) * fh * 0.03; sc = 1 + Math.sin(t * 0.9) * 0.02; }
    }
    if (hv.reject) { ox += Math.sin(hv.t * 50) * fh * 0.01 * (hv.t > 0.3 ? 1 : 0); }
    const fromX = c.from[0] * fh * 1.2 * (1 - ease), fromY = c.from[1] * fh * 1.2 * (1 - ease);
    handSpr.position.set(bx + ox + fromX, by + oy + fromY);
    handSpr.rotation = rot;
    const hh = fh * c.size * sc; handSpr.scale.set((hh / 640) * c.flip, hh / 640);
    handSpr.alpha = ease * (hv.loc === 'hair' && !hv.out && !hv.reject ? Math.min(1, Math.sin(((t * 0.55) % 1) * Math.PI) * 3) : 1);
    handShade.reset(); handShade.brightness(back ? 0.82 : 0.95, false);
    if (!hv.reject && !hv.out && hv.t > 0.45 && hv.t - dt <= 0.45) { ring(bx, by, fh * 0.5); ring(bx, by, fh * 0.3, 0xffffff); sound.sigh(0.3 + K.inten * 0.3); }
    if ((hv.out && hv.t > 0.45) || (hv.reject && hv.t > 0.8)) { hv.loc = ''; handSpr.alpha = 0; }
  } else handSpr.alpha = 0;
  for (let i = rings.length - 1; i >= 0; i--) {
    const g = rings[i] as any; g.life += dt; const k = g.life / 0.8;
    g.width = g.height = g.r0 * (1 + k * 1.6); g.alpha = 0.9 * (1 - k);
    if (k >= 1) { g.destroy(); rings.splice(i, 1); }
  }
  if (K.on && K.hand) {
    const hp = HANDS[K.hand].pos;
    { const pt = model.toGlobal(new PIXI.Point(face.x + hp[0] * face.h, face.y + hp[1] * face.h)); handGlow.position.set(pt.x, pt.y); }
    handGlow.width = handGlow.height = face.h * s * 0.7 * (1 + Math.sin(t * 2) * 0.04);
    handGlow.alpha = lerp(handGlow.alpha, K.touchFx * 0.12, 0.1);
  } else handGlow.alpha = lerp(handGlow.alpha, 0, 0.1);
  // 캐릭터 색보정
  grade.reset(); grade.brightness(0.97 + S.mood * 0.04, false); grade.saturate(0.08 + S.mood * 0.1, true);
  S.shake = Math.max(0, S.shake - dt * 2);
}

// ───────────────── 하루의 표정 (Live2D 파라미터) ─────────────────
function faceTargets(dt: number) {
  const t = S.t, m = S.mood, d = S.dist, ten = S.tension, side = S.side;
  const set = (k: string, v: number) => (T[k] = v);
  set('ParamTear', 0);
  switch (S.her) {
    case 'LOOK': {
      S.glanceT -= dt;
      const glance = d > 0.55 && m > 0.6 && S.glanceT < 0.6 && S.glanceT > 0; // 입술을 힐끗
      if (S.glanceT < 0) S.glanceT = 2.5 + Math.random() * 2.5;
      set('ParamAngleX', side * 2 + Math.sin(t * 0.6) * 2); set('ParamAngleY', 1 + Math.sin(t * 0.45) * 1.5); set('ParamAngleZ', side * -2);
      set('ParamEyeBallX', Math.sin(t * 0.9) * 0.04); set('ParamEyeBallY', glance ? -0.55 : 0.02);
      set('ParamEyeOpen', 1 - d * 0.12); set('ParamEyeSmile', m * 0.35);
      set('ParamMouthForm', 0.15 + m * 0.65); set('ParamBrowY', 0.25); set('ParamBrowAngle', 0.2); set('ParamBrowForm', 0.3);
      set('ParamBodyAngleX', 0); set('ParamBodyAngleZ', side * -1);
      break;
    }
    case 'SHY':
      set('ParamAngleX', side * 20); set('ParamAngleY', -14); set('ParamAngleZ', side * -9);
      set('ParamEyeBallX', side * 0.7); set('ParamEyeBallY', -0.8); set('ParamEyeOpen', 0.72); set('ParamEyeSmile', 0.35 + m * 0.3);
      set('ParamMouthForm', 0.35 + m * 0.4); set('ParamBrowY', 0.3); set('ParamBrowAngle', 0.4); set('ParamBrowForm', 0.4);
      set('ParamBodyAngleX', side * 3); set('ParamBodyAngleZ', side * -2);
      break;
    case 'AWAY':
      set('ParamAngleX', side * 30); set('ParamAngleY', -6); set('ParamAngleZ', side * 15);
      set('ParamEyeBallX', side * 1); set('ParamEyeBallY', -0.15); set('ParamEyeOpen', 0.85); set('ParamEyeSmile', 0);
      set('ParamMouthForm', -0.7); set('ParamBrowY', -0.2); set('ParamBrowAngle', -0.6); set('ParamBrowForm', -0.9);
      set('ParamBodyAngleX', side * 8); set('ParamBodyAngleZ', side * 3);
      break;
    case 'CLOSED':
      set('ParamAngleX', -2); set('ParamAngleY', 6); set('ParamAngleZ', -9);
      set('ParamEyeBallX', 0); set('ParamEyeBallY', 0); set('ParamEyeOpen', 0); set('ParamEyeSmile', 0.2);
      set('ParamMouthForm', 0.05); set('ParamBrowY', 0.3); set('ParamBrowAngle', 0.5); set('ParamBrowForm', 0.5);
      set('ParamBodyAngleX', 0); set('ParamBodyAngleZ', -2);
      break;
  }
  // 긴장은 모든 상태에 스며든다
  T.ParamBrowForm -= ten * 0.7; T.ParamMouthForm -= ten * 0.8; T.ParamBrowAngle -= ten * 0.5;
  T.ParamTere = clamp(m * 0.85 + d * 0.35 + (S.her === 'SHY' ? 0.2 : 0) + (S.her === 'CLOSED' ? 0.3 : 0));
  if (K.on) {
    const her = K.her, pl = K.pull;
    const r = her * 0.5 + 0.5, I = K.inten, tf = K.touchFx;
    const handSide = K.hand === 'cheek' || K.hand === 'neck' ? -1 : K.hand === 'hair' ? 1 : 0;
    T.ParamEyeOpen = K.breathing > 0 ? 0.22 : K.flutter > 0 ? 0.28 : 0; T.ParamEyeSmile = 0.25 + tf * 0.3;
    T.ParamAngleZ = -11 - I * 6 + her * (2 + I * 2) + handSide * 4 * tf + (K.hand === 'cheek' ? -3 : 0);
    T.ParamAngleY = 3 + her * (3.5 + I * 2) - pl * 7 + (K.breathing > 0 ? -4 : 0) + tf * 3;
    T.ParamAngleX = Math.sin(t * (0.27 + I * 0.4)) * (4 + I * 5) + handSide * -3;
    T.ParamTere = 1; T.ParamBrowY = 0.35 + I * 0.4 + tf * 0.3; T.ParamBrowAngle = 0.6 + I * 0.2; T.ParamBrowForm = 0.5 + I * 0.3 - pl * 1.4;
    T.ParamMouthForm = 0.2 - r * (0.35 + I * 0.2) - pl * 0.5 + tf * 0.2;
    T.ParamBodyAngleX = (K.hand === 'waist' ? 5 : 0) + Math.sin(t * 0.6) * I * 2; T.ParamBodyAngleZ = K.hand === 'waist' ? -4 : 0;
    // 내 입술에 반응: 같이 눌리고, 내밀면 같이 오므리고, 잘 맞으면 미소
    const me = K.lip * 0.5 + 0.5, pk = cam.face ? cam.pucker : 0;
    T.ParamAngleY += (me - 0.5) * 4; T.ParamAngleZ -= (me - 0.5) * 2;
    T.ParamMouthForm += -pk * 0.6 + K.glow * 0.25;
    T.ParamEyeSmile += K.glow * 0.3; T.ParamBrowY += K.glow * 0.15;
  }
  if (S.ending === 'push') { T.ParamAngleX = side * 30; T.ParamBodyAngleX = side * 10; T.ParamBrowForm = -1; T.ParamMouthForm = -1; T.ParamTear = 0.6; T.ParamEyeOpen = 1; }
  if (S.ending === 'kiss' && S.her === 'LOOK') { T.ParamMouthForm = 1; T.ParamEyeSmile = 0.8; T.ParamEyeOpen = 0.5; T.ParamTere = 1; }
  // 보간 (머리는 느리게, 눈은 빠르게)
  for (const k of PARAMS) {
    const rate = k.startsWith('ParamEyeBall') ? 9 : k.startsWith('ParamAngle') || k.startsWith('ParamBody') ? (S.her === 'AWAY' || S.ending === 'push' ? 6 : 3.2) : k === 'ParamEyeOpen' ? 5 : 4;
    P[k] += (T[k] - P[k]) * (1 - Math.exp(-dt * rate));
  }
  // 눈 깜빡임
  S.blinkT -= dt;
  if (S.blinkT < 0 && S.her !== 'CLOSED') { S.blink = 0.16; S.blinkT = 2 + Math.random() * 3.5 - S.tension * 1.4; }
  S.blink = Math.max(0, S.blink - dt);
  S.breathPh += dt * (1.6 + S.tension * 3.2 + d * 1.6);
}
function drawLips(g: PIXI.Graphics, w: number, open: number, pucker: number, color: number, a: number) {
  g.clear();
  const ww = w * (1 - pucker * 0.32 - open * 0.08), gap = w * (0.015 + open * 0.2), r = pucker;
  const cw = ww / 2, up = w * (0.15 + r * 0.03), lo = w * (0.2 + r * 0.05);
  // 윗입술 (큐피드 활 모양)
  g.beginFill(color, a);
  g.moveTo(-cw, 0);
  g.bezierCurveTo(-cw * 0.6, -up * 0.5, -cw * 0.35, -up * 1.05, -cw * 0.14, -up);
  g.quadraticCurveTo(0, -up * 0.72, cw * 0.14, -up);
  g.bezierCurveTo(cw * 0.35, -up * 1.05, cw * 0.6, -up * 0.5, cw, 0);
  g.quadraticCurveTo(0, -gap - up * 0.05 + w * 0.02, -cw, 0);
  g.endFill();
  // 아랫입술
  g.beginFill(color, a * 0.92);
  g.moveTo(-cw * 0.96, w * 0.01);
  g.quadraticCurveTo(0, gap + w * 0.01, cw * 0.96, w * 0.01);
  g.bezierCurveTo(cw * 0.7, gap + lo * 0.95, -cw * 0.7, gap + lo * 0.95, -cw * 0.96, w * 0.01);
  g.endFill();
  // 입술 사이 그림자
  if (open > 0.08) { g.beginFill(0x7a2442, a * 0.3 * Math.min(1, open * 2)); g.drawEllipse(0, gap * 0.35, cw * 0.62, gap * 0.45); g.endFill(); }
}
function updateMyLips(dt: number) {
  const want = K.on && S.kb > 0.5 ? 1 : 0;
  lipLayer.alpha += (want - lipLayer.alpha) * (1 - Math.exp(-dt * 4));
  if (lipLayer.alpha < 0.01 || !model) return;
  const w = face.h * model.scale.y * 0.34;
  const open = clamp(K.lip * 0.5 + 0.5), pk = cam.face ? cam.pucker : 0.25;
  const good = clamp((K.sync - 0.78) / 0.2) * Math.min(1, K.amp / 0.35 + 0.3);
  K.glow += (good - K.glow) * (1 - Math.exp(-dt * 6));
  const col = K.glow > 0.5 ? 0xff7fa8 : K.glow > 0.2 ? 0xf5a9c4 : 0xe6dcff;
  drawLips(myLips, w, open, pk, col, 0.3 + K.glow * 0.14);
  drawLips(myLipsGlow, w * 1.05, open, pk, 0xff5c93, K.glow * 0.32);
  lipLayer.position.set(model.position.x, model.position.y + face.h * model.scale.y * 0.088);
  lipLayer.rotation = model.rotation * 0.5;
}
function applyParams() {
  if (!core) return;
  const b = S.blink > 0 ? Math.abs(S.blink - 0.08) / 0.08 : 1;
  const eye = clamp(P.ParamEyeOpen) * b;
  const v = (id: string, x: number) => core.setParameterValueById(id, x);
  const br = Math.sin(S.breathPh);
  v('ParamAngleX', P.ParamAngleX); v('ParamAngleY', P.ParamAngleY + br * 0.8); v('ParamAngleZ', P.ParamAngleZ);
  v('ParamEyeBallX', P.ParamEyeBallX); v('ParamEyeBallY', P.ParamEyeBallY);
  v('ParamEyeLOpen', eye); v('ParamEyeROpen', eye); v('ParamEyeLSmile', P.ParamEyeSmile); v('ParamEyeRSmile', P.ParamEyeSmile);
  v('ParamTere', P.ParamTere); v('ParamTear', P.ParamTear);
  v('ParamMouthForm', clamp(P.ParamMouthForm, -1, 1));
  const talk = S.talk > 0 ? clamp(0.25 + 0.35 * Math.sin(S.t * 17) * Math.sin(S.t * 5.3 + 1)) : 0;
  // 하루 입술: 그녀의 리듬(따라 할 신호) + 내 입술에 끌려 같이 열림
  const kissMouth = K.on ? (K.breathing > 0 ? 0.45 : 0.04 + (K.her * 0.5 + 0.5) * (0.28 + K.inten * 0.4) + (K.lip * 0.5 + 0.5) * 0.22 + K.touchFx * 0.12) : 0;
  v('ParamMouthOpenY', Math.max(talk, kissMouth));
  for (const s of ['L', 'R']) { v(`ParamBrow${s}Y`, P.ParamBrowY); v(`ParamBrow${s}Angle`, P.ParamBrowAngle); v(`ParamBrow${s}Form`, clamp(P.ParamBrowForm, -1, 1)); }
  v('ParamBodyAngleX', P.ParamBodyAngleX + Math.sin(S.t * 0.5) * 1.2); v('ParamBodyAngleZ', P.ParamBodyAngleZ);
  v('ParamBreath', 0.5 + 0.5 * br);
}

// ───────────────── 자막·선택지 UI ─────────────────
let subTimer: any = null;
function say(who: string, text: string, ms = 0) {
  const el = $('sub');
  el.classList.toggle('narr', !who);
  (el.querySelector('.who') as HTMLElement).textContent = who;
  (el.querySelector('.txt') as HTMLElement).textContent = text;
  el.classList.add('on');
  if (who === '하루') S.talk = Math.min(2.6, 0.4 + text.length * 0.07);
  clearTimeout(subTimer);
  const dur = ms || 1600 + text.length * 75;
  subTimer = setTimeout(() => el.classList.remove('on'), dur);
  return dur;
}
async function line(who: string, text: string, ms = 0) { const d = say(who, text, ms); await sleep(d + 250); }
function react(list: string[], who = '하루', cd = 4) {
  if (S.lineCD > 0 || S.phase !== 'play') return;
  S.lineCD = cd; say(who, pick(list));
}
function choices(opts: string[]): Promise<number> {
  return new Promise(res => {
    const box = $('choices'); box.innerHTML = '';
    opts.forEach((o, i) => {
      const b = document.createElement('button'); b.textContent = o; b.style.animationDelay = i * 0.08 + 's';
      b.addEventListener('pointerdown', e => e.stopPropagation());
      b.addEventListener('click', e => { e.stopPropagation(); sound.chime('soft'); box.innerHTML = ''; res(i); });
      box.appendChild(b);
    });
  });
}
function hud() {
  S.moodShown = lerp(S.moodShown, S.mood, 0.1);
  ($('meter').firstElementChild as HTMLElement).style.width = (S.moodShown * 100).toFixed(1) + '%';
  $('hfill').setAttribute('y', String(22 - S.moodShown * 19));
  const st = [0.2, 0.45, 0.7, 0.9];
  $('dist').querySelectorAll('b').forEach((b, i) => b.classList.toggle('on', S.dist >= st[i]));
  const h = $('hold');
  h.classList.toggle('on', S.phase === 'play');
  h.classList.toggle('press', S.holding && S.phase === 'play');
  (h.lastElementChild as HTMLElement).textContent = S.holding ? '다가가는 중…' : S.her === 'CLOSED' ? '지금이에요' : '누르고 있으면 다가갑니다';
}
sound.onBeat = () => {
  const el = $('heart');
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
  if (S.phase === 'play' && S.dist > 0.5) buzz(S.dist > 0.8 ? 1 : 0);
  if (K.on) buzz(K.inten > 0.6 ? 1 : 0);
};

// ───────────────── 게임 로직 ─────────────────
const L = {
  tense: ['어… 잠깐만요.', '조금만… 천천히요.', '너, 너무 가까워요…', '…잠깐, 숨 좀 쉬고요.'],
  shy: ['……', '(하루가 수줍게 시선을 내린다)'],
  close: ['심장 소리… 들릴 것 같아요.', '……', '(하루의 숨결이 가까워진다)'],
  cold: ['바람이… 좀 차네요.', '…벌써 시간이 이렇게 됐네.', '(하루가 머리카락을 귀 뒤로 넘긴다)'],
};
function nextHer() {
  const r = Math.random(), prev = S.her;
  S.herT = 0;
  if (S.tension > 0.45) { S.her = 'AWAY'; S.herDur = 1.4 + r * 1.2; }
  else if (prev === 'LOOK' && S.dist >= 0.8 && S.mood >= 0.7 && S.tension < 0.3) {
    S.her = 'CLOSED'; S.herDur = 3.4; say('', '(하루가 살며시 눈을 감는다)', 2600); sound.chime('soft');
  } else if (prev === 'LOOK') { S.her = 'SHY'; S.herDur = 0.8 + r * (1.4 - S.mood * 0.6); }
  else { S.her = 'LOOK'; S.herDur = 1.5 + S.mood * 2.4 + r * 0.8; }
  if (S.her !== prev && (S.her === 'SHY' || S.her === 'AWAY')) S.side = Math.random() < 0.5 ? -1 : 1;
  if (S.her === 'SHY' && Math.random() < 0.3) react(L.shy);
}
function step(dt: number) {
  S.lineCD = Math.max(0, S.lineCD - dt);
  S.talk = Math.max(0, S.talk - dt);
  if (S.phase !== 'play') return;
  S.playT += dt;
  S.herT += dt;
  if (S.herT > S.herDur) {
    if (S.her === 'CLOSED') { // 기회를 놓침
      S.mood -= 0.18; S.misses++; S.her = 'LOOK'; S.herT = 0; S.herDur = 2;
      S.lineCD = 0; react(['…아, 하하. 아니에요.', '(하루가 눈을 뜨고 어색하게 웃는다)'], '하루', 3);
    } else nextHer();
  }
  const her = S.her;
  if (S.holding) {
    S.holdTime += dt;
    const cap = her === 'CLOSED' ? 1 : 0.86;
    const sp = her === 'CLOSED' ? 0.45 : 0.055 * (1 - S.dist * 0.3);
    if (S.dist < cap) S.dist = Math.min(cap, S.dist + sp * dt);
    if (her === 'LOOK') { S.mood += 0.05 * dt; S.tension -= 0.03 * dt; }
    if (her === 'SHY') { S.tension += 0.13 * dt; S.mood += 0.01 * dt; }
    if (her === 'AWAY') S.tension += 0.42 * dt;
    if (her === 'CLOSED') S.mood += 0.1 * dt;
    if (S.holdTime > 1.4 && her !== 'CLOSED') S.tension += (S.holdTime - 1.4) * 0.16 * dt;   // 서두름
    if (S.dist > S.mood + 0.24 && her !== 'CLOSED') S.tension += 0.35 * dt;              // 마음보다 앞섬
    if (S.dist >= 0.86 && her !== 'CLOSED') S.tension += 0.55 * dt;                       // 신호 없이 키스 시도
    S.waitT = 0;
  } else {
    S.holdTime = Math.max(0, S.holdTime - dt * 2.5);
    S.tension -= (her === 'AWAY' ? 0.16 : her === 'LOOK' ? 0.11 : 0.08) * dt;
    S.waitT += dt;
    if (S.waitT > 2.5) { S.mood -= (her === 'LOOK' ? 0.022 : 0.01) * dt; if (S.waitT > 4) react(L.cold, '하루', 6); }
  }
  S.mood -= 0.007 * dt;
  S.mood = clamp(S.mood); S.tension = clamp(S.tension, 0, 1.05);
  S.peak = Math.max(S.peak, S.tension);
  // 반응
  if (S.tension > 0.55 && (her === 'LOOK' || her === 'SHY')) { S.her = 'AWAY'; S.herT = 0; S.herDur = 1.6; S.side = Math.random() < 0.5 ? -1 : 1; S.lineCD = 0; react(L.tense, '하루', 3); }
  else if (S.tension > 0.32 && S.t - S.lastTensionLine > 5 && S.holding) { S.lastTensionLine = S.t; S.lineCD = 0; react(L.tense, '하루', 3); }
  if (her === 'LOOK' && S.dist > 0.55 && S.mood > 0.6 && !S.holding) react(L.close, S.lineCD > 0 ? '하루' : pick(['하루', '']), 7);
  // 두 번째 선택지
  if (!S.choice2 && S.dist >= 0.42) { S.choice2 = true; choice2(); }
  // 결말
  if (S.her === 'CLOSED' && S.dist >= 0.995) startKiss();
  else if (S.tension >= 1) endPush();
  else if (S.mood <= 0.04) endCold();
  sound.mix(S.dist, S.tension, S.mood, S.breathPh);
}

// ───────────────── 키스 단계 ─────────────────
function approachScore() {
  const care = Math.round((1 - clamp(S.peak)) * 100), moodP = Math.round(S.mood * 100), sec = Math.round(S.playT);
  return moodP * 0.4 + care * 0.45 + clamp(1 - (sec - 40) / 80) * 15 - S.misses * 6;
}
function startKiss() {
  if (S.ending || K.on) return;
  S.approach = approachScore();
  S.phase = 'kiss'; S.holding = false; S.her = 'CLOSED'; S.herDur = 1e9; S.dist = 1;
  K = K0(); K.on = true; K.herPh = -Math.PI / 2; herHist.length = 0;
  $('hud').classList.remove('on'); $('khud').classList.add('on'); $('kissui').classList.add('on');
  ($('kguide') as HTMLElement).style.opacity = '1';
  $('kguide').innerHTML = cam.enabled ? '하루의 입술을 따라 천천히 열고 닫아 보세요<br>잘 맞으면 내 입술이 분홍빛으로 물들어요' : '하루의 입술을 따라 화면을 위아래로 드래그하세요<br>잘 맞으면 내 입술이 분홍빛으로 물들어요';
  if (cam.enabled) cam.start();
  sound.smack(0.15, 1.3); sound.chime('soft'); buzz(2); setTimeout(() => sound.sigh(0.5), 700);
  const t0 = performance.now();
  const f = () => { const k = (performance.now() - t0) / 1000; flash.alpha = k < 0.25 ? k / 0.25 * 0.35 : Math.max(0, 0.35 - (k - 0.25) * 0.4); if (k < 1.2) requestAnimationFrame(f); };
  f();
  say('', '(입술이 닿는다)', 2200);
}
function setHand(h: Hand) {
  if (!K.on) return;
  const btn = document.querySelector(`#hands [data-h="${h}"]`) as HTMLElement;
  if (K.hand === h) { K.hand = ''; btn.classList.remove('on'); hideHand(); return; }
  const H = HANDS[h];
  if (K.bond + 0.001 < H.need) {
    K.comfort -= 0.15; K.pull = 1; btn.classList.remove('no'); void btn.offsetWidth; btn.classList.add('no');
    showHand(h, true); if (K.hand) document.querySelector(`#hands [data-h="${K.hand}"]`)?.classList.add('on');
    S.lineCD = 0; say('하루', pick(H.early), 1800); sound.breathe(true, 0.6, true, 0.4);
    return;
  }
  document.querySelectorAll('#hands button').forEach(b => b.classList.remove('on'));
  btn.classList.add('on'); K.hand = h; K.used.add(h); showHand(h); K.touchFx = 1;
  sound.sigh(0.35 + K.inten * 0.4);
  if (S.lineCD <= 0) { S.lineCD = 3; say('', pick(H.ok), 2200); }
}
function kissStep(dt: number) {
  if (!K.on) return;
  K.t += dt; S.lineCD = Math.max(0, S.lineCD - dt); S.talk = 0;
  S.kb = Math.min(1, S.kb + dt);
  // 그녀의 입술 리듬
  K.tempo = 0.42 + K.inten * 0.28 + Math.sin(K.t * 0.21) * 0.05;
  if (K.breathing > 0) K.her += (-0.25 - K.her) * (1 - Math.exp(-dt * 5));
  else { K.herPh += dt * Math.PI * 2 * K.tempo; K.her = lerp(Math.sin(K.herPh), K.lip, Math.min(0.35, K.inten * 0.4) * (K.syncAvg > 0.8 ? 1 : 0)); }
  K.touchFx = Math.max(0, K.touchFx - dt * 1.2);
  K.flutterT -= dt; if (K.flutterT < 0) { K.flutterT = 1.2 + Math.random() * 2.5 - K.inten; if (K.inten > 0.35 || K.touchFx > 0.3) K.flutter = 0.22; }
  K.flutter = Math.max(0, K.flutter - dt);
  // 내 입술 (드래그 / 키보드)
  cam.tick();
  if (!K.drag) K.lipTarget = cam.face ? cam.value : K.keyU ? 1 : K.keyD ? -1 : K.lipTarget * Math.exp(-dt * 3);
  const cs = $('camst'); cs.hidden = !cam.enabled;
  if (cam.enabled) { const t = cam.error || (cam.face ? '입술 인식 중' : cam.active ? '얼굴을 화면에 비춰 주세요' : '카메라 준비 중…'); if (cs.textContent !== t) cs.textContent = t; cs.classList.toggle('ok', cam.face); }
  K.prevLip = K.lip; K.lip += (K.lipTarget - K.lip) * (1 - Math.exp(-dt * 14));
  K.lipV = lerp(K.lipV, Math.abs(K.lip - K.prevLip) / dt, 1 - Math.exp(-dt * 8));
  // 카메라 모드: 사람 반응 + 인식 지연(~0.2초)만큼 그녀의 이전 리듬과 비교
  herHist.push([K.t, K.her]); while (herHist.length > 2 && herHist[1][0] < K.t - 0.25) herHist.shift();
  const herRef = cam.face ? herHist[0][1] : K.her;
  const sync = 1 - Math.abs(K.lip - herRef) / 2;
  K.sync = sync; K.syncAvg = lerp(K.syncAvg, sync, 1 - Math.exp(-dt * 1.4));
  K.amp = lerp(K.amp, Math.abs(K.lip), 1 - Math.exp(-dt * 1.5));
  // 깊게: 그녀의 준비도보다 앞서면 불편해함
  const ready = clamp(K.bond * 0.8 + (K.hand ? 0.1 : 0) + (K.syncAvg - 0.65) * 0.7);
  if (K.deep && K.breathing <= 0) K.inten = Math.min(1, K.inten + 0.28 * dt); else K.inten = Math.max(0, K.inten - 0.2 * dt);
  K.maxInten = Math.max(K.maxInten, Math.min(K.inten, ready + 0.1));
  let dc = 0.025;
  if (K.inten > ready + 0.12) {
    dc -= 0.32 * (K.inten - ready); K.pull = Math.min(1, K.pull + dt * 2.5);
    if (S.lineCD <= 0) { S.lineCD = 4; say('하루', pick(['…천천히요.', '음… 잠깐만요.', '조금만… 부드럽게.']), 1800); }
  } else K.pull = Math.max(0, K.pull - dt * 1.2);
  if (K.syncAvg < 0.6 && K.t > 4) dc -= 0.05;
  // 숨 고르기 신호: 이때는 멈춰야 한다
  if (K.breathing > 0) {
    K.breathing -= dt;
    if (K.lipV > 1.2 || K.deep) { dc -= 0.4; K.breathBad = true; K.pull = Math.min(1, K.pull + dt * 2); }
    if (K.breathing <= 0) {
      sound.breathe(true, 0.35 + K.inten * 0.4, true, 0.7);
      if (!K.breathBad) { K.bond += 0.04; if (S.lineCD <= 0) { S.lineCD = 3; say('', pick(['(다시 입술이 포개진다)', '(하루가 작게 웃고는 다시 다가온다)']), 1800); } }
      else if (S.lineCD <= 0) { S.lineCD = 3; say('하루', '…숨 좀 쉬게 해 줘요.', 1800); }
    }
  } else {
    K.breathT -= dt * (0.6 + K.inten);
    if (K.breathT <= 0 && K.bond > 0.18) {
      K.breathing = 1.8; K.breathBad = false; K.breathT = 7 + Math.random() * 4;
      sound.breathe(false, 0.45 + K.inten * 0.45, true, 0.8);
      S.lineCD = 0; say('', '(하루가 살짝 입술을 떼고 숨을 고른다)', 1800);
    }
  }
  // 여운 게이지
  const g = Math.max(0, (sync - 0.72) / 0.28) * Math.min(1, K.amp / 0.4);
  const hb = K.hand ? HANDS[K.hand].bonus : 1;
  if (K.breathing <= 0) K.bond += dt * 0.017 * g * hb * (1 + Math.min(K.inten, ready + 0.1) * 1.2);
  K.bond = clamp(K.bond); K.comfort = clamp(K.comfort + dc * dt);
  K.minComfort = Math.min(K.minComfort, K.comfort);
  K.sumSync += sync * dt; K.n += dt;
  // 입술 소리 · 숨소리
  const peak = K.her > 0.93, trough = K.her < -0.93;
  if (peak && !K.lastPeak && K.breathing <= 0) { sound.smack(K.inten, 0.35 + g * 0.8); if (g > 0.5) { K.pulse = 1; buzz(0); } }
  if (trough && !K.lastTrough && K.breathing <= 0 && K.inten > 0.25 && Math.random() < 0.5 + K.inten * 0.4) {
    K.myBreath ^= 1; sound.breathe(K.myBreath === 1, 0.25 + K.inten * 0.6, K.myBreath === 0, 0.6 / (K.tempo + 0.2));
  }
  K.lastPeak = peak; K.lastTrough = trough;
  K.pulse = Math.max(0, K.pulse - dt * 3);
  S.breathPh += dt * (1.2 + K.inten * 2.5);
  sound.kissMix(K.inten, K.bond);
  // UI
  ($('kbond') as HTMLElement).style.width = (K.bond * 100) + '%';
  const kc = $('kcomf') as HTMLElement; kc.style.width = (K.comfort * 100) + '%'; kc.classList.toggle('low', K.comfort < 0.35);
  $('deep').classList.toggle('on', K.deep);
  K.guideT += dt; if (K.guideT > 7) ($('kguide') as HTMLElement).style.opacity = '0';
  if (K.bond >= 1) kissFinish(true);
  else if (K.comfort <= 0) kissFinish(false);
}
async function kissFinish(ok: boolean) {
  if (S.ending) return;
  S.ending = 'kiss'; S.phase = 'end'; K.on = false; K.deep = false; hideHand();
  $('khud').classList.remove('on'); $('kissui').classList.remove('on');
  const q = K.n ? K.sumSync / K.n : 0;
  (S as any).kissOk = ok; (S as any).kissSync = q;
  if (ok) {
    sound.chime('kiss'); setTimeout(() => sound.sigh(0.8), 300);
    heartsBurst();
    const t0 = performance.now();
    const anim = () => { const k = (performance.now() - t0) / 1000; flash.alpha = k < 0.8 ? k / 0.8 * 0.7 : Math.max(0.15, 0.7 - (k - 0.8) * 0.3); if (k < 4) requestAnimationFrame(anim); };
    anim();
    await sleep(2800);
    S.her = 'LOOK';
    await line('', '……');
    await line('하루', K.minComfort > 0.6 ? '…다음에도, 또 만나요.' : '…심장 터지는 줄 알았어요.', 2400);
  } else {
    S.her = 'SHY'; sound.breathe(true, 0.8, true, 0.5);
    await line('하루', '…미안해요. 조금만, 천천히 하고 싶어요.', 2600);
    await line('', '하루가 살며시 몸을 뗀다. 그래도 손은 놓지 않았다.', 2600);
  }
  result();
}

async function intro() {
  S.phase = 'intro';
  await sleep(600);
  await line('', '첫 데이트가 끝나가는 밤, 한강.', 2600);
  await line('', '하루가 걸음을 멈추고 당신을 바라본다.', 2600);
  await line('하루', '오늘… 진짜 즐거웠어요.');
  S.phase = 'choice';
  const c = await choices(['저도요. 시간 가는 줄 몰랐어요.', '벌써 헤어지는 게 아쉬워요.', '배부르니까 졸리네요, 하하.']);
  if (c === 0) { S.mood += 0.12; await line('하루', '…다행이다.'); }
  if (c === 1) { S.mood += 0.18; await line('하루', '(작게 웃으며) …저도요.'); }
  if (c === 2) { S.mood -= 0.14; sound.chime('cold'); await line('하루', '아… 하하. 그쵸.'); }
  $('hud').classList.add('on');
  S.phase = 'play'; S.her = 'LOOK'; S.herT = 0; S.herDur = 3;
  say('', '그녀가 눈을 맞출 때, 천천히.', 2600);
}
async function choice2() {
  S.phase = 'choice'; S.holding = false; S.her = 'LOOK'; S.herT = 0;
  await line('하루', '…왜 그렇게 봐요?');
  const c = await choices(['예뻐서요.', '아, 아니에요. 그냥.', '(말없이 눈을 바라본다)']);
  if (c === 0) { S.mood += 0.15; sound.chime('ok'); await line('하루', '…그런 말, 갑자기 하면 반칙이에요.'); }
  if (c === 1) { S.mood -= 0.05; await line('하루', '…그래요?'); }
  if (c === 2) {
    if (S.mood > 0.55) { S.mood += 0.12; sound.chime('ok'); await line('', '(하루도 피하지 않고 당신을 바라본다)'); }
    else { S.tension += 0.3; await line('하루', '어… 조금 부담스러워요.'); }
  }
  S.mood = clamp(S.mood);
  if (S.phase === 'choice') { S.phase = 'play'; S.herT = 0; S.herDur = 2.4; }
}
function heartsBurst() {
  const W = app.screen.width, H = app.screen.height;
  for (let i = 0; i < 26; i++) {
    const h = new PIXI.Sprite(heartTex); h.anchor.set(0.5); h.tint = pick([0xff8fb0, 0xffc0d4, 0xffffff, 0xffb3a0]); h.blendMode = PIXI.BLEND_MODES.ADD;
    const sz = 10 + Math.random() * 26; h.width = h.height = sz;
    h.position.set(W * (0.2 + Math.random() * 0.6), H * (0.7 + Math.random() * 0.4));
    (h as any).v = { x: (Math.random() - 0.5) * 30, y: -40 - Math.random() * 70, life: 3 + Math.random() * 2, t: Math.random() * 6 };
    hearts.addChild(h);
  }
}
function endBase(kind: 'kiss' | 'push' | 'cold') {
  if (S.ending) return false;
  S.ending = kind; S.phase = 'end'; S.holding = false;
  $('hud').classList.remove('on');
  return true;
}
async function endKiss() {
  if (!endBase('kiss')) return;
  S.dist = 1; sound.chime('kiss');
  heartsBurst();
  const fl = { a: 0 }; const t0 = performance.now();
  const anim = () => { const k = (performance.now() - t0) / 1000; flash.alpha = k < 0.6 ? k / 0.6 * 0.75 : Math.max(0.18, 0.75 - (k - 0.6) * 0.35); if (k < 3.5) requestAnimationFrame(anim); };
  anim(); void fl;
  await sleep(3200);
  S.her = 'LOOK';
  await line('', '……');
  await line('하루', '…다음에도, 또 만나요.', 2400);
  result();
}
async function endPush() {
  if (!endBase('push')) return;
  S.side = Math.random() < 0.5 ? -1 : 1; S.her = 'AWAY'; S.shake = 1;
  say('하루', '잠깐만요!', 1400);
  sound.push();
  await sleep(500);
  const t0 = performance.now();
  const anim = () => { const k = (performance.now() - t0) / 1500; S.leave = Math.min(1, k * k) * S.side; if (k < 1) requestAnimationFrame(anim); };
  anim();
  await sleep(900);
  await line('', '하루가 당신을 밀어내고 뒷걸음질 친다.', 2400);
  await line('하루', '…미안해요. 오늘은 먼저 갈게요.', 2400);
  result();
}
async function endCold() {
  if (!endBase('cold')) return;
  sound.chime('cold');
  S.her = 'SHY';
  await line('하루', '…시간이 늦었네요. 슬슬 들어갈까요?', 2600);
  await line('', '분위기는 그렇게, 조용히 식어 버렸다.', 2400);
  result();
}
function result() {
  const k = S.ending;
  const care = Math.round((1 - clamp(S.peak)) * 100), moodP = Math.round(S.mood * 100), sec = Math.round(S.playT);
  let gradeS = 'F';
  const kOk = (S as any).kissOk, kSync = (S as any).kissSync || 0;
  if (k === 'kiss') {
    const kiss = kOk === undefined ? S.approach : kSync * 100 * 0.45 + K.minComfort * 100 * 0.3 + K.maxInten * 15 + K.used.size * 2.5;
    const sc = (S.approach || approachScore()) * 0.4 + kiss * 0.6 - (kOk === false ? 25 : 0);
    gradeS = sc >= 82 ? 'S' : sc >= 70 ? 'A' : sc >= 56 ? 'B' : 'C';
  }
  $('rtag').textContent = k === 'kiss' ? (kOk === false ? 'ALMOST' : 'SUCCESS') : 'GAME OVER';
  $('rtitle').textContent = k === 'kiss' ? (kOk === false ? '서두른 키스' : '첫 키스') : k === 'push' ? '거절당했다' : '분위기가 식었다';
  $('rgrade').textContent = gradeS;
  $('rline').textContent = k === 'kiss' && kOk === false ? '마음은 통했지만, 조금 서둘렀어요.' : k === 'kiss' ? (gradeS === 'S' ? '완벽한 타이밍. 그녀도 오늘 밤을 오래 기억할 거예요.' : '설레는 밤이었어요.') : k === 'push' ? '서두르는 마음이 그녀를 놀라게 했어요.' : '망설이는 사이, 순간이 지나가 버렸어요.';
  $('s1').textContent = String(moodP); $('s2').textContent = String(Math.round(Math.min(care, (K.n ? K.minComfort : 1) * 100))); $('s3').textContent = K.n ? Math.round(kSync * 100) + '%' : '–';
  $('rtip').textContent = k === 'push' ? '팁 · 그녀가 시선을 피하면 손을 떼고 기다리세요. 한 번에 1초 넘게 다가가지 마세요.'
    : k === 'cold' ? '팁 · 그녀가 눈을 맞추는 순간이 기회예요. 그때 조금씩 다가가세요.'
      : kOk === false ? '팁 · 그녀가 숨을 고를 때는 멈추고, 여운이 충분히 쌓인 뒤에 깊게 하세요.'
        : S.misses ? '팁 · 그녀가 눈을 감으면, 망설이지 말고 다가가세요.' : '팁 · 손을 다른 곳에 두거나, 리듬을 더 정확히 맞춰 보세요.';
  $('result').classList.add('on');
}
function reset() {
  Object.assign(S, { dist: 0, mood: 0.42, tension: 0, holding: false, holdTime: 0, her: 'LOOK', herT: 0, herDur: 2.5, side: 1, waitT: 0, peak: 0, playT: 0, choice2: false, lineCD: 0, misses: 0, ending: '', shake: 0, leave: 0, rot: 0, moodShown: 0.42 });
  flash.alpha = 0; hearts.removeChildren(); K = K0(); hv.loc = ''; handSpr.alpha = 0; S.kb = 0; (S as any).kissOk = undefined; (S as any).kissSync = 0;
  document.querySelectorAll('#hands button').forEach(b => b.classList.remove('on'));
  $('khud').classList.remove('on'); $('kissui').classList.remove('on');
  if (sound.started) sound.music.gain.setTargetAtTime(0.32, sound.ctx.currentTime, 0.5);
}

// ───────────────── 입력 ─────────────────
const isUI = (e: Event) => !!(e.target as HTMLElement).closest('button, .screen.on, #choices');
window.addEventListener('pointerdown', e => {
  if (isUI(e)) return;
  if (S.phase === 'play') { S.holding = true; e.preventDefault(); }
  if (K.on && !K.drag) { K.drag = true; dragId = e.pointerId; K.dragY0 = e.clientY; K.lip0 = K.lip; e.preventDefault(); }
});
let dragId = -1;
window.addEventListener('pointermove', e => { if (K.on && K.drag && e.pointerId === dragId) K.lipTarget = clamp(K.lip0 + (K.dragY0 - e.clientY) / (window.innerHeight * 0.13), -1, 1); });
const up = (e?: PointerEvent) => { S.holding = false; if (!e || e.pointerId === dragId) { K.drag = false; dragId = -1; } };
window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('blur', () => { up(); K.deep = false; });
window.addEventListener('keydown', e => {
  if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && S.phase === 'play') { S.holding = true; e.preventDefault(); }
  if (K.on) {
    if (e.code === 'ArrowUp' || e.code === 'KeyW') { K.keyU = true; e.preventDefault(); }
    if (e.code === 'ArrowDown' || e.code === 'KeyS') { K.keyD = true; e.preventDefault(); }
    if (e.code === 'Space' || e.code === 'ShiftLeft') { K.deep = true; e.preventDefault(); }
    const hk: Record<string, Hand> = { Digit1: 'cheek', Digit2: 'hair', Digit3: 'neck', Digit4: 'waist' };
    if (hk[e.code] && !e.repeat) setHand(hk[e.code]);
  }
});
window.addEventListener('keyup', e => {
  if (e.code === 'Space' || e.code === 'Enter') S.holding = false;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') K.keyU = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') K.keyD = false;
  if (e.code === 'Space' || e.code === 'ShiftLeft') K.deep = false;
});
document.querySelectorAll('#hands button').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); setHand((b as HTMLElement).dataset.h as Hand); }));
const deepBtn = $('deep');
deepBtn.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); K.deep = true; try { deepBtn.setPointerCapture(e.pointerId); } catch { /* 무시 */ } });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) deepBtn.addEventListener(ev, () => { K.deep = false; });
const camBtn = $('camtog') as HTMLButtonElement;
const camLabel = () => { camBtn.textContent = cam.enabled ? '📷 카메라로 입술 조작: 켜짐' : '📷 카메라로 입술 조작: 꺼짐'; camBtn.setAttribute('aria-pressed', String(cam.enabled)); };
cam.init().then(() => { camBtn.hidden = !cam.supported; camLabel(); });
camBtn.addEventListener('click', async () => {
  cam.setEnabled(!cam.enabled); camLabel();
  if (!cam.enabled) return;
  // 켤 때 바로 권한을 받아 둔다 (키스 도중 팝업이 뜨지 않도록)
  camBtn.disabled = true; await cam.start(); await cam.stop(); camBtn.disabled = false;
  if (cam.error) { camBtn.textContent = '📷 ' + cam.error; cam.setEnabled(false); camBtn.setAttribute('aria-pressed', 'false'); }
});
(window as any).__cam = cam; (window as any).__fps = () => app.ticker.FPS;
$('start').addEventListener('click', () => { sound.start(); $('title').classList.remove('on'); intro(); });
$('retry').addEventListener('click', () => { $('result').classList.remove('on'); reset(); sound.start(); intro(); });
$('mute').addEventListener('click', () => { sound.start(); sound.setMuted(!sound.muted); $('mute').textContent = sound.muted ? '×' : '♪'; });

// ───────────────── 메인 루프 ─────────────────
app.ticker.add(() => {
  const dt = Math.min(0.05, app.ticker.deltaMS / 1000);
  S.t += dt;
  step(dt);
  kissStep(dt);
  updateMyLips(dt);
  if (cam.active && !K.on) cam.stop();
  faceTargets(dt);
  camera(dt);
  hud();
  for (const h of hearts.children as any[]) {
    const v = h.v; v.t += dt; h.x += (v.x + Math.sin(v.t * 2) * 20) * dt; h.y += v.y * dt; h.alpha = clamp(v.life - v.t * 0.6); h.rotation = Math.sin(v.t * 1.5) * 0.3;
  }
});

// ───────────────── 모델 로드 ─────────────────
(async () => {
  try {
    model = await Live2DModel.from('models/Haru/Haru.model3.json', { autoInteract: false });
    const im = model.internalModel;
    im.eyeBlink = undefined; im.breath = undefined;
    core = im.coreModel;
    im.on('afterMotionUpdate', applyParams);
    const hit = im.hitAreas['Head'];
    const b = im.getDrawableBounds(hit.index, {});
    face = { x: b.x + b.width / 2, y: b.y + b.height * 0.52, h: b.height };
    charLayer.addChild(model);
    $('loading').remove();
    S.phase = 'title';
    $('title').classList.add('on');
  } catch (e) {
    console.error(e);
    $('loading').textContent = '모델을 불러오지 못했습니다: ' + e;
  }
})();
(window as any).__dbg = { S, endKiss, endPush, endCold, startKiss, setHand, get model() { return model; } };
