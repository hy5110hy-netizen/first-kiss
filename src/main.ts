import * as PIXI from 'pixi.js';
import { loadCharacter, type Character } from './character';
import { BLINK_TIME, CUE_ANGLE, Motion, blinkOpen, oppositeRoll, pairedTilt, poseRate, smoothStep } from './motion';
import { Sound } from './audio';
import { cam } from './lipcam';
import { SmileJudge } from './smile';
import { voice } from './voice';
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
import { CHAPTERS, SURPRISES, CARDS, album, progress, type Chapter, type Opt } from './story';
import { nightCanvas, bokehCanvas, softCanvas, vignetteCanvas, heartCanvas, handCanvas, ringCanvas } from './bg';


const $ = (id: string) => document.getElementById(id)!;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

// ───────────────── 렌더링 셋업 ─────────────────
const app = new PIXI.Application({ resizeTo: window, backgroundColor: 0x0b0a1e, antialias: true, resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true });
$('stage').appendChild(app.view as any);

const world = new PIXI.Container(); app.stage.addChild(world);
function blurOf(s: HTMLCanvasElement) { // 다운샘플 블러 (모든 브라우저 호환)
  const small = document.createElement('canvas'); small.width = s.width / 12; small.height = s.height / 12;
  const sc = small.getContext('2d')!; sc.imageSmoothingQuality = 'high'; sc.drawImage(s, 0, 0, small.width, small.height);
  const big = document.createElement('canvas'); big.width = s.width / 2; big.height = s.height / 2;
  const bc = big.getContext('2d')!; bc.imageSmoothingQuality = 'high'; bc.drawImage(small, 0, 0, big.width, big.height);
  return big;
}
const bgCache: Record<string, [PIXI.Texture, PIXI.Texture]> = {};
function bgTex(theme: Chapter['theme']) {
  if (!bgCache[theme]) { const cv = nightCanvas(2400, 1500, theme); bgCache[theme] = [PIXI.Texture.from(cv), PIXI.Texture.from(blurOf(cv))]; }
  return bgCache[theme];
}
const bgSharp = new PIXI.Sprite(bgTex('han')[0]), bgSoft = new PIXI.Sprite(bgTex('han')[1]);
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
const grade = new PIXI.filters.ColorMatrixFilter();
grade.resolution = app.renderer.resolution;
charLayer.filters = [grade];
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
// 날씨 (비 · 눈) 와 우산
const dropCv = (() => { const c = document.createElement('canvas'); c.width = 6; c.height = 90; const x = c.getContext('2d')!; const g = x.createLinearGradient(0, 0, 0, 90); g.addColorStop(0, 'rgba(200,220,255,0)'); g.addColorStop(1, 'rgba(220,235,255,0.85)'); x.fillStyle = g; x.fillRect(2, 0, 2, 90); return c; })();
const dropTex = PIXI.Texture.from(dropCv);
const weatherLayer = new PIXI.Container(); world.addChild(weatherLayer);
const wParts: { s: PIXI.Sprite; x: number; y: number; v: number; z: number; ph: number }[] = [];
for (let i = 0; i < 130; i++) { const sp = new PIXI.Sprite(dropTex); sp.anchor.set(0.5); weatherLayer.addChild(sp); wParts.push({ s: sp, x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.6, z: 0.3 + Math.random() * 0.7, ph: Math.random() * 6 }); }
const canopy = new PIXI.Graphics(); world.addChild(canopy);
const fxFlash = new PIXI.Sprite(PIXI.Texture.WHITE); fxFlash.alpha = 0; fxFlash.blendMode = PIXI.BLEND_MODES.ADD;
let CH: Chapter = CHAPTERS[0];
function setChapter(i: number) {
  CH = CHAPTERS[i];
  const [a, b] = bgTex(CH.theme); bgSharp.texture = a; bgSoft.texture = b;
  const cols = CH.theme === 'rain' ? [0xffc98a, 0x9fd8ff, 0x8fb0ff, 0xff8fb0] : CH.theme === 'winter' ? [0xffd38a, 0xffe3b0, 0xff9fb8, 0xbfe0ff] : COLS;
  bokehs.forEach(b2 => (b2.s.tint = pick(cols)));
  for (const w of wParts) { w.s.texture = CH.weather === 'snow' ? bokehTex : dropTex; w.s.visible = CH.weather !== 'none'; }
  sound.setWeather(CH.weather);
}
function weather(dt: number) {
  const W = app.screen.width, H = app.screen.height, e = Math.pow(vd(), 1.25);
  if (CH.weather !== 'none') for (const w of wParts) {
    if (CH.weather === 'rain') {
      w.y += w.v * dt * 1.6; w.x -= dt * 0.05;
      if (w.y > 1.1) { w.y = -0.1 - Math.random() * 0.2; w.x = Math.random() * 1.1; }
      w.s.position.set(w.x * W, w.y * H); w.s.rotation = 0.08; w.s.height = H * 0.07 * w.z * (1 + e * 0.5); w.s.width = 3 * w.z; w.s.alpha = 0.25 + w.z * 0.35;
    } else {
      w.ph += dt; w.y += w.v * dt * 0.09 * (0.5 + w.z); w.x += Math.sin(w.ph * 0.8) * dt * 0.02;
      if (w.y > 1.1) { w.y = -0.1; w.x = Math.random(); }
      const r = (4 + w.z * 10) * (1 + e * 0.8) * Math.min(W, H) / 700; w.s.position.set(w.x * W, w.y * H); w.s.width = w.s.height = r; w.s.tint = 0xffffff; w.s.alpha = 0.35 + w.z * 0.45; w.s.blendMode = PIXI.BLEND_MODES.NORMAL;
    }
  }
  canopy.clear();
  if (CH.weather === 'rain' && S.phase !== 'title') {
    // 우산 안쪽 (화면 위쪽)
    const h = H * (0.1 + e * 0.05);
    canopy.beginFill(0x0d1424, 0.92); canopy.moveTo(-20, 0); canopy.lineTo(W + 20, 0); canopy.lineTo(W + 20, h * 0.55);
    canopy.quadraticCurveTo(W * 0.75, h * 1.25, W * 0.5, h); canopy.quadraticCurveTo(W * 0.25, h * 1.25, -20, h * 0.55); canopy.closePath(); canopy.endFill();
    canopy.lineStyle(2, 0x2c3a58, 0.8);
    for (const u of [0.12, 0.5, 0.88]) { canopy.moveTo(W * 0.5, -40); canopy.lineTo(W * u, h * (u === 0.5 ? 1 : 0.95)); }
    canopy.lineStyle(0);
    for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6, y = h * (1 + 0.2 * Math.sin(u * Math.PI)) + ((S.t * 0.6 + i * 0.37) % 1) * H * 0.12; canopy.beginFill(0xcfe0ff, 0.5); canopy.drawEllipse(W * u, y, 1.6, 4); canopy.endFill(); }
  }
  fxFlash.width = W; fxFlash.height = H; fxFlash.alpha = Math.max(0, fxFlash.alpha - dt * 1.6);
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
const myFace = new PIXI.Graphics(); myFace.filters = [new PIXI.filters.BlurFilter(1.5, 2)];
lipLayer.addChild(myFace, myLipsGlow, myLips);
const ghostLayer = new PIXI.Container(); const ghost = new PIXI.Graphics(); ghostLayer.addChild(ghost); ghostLayer.alpha = 0;
app.stage.addChild(keyLight, rimCool, vig, edge, ghostLayer, lipLayer, handGlow, hearts, fxFlash, flash);

// ───────────────── 상태 ─────────────────
type Her = 'LOOK' | 'SHY' | 'AWAY' | 'CLOSED';
const S = {
  phase: 'load' as 'load' | 'title' | 'intro' | 'play' | 'choice' | 'kiss' | 'end',
  dist: 0, mood: 0.42, tension: 0, holding: false, holdTime: 0, distT: 0, taps: 0, good: 0, perfect: 0, rush: 0, tapCD: 0, stepFx: 0, streak: 0, lastStepBeat: -1,
  sig: '' as '' | 'lips' | 'hair' | 'bite', sigT: 0, sigDur: 0, sigCD: 4, sigTapped: false, sigPaid: false, stage: '' as '' | 'forehead', fhits: 0,
  her: 'LOOK' as Her, herT: 0, herDur: 2.5, side: 1, waitT: 0, peak: 0, t: 0, playT: 0,
  choice2: false, lineCD: 0, misses: 0, ending: '' as '' | 'kiss' | 'push' | 'cold',
  shake: 0, leave: 0, blinkT: 2, blink: 0, breathPh: 0, glanceT: 1.2, focusX: 0, focusY: 0,
  moodShown: 0.42, lastTensionLine: 0, kb: 0, approach: 0, camHold: false, touchHold: false, startleCD: 0, smileWin: false, awaitingSmile: false, meong: 0,
};
(window as any).__S = S;
const sound = new Sound();
let character: Character | undefined;
let model: PIXI.Container | undefined, face = { x: 0, y: 0, h: 1 };

// ───────────────── 키스 단계 상태 ─────────────────
type Hand = '' | 'cheek' | 'hair' | 'neck' | 'waist';
const HANDS: Record<string, { need: number; bonus: number; ok: string[]; early: string[]; pos: number[] }> = {
  cheek: { need: 0, bonus: 1.25, ok: ['(서린의 볼이 당신 손바닥에 살며시 기댄다)'], early: ['…아.'], pos: [-0.5, 0.2] },
  hair: { need: 0.15, bonus: 1.3, ok: ['(손끝이 그녀의 머리카락 사이로 스민다)'], early: ['…아, 잠깐.'], pos: [0.42, -0.42] },
  neck: { need: 0.35, bonus: 1.4, ok: ['(서린이 작게 숨을 들이쉰다)'], early: ['…간지러워요, 아직은.'], pos: [-0.42, 0.62] },
  waist: { need: 0.5, bonus: 1.5, ok: ['(서린이 당신 쪽으로 몸을 기댄다)'], early: ['어… 아직은요.'], pos: [0, 0] },
};
// 손 연출: 얼굴 기준 접촉점(얼굴 높이 배수), 회전, 진입 방향
const HV: Record<string, { pos: number[]; rot: number; flip: number; from: number[]; size: number }> = {
  cheek: { pos: [-0.22, 0.25], rot: 0.08, flip: 1, from: [-0.7, 0.8], size: 0.7 },
  hair: { pos: [0.1, -0.2], rot: -0.95, flip: -1, from: [0.7, -0.5], size: 0.64 },
  neck: { pos: [-0.25, 0.36], rot: 0.95, flip: 1, from: [-0.8, 0.3], size: 0.68 },    // 머리카락 뒤로
  waist: { pos: [0.48, 0.8], rot: -1.25, flip: 1, from: [0.6, 0.4], size: 1.1 },     // 몸 뒤로 감싸기
};
const hv = { loc: '' as string, t: 0, out: false, reject: false, side: 0, ox: 0, oy: 0, tx: 0, ty: 0, id: -1, x0: 0, y0: 0 };
function showHand(loc: string, reject = false, side = 0) { hv.loc = loc; hv.t = 0; hv.out = false; hv.reject = reject; hv.side = side || Math.sign(HV[loc].pos[0]) || 1; hv.ox = hv.oy = hv.tx = hv.ty = 0; }
function touchFrame(loc: string) {
  return (loc === 'hair' || loc === 'cheek') && character?.faceFrame ? character.faceFrame : model!;
}
// 화면 터치 위치 → 손이 닿을 부위 (서린 얼굴 기준 좌표)
function zoneAt(x: number, y: number): { h: Hand; side: number } | null {
  if (!model) return null;
  // Keep the drag target with the lips, including on a tilted or turned head.
  if (character) {
    const mouth = character.mouth();
    const size = face.h * model.scale.y;
    if (Math.hypot((x - mouth.x) / (0.16 * size), (y - mouth.y) / (0.11 * size)) < 1) return null;
  }
  const point = new PIXI.Point(x, y);
  const head = touchFrame('cheek').toLocal(point);
  const hx = (head.x - face.x) / face.h, hy = (head.y - face.y) / face.h;
  const headSide = hx < 0 ? -1 : 1;
  if (hy < -0.04 && hy > -0.75 && Math.abs(hx) < 0.62) return { h: 'hair', side: headSide };
  if (Math.abs(hx) >= 0.13 && Math.abs(hx) < 0.45 && hy >= 0.06 && hy < 0.33) return { h: 'cheek', side: headSide };
  const lp = model.toLocal(point);
  const u = (lp.x - face.x) / face.h, v = (lp.y - face.y) / face.h, side = u < 0 ? -1 : 1, au = Math.abs(u);
  if (v > 0.56 && v < 1.5 && au < 0.95) return { h: 'waist', side };
  if (au >= 0.1 && au < 0.55 && v >= 0.33 && v <= 0.56) return { h: 'neck', side };
  return null;
}
function hideHand() { if (hv.loc) { hv.out = true; hv.t = Math.min(hv.t, 0.45); } }
function ring(x: number, y: number, r: number, tint = 0xffd0dc) {
  const g = new PIXI.Sprite(ringTex); g.anchor.set(0.5); g.position.set(x, y); g.width = g.height = r; g.tint = tint; g.blendMode = PIXI.BLEND_MODES.ADD; g.alpha = 0.9;
  (g as any).life = 0; (g as any).r0 = r; handLayer.addChild(g); rings.push(g);
}
const K0 = () => ({ touchFx: 0, flutter: 0, flutterT: 2, on: false, t: 0, lip: 0, prevLip: 0, lipV: 0, lipTarget: 0, drag: false, dragY0: 0, lip0: 0, herPh: 0, tempo: 0.5, her: 0, sync: 0, syncAvg: 0.6, amp: 0, bond: 0, comfort: 0.85, minComfort: 0.85, inten: 0, maxInten: 0, deep: false, hand: '' as Hand, breathT: 7, breathing: 0, breathBad: false, pull: 0, lastPeak: false, lastTrough: false, sumSync: 0, n: 0, used: new Set<string>(), keyU: false, keyD: false, pulse: 0, guideT: 0, myBreath: 0, glow: 0, faceVis: 0, angled: 0, angleCD: 0, bumpT: 0, ev: null as null | Ev, evT: 6, tiltVis: 0, myTilt: 0, manualTilt: 0, combo: 0, evQ: [] as string[], away: 0, peck: 0, heartK: 0 });
interface Ev { type: 'peek' | 'tilt' | 'tease' | 'surprise'; t: number; dur: number; dir: number; acc: number; done: boolean; d0: number; dx: number; key?: string; h?: number; w?: number; tracking?: boolean }
let K = K0();
const run = { cards: [] as string[], pieces: 0, tongueN: 0, tongueCD: 0, tongueAcc: 0 };
// 하트 조각: 판마다 쌓이는 보상 (기기에 누적 저장)
const pieces = {
  get total() { try { return Number(localStorage.getItem('fk_pieces') || 0); } catch { return 0; } },
  add(n: number) { run.pieces += n; try { localStorage.setItem('fk_pieces', String(this.total + n)); } catch { /* 무시 */ } },
};
function popReward(text: string) {
  const el = document.createElement('div'); el.className = 'pop'; el.textContent = text;
  document.body.appendChild(el); setTimeout(() => el.remove(), 1300);
}
const herHist: [number, number][] = [];
(window as any).__K = () => K;

// 부드럽게 보간되는 파라미터
const restPose = {
  ParamAngleX: 0, ParamAngleY: 0, ParamAngleZ: 0, ParamEyeBallX: 0, ParamEyeBallY: 0,
  ParamEyeOpen: 1, ParamEyeSmile: 0, ParamTere: 0, ParamMouthForm: .42,
  ParamBrowY: .25, ParamBrowAngle: .2, ParamBrowForm: .3,
  ParamBodyAngleX: 0, ParamBodyAngleZ: 0, ParamTear: 0, speech: 0, lean: 0,
};
const motion = new Motion(restPose);
const PARAMS = Object.keys(restPose);
const P = motion.value, T: Record<string, number> = { ...restPose };

// ───────────────── 레이아웃 & 카메라 ─────────────────
function camera(dt: number) {
  const W = app.screen.width, H = app.screen.height, t = S.t;
  const d = vd(), e = Math.pow(d, 1.25);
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
  // Keep the lower edge of the waist-up drawing below the viewport.
  const title = S.phase === 'title', wideTitle = title && W * 5 >= H * 6;
  const f0 = (title && !wideTitle ? H * 0.235 : Math.max(ref * 0.32, H * 0.24)) / face.h;
  const f1 = (ref * 0.78) / face.h;
  let s = f0 * Math.pow(f1 / f0, e);
  s *= 1 - S.tension * 0.05 * (1 - e * 0.5);              // 긴장하면 살짝 물러남
  if (S.ending === 'kiss') s *= 1.06;
  const kb = S.kb;
  s *= 1 - K.away * 0.13 - K.bumpT * 0.07 + P.lean * .025;
  s *= 1 + kb * (0.3 - K.pull * 0.08 + K.pulse * 0.012 + K.inten * 0.07 + (K.hand === 'waist' ? -0.12 : 0));
  const fy = lerp(H * (title && !wideTitle ? 0.35 : 0.34), H * 0.47, e) + kb * (H * 0.06 + K.lip * H * 0.012 - K.her * H * 0.006);
  let fx = W * (wideTitle ? 0.71 : 0.5) + Math.sin(t * 0.4) * (4 + e * 6) * (1 - kb*.8) - S.side * S.tension * 18;
  const sh = S.shake > 0 ? (Math.random() - 0.5) * S.shake * 26 : 0;
  fx += S.leave * W * 0.5;
  // Follow the actual contact point during a lean. Both outlines rotate about it.
  const mouthX = kb > 0 && character ? model.toLocal(character.mouth()).x : face.x;
  model.pivot.set(lerp(face.x, mouthX, kb), face.y + face.h * 0.24 * kb);
  model.scale.set(s);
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
    const mir = hv.side === (Math.sign(c.pos[0]) || 1) ? 1 : -1;   // 반대쪽을 터치하면 좌우 대칭으로
    { const pt = touchFrame(hv.loc).toGlobal(new PIXI.Point(face.x + c.pos[0] * mir * face.h, face.y + c.pos[1] * face.h)); bx = pt.x; by = pt.y; }
    hv.ox += (hv.tx - hv.ox) * (1 - Math.exp(-dt * 10)); hv.oy += (hv.ty - hv.oy) * (1 - Math.exp(-dt * 10));
    bx += hv.ox; by += hv.oy;
    let ox = 0, oy = 0, rot = c.rot * mir + hv.ox / fh * 0.6 * mir, sc = 1;
    if (!hv.reject && !hv.out) {
      if (hv.loc === 'cheek') { ox = Math.sin(t * 1.5) * fh * 0.025; oy = Math.cos(t * 1.5) * fh * 0.018; rot += Math.sin(t * 1.5) * 0.05; }
      if (hv.loc === 'hair' && hv.id < 0) { const ph = (t * 0.55) % 1; ox = ph * fh * 0.16 * mir; oy = ph * fh * 0.2; rot += ph * 0.15 * mir; }
      if (hv.loc === 'neck') { sc = 1 + Math.sin(t * 1.2) * 0.025; oy = Math.sin(t * 1.2) * fh * 0.01; }
      if (hv.loc === 'waist') { oy = Math.sin(t * 0.9) * fh * 0.03; sc = 1 + Math.sin(t * 0.9) * 0.02; }
    }
    if (hv.reject) { ox += Math.sin(hv.t * 50) * fh * 0.01 * (hv.t > 0.3 ? 1 : 0); }
    const fromX = c.from[0] * mir * fh * 1.2 * (1 - ease), fromY = c.from[1] * fh * 1.2 * (1 - ease);
    handSpr.position.set(bx + ox + fromX, by + oy + fromY);
    handSpr.rotation = rot;
    const hh = fh * c.size * sc; handSpr.scale.set((hh / 640) * c.flip * mir, hh / 640);
    handSpr.alpha = ease * (hv.loc === 'hair' && hv.id < 0 && !hv.out && !hv.reject ? Math.min(1, Math.sin(((t * 0.55) % 1) * Math.PI) * 3) : 1);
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
    { const pt = touchFrame(K.hand).toGlobal(new PIXI.Point(face.x + hp[0] * face.h, face.y + hp[1] * face.h)); handGlow.position.set(pt.x, pt.y); }
    handGlow.width = handGlow.height = face.h * s * 0.7 * (1 + Math.sin(t * 2) * 0.04);
    handGlow.alpha = lerp(handGlow.alpha, K.touchFx * 0.12, 0.1);
  } else handGlow.alpha = lerp(handGlow.alpha, 0, 0.1);
  // 캐릭터 색보정
  grade.reset(); grade.brightness(0.965 + S.mood * 0.02, false); grade.saturate(0.03 + S.mood * 0.035, true);
  S.shake = Math.max(0, S.shake - dt * 2);
}

// ───────────────── 서린의 표정 (Live2D 파라미터) ─────────────────
function faceTargets(dt: number) {
  const t = S.t, m = S.mood, d = vd(), ten = S.tension, side = S.side;
  const set = (k: string, v: number) => (T[k] = v);
  set('ParamTear', 0);
  switch (S.her) {
    case 'LOOK': {
      S.glanceT -= dt;
      const glance = d > 0.55 && m > 0.6 && S.glanceT < 0.6 && S.glanceT > 0; // 입술을 힐끗
      if (S.glanceT < 0) {
        S.glanceT = 1.9 + Math.random() * 2.6;
        S.focusX = (Math.random() - .5) * .25;
        S.focusY = (Math.random() - .5) * .17;
      }
      set('ParamAngleX', S.focusX * 7);
      set('ParamAngleY', glance ? -3 : Math.sin(t * .65) * .85);
      set('ParamAngleZ', 0);
      set('ParamEyeBallX', S.focusX); set('ParamEyeBallY', glance ? -0.55 : S.focusY);
      set('ParamEyeOpen', 1 - d * 0.12); set('ParamEyeSmile', m * 0.35);
      set('ParamMouthForm', 0.15 + m * 0.65); set('ParamBrowY', 0.25); set('ParamBrowAngle', 0.2); set('ParamBrowForm', 0.3);
      set('ParamBodyAngleX', 0); set('ParamBodyAngleZ', 0);
      break;
    }
    case 'SHY':
      set('ParamAngleX', side * 18); set('ParamAngleY', -12); set('ParamAngleZ', side * -5.5);
      set('ParamEyeBallX', side * 0.7); set('ParamEyeBallY', -0.8); set('ParamEyeOpen', 0.72); set('ParamEyeSmile', 0.35 + m * 0.3);
      set('ParamMouthForm', 0.48 + m * 0.49); set('ParamBrowY', 0.42); set('ParamBrowAngle', 0.4); set('ParamBrowForm', 0.4);
      set('ParamBodyAngleX', side * 3); set('ParamBodyAngleZ', side * -2);
      break;
    case 'AWAY':
      set('ParamAngleX', side * 30); set('ParamAngleY', -6); set('ParamAngleZ', side * 8);
      set('ParamEyeBallX', side * 1); set('ParamEyeBallY', -0.15); set('ParamEyeOpen', 0.85); set('ParamEyeSmile', 0);
      set('ParamMouthForm', -0.7); set('ParamBrowY', -0.2); set('ParamBrowAngle', -0.6); set('ParamBrowForm', -0.9);
      set('ParamBodyAngleX', side * 8); set('ParamBodyAngleZ', side * 3);
      break;
    case 'CLOSED':
      set('ParamAngleX', 0); set('ParamAngleY', 5); set('ParamAngleZ', 0);
      set('ParamEyeBallX', 0); set('ParamEyeBallY', 0); set('ParamEyeOpen', 0); set('ParamEyeSmile', 0.2);
      set('ParamMouthForm', 0.05); set('ParamBrowY', 0.3); set('ParamBrowAngle', 0.5); set('ParamBrowForm', 0.5);
      set('ParamBodyAngleX', 0); set('ParamBodyAngleZ', 0);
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
    T.ParamAngleZ = K.tiltVis;
    T.ParamAngleY = 3 + her * (3.5 + I * 2) - pl * 7 + (K.breathing > 0 ? -4 : 0) + tf * 3;
    T.ParamAngleX = K.tiltVis * .32 + Math.sin(t * .68) * I * 2 - handSide * tf * 2;
    T.ParamTere = 1; T.ParamBrowY = 0.35 + I * 0.4 + tf * 0.3; T.ParamBrowAngle = 0.6 + I * 0.2; T.ParamBrowForm = 0.5 + I * 0.3 - pl * 1.4;
    T.ParamMouthForm = 0.2 - r * (0.35 + I * 0.2) - pl * 0.5 + tf * 0.2;
    T.ParamBodyAngleX = (K.hand === 'waist' ? 5 : 0) + Math.sin(t * 0.6) * I * 2;
    T.ParamBodyAngleZ = K.tiltVis * .13 + (K.hand === 'waist' ? -2 : 0);
    // 내 입술에 반응: 같이 눌리고, 내밀면 같이 오므리고, 잘 맞으면 미소
    const me = K.lip * 0.5 + 0.5, pk = cam.face ? cam.pucker : 0;
    T.ParamAngleY += (me - 0.5) * 4;
    T.ParamMouthForm += -pk * 0.6 + K.glow * 0.25;
    T.ParamEyeSmile += K.glow * 0.3; T.ParamBrowY += K.glow * 0.15;
    const ev = K.ev;
    if (ev?.type === 'peek') {
      if (!ev.done) { T.ParamEyeOpen = 0.42; T.ParamEyeBallX = 0; T.ParamEyeBallY = 0; T.ParamBrowY += 0.2; }
      else if (ev.acc > 0.9) { T.ParamEyeOpen = 0; T.ParamEyeSmile = 0.9; T.ParamMouthForm = 0.8; }
      else { T.ParamEyeOpen = 0.75; T.ParamEyeSmile = 0.8; T.ParamMouthForm = 1; }
    }
    if (K.bumpT > 0) { T.ParamEyeOpen = 0.85; T.ParamEyeSmile = 0.9; T.ParamMouthForm = 1; T.ParamBrowY += 0.3; }
    if (ev?.type === 'tilt' && !ev.done && (ev.w || 0) > 0.05) T.ParamBrowY += 0.35;   // 코가 부딪힐 것 같으면 눈썹이 올라감
    if (K.angled) { T.ParamEyeSmile += 0.15; }
    if (ev?.type === 'tease') { T.ParamMouthForm = 1; T.ParamEyeOpen = 0.35; T.ParamEyeSmile = 0.9; T.ParamAngleY -= 5 * K.away; }
    if (ev?.type === 'surprise' && !ev.done) { T.ParamEyeOpen = 0.6; T.ParamEyeBallX = 0.5; T.ParamAngleX += 6; }
  }
  if (S.phase === 'play' && !K.on) {
    if (S.sig === 'lips') { T.ParamEyeBallY = -0.75; T.ParamEyeBallX = 0; T.ParamEyeOpen = 0.75; T.ParamTere = 1; }
    if (S.sig === 'hair') { T.ParamAngleZ += 10; T.ParamEyeSmile = 0.6; T.ParamMouthForm = 0.8; }
    if (S.sig === 'bite') { T.ParamMouthForm = -0.8; T.ParamEyeBallY = -0.4; T.ParamEyeOpen = 0.8; T.ParamTere = 1; T.ParamBrowY += 0.2; }
    if (S.stage === 'forehead' && cam.face) T.ParamAngleZ = oppositeRoll(cam.tilt) * smoothStep((d-.81)/.18);
    if (S.stage === 'forehead' && S.her !== 'CLOSED') { T.ParamEyeOpen = 0.52 - S.fhits * 0.09; T.ParamEyeBallY = -0.5; T.ParamAngleY -= 6; T.ParamTere = 1; }
  }
  if (S.meong > 0 && !K.on) { T.ParamEyeSmile = 0.9; T.ParamEyeOpen = 0.5; T.ParamMouthForm = run.tongueN > 4 ? -0.6 : 1; T.ParamAngleZ = 8; }
  if (S.smileWin) { T.ParamEyeOpen = 0.65; T.ParamEyeSmile = 0.85; T.ParamMouthForm = 1; T.ParamTere = 1; T.ParamEyeBallY = -0.1; T.ParamAngleZ = -6; }
  if (S.ending === 'push') { T.ParamAngleX = side * 30; T.ParamBodyAngleX = side * 10; T.ParamBrowForm = -1; T.ParamMouthForm = -1; T.ParamTear = 0.6; T.ParamEyeOpen = 1; }
  if (S.ending === 'kiss' && S.her === 'LOOK') { T.ParamMouthForm = 1; T.ParamEyeSmile = 0.8; T.ParamEyeOpen = 0.5; T.ParamTere = 1; }
  // 시선이 앞서고 눈썹, 입꼬리, 고개와 어깨가 시간차를 두고 따라온다.
  T.speech = voice.mouthOpen();
  T.lean = K.on ? K.angled : 0;
  const turning = S.her === 'AWAY' || S.ending === 'push';
  for (const k of PARAMS) motion.move(k, T[k], dt, poseRate(k, turning, K.on));
  // 눈 깜빡임
  if (S.her === 'CLOSED') S.blinkT = Math.max(1.2, S.blinkT);
  else S.blinkT -= dt;
  if (S.blinkT < 0) { S.blink = BLINK_TIME; S.blinkT = 2 + Math.random() * 3.5 - S.tension * 1.4; }
  S.blink = Math.max(0, S.blink - dt);
  S.breathPh += dt * (1.54 + .14*Math.sin(t*.63) + S.tension * 1.75 + d * .95);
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
// 내 얼굴 윤곽 (입술 기준 좌표): 얼굴선 · 코 · 눈썹 자리
function faceOutline(g: PIXI.Graphics, w: number, col: number, a: number, dashed = false) {
  const cx = 0, cy = -w * 0.62, rx = w * 0.98, ry = w * 1.28, N = 48;
  const sh = (an: number) => { const y = Math.sin(an); return [cx + Math.cos(an) * rx * (y > 0 ? 1 - y * 0.18 : 1), cy + y * ry]; };
  for (let i = 0; i < N; i++) {
    if (dashed && i % 2) continue;
    const [x0, y0] = sh(i / N * Math.PI * 2), [x1, y1] = sh((i + 1) / N * Math.PI * 2);
    g.lineStyle(dashed ? 3 : 2, col, a); g.moveTo(x0, y0); g.lineTo(x1, y1);
  }
  g.lineStyle(dashed ? 3 : 2, col, Math.min(1, a * 1.1));
  g.moveTo(-w * 0.02, -w * 0.95); g.quadraticCurveTo(w * 0.06, -w * 0.62, w * 0.03, -w * 0.48);
  g.moveTo(-w * 0.1, -w * 0.44); g.quadraticCurveTo(-w * 0.03, -w * 0.38, 0, -w * 0.43); g.quadraticCurveTo(w * 0.04, -w * 0.38, w * 0.1, -w * 0.44);
  g.moveTo(-w * 0.48, -w * 1.18); g.quadraticCurveTo(-w * 0.32, -w * 1.26, -w * 0.16, -w * 1.18);
  g.moveTo(w * 0.16, -w * 1.18); g.quadraticCurveTo(w * 0.32, -w * 1.26, w * 0.48, -w * 1.18);
  g.lineStyle(0);
}
function updateMyLips(dt: number) {
  const want = K.on && S.kb > 0.5 ? 1 : 0;
  lipLayer.alpha += (want - lipLayer.alpha) * (1 - Math.exp(-dt * 4));
  if (lipLayer.alpha < 0.01 || !model) return;
  const w = face.h * model.scale.y * 0.235;
  const open = clamp(K.lip * 0.5 + 0.5), pk = cam.face ? cam.pucker : 0.25;
  const good = clamp((K.sync - 0.78) / 0.2) * Math.min(1, K.amp / 0.35 + 0.3);
  K.glow += (good - K.glow) * (1 - Math.exp(-dt * 6));
  const col = K.glow > 0.5 ? 0xff7fa8 : K.glow > 0.2 ? 0xf5a9c4 : 0xe6dcff;
  drawLips(myLips, w, open, pk, col, 0.3 + K.glow * 0.14);
  // 내 얼굴 윤곽: 평소엔 아주 옅게, 기울이기 이벤트 때 또렷하게
  const tiltOn = K.ev?.type === 'tilt' && !K.ev.done && K.ev.key !== 'hold';
  K.faceVis += ((tiltOn ? 1 : 0.35) - K.faceVis) * (1 - Math.exp(-dt * 5));
  const wrong = tiltOn && (K.ev!.w || 0) > 0.05, okNow = tiltOn && (K.ev!.h || 0) > 0.02;
  myFace.clear(); faceOutline(myFace, w, wrong ? 0x8fb4ff : okNow ? 0xff8fb0 : 0xffffff, (tiltOn ? 0.34 : 0.14) * K.faceVis + (okNow ? 0.15 : 0));
  drawLips(myLipsGlow, w * 1.05, open, pk, 0xff5c93, K.glow * 0.32);
  if (character) lipLayer.position.copyFrom(character.mouth());
  // 내 입술은 내 고개 기울기를 따라 돈다 (오른쪽으로 기울이면 시계 방향)
  lipLayer.rotation = K.myTilt * Math.PI / 180;
  ghostLayer.position.copyFrom(lipLayer.position);
  ghostLayer.alpha += ((tiltOn ? 1 : 0) - ghostLayer.alpha) * (1 - Math.exp(-dt * 9));
  if (ghostLayer.alpha > 0.01) {
    if (tiltOn) ghostLayer.rotation = -K.ev!.dir * CUE_ANGLE * Math.PI / 180;
    const hp = tiltOn ? Math.min(1, (K.ev!.h || 0) / 0.25) : 0;
    ghost.clear(); faceOutline(ghost, w, 0xff8fb0, 0.35 + 0.25 * Math.sin(S.t * 6) ** 2 + hp * 0.4, true);
    if (hp > 0) { ghost.beginFill(0xff8fb0, 0.12 * hp); ghost.drawEllipse(0, -w * 0.62, w * 0.98, w * 1.28); ghost.endFill(); }
  }
}
const pose: Record<string, number> = {};
// 살아 있는 느낌: 서로 다른 주기의 사인을 섞은 부드러운 잡음 (반복이 잘 안 느껴짐)
const drift = (t: number) => Math.sin(t) * .55 + Math.sin(t * 2.31 + 1.3) * .3 + Math.sin(t * 4.17 + 2.1) * .15;
const idle = { sx: 0, sy: 0, next: 0.6 };
function applyParams(dt: number) {
  if (!character) return;
  const eye = clamp(P.ParamEyeOpen);
  const v = (id: string, x: number) => { pose[id] = x; };
  const br = Math.sin(S.breathPh);
  // 대기 움직임: 고개 미세 흔들림 + 무게중심 이동 + 눈동자 미세 도약(사케이드)
  const t = S.t, still = S.ending === 'push' ? 0 : K.on ? .5 : 1;
  idle.next -= dt;
  if (idle.next <= 0) { idle.next = .45 + Math.random() * 1.1; idle.sx = (Math.random() - .5) * .09; idle.sy = (Math.random() - .5) * .06; }
  v('ParamAngleX', P.ParamAngleX + drift(t * .37) * 3.2 * still);
  v('ParamAngleY', P.ParamAngleY + br * .75 - P.speech * 2.4 + drift(t * .29 + 3) * 2.2 * still);
  v('ParamAngleZ', P.ParamAngleZ + drift(t * .23 + 7) * 2 * still);
  v('ParamEyeBallX', P.ParamEyeBallX + idle.sx * still); v('ParamEyeBallY', P.ParamEyeBallY + idle.sy * still);
  v('ParamEyeLOpen', eye * blinkOpen(S.blink, 'L')); v('ParamEyeROpen', eye * blinkOpen(S.blink, 'R')); v('ParamEyeLSmile', P.ParamEyeSmile); v('ParamEyeRSmile', P.ParamEyeSmile);
  v('ParamTere', P.ParamTere); v('ParamTear', P.ParamTear);
  v('ParamMouthForm', clamp(P.ParamMouthForm, -1, 1));
  const talk = T.speech;
  // 서린 입술: 그녀의 리듬(따라 할 신호) + 내 입술에 끌려 같이 열림
  const kissMouth = K.on ? (K.breathing > 0 ? 0.45 : 0.04 + (K.her * 0.5 + 0.5) * (0.28 + K.inten * 0.4) + (K.lip * 0.5 + 0.5) * 0.22 + K.touchFx * 0.12) : 0;
  v('ParamMouthOpenY', Math.max(talk, kissMouth, !K.on && S.phase === 'play' && S.stage === 'forehead' && S.her !== 'CLOSED' ? .15 : 0));
  for (const s of ['L', 'R']) { v(`ParamBrow${s}Y`, P.ParamBrowY + P.speech * .32); v(`ParamBrow${s}Angle`, P.ParamBrowAngle); v(`ParamBrow${s}Form`, clamp(P.ParamBrowForm, -1, 1)); }
  v('ParamBodyAngleX', P.ParamBodyAngleX + Math.sin(S.t * 0.5) * 1.2 + drift(t * .17 + 11) * 2.5 * still); v('ParamBodyAngleZ', P.ParamBodyAngleZ + drift(t * .21 + 5) * 1.4 * still);
  v('ParamBreath', 0.5 + 0.5 * br);
  const over = (window as any).__pose; if (over) Object.assign(pose, over);   // 디버그: 자세 강제
  character.apply(pose, dt);
}

// ───────────────── 자막·선택지 UI ─────────────────
let subTimer: any = null;
function say(who: string, text: string, ms = 0) {
  const el = $('sub');
  el.classList.toggle('narr', !who);
  (el.querySelector('.who') as HTMLElement).textContent = who;
  (el.querySelector('.txt') as HTMLElement).textContent = text;
  el.classList.add('on');
  if (who === '서린') { voice.speak(text, K.on || S.stage === 'forehead' || S.dist > 0.5); }
  clearTimeout(subTimer);
  const dur = ms || 1600 + text.length * 75;
  subTimer = setTimeout(() => el.classList.remove('on'), dur);
  return dur;
}
let skipIntro = false;
async function line(who: string, text: string, ms = 0) { if (skipIntro) return; const d = say(who, text, ms); await sleep(d + 250); }
function react(list: string[], who = '서린', cd = 4) {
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
  $('dist').querySelectorAll('b').forEach((b, i) => b.classList.toggle('on', vd() >= st[i]));
  const h = $('hold');
  h.classList.toggle('on', S.phase === 'play');
  S.stepFx = Math.max(0, S.stepFx - 0.05);
  h.classList.toggle('press', S.stepFx > 0 && S.phase === 'play');
  const msg = S.stage === 'forehead' ? (S.her === 'CLOSED' ? '지금, 두근에 맞춰 톡' : `박자에 맞춰 살며시 톡 · ${'●'.repeat(S.fhits)}${'○'.repeat(3 - S.fhits)}`)
    : S.sig === 'lips' ? '지금 다가가면 좋아요 💗' : S.sig === 'bite' ? '가만히… 기다려 보세요' : S.sig === 'hair' ? '긴장이 풀렸어요'
    : S.her === 'AWAY' ? '잠깐 멈춰요' : S.her === 'SHY' ? '시선을 피하는 중…' : '두근, 할 때 화면을 톡';
  if ((h.lastElementChild as HTMLElement).textContent !== msg) (h.lastElementChild as HTMLElement).textContent = msg;
  h.classList.toggle('sig', !!S.sig || S.stage === 'forehead');
  if (K.on) {
    K.heartK = lerp(K.heartK, K.bond, 0.12);
    $('kfill').setAttribute('y', String(22 - K.heartK * 19));
    const c = K.comfort, cold = clamp((0.6 - c) / 0.45);
    const r = Math.round(lerp(255, 122, cold)), g = Math.round(lerp(143, 168, cold)), b = Math.round(lerp(176, 255, cold));
    $('kfill').setAttribute('fill', `rgb(${r},${g},${b})`);
    const kh = $('kheart'); kh.classList.toggle('shiver', c < 0.45); kh.classList.toggle('crack', c < 0.3);
    ($('kpct') as HTMLElement).textContent = Math.round(K.bond * 100) + '%';
  }
}
sound.onBeat = () => {
  const el = $('heart');
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
  if (S.phase === 'play') {
    buzz(vd() > 0.6 ? 1 : 0);
    const hb = $('hold'); hb.classList.remove('beat'); void hb.offsetWidth; hb.classList.add('beat');
  }
  if (K.on) { buzz(K.inten > 0.6 ? 1 : 0); $('kheart').animate([{ transform: 'scale(1)' }, { transform: `scale(${1.1 + K.bond * 0.15})` }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' }); }
};

// ───────────────── 게임 로직 ─────────────────
const L = {
  tense: ['어… 잠깐만요.', '조금만… 천천히요.', '너, 너무 가까워요…', '…잠깐, 숨 좀 쉬고요.'],
  shy: ['……', '(서린이 수줍게 시선을 내린다)'],
  close: ['심장 소리… 들릴 것 같아요.', '……', '(서린의 숨결이 가까워진다)'],
  cold: ['바람이… 좀 차네요.', '…벌써 시간이 이렇게 됐네.', '(서린이 머리카락을 귀 뒤로 넘긴다)'],
};
function vd() { return S.dist <= 0.66 ? S.dist / 0.66 * 0.88 : 0.88 + (S.dist - 0.66) / 0.34 * 0.12; }
function nextHer() {
  const r = Math.random(), prev = S.her;
  S.herT = 0;
  if (S.tension > 0.45) { S.her = 'AWAY'; S.herDur = 1.4 + r * 1.2; }
  else if (prev === 'LOOK') { S.her = 'SHY'; S.herDur = 0.8 + r * (1.4 - S.mood * 0.6); }
  else { S.her = 'LOOK'; S.herDur = 1.5 + S.mood * 2.4 + r * 0.8; }
  if (S.her !== prev && (S.her === 'SHY' || S.her === 'AWAY')) S.side = Math.random() < 0.5 ? -1 : 1;
  if (S.her === 'SHY' && Math.random() < 0.3) react(L.shy);
}
function step(dt: number) {
  S.lineCD = Math.max(0, S.lineCD - dt);
  if (S.phase === 'end') S.kb = Math.max(0, S.kb - dt * 0.65);
  if (S.phase !== 'play') return;
  S.playT += dt;
  S.herT += dt;
  if (S.herT > S.herDur) {
    if (S.her === 'CLOSED') { // 기회를 놓침
      S.mood -= 0.18; S.misses++; S.her = 'LOOK'; S.herT = 0; S.herDur = S.stage === 'forehead' ? 1e9 : 2; S.fhits = 0;
      S.lineCD = 0; react(['…아, 하하. 아니에요.', '(서린이 눈을 뜨고 어색하게 웃는다)'], '서린', 3);
    } else if (S.stage === 'forehead') { S.her = 'LOOK'; S.herT = 0; S.herDur = 1e9; }
    else nextHer();
  }
  const her = S.her;
  // 혀 내밀기(메롱): 다가가는 동안의 장난. 키스 중에는 쓰지 않는다.
  run.tongueCD = Math.max(0, run.tongueCD - dt); S.meong = Math.max(0, S.meong - dt);
  if (cam.face && cam.tongue > 0.45) run.tongueAcc += dt; else run.tongueAcc = 0;
  if (run.tongueAcc > 0.3 && run.tongueCD <= 0) {
    run.tongueCD = 6; run.tongueAcc = 0;
    if (her === 'LOOK' || her === 'CLOSED') {
      run.tongueN++; S.meong = 2.2; S.lineCD = 0;
      if (run.tongueN <= 2) { sound.giggle(); S.mood += 0.06; S.tension = Math.max(0, S.tension - 0.15); pieces.add(1); popReward('+1 ♥');
        react(run.tongueN === 1 ? ['…메롱? (웃음)', '풉… 뭐예요, 그 얼굴.'] : ['(서린도 따라서 코를 찡긋한다)', '…진짜 못 말려. (웃음)'], '서린', 0); }
      else if (run.tongueN <= 4) { sound.giggle(); react(['그만해요~ (웃음)', '…또요?'], '서린', 0); }
      else { S.mood -= 0.05; react(['…장난 그만 치고요.', '(서린이 살짝 입을 삐죽인다)'], '서린', 0); }
    }
  }
  // 거리는 목표값을 부드럽게 따라감
  S.dist += (S.distT - S.dist) * (1 - Math.exp(-dt * 6));
  S.tapCD = Math.max(0, S.tapCD - dt); S.rush = Math.max(0, S.rush - dt * 0.9);
  S.tension -= (her === 'AWAY' ? 0.16 : her === 'LOOK' ? 0.11 : 0.08) * dt;
  S.waitT += dt;
  if (S.waitT > 4 && S.stage !== 'forehead' && !S.sig) { S.mood -= (her === 'LOOK' ? 0.022 : 0.01) * dt; if (S.waitT > 6) react(L.cold, '서린', 6); }
  // ── 서린의 신호 ──
  if (S.sig) {
    S.sigT += dt;
    if (S.sigT >= S.sigDur) {
      if (S.sig === 'bite' && !S.sigTapped) {   // 기다려 주면 서린이 먼저 다가온다
        S.distT = Math.min(0.66, S.distT + 0.1); S.mood += 0.06; buzz(1); sound.sigh(0.35); pieces.add(1); popReward('+1 ♥');
        S.lineCD = 0; react(['(서린이 먼저, 살짝 다가온다)', '(서린이 한 걸음 다가와 당신을 올려다본다)'], '', 3);
      }
      S.sig = ''; S.sigCD = 3 + Math.random() * 2.5;
    }
  } else if (S.stage !== 'forehead' && her === 'LOOK' && S.dist > 0.08) {
    S.sigCD -= dt;
    if (S.sigCD <= 0) {
      const r = Math.random();
      S.sig = S.tension > 0.3 && r < 0.5 ? 'hair' : r < 0.45 ? 'lips' : r < 0.75 && S.mood > 0.45 ? 'bite' : 'hair';
      S.sigT = 0; S.sigTapped = false; S.sigPaid = false; S.lineCD = 0;
      if (S.sig === 'lips') { S.sigDur = 1.8; say('', '(서린이 당신의 입술을 힐끗 본다)', 1700); }
      if (S.sig === 'hair') { S.sigDur = 1.8; S.tension = Math.max(0, S.tension - 0.25); S.mood += 0.03; say('', '(서린이 머리카락을 귀 뒤로 넘긴다)', 1700); }
      if (S.sig === 'bite') { S.sigDur = 2.4; say('', '(서린이 입술을 살짝 깨문다…)', 2200); }
      S.herT = 0; S.herDur = Math.max(S.herDur, S.sigDur + 0.6);   // 신호 중에는 시선 유지
    }
  }
  // ── 이마 맞대기 단계 ──
  if (S.stage !== 'forehead' && S.dist >= 0.64 && S.distT >= 0.66) {
    S.stage = 'forehead'; S.fhits = 0; S.sig = ''; S.her = 'LOOK'; S.herT = 0; S.herDur = 1e9; S.tension = Math.min(S.tension, 0.2);
    S.lineCD = 0; say('', '(이마가 살며시 닿는다… 숨이 섞인다)', 2600); sound.sigh(0.4); buzz(1);
  }
  S.mood -= 0.007 * dt;
  S.mood = clamp(S.mood); S.tension = clamp(S.tension, 0, 1.05);
  S.peak = Math.max(S.peak, S.tension);
  // 반응
  if (S.tension > 0.55 && (her === 'LOOK' || her === 'SHY')) { S.her = 'AWAY'; S.herT = 0; S.herDur = 1.6; S.side = Math.random() < 0.5 ? -1 : 1; S.lineCD = 0; react(L.tense, '서린', 3); }
  else if (S.tension > 0.32 && S.t - S.lastTensionLine > 5 && S.streak >= 3) { S.lastTensionLine = S.t; S.lineCD = 0; react(L.tense, '서린', 3); }
  if (her === 'LOOK' && S.dist > 0.5 && S.mood > 0.6 && S.stage !== 'forehead' && !S.sig) react(L.close, S.lineCD > 0 ? '서린' : pick(['서린', '']), 7);
  // 두 번째 선택지
  if (!S.choice2 && S.dist >= 0.42) { S.choice2 = true; choice2(); }
  // 결말
  if (S.her === 'CLOSED' && S.dist >= 0.995) startKiss();
  else if (S.tension >= 1) endPush();
  else if (S.mood <= 0.04) endCold();
  sound.mix(vd(), S.tension, S.mood, S.breathPh);
}

// ───────────────── 키스 단계 ─────────────────
function tapStep() {
  if (S.phase !== 'play' || S.tapCD > 0 || S.distT === 1) return;
  if (!sound.started || sound.ctx.state !== 'running') { sound.start(); return; }
  const hit = sound.beats.tap(sound.ctx.currentTime);
  if (!hit) return;
  const { grade, id } = hit;
  S.tapCD = 0.12; S.waitT = 0;
  const her = S.her;
  S.taps++;
  // 서린이 입술을 깨물며 망설일 때 다가가면 멈칫
  if (S.sig === 'bite') { S.sigTapped = true; S.sig = ''; S.sigCD = 3; S.tension += 0.08; S.distT = Math.max(0, S.distT - 0.02); S.lineCD = 0; react(['앗…', '(서린이 멈칫한다)'], '서린', 2); return; }
  // 이마 맞대기: 박자에 맞춰 세 번 → 눈을 감으면 마지막 톡
  if (S.stage === 'forehead') {
    if (her === 'CLOSED') {
      // 세 번의 성공으로 도달하는 0.78에서 마지막 한 박자로 목표까지 이동.
      if (grade) { S.distT = 1; S.herT = 0; S.stepFx = 1; buzz(1); if (grade === 2) S.perfect++; S.good++; }
      else { S.tension += 0.06; buzz(0); }
      return;
    }
    if (grade) {
      S.fhits++; S.good++; if (grade === 2) S.perfect++; S.stepFx = 1; buzz(1); sound.breathe(false, 0.35, true, 0.3);
      S.distT = Math.min(0.78, S.distT + 0.04);
      if (S.fhits >= 3) { S.her = 'CLOSED'; S.herT = 0; S.herDur = 3.6; S.lineCD = 0; say('', '(서린이 살며시 눈을 감는다)', 2400); sound.chime('soft'); }
    } else {
      S.fhits = 0; S.tension += 0.08; S.distT = Math.max(0.62, S.distT - 0.04); S.lineCD = 0;
      react(['(서린이 작게 웃으며 눈을 뜬다)', '…떨려요. (웃음)'], '서린', 2); buzz(0);
    }
    return;
  }
  if (her === 'AWAY') { S.tension += 0.22; S.shake = 0.3; S.lineCD = 0; react(L.tense, '서린', 2); return; }
  if (!grade) { S.tension += 0.1; S.shake = 0.15; buzz(0); popReward('엇박…'); return; }   // 박자를 놓치면 움찔
  let amt = (grade === 2 ? 0.085 : 0.06) * (1 - S.dist * 0.25);
  if (her === 'SHY') { S.tension += 0.14; amt *= 0.4; }
  if (S.sig === 'lips') { amt *= 1.8; S.mood += 0.04; if (!S.sigPaid) { S.sigPaid = true; pieces.add(1); popReward('+1 ♥'); } }
  if (her === 'LOOK') { S.mood += 0.015; S.tension -= 0.02; }
  if (S.distT > S.mood + 0.24) S.tension += 0.12;          // 마음보다 앞서 다가감
  S.rush += 1;
  S.streak = id === S.lastStepBeat + 1 ? S.streak + 1 : 1;
  S.lastStepBeat = id;
  if (S.streak >= 4) { S.tension += 0.15 * (S.streak - 3); S.shake = 0.2; if (S.streak === 4) { S.lineCD = 0; react(['조, 조금만 천천히요…', '(서린이 숨을 멈칫한다)'], '서린', 2); } }   // 쉬지 않고 계속 다가감
  S.good++; if (grade === 2) { S.perfect++; S.mood += 0.01; }
  S.distT = Math.min(0.66, S.distT + amt); S.stepFx = 1;
  buzz(grade === 2 ? 1 : 0);
  const hb = $('hold'); hb.classList.remove('hit'); void hb.offsetWidth; hb.classList.add('hit');
}
function approachScore() {
  const care = Math.round((1 - clamp(S.peak)) * 100), moodP = Math.round(S.mood * 100), sec = Math.round(S.playT);
  const rhythm = S.taps ? S.good / S.taps : 0.5;
  return moodP * 0.35 + care * 0.4 + rhythm * 15 + clamp(1 - (sec - 20) / 40) * 10 - S.misses * 6;
}
function startKiss() {
  if (S.ending || K.on) return;
  S.approach = approachScore();
  S.phase = 'kiss'; S.holding = false; S.her = 'CLOSED'; S.herDur = 1e9; S.dist = 1;
  K = K0(); K.on = true; K.herPh = -Math.PI / 2; herHist.length = 0;
  // 이벤트는 키스 한 번에 3개만: 고개 기울이기(항상 먼저) → 돌발 상황 1번 → 실눈 또는 장난
  K.evQ = ['tilt', pick(CH.surprises), Math.random() < 0.5 ? 'peek' : 'tease'];
  $('hud').classList.remove('on'); $('khud').classList.add('on'); $('kissui').classList.add('on');
  ($('kguide') as HTMLElement).style.opacity = '1';
  $('kguide').innerHTML = (cam.enabled ? '서린의 입술을 따라 천천히 열고 닫아 보세요' : '서린의 입술을 따라 화면을 위아래로 드래그하세요') + '<br>서린의 볼·머리·목·허리를 직접 터치해 보세요';
  (['cheek', 'hair', 'neck', 'waist'] as const).forEach((loc, i) => setTimeout(() => { if (!K.on || !model) return; const c = HV[loc], pt = touchFrame(loc).toGlobal(new PIXI.Point(face.x + c.pos[0] * face.h, face.y + c.pos[1] * face.h)); ring(pt.x, pt.y, face.h * model.scale.y * 0.18); }, 2600 + i * 350));
  sound.smack(0.15, 1.3); sound.chime('soft'); buzz(2); setTimeout(() => sound.sigh(0.5), 700);
  const t0 = performance.now();
  const f = () => { const k = (performance.now() - t0) / 1000; flash.alpha = k < 0.25 ? k / 0.25 * 0.35 : Math.max(0, 0.35 - (k - 0.25) * 0.4); if (k < 1.2) requestAnimationFrame(f); };
  f();
  say('', '(입술이 닿는다)', 2200);
}
function setHand(h: Hand, side = 0) {
  if (!K.on) return;
  const btn = document.querySelector(`#hands [data-h="${h}"]`) as HTMLElement | null;
  if (K.hand === h && (!side || side === hv.side)) { K.hand = ''; btn?.classList.remove('on'); hideHand(); return; }
  const H = HANDS[h];
  if (K.bond + 0.001 < H.need) {
    K.comfort -= 0.15; K.pull = 1; if (btn) { btn.classList.remove('no'); void btn.offsetWidth; btn.classList.add('no'); }
    showHand(h, true, side); if (K.hand) document.querySelector(`#hands [data-h="${K.hand}"]`)?.classList.add('on');
    S.lineCD = 0; say('서린', pick(H.early), 1800); sound.breathe(true, 0.6, true, 0.4);
    return;
  }
  document.querySelectorAll('#hands button').forEach(b => b.classList.remove('on'));
  btn?.classList.add('on'); K.hand = h; K.used.add(h); showHand(h, false, side); K.touchFx = 1;
  sound.sigh(0.35 + K.inten * 0.4);
  if (S.lineCD <= 0) { S.lineCD = 3; say('', pick(H.ok), 2200); }
}
// ───────────────── 키스 이벤트 ─────────────────
const TILT_N = 4;
function tiltCue(req: number, i: number) {
  const el = $('tiltcue');
  const side = req > 0 ? '오른쪽' : '왼쪽';
  const action = cam.face ? '고개를 ' + side + '으로 기울여요' : side + '으로 밀어요';
  el.innerHTML = `<b>${req > 0 ? '↷' : '↶'}</b><span>${action} · ${i+1}/${TILT_N}</span>${K.combo > 1 ? `<em>${K.combo} 콤보!</em>` : ''}`;
  el.classList.add('on');
}
let qCancel: null | (() => void) = null;
function quickChoice(opts: string[], ms: number): Promise<number> {
  return new Promise(res => {
    qCancel?.();
    const box = $('choices'); box.innerHTML = ''; box.classList.add('quick');
    let done = false;
    const fin = (i: number) => { if (done) return; done = true; clearTimeout(tm); box.innerHTML = ''; box.classList.remove('quick'); qCancel = null; res(i); };
    opts.forEach((o, i) => {
      const b = document.createElement('button'); b.textContent = o; b.style.animationDelay = i * 0.06 + 's';
      b.addEventListener('pointerdown', e => e.stopPropagation());
      b.addEventListener('click', e => { e.stopPropagation(); sound.chime('soft'); fin(i); });
      box.appendChild(b);
    });
    const bar = document.createElement('i'); bar.className = 'qbar'; bar.style.animationDuration = ms + 'ms'; box.appendChild(bar);
    const tm = setTimeout(() => fin(-1), ms);
    qCancel = () => fin(-1);
  });
}
function snap(): string {
  let rt: PIXI.RenderTexture | undefined;
  const showFlash = flash.visible;
  try {
    // 장면 전환용 섬광이 앨범에서 서린의 얼굴을 가리지 않도록 한다.
    flash.visible = false;
    rt = PIXI.RenderTexture.create({ width: app.screen.width, height: app.screen.height, resolution: 1 });
    app.renderer.render(app.stage, { renderTexture: rt } as any);
    const src = (app.renderer as any).plugins.extract.canvas(rt) as HTMLCanvasElement;
    const W = src.width, H = src.height, ch = Math.min(H, W * 4 / 3), cy = clamp((model ? model.position.y / app.screen.height : 0.5) * H - ch * 0.45, 0, H - ch);
    const c = document.createElement('canvas'); c.width = 240; c.height = 320;
    c.getContext('2d')!.drawImage(src, (W - ch * 0.75) / 2, cy, ch * 0.75, ch, 0, 0, 240, 320);
    return c.toDataURL('image/jpeg', 0.72);
  } catch { return ''; }
  finally { flash.visible = showFlash; rt?.destroy(true); }
}
const newCards = new Set<string>();
function award(id: string) {
  if (run.cards.includes(id)) return;
  run.cards.push(id);
  if (!album.has(id)) newCards.add(id);
  if (!album.data[id]?.img) album.add(id, snap());
}
function evStart(type: Ev['type'], skey = '') {
  const dir = type === 'tilt' && cam.face && Math.abs(cam.tilt) > 8
    ? -Math.sign(cam.tilt) : Math.random() < 0.5 ? -1 : 1;
  K.ev = { type, t: 0, dur: type === 'peek' ? 2 : type === 'tease' ? 3.2 : 99, dir, acc: 0, done: false, d0: cam.dist, dx: 0 };
  S.lineCD = 0;
  if (type === 'peek') {
    say('', '(서린이 살짝… 실눈을 뜬다)', 1700);
    if (!cam.face) quickChoice(['😌 눈 감기'], 1700).then(i => { if (i === 0 && K.ev?.type === 'peek') K.ev.acc = 99; });
  }
  if (type === 'tilt') {
    // 서린이 고개를 기울인 반대쪽으로 맞춰 기울이기 · 4박자 콤보
    $('kguide').style.opacity = '0';
    say('', '(서린이 고개를 기울인다…)', 1700);
    K.combo = 0; const e = K.ev!; e.acc = 0; e.dx = 0; e.d0 = 0; e.h = 0; e.w = 0; e.tracking = cam.face; e.key = cam.face ? 'wait' : '';
    tiltCue(-dir, 0);
  }
  if (type === 'tease') { say('', '(서린이 장난스럽게 입술을 살짝 뗀다… 기다려 볼까?)', 2000); sound.giggle(); }
  if (type === 'surprise') {
    const key = skey && SURPRISES[skey] ? skey : pick(CH.surprises);
    K.ev.key = key;
    const sp = SURPRISES[key];
    say('', sp.cue, 2400);
    if (sp.sfx === 'phone') sound.phone();
    if (sp.sfx === 'steps') sound.steps();
    if (sp.sfx === 'thunder') { sound.thunder(); fxFlash.tint = 0xcfe0ff; fxFlash.alpha = 0.8; S.shake = 0.5; }
    if (sp.sfx === 'fireworks') { for (let i = 0; i < 4; i++) { sound.firework(i * 0.7); setTimeout(() => { fxFlash.tint = pick([0xff8fb0, 0xffd38a, 0x9fd8ff, 0xc8a6ff]); fxFlash.alpha = 0.35; }, 120 + i * 700); } }
    if (sp.sfx === 'bell') sound.bell();
    if (sp.sfx === 'chime') sound.chime('soft');
    if (sp.sfx === 'wind') sound.breathe(false, 0.9, false, 1.2);
    quickChoice(sp.opts.map(o => o.label), 5000).then(i => {
      if (!K.on || !K.ev) return;
      if (i < 0) { say('', '(망설이는 사이, 순간이 지나간다)', 1600); evEnd(); return; }
      applyOpt(sp.opts[i]); evEnd(1.6);
    });
  }
}
function applyOpt(o: Opt) {
  K.bond = clamp(K.bond + (o.bond || 0)); K.comfort = clamp(K.comfort + (o.comfort || 0));
  if ((o.bond || 0) > 0.05) { K.pulse = 1; buzz(1); K.touchFx = 1; }
  S.lineCD = 3; say(o.who, o.line, 2400);
  if (o.card) award(o.card);
}
function evEnd(linger = 1.2) { if (!K.ev) return; K.ev.done = true; K.ev.dur = K.ev.t + linger; $('tiltcue').classList.remove('on'); }
function evStep(dt: number) {
  const cue = K.ev?.type === 'tilt' ? K.ev : null;
  if (cue?.key === 'hold') {
    // Let both faces settle on the successful beat before the next cue.
    cue.d0 += dt;
    if (cue.d0 >= .38) {
      cue.d0 = 0;
      K.manualTilt = 0;
      if (cue.done) cue.key = '';
      else {
        const same = Math.random() >= .75;
        if (!same) cue.dir = -cue.dir;
        cue.tracking = cam.face;
        cue.key = cam.face ? (same ? 'center' : 'wait') : '';
        tiltCue(-cue.dir, cue.dx);
      }
    }
  }
  const guiding = cue && (!cue.done || cue.key === 'hold');
  if (!guiding || cam.face) K.manualTilt = 0;
  const player = cam.face ? clamp(cam.tilt, -28, 28) : K.manualTilt;
  K.myTilt += (player - K.myTilt) * (1 - Math.exp(-dt * 21));
  K.tiltVis = guiding ? cue.dir * CUE_ANGLE : oppositeRoll(player);
  const wasAngled = K.angled;
  K.angled = cam.face && pairedTilt(player, P.ParamAngleZ) ? 1 : 0;
  if (!K.ev) {
    K.away = Math.max(0, K.away - dt * 1.5);
    K.angleCD = Math.max(0, K.angleCD - dt);
    if (K.angled && !wasAngled && K.angleCD <= 0 && K.breathing <= 0) {
      K.angleCD = 10; K.touchFx = Math.max(K.touchFx, 0.7); buzz(0); sound.sigh(0.4);
      pieces.add(1); popReward('각도 +1 ♥');
      if (S.lineCD <= 0) { S.lineCD = 3; say('', pick(['(고개가 엇갈리며, 입술이 더 깊이 맞닿는다)', '(서린도 고개를 기울여 당신을 맞이한다)']), 1800); }
    }
    if (K.breathing > 0 || K.bond > 0.92 || K.t < 4) return;
    K.evT -= dt;
    if (K.evT <= 0 && K.evQ.length) { const nx = K.evQ.shift()!; if (SURPRISES[nx]) evStart('surprise', nx); else evStart(nx as Ev['type']); }
    return;
  }
  const e = K.ev; e.t += dt;
  if (e.type === 'peek' && !e.done) {
    if (cam.face && cam.eyes > 0.5) e.acc += dt;
    if (e.acc > 0.9 || e.t > 1.7) {
      if (e.acc > 0.9) { K.bond = clamp(K.bond + 0.06); K.pulse = 1; S.lineCD = 3; say('', '(서린이 작게 웃고, 다시 눈을 감는다)', 2000); award('peek_ok'); pieces.add(2); popReward('+2 ♥'); }
      else { K.comfort = clamp(K.comfort - 0.04); sound.giggle(); S.lineCD = 3; say('서린', pick(['…눈 감아요! (웃음)', '앗… 보고 있었어요?', '…왜 눈 뜨고 있어요.']), 2200); award('peek_fail'); K.flutter = 0.6; }
      evEnd(1.4);
    }
  }
  if (e.type === 'tilt' && !e.done && e.key !== 'hold') {
    if (e.tracking !== cam.face) {
      e.tracking = cam.face;
      e.h = e.w = 0;
      if (e.key === 'wait' || e.key === 'center') e.key = '';
      tiltCue(-e.dir, e.dx);
    }
    const tl = cam.face ? -e.dir * cam.tilt : 0;
    e.d0 += dt;
    // 방금 전 박자에서 기울인 고개가 가운데를 지나야 이번 박자 판정 시작 (억울한 코 콩 방지)
    if (e.key === 'wait' && tl > -4) e.key = '';
    if (e.key === 'center' && Math.abs(tl) < 5) e.key = '';   // 같은 쪽이 연속이면 고개를 한 번 세웠다가 다시 기울여야 인정
    if ((e.w || 0) > 0.05) S.shake = Math.max(S.shake, (e.w || 0) * 0.5);
    if (cam.face && !e.key && e.d0 > 0.35) {
      if (tl > 10 && pairedTilt(cam.tilt, P.ParamAngleZ)) e.h! += dt; else e.h = Math.max(0, e.h! - dt * 0.5);
      if (tl < -10) e.w! += dt; else e.w = Math.max(0, e.w! - dt * 0.5);
    }
    const miss = e.d0 > 2.4, hit = e.h! > 0.25 || e.key === 'hit', bump = e.w! > 0.3 || e.key === 'bump' || (miss && e.key === 'wait' && tl < -10);
    if (hit || bump || miss) {
      if (hit) {
        K.combo++; e.acc++;
        K.bond = clamp(K.bond + 0.02 * (1 + (K.combo - 1) * 0.35)); K.pulse = 1; buzz(0); heartsBurst(3 + K.combo * 2);
        sound.smack(0.18, 1.2 + K.combo * 0.05); sound.sigh(0.3 + K.combo * 0.05); K.touchFx = 0.8; pieces.add(K.combo); popReward(`+${K.combo} ♥`);
        if (K.combo === 2) { S.lineCD = 0; say('', '(코끝이 비껴가며, 입술이 더 깊이 포개진다)', 1400); }
      } else if (bump) {
        K.combo = 0; sound.bump(); setTimeout(() => sound.giggle(), 250); S.shake = 0.6; buzz(2); K.bumpT = 1;
        K.bond = clamp(K.bond - 0.02); K.comfort = clamp(K.comfort + 0.03);
        S.lineCD = 0; say('서린', pick(['풉… 코 부딪혔어요. (웃음)', '아야… (웃음) 반대예요, 반대.', '(둘 다 웃음이 터진다)']), 1600); award('bump');
      } else { K.combo = 0; sound.bump(); S.lineCD = 0; say('', '(코끝이 살짝 스친다)', 1100); }
      e.dx++; e.d0 = 0; e.h = 0; e.w = 0; e.key = 'hold';
      $('tiltcue').classList.remove('on');
      if (e.dx >= TILT_N) {
        if (e.acc >= TILT_N) { sound.smack(0.3, 1.4); K.bond = clamp(K.bond + 0.05); heartsBurst(16); buzz(1); pieces.add(5); popReward('퍼펙트! +5 ♥'); S.lineCD = 3; say('', '(완벽하게 포개진 입술… 서린이 작게 숨을 내쉰다)', 2200); award('tilt_ok'); }
        else if (e.acc >= 2) { S.lineCD = 3; say('서린', '(웃음) …점점 잘하네요.', 1600); }
        else { S.lineCD = 3; say('서린', '(웃음) 우리 코가 자꾸 만나요.', 1600); }
        evEnd(1.4);
      }
    }
  }
  if (e.type === 'tease') {
    K.away = e.t < 2.2 ? Math.min(1, K.away + dt * 3) : Math.max(0, K.away - dt * 4);
    if (!e.done) {
      if (e.t > 0.7 && ((cam.face && e.d0 && cam.dist < e.d0 - 0.035) || K.lipV > 1.6)) e.dx += dt; else e.dx = Math.max(0, e.dx - dt);
      if (e.dx > 0.4) { e.acc = -1; K.comfort = clamp(K.comfort - 0.06); sound.giggle(); S.lineCD = 3; say('서린', pick(['급하긴… (웃음)', '어딜요~', '조금만 기다려요.']), 2000); evEnd(1.5); }
      else if (e.t > 2.2) { sound.smack(0.3, 1.4); K.pulse = 1; buzz(1); K.bond = clamp(K.bond + 0.07); S.lineCD = 3; say('', '(쪽. 서린이 먼저 다시 입을 맞춘다)', 2000); award('tease'); pieces.add(2); popReward('+2 ♥'); heartsBurst(8); evEnd(1.2); }
    }
  }
  if (e.t >= e.dur) { K.ev = null; K.evT = 10 + Math.random() * 3; }
}
function kissStep(dt: number) {
  if (!K.on) return;
  K.t += dt;
  S.kb = Math.min(1, S.kb + dt);
  // 그녀의 입술 리듬
  evStep(dt);
  K.bumpT = Math.max(0, K.bumpT - dt * 1.2);
  const paused = !!K.ev && (K.ev.type === 'surprise' && !K.ev.done || K.ev.type === 'tease' || K.ev.type === 'tilt' && !K.ev.done);
  K.tempo = CH.tempo + K.inten * 0.28 + Math.sin(K.t * 0.21) * 0.05;
  if (K.breathing > 0 || paused) K.her += (-0.25 - K.her) * (1 - Math.exp(-dt * 5));
  else { K.herPh += dt * Math.PI * 2 * K.tempo; K.her = lerp(Math.sin(K.herPh), K.lip, Math.min(0.35, K.inten * 0.4) * (K.syncAvg > 0.8 ? 1 : 0)); }
  K.touchFx = Math.max(0, K.touchFx - dt * 1.2);
  K.flutterT -= dt; if (K.flutterT < 0) { K.flutterT = 1.2 + Math.random() * 2.5 - K.inten; if (K.inten > 0.35 || K.touchFx > 0.3) K.flutter = 0.22; }
  K.flutter = Math.max(0, K.flutter - dt);
  // 내 입술 (드래그 / 키보드)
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
    if (S.lineCD <= 0) { S.lineCD = 4; say('서린', pick(['…천천히요.', '음… 잠깐만요.', '조금만… 부드럽게.']), 1800); }
  } else K.pull = Math.max(0, K.pull - dt * 1.2);
  if (K.syncAvg < 0.6 && K.t > 4 && !paused && !K.ev) dc -= 0.05;
  // 숨 고르기 신호: 이때는 멈춰야 한다
  if (paused || K.ev) { /* 이벤트 중에는 숨 고르기 없음 */ }
  else if (K.breathing > 0) {
    K.breathing -= dt;
    if (K.lipV > (cam.face ? 1.6 : 1.2) || K.deep) { dc -= 0.4; K.breathBad = true; K.pull = Math.min(1, K.pull + dt * 2); }
    if (K.breathing <= 0) {
      sound.breathe(true, 0.35 + K.inten * 0.4, true, 0.7);
      if (!K.breathBad) { K.bond += 0.04; if (S.lineCD <= 0) { S.lineCD = 3; say('', pick(['(다시 입술이 포개진다)', '(서린이 작게 웃고는 다시 다가온다)']), 1800); } }
      else if (S.lineCD <= 0) { S.lineCD = 3; say('서린', '…숨 좀 쉬게 해 줘요.', 1800); }
    }
  } else {
    K.breathT -= dt * (0.6 + K.inten);
    if (K.breathT <= 0 && K.bond > 0.18) {
      K.breathing = 1.8; K.breathBad = false; K.breathT = 7 + Math.random() * 4;
      sound.breathe(false, 0.45 + K.inten * 0.45, true, 0.8);
      S.lineCD = 0; say('', '(서린이 살짝 입술을 떼고 숨을 고른다)', 1800);
    }
  }
  // 여운 게이지
  const g = Math.max(0, (sync - 0.72) / 0.28) * Math.min(1, K.amp / 0.4);
  const hb = K.hand ? HANDS[K.hand].bonus : 1;
  if (K.breathing <= 0 && !paused) K.bond += dt * 0.017 * g * hb * (1 + Math.min(K.inten, ready + 0.1) * 1.2) * (K.angled ? 1.25 : 1);
  K.bond = clamp(K.bond); K.comfort = clamp(K.comfort + dc * dt);
  K.minComfort = Math.min(K.minComfort, K.comfort);
  if (!paused) { K.sumSync += sync * dt; K.n += dt; }
  // 입술 소리 · 숨소리
  const peak = K.her > 0.93, trough = K.her < -0.93;
  if (peak && !K.lastPeak && K.breathing <= 0 && !paused) { sound.smack(K.inten, 0.35 + g * 0.8); if (g > 0.5) { K.pulse = 1; buzz(0); } }
  if (trough && !K.lastTrough && K.breathing <= 0 && K.inten > 0.25 && Math.random() < 0.5 + K.inten * 0.4) {
    K.myBreath ^= 1; sound.breathe(K.myBreath === 1, 0.25 + K.inten * 0.6, K.myBreath === 0, 0.6 / (K.tempo + 0.2));
  }
  K.lastPeak = peak; K.lastTrough = trough;
  K.pulse = Math.max(0, K.pulse - dt * 3);
  S.breathPh += dt * (1.2 + K.inten * 2.5);
  sound.kissMix(K.inten, K.bond);
  // UI
  $('deep').classList.toggle('on', K.deep);
  K.guideT += dt; if (K.guideT > 7) ($('kguide') as HTMLElement).style.opacity = '0';
  if (K.bond >= 1 && !(K.ev && !K.ev.done)) kissFinish(true);
  else if (K.comfort <= 0) kissFinish(false);
}
async function kissFinish(ok: boolean) {
  if (S.ending) return;
  S.ending = 'kiss'; S.phase = 'end'; S.awaitingSmile = ok; K.on = false; K.deep = false; hideHand();
  qCancel?.(); $('tiltcue').classList.remove('on'); K.ev = null; K.away = 0; K.tiltVis = 0;
  $('khud').classList.remove('on'); $('kissui').classList.remove('on');
  const q = K.n ? K.sumSync / K.n : 0;
  (S as any).kissOk = ok; (S as any).kissSync = q;
  if (ok) {
    sound.chime('kiss'); setTimeout(() => sound.sigh(0.8), 300);
    heartsBurst();
    const t0 = performance.now();
    const anim = () => { const k = (performance.now() - t0) / 1000; flash.alpha = k < 0.8 ? k / 0.8 * 0.7 : Math.max(0.15, 0.7 - (k - 0.8) * 0.3); if (k < 4) requestAnimationFrame(anim); };
    anim();
    await sleep(1100); award(CH.kissCard);
    await sleep(1700);
    S.her = 'LOOK';
    await line('', '……');
    // 미소로 답하기
    S.smileWin = true;
    say('', '(서린이 눈을 뜨고, 수줍게 웃는다)', 3600);
    const smiled = await waitSmile(3600);
    S.awaitingSmile = false;
    if (smiled) {
      (S as any).smiled = true; sound.giggle(); heartsBurst(14); buzz(1); award('smile');
      await line('서린', '…왜 웃어요. 저까지 웃기잖아요.', 2400);
    }
    S.smileWin = false;
    await line('서린', K.minComfort > 0.6 ? CH.bye : '…심장 터지는 줄 알았어요.', 2400);
    (S as any).unlockedNext = progress.unlock(CH.id + 1);
  } else {
    award('rushed');
    S.her = 'SHY'; sound.breathe(true, 0.8, true, 0.5);
    await line('서린', '…미안해요. 조금만, 천천히 하고 싶어요.', 2600);
    await line('', '서린이 살며시 몸을 뗀다. 그래도 손은 놓지 않았다.', 2600);
  }
  result();
}

async function waitSmile(ms: number): Promise<boolean> {
  const t0 = performance.now();
  const judge = new SmileJudge(t0);
  if (cam.enabled && !cam.error) {
    const ui = $('kissui'), guide = $('kguide');
    guide.textContent = '미소로 답해 주세요 🙂';
    guide.style.opacity = '1'; ui.classList.add('on', 'smileonly');
    try {
      while (performance.now() - t0 < ms) {
        await sleep(60);
        if (!cam.enabled || cam.error || performance.now() - Math.max(t0, cam.lastSeen) > 700) break;
        if (cam.face && judge.sample(cam.lastSeen, cam.smile)) return true;
      }
    } finally {
      ui.classList.remove('on', 'smileonly'); guide.style.opacity = '0';
    }
    if (performance.now() - t0 >= ms) return false;
  }
  // 카메라가 없거나 추적이 끊기면 버튼으로도 답할 시간을 준다.
  S.awaitingSmile = false;
  return (await quickChoice(['🙂 마주 보고 웃는다', '(쑥스러워 시선을 피한다)'], ms)) === 0;
}
async function intro() {
  S.phase = 'intro'; skipIntro = false;
  let seen = false; try { seen = (localStorage.getItem('fk_seen') || '').split(',').includes(String(CH.id)); localStorage.setItem('fk_seen', [...new Set([...(localStorage.getItem('fk_seen') || '').split(',').filter(Boolean), String(CH.id)])].join(',')); } catch { /* 무시 */ }
  const sk = $('skip') as HTMLButtonElement; sk.hidden = !seen;
  await sleep(600);
  for (const l of CH.intro) await line('', l, 2600);
  await line('서린', CH.hello);
  sk.hidden = true;
  S.phase = 'choice';
  const c = await choices(CH.c1.map(o => o.label));
  const o = CH.c1[c]; S.mood += o.mood || 0;
  if ((o.mood || 0) < 0) sound.chime('cold');
  if (!skipIntro) await line(o.who, o.line); else say(o.who, o.line, 1500);
  skipIntro = false;
  $('hud').classList.add('on');
  S.phase = 'play'; S.her = 'LOOK'; S.herT = 0; S.herDur = 3;
  say('', '두근, 하는 박자에 맞춰 화면을 톡. 그녀가 눈을 맞출 때만.', 2800);
}
async function choice2() {
  S.phase = 'choice'; S.holding = false; S.her = 'LOOK'; S.herT = 0;
  await line('서린', CH.q2);
  const c = await choices(CH.c2.map(o => o.label));
  const o = CH.c2[c];
  if (c === 0) { S.mood += o.mood || 0; sound.chime('ok'); await line(o.who, o.line); }
  if (c === 1) { S.mood += o.mood || 0; await line(o.who, o.line); }
  if (c === 2) {
    if (S.mood > 0.55) { S.mood += o.mood || 0; sound.chime('ok'); await line(o.who, o.line); }
    else { S.tension += 0.3; await line('서린', '어… 조금 부담스러워요.'); }
  }
  S.mood = clamp(S.mood);
  if (S.phase === 'choice') { S.phase = 'play'; S.herT = 0; S.herDur = 2.4; }
}
function heartsBurst(n = 26) {
  const W = app.screen.width, H = app.screen.height;
  for (let i = 0; i < n; i++) {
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
  await line('서린', '…다음에도, 또 만나요.', 2400);
  result();
}
async function endPush() {
  if (!endBase('push')) return;
  S.side = Math.random() < 0.5 ? -1 : 1; S.her = 'AWAY'; S.shake = 1;
  say('서린', '잠깐만요!', 1400);
  sound.push();
  await sleep(500);
  const t0 = performance.now();
  const anim = () => { const k = (performance.now() - t0) / 1500; S.leave = Math.min(1, k * k) * S.side; if (k < 1) requestAnimationFrame(anim); };
  anim();
  await sleep(900);
  await line('', '서린이 당신을 밀어내고 뒷걸음질 친다.', 2400);
  award('push');
  await line('서린', '…미안해요. 오늘은 먼저 갈게요.', 2400);
  result();
}
async function endCold() {
  if (!endBase('cold')) return;
  sound.chime('cold');
  S.her = 'SHY';
  award('cold');
  await line('서린', '…시간이 늦었네요. 슬슬 들어갈까요?', 2600);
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
    const sc = (S.approach || approachScore()) * 0.4 + kiss * 0.6 - (kOk === false ? 25 : 0) + ((S as any).smiled ? 4 : 0);
    gradeS = sc >= 82 ? 'S' : sc >= 70 ? 'A' : sc >= 56 ? 'B' : 'C';
  }
  $('rtag').textContent = k === 'kiss' ? (kOk === false ? 'ALMOST' : 'SUCCESS') : 'GAME OVER';
  $('rtitle').textContent = k === 'kiss' ? (kOk === false ? '서두른 키스' : (S as any).smiled ? '웃음이 번진 밤' : CARDS.find(c => c.id === CH.kissCard)!.title) : k === 'push' ? '거절당했다' : '분위기가 식었다';
  $('rgrade').textContent = gradeS;
  $('rline').textContent = k === 'kiss' && kOk === false ? '마음은 통했지만, 조금 서둘렀어요.' : k === 'kiss' ? (gradeS === 'S' ? '완벽한 타이밍. 그녀도 오늘 밤을 오래 기억할 거예요.' : '설레는 밤이었어요.') : k === 'push' ? '서두르는 마음이 그녀를 놀라게 했어요.' : '망설이는 사이, 순간이 지나가 버렸어요.';
  $('s1').textContent = String(moodP); $('s2').textContent = String(Math.round(Math.min(care, (K.n ? K.minComfort : 1) * 100))); $('s3').textContent = K.n ? Math.round(kSync * 100) + '%' : '–';
  $('rtip').textContent = k === 'push' ? '팁 · 시선을 피하면 잠시 기다리세요. 세 박자를 연속으로 탭했다면 한 박자 쉬어 가세요.'
    : k === 'cold' ? '팁 · 그녀가 눈을 맞추는 순간이 기회예요. 그때 조금씩 다가가세요.'
      : kOk === false ? '팁 · 그녀가 숨을 고를 때는 멈추고, 여운이 충분히 쌓인 뒤에 깊게 하세요.'
        : S.misses ? '팁 · 그녀가 눈을 감으면, 망설이지 말고 다가가세요.' : '팁 · 손을 다른 곳에 두거나, 리듬을 더 정확히 맞춰 보세요.';
  // 이번에 얻은 추억
  const rc = $('rcards'); rc.innerHTML = '';
  for (const id of run.cards) {
    const cd = CARDS.find(c => c.id === id); if (!cd) continue;
    const d = document.createElement('div'); d.className = 'card' + (newCards.has(id) ? ' new' : '');
    const img = album.data[id]?.img; d.innerHTML = (img ? `<img src="${img}" alt="">` : '<div class="ph">♡</div>') + `<span>${cd.title}</span>`;
    rc.appendChild(d);
  }
  rc.hidden = !run.cards.length;
  $('rpieces').textContent = run.pieces ? `이번 판 +${run.pieces} ♥ · 모은 하트 조각 ${pieces.total}` : `모은 하트 조각 ${pieces.total}`;
  const nx = $('rnext') as HTMLButtonElement;
  const next = CHAPTERS[CH.id];
  nx.hidden = !next || k !== 'kiss' || kOk === false;
  nx.textContent = next ? `${(S as any).unlockedNext ? '새 이야기 열림' : '다음 이야기'} · ${next.title} →` : '';
  $('result').classList.add('on');
}
function reset() {
  motion.reset(restPose);
  Object.assign(S, { distT: 0, taps: 0, good: 0, perfect: 0, rush: 0, streak: 0, lastStepBeat: -1, tapCD: 0, stepFx: 0, sig: '', sigT: 0, sigDur: 0, sigCD: 4, sigTapped: false, sigPaid: false, stage: '', fhits: 0 });
  Object.assign(S, { dist: 0, mood: 0.42, tension: 0, holding: false, holdTime: 0, her: 'LOOK', herT: 0, herDur: 2.5, side: 1, waitT: 0, peak: 0, playT: 0, choice2: false, lineCD: 0, misses: 0, ending: '', shake: 0, leave: 0, blinkT: 2, blink: 0, glanceT: 1.2, focusX: 0, focusY: 0, moodShown: 0.42 });
  qCancel?.(); $('tiltcue').classList.remove('on'); run.cards = []; run.pieces = 0; run.tongueN = 0; run.tongueCD = 0; S.meong = 0; newCards.clear(); S.smileWin = false; S.awaitingSmile = false; (S as any).smiled = false; (S as any).unlockedNext = false;
  Object.assign(S, { camHold: false, touchHold: false, startleCD: 0 }); if (cam.error) cam.error = '';
  voice.stop(); flash.alpha = 0; hearts.removeChildren(); K = K0(); hv.loc = ''; handSpr.alpha = 0; S.kb = 0; (S as any).kissOk = undefined; (S as any).kissSync = 0;
  document.querySelectorAll('#hands button').forEach(b => b.classList.remove('on'));
  $('khud').classList.remove('on'); $('kissui').classList.remove('on');
  if (sound.started) sound.music.gain.setTargetAtTime(0.32, sound.ctx.currentTime, 0.5);
}

// ───────────────── 입력 ─────────────────
const isUI = (e: Event) => !!(e.target as HTMLElement).closest('button, .screen.on, #choices');
window.addEventListener('pointerdown', e => {
  if (isUI(e)) return;
  if (S.phase === 'play') { tapStep(); e.preventDefault(); }
  if (K.on) {
    // 서린 얼굴·몸을 직접 터치하면 그 자리에 손이 닿는다
    const z = (K.ev && K.ev.type === 'tilt' && !K.ev.done) ? null : zoneAt(e.clientX, e.clientY);
    if (z) {
      e.preventDefault();
      const same = K.hand === z.h && hv.side === z.side && hv.loc === z.h && !hv.out && !hv.reject;
      if (same) { hv.id = e.pointerId; hv.x0 = e.clientX - hv.tx; hv.y0 = e.clientY - hv.ty; holdT = performance.now(); return; }
      setHand(z.h, z.side); ring(e.clientX, e.clientY, 40);
      if (K.hand === z.h) { hv.id = e.pointerId; hv.x0 = e.clientX; hv.y0 = e.clientY; holdT = 0; }
      return;
    }
    if (!K.drag) { K.drag = true; dragId = e.pointerId; K.dragY0 = e.clientY; dragX0 = e.clientX; K.lip0 = K.lip; e.preventDefault(); }
  }
});
let holdT = 0, strokeAcc = 0;
let dragId = -1, dragX0 = 0;
window.addEventListener('pointermove', e => {
  // 손을 댄 채로 움직이면 쓰다듬기
  if (K.on && e.pointerId === hv.id && hv.loc) {
    const fh = face.h * (model ? model.scale.y : 1), lim = fh * (hv.loc === 'hair' ? 0.16 : 0.08);
    const nx = clamp(e.clientX - hv.x0, -lim, lim), ny = clamp(e.clientY - hv.y0, -lim, lim);
    strokeAcc += Math.hypot(nx - hv.tx, ny - hv.ty); hv.tx = nx; hv.ty = ny;
    if (strokeAcc > fh * 0.35) { strokeAcc = 0; K.touchFx = Math.max(K.touchFx, 0.6); K.comfort = clamp(K.comfort + 0.01); if (Math.random() < 0.35) sound.sigh(0.25); }
    return;
  }
  if (!(K.on && K.drag && e.pointerId === dragId)) return;
  K.lipTarget = clamp(K.lip0 + (K.dragY0 - e.clientY) / (window.innerHeight * 0.13), -1, 1);
  // 고개 기울이기 이벤트: 카메라가 없으면 옆으로 밀기
  const ev = K.ev;
  if (ev?.type === 'tilt' && !ev.done && !cam.face && !ev.key && ev.d0 > 0.3 && Math.abs(e.clientX - dragX0) > 45) {
    const sd = Math.sign(e.clientX - dragX0); ev.key = sd === -ev.dir ? 'hit' : 'bump'; K.manualTilt = sd * CUE_ANGLE; dragX0 = e.clientX;
  }
});
const up = (e?: PointerEvent) => {
  S.holding = false;
  if (!e || e.pointerId === hv.id) {
    // 같은 자리를 짧게 다시 톡 치면 손을 뗀다
    if (holdT && performance.now() - holdT < 220 && Math.hypot(hv.tx, hv.ty) < 6 && K.hand) setHand(K.hand as Hand, hv.side);
    hv.id = -1; holdT = 0; hv.tx *= 0.4; hv.ty *= 0.4;
  }
  S.touchHold = false; if (!e || e.pointerId === dragId) { K.drag = false; dragId = -1; } };
window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('blur', () => { up(); K.deep = false; });
window.addEventListener('keydown', e => {
  if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && S.phase === 'play') { tapStep(); e.preventDefault(); }
  if (K.on) {
    if (e.code === 'ArrowUp' || e.code === 'KeyW') { K.keyU = true; e.preventDefault(); }
    if (e.code === 'ArrowDown' || e.code === 'KeyS') { K.keyD = true; e.preventDefault(); }
    if (e.code === 'Space' || e.code === 'ShiftLeft') { K.deep = true; e.preventDefault(); }
    if (!e.repeat && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !cam.face && K.ev?.type === 'tilt' && !K.ev.done && !K.ev.key && K.ev.d0 > 0.3) {
      const sd = e.code === 'ArrowRight' ? 1 : -1; K.ev.key = sd === -K.ev.dir ? 'hit' : 'bump'; K.manualTilt = sd * CUE_ANGLE;
    }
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
const camLabel = () => { camBtn.textContent = cam.enabled ? '📷 카메라 조작: 켜짐' : '📷 카메라 조작: 꺼짐'; camBtn.setAttribute('aria-pressed', String(cam.enabled)); buildTitle(); };
cam.init().then(() => { camBtn.hidden = !cam.supported; camLabel(); });
// ── 카메라 권한: 안내 팝업 → 시스템 권한 창 / 꺼져 있으면 설정으로 이동 ──
let permWait: null | ((ok: boolean) => void) = null;
let waitingSettings = false;
function permModal(kind: 'intro' | 'denied' | 'restricted'): Promise<boolean> {
  const m = $('perm');
  $('ptitle').textContent = kind === 'intro' ? '카메라로 입술을 읽어요' : '카메라 권한이 꺼져 있어요';
  $('pdesc').innerHTML = kind === 'intro'
    ? '전면 카메라로 입 모양, 눈, 고개 움직임만 읽어서 조작에 써요.<br>영상은 저장하거나 전송하지 않아요.'
    : kind === 'restricted'
      ? '설정에서 <b>카메라</b>를 확인해 주세요.<br>스크린 타임의 콘텐츠 및 개인정보 보호 제한에서 카메라가 막혀 있을 수도 있어요.'
      : '설정에서 <b>카메라</b>를 켜 주세요.<br>켜고 돌아오면 바로 시작돼요.';
  const ok = $('pok') as HTMLButtonElement;
  ok.textContent = kind === 'intro' ? '계속' : '설정 열기';
  $('pno').textContent = '나중에';
  $('pdiag').textContent = kind === 'intro' ? '' : `상태: ${cam.lastStatus || '-'} · ${cam.errCode || '-'}`;
  m.classList.add('on');
  return new Promise(res => { permWait = res; });
}
function closePerm(ok: boolean) { $('perm').classList.remove('on'); const f = permWait; permWait = null; f?.(ok); }
$('pok').addEventListener('click', () => {
  if ($('ptitle').textContent!.includes('꺼져')) { waitingSettings = true; cam.openSettings(); return; } // 돌아오면 자동 확인
  closePerm(true);
});
$('pno').addEventListener('click', () => { waitingSettings = false; closePerm(false); });
function camOn() { cam.error = ''; cam.setEnabled(true); camLabel(); popReward('📷 카메라가 켜졌어요'); }
async function enableCamera(): Promise<boolean> {
  let st = await cam.permission();
  if (st === 'prompt') {
    if (!(await permModal('intro'))) return false;
    st = await cam.requestPermission();
  }
  if (st === 'granted') { camOn(); return true; }
  // 상태 값이 '꺼짐/제한'이어도 실제로 켜 보고 판단한다
  const r = await cam.trial();
  if (r === 'ok') { camOn(); return true; }
  await permModal(st === 'restricted' && r !== 'unauthorized' ? 'restricted' : 'denied');
  return cam.enabled;
}
// 설정에서 돌아왔을 때 다시 확인
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !cam.supported) return;
  if (!waitingSettings) { const st = await cam.permission(); if (st === 'granted' && cam.error) cam.error = ''; return; }
  const st = await cam.permission();
  const ok = st === 'granted' || (await cam.trial()) === 'ok';
  if (ok) { waitingSettings = false; camOn(); closePerm(true); }
  else $('pdiag').textContent = `상태: ${cam.lastStatus || '-'} · ${cam.errCode || '-'}`;
});
// 게임 도중 권한이 없다고 나오면 바로 안내
cam.onDenied = () => { cam.setEnabled(false); camLabel(); if (!permWait) permModal('denied'); };
camBtn.addEventListener('click', async () => {
  if (cam.enabled) { cam.setEnabled(false); camLabel(); return; }
  camBtn.disabled = true;
  try { await enableCamera(); } finally { camBtn.disabled = false; }
});
(window as any).__cam = cam; (window as any).__fps = () => app.ticker.FPS;
function buildTitle() {
  const box = $('chapters'); box.innerHTML = '';
  CHAPTERS.forEach((c, i) => {
    const b = document.createElement('button'); const lock = c.id > progress.unlocked;
    b.className = 'chap' + (i === CHAPTERS.indexOf(CH) ? ' sel' : ''); b.disabled = lock;
    b.setAttribute('aria-pressed', String(c === CH));
    b.title = lock ? '이전 이야기에 성공하면 열려요' : c.sub;
    b.innerHTML = `<small>${c.id}장</small><b>${c.title}</b>`;
    b.addEventListener('click', () => { setChapter(i); buildTitle(); sound.start(); sound.setWeather(CH.weather); });
    box.appendChild(b);
  });
  $('albumbtn').textContent = `추억 앨범 ${album.count()}/${CARDS.length} · ♥ ${pieces.total}`;
  $('tdesc').innerHTML = CH.intro.join('<br>');
}
const howTo = document.querySelector<HTMLDetailsElement>('#links details')!;
howTo.addEventListener('toggle', () => {
  if (howTo.open) howTo.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});
function buildAlbum() {
  const g = $('agrid'); g.innerHTML = '';
  for (const c of CARDS) {
    const d = document.createElement('div'); const got = album.data[c.id];
    d.className = 'card' + (got ? '' : ' locked');
    d.innerHTML = (got?.img ? `<img src="${got.img}" alt="">` : `<div class="ph">${got ? '♡' : '?'}</div>`) + `<span>${got ? c.title : '???'}</span><small>${c.desc}</small>`;
    g.appendChild(d);
  }
  $('acount').textContent = `${album.count()} / ${CARDS.length}`;
}
const startGame = () => {
  sound.start(); sound.setWeather(CH.weather);
  $('title').classList.remove('on'); howTo.open = false; $('title').scrollTop = 0;
  reset(); intro();
};
$('start').addEventListener('click', startGame);
$('skip').addEventListener('pointerdown', e => e.stopPropagation());
$('skip').addEventListener('click', e => { e.stopPropagation(); skipIntro = true; voice.stop(); ($('skip') as HTMLButtonElement).hidden = true; say('', '', 1); });
$('retry').addEventListener('click', () => { $('result').classList.remove('on'); startGame(); });
$('rnext').addEventListener('click', () => { if (!CHAPTERS[CH.id]) return; $('result').classList.remove('on'); setChapter(CH.id); startGame(); });
$('rhome').addEventListener('click', () => { $('result').classList.remove('on'); reset(); S.phase = 'title'; S.dist = 0; buildTitle(); $('title').classList.add('on'); });
$('albumbtn').addEventListener('click', () => { buildAlbum(); $('title').classList.remove('on'); $('album').classList.add('on'); });
$('aclose').addEventListener('click', () => { $('album').classList.remove('on'); buildTitle(); $('title').classList.add('on'); });
$('mute').addEventListener('click', () => { sound.start(); sound.setMuted(!sound.muted); voice.muted = sound.muted; if (sound.muted) voice.stop(); $('mute').textContent = sound.muted ? '×' : '♪'; });
const voiceBtn = $('voicetog') as HTMLButtonElement;
const voiceLabel = () => { voiceBtn.textContent = voice.enabled ? '🔈 서린 목소리: 켜짐' : '🔈 서린 목소리: 꺼짐'; voiceBtn.setAttribute('aria-pressed', String(voice.enabled)); };
voiceLabel(); voice.init();
voiceBtn.addEventListener('click', () => { voice.setEnabled(!voice.enabled); voiceLabel(); if (voice.enabled) voice.speak('…오늘, 진짜 즐거웠어요.'); });

// ───────────────── 메인 루프 ─────────────────
app.ticker.add(() => {
  const dt = Math.min(0.05, app.ticker.deltaMS / 1000) * ((window as any).__ts || 1);
  S.t += dt;
  cam.tick();
  const camWant = cam.enabled && !cam.error && (S.phase === 'play' || S.phase === 'choice' || S.phase === 'kiss' || S.awaitingSmile);
  if (!cam.trialing && !cam.starting && !cam.stopping) {
    if (camWant && !cam.active) cam.start();
    else if (!camWant && cam.active) cam.stop();
  }
  step(dt);
  kissStep(dt);
  weather(dt);
  faceTargets(dt);
  applyParams(dt);
  camera(dt);
  updateMyLips(dt);
  hud();
  for (const h of hearts.children as any[]) {
    const v = h.v; v.t += dt; h.x += (v.x + Math.sin(v.t * 2) * 20) * dt; h.y += v.y * dt; h.alpha = clamp(v.life - v.t * 0.6); h.rotation = Math.sin(v.t * 1.5) * 0.3;
  }
});

// ───────────────── 모델 로드 ─────────────────
(async () => {
  try {
    character = await loadCharacter();
    model = character.view;
    face = character.face;
    charLayer.addChild(model);
    $('loading').remove();
    S.phase = 'title';
    setChapter(Math.min(progress.unlocked, CHAPTERS.length) - 1); buildTitle();
    $('title').classList.add('on');
  } catch (e) {
    console.error(e);
    $('loading').textContent = '모델을 불러오지 못했습니다: ' + e;
  }
})();
(window as any).__dbg = { tapStep, hv, get face() { return face; }, S, endKiss, endPush, endCold, startKiss, setHand, evStart, setChapter, buildTitle, album, get model() { return model; } };
